import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ApiError } from '../../../middleware/error.js';
const execFileAsync = promisify(execFile);
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX = 50;
const sttCache = new Map();
export function getSttConfig() {
    const apiUrl = (process.env.STT_API_URL ?? '').trim();
    const apiKey = (process.env.STT_API_KEY ?? '').trim();
    const model = (process.env.STT_MODEL ?? 'gapgpt/whisper-1').trim() || 'gapgpt/whisper-1';
    const timeoutMs = Math.max(10_000, Number(process.env.STT_TIMEOUT_MS ?? 120_000) || 120_000);
    return { apiUrl, apiKey, model, timeoutMs };
}
export function getElevenLabsConfig() {
    const apiUrl = (process.env.ELEVENLABS_API_URL ?? 'https://api.elevenlabs.io/v1/speech-to-text').trim();
    const apiKey = (process.env.ELEVENLABS_API_KEY ?? '').trim();
    const model = (process.env.ELEVENLABS_STT_MODEL ?? 'scribe_v1').trim() || 'scribe_v1';
    const timeoutMs = Math.max(10_000, Number(process.env.STT_TIMEOUT_MS ?? 120_000) || 120_000);
    return { apiUrl, apiKey, model, timeoutMs };
}
export function isSttConfigured() {
    const cfg = getSttConfig();
    const el = getElevenLabsConfig();
    return Boolean((cfg.apiUrl && cfg.apiKey) || el.apiKey);
}
export function getSttProviders() {
    const w = getSttConfig();
    const el = getElevenLabsConfig();
    return {
        whisper: { configured: Boolean(w.apiUrl && w.apiKey), model: w.model },
        elevenlabs: { configured: Boolean(el.apiKey), model: el.model },
    };
}
function collapseRepetitiveLoops(text) {
    let out = text.replace(/(\b\S+(?:\s+\S+){0,5}\b)(?:\s+\1){3,}/gu, '$1');
    out = out.replace(/(\S{1,12})(?:\s+\1){4,}/gu, '$1');
    return out.trim();
}
async function callElevenLabsViaCurl(audioBuffer, opts) {
    const ext = opts.filename.includes('.') ? opts.filename.slice(opts.filename.lastIndexOf('.')).replace(/[^a-zA-Z0-9.]/g, '') : '.wav';
    const tmpPath = join(tmpdir(), `el-stt-${randomUUID()}${ext || '.wav'}`);
    await writeFile(tmpPath, audioBuffer);
    try {
        const langCode = opts.language.toLowerCase() === 'fa' ? 'fas' : opts.language;
        const args = [
            '-4',
            '-sS',
            '--retry', '2',
            '--retry-all-errors',
            '-H', 'Expect:',
            '--retry-delay', '1',
            '--max-time', String(Math.ceil(opts.timeoutMs / 1000)),
            '-w', '\n__HTTP_CODE__:%{http_code}',
            '-X', 'POST',
            opts.apiUrl,
            '-H', `xi-api-key: ${opts.apiKey}`,
            '-F', `file=@${tmpPath};type=${opts.mimeType}`,
            '-F', `model_id=${opts.model}`,
            '-F', `language_code=${langCode}`,
        ];
        const { stdout } = await execFileAsync('curl', args, { maxBuffer: 10 * 1024 * 1024 });
        const marker = '\n__HTTP_CODE__:';
        const idx = stdout.lastIndexOf(marker);
        if (idx === -1)
            return { status: 502, body: stdout };
        const body = stdout.slice(0, idx);
        const status = Number(stdout.slice(idx + marker.length).trim()) || 502;
        return { status, body };
    }
    finally {
        await unlink(tmpPath).catch(() => undefined);
    }
}
export async function transcribeAudio(audioBuffer, options = {}) {
    const provider = options.provider === 'elevenlabs' ? 'elevenlabs' : 'whisper';
    const wCfg = getSttConfig();
    const elCfg = getElevenLabsConfig();
    if (provider === 'elevenlabs' && !elCfg.apiKey) {
        throw new ApiError(503, 'کلید API سرویس ElevenLabs تنظیم نشده است.');
    }
    if (provider === 'whisper' && (!wCfg.apiUrl || !wCfg.apiKey)) {
        throw new ApiError(503, 'سرویس تبدیل گفتار به متن Whisper هنوز تنظیم نشده است.');
    }
    const activeModel = provider === 'elevenlabs' ? elCfg.model : wCfg.model;
    const cacheKey = createHash('sha256')
        .update(provider)
        .update(activeModel)
        .update(options.language || 'fa')
        .update(audioBuffer)
        .digest('hex');
    const hit = sttCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
        return { ...hit.value, cached: true };
    }
    const mimeType = options.mimeType || 'audio/wav';
    const filename = options.filename || 'voice.wav';
    let rawJsonText;
    if (provider === 'elevenlabs') {
        let curlRes;
        try {
            curlRes = await callElevenLabsViaCurl(audioBuffer, {
                apiUrl: elCfg.apiUrl,
                apiKey: elCfg.apiKey,
                model: elCfg.model,
                language: options.language || 'fa',
                mimeType,
                filename,
                timeoutMs: elCfg.timeoutMs,
            });
        }
        catch (err) {
            throw new ApiError(502, `ارتباط با سرویس تبدیل صدا (elevenlabs) برقرار نشد: ${err.message}`);
        }
        if (curlRes.status < 200 || curlRes.status >= 300) {
            throw new ApiError(502, `خطا از سرویس تبدیل صدا (elevenlabs کد ${curlRes.status}): ${curlRes.body.slice(0, 160)}`);
        }
        rawJsonText = curlRes.body;
    }
    else {
        const form = new FormData();
        const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType });
        form.append('file', blob, filename);
        form.append('model', wCfg.model);
        form.append('language', options.language || 'fa');
        if (options.prompt)
            form.append('prompt', options.prompt);
        const endpoint = wCfg.apiUrl.endsWith('/transcriptions')
            ? wCfg.apiUrl
            : `${wCfg.apiUrl.replace(/\/$/, '')}/audio/transcriptions`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), wCfg.timeoutMs);
        try {
            const res = await fetch(endpoint, {
                method: 'POST',
                signal: controller.signal,
                headers: { Authorization: `Bearer ${wCfg.apiKey}` },
                body: form,
            });
            if (!res.ok) {
                const errBody = await res.text().catch(() => '');
                throw new ApiError(502, `خطا از سرویس تبدیل صدا (whisper کد ${res.status}): ${errBody.slice(0, 180)}`);
            }
            rawJsonText = await res.text();
        }
        catch (err) {
            if (err instanceof ApiError)
                throw err;
            if (err.name === 'AbortError') {
                throw new ApiError(504, 'زمان تبدیل صدا به متن به پایان رسید.');
            }
            throw new ApiError(502, `ارتباط با سرویس تبدیل صدا (whisper) برقرار نشد: ${err.message}`);
        }
        finally {
            clearTimeout(timer);
        }
    }
    const data = JSON.parse(rawJsonText);
    const text = collapseRepetitiveLoops((data.text ?? '').trim());
    const segments = Array.isArray(data.segments)
        ? data.segments.map((s) => ({
            start: Number(s.start ?? 0),
            end: Number(s.end ?? 0),
            text: String(s.text ?? '').trim(),
        }))
        : [];
    const durationSec = typeof data.duration === 'number'
        ? data.duration
        : typeof data.audio_duration_secs === 'number'
            ? data.audio_duration_secs
            : typeof data.usage?.seconds === 'number'
                ? data.usage.seconds
                : undefined;
    const out = {
        text,
        segments,
        model: activeModel,
        provider,
        durationSec,
    };
    if (sttCache.size >= CACHE_MAX) {
        const firstKey = sttCache.keys().next().value;
        if (firstKey)
            sttCache.delete(firstKey);
    }
    sttCache.set(cacheKey, { value: out, expiresAt: Date.now() + CACHE_TTL_MS });
    return out;
}
