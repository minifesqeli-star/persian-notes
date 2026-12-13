import { createHash } from 'node:crypto';
import { ApiError } from '../../../middleware/error.js';

export type SttProvider = 'whisper' | 'elevenlabs';

export interface SttSegment {
  start: number;
  end: number;
  text: string;
}

export interface SttResult {
  text: string;
  segments: SttSegment[];
  model: string;
  provider: SttProvider;
  durationSec?: number;
  cached?: boolean;
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX = 50;
const sttCache = new Map<string, { value: SttResult; expiresAt: number }>();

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

export function isSttConfigured(): boolean {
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

function collapseRepetitiveLoops(text: string): string {
  let out = text.replace(/(\b\S+(?:\s+\S+){0,5}\b)(?:\s+\1){3,}/gu, '$1');
  out = out.replace(/(\S{1,12})(?:\s+\1){4,}/gu, '$1');
  return out.trim();
}

async function callElevenLabs(
  audioBuffer: Buffer,
  opts: { apiUrl: string; apiKey: string; model: string; language: string; mimeType: string; filename: string; timeoutMs: number }
): Promise<{ status: number; body: string }> {
  const langCode = opts.language.toLowerCase() === 'fa' ? 'fas' : opts.language;
  const form = new FormData();
  const blob = new Blob([new Uint8Array(audioBuffer)], { type: opts.mimeType });
  form.append('file', blob, opts.filename);
  form.append('model_id', opts.model);
  form.append('language_code', langCode);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
  try {
    const res = await fetch(opts.apiUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'xi-api-key': opts.apiKey },
      body: form,
    });
    const body = await res.text().catch(() => '');
    return {
      status: res.status,
      body: (opts.apiKey ? body.split(opts.apiKey).join('[redacted]') : body).slice(0, 200_000),
    };
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw new ApiError(504, 'زمان تبدیل صدا به متن به پایان رسید.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function transcribeAudio(
  audioBuffer: Buffer,
  options: { filename?: string; mimeType?: string; language?: string; prompt?: string; provider?: SttProvider } = {}
): Promise<SttResult> {
  const provider: SttProvider = options.provider === 'elevenlabs' ? 'elevenlabs' : 'whisper';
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

  let rawJsonText: string;
  if (provider === 'elevenlabs') {
    let elRes: { status: number; body: string };
    try {
      elRes = await callElevenLabs(audioBuffer, {
        apiUrl: elCfg.apiUrl,
        apiKey: elCfg.apiKey,
        model: elCfg.model,
        language: options.language || 'fa',
        mimeType,
        filename,
        timeoutMs: elCfg.timeoutMs,
      });
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(502, `ارتباط با سرویس تبدیل صدا (elevenlabs) برقرار نشد: ${(err as Error).message}`);
    }
    if (elRes.status < 200 || elRes.status >= 300) {
      throw new ApiError(502, `خطا از سرویس تبدیل صدا (elevenlabs کد ${elRes.status}): ${elRes.body.slice(0, 160)}`);
    }
    rawJsonText = elRes.body;
  } else {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType });
    form.append('file', blob, filename);
    form.append('model', wCfg.model);
    form.append('language', options.language || 'fa');
    if (options.prompt) form.append('prompt', options.prompt);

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
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if ((err as Error).name === 'AbortError') {
        throw new ApiError(504, 'زمان تبدیل صدا به متن به پایان رسید.');
      }
      throw new ApiError(502, `ارتباط با سرویس تبدیل صدا (whisper) برقرار نشد: ${(err as Error).message}`);
    } finally {
      clearTimeout(timer);
    }
  }

  const data = JSON.parse(rawJsonText) as {
    text?: string;
    duration?: number;
    audio_duration_secs?: number;
    usage?: { seconds?: number };
    segments?: Array<{ start?: number; end?: number; text?: string }>;
  };
  const text = collapseRepetitiveLoops((data.text ?? '').trim());
  const segments: SttSegment[] = Array.isArray(data.segments)
    ? data.segments.map((s) => ({
        start: Number(s.start ?? 0),
        end: Number(s.end ?? 0),
        text: String(s.text ?? '').trim(),
      }))
    : [];

  const durationSec =
    typeof data.duration === 'number'
      ? data.duration
      : typeof data.audio_duration_secs === 'number'
        ? data.audio_duration_secs
        : typeof data.usage?.seconds === 'number'
          ? data.usage.seconds
          : undefined;

  const out: SttResult = {
    text,
    segments,
    model: activeModel,
    provider,
    durationSec,
  };
  if (sttCache.size >= CACHE_MAX) {
    const firstKey = sttCache.keys().next().value;
    if (firstKey) sttCache.delete(firstKey);
  }
  sttCache.set(cacheKey, { value: out, expiresAt: Date.now() + CACHE_TTL_MS });
  return out;
}
