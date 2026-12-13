import { createHash } from 'node:crypto';
import { ApiError } from '../../middleware/error.js';
import type { LLMConfig } from './providerConfig.js';
import { AIGatewayError, aiGateway } from './gateway.js';
import { LocalProvider } from './localProvider.js';

const SYSTEM_PROMPT = `ویراستار علمی فارسی هستی. متن گفتاری ورودی را:
۱) از نظر املا، نیم‌فاصله و علائم نگارشی اصلاح کن؛
۲) به نثر فارسی رسمی و روان جزوه‌ای برگردان؛
۳) بدون حذف یا افزودن مطلب جدید، فقط متن نهایی را خروجی بده.`;

const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX = 200;
const MAX_CHUNK_CHARS = 5500;
const proofreadCache = new Map<string, { value: VoiceProofreadResult; expiresAt: number }>();

function preNormalizePersian(raw: string): string {
  return raw
    .replace(/\u064A/g, '\u06CC') // Arabic ی -> Persian ی
    .replace(/\u0643/g, '\u06A9') // Arabic ک -> Persian ک
    .replace(/\b(می|نمی)\s+(?=[\u0600-\u06FF])/g, '$1\u200c')
    .replace(/\b(اممم+|آآآ+|اِمم+|خب خب|یعنی یعنی)\b/g, '')
    .replace(/\s+([،؛.؟!:])/g, '$1');
}

function compactTranscript(raw: string): string {
  return preNormalizePersian(raw)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitTextChunks(text: string, maxChars = MAX_CHUNK_CHARS): string[] {
  if (text.length <= maxChars) return [text];
  const chunks: string[] = [];
  let rest = text;
  while (rest.length > maxChars) {
    let cut = rest.lastIndexOf('\n', maxChars);
    if (cut < maxChars * 0.4) cut = rest.lastIndexOf(' ', maxChars);
    if (cut < maxChars * 0.3) cut = maxChars;
    chunks.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

export interface VoiceProofreadResult {
  editedText: string;
  provider: string;
  model: string;
  cached?: boolean;
}

async function proofreadSingleChunk(chunk: string, config: LLMConfig): Promise<string> {
  const maxTokens = Math.min(4096, Math.max(350, Math.ceil(chunk.length / 2.2) + 140));
  try {
    const result = await aiGateway.chatWithConfig(config, {
      operation: 'voice.proofread',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: chunk },
      ],
      temperature: 0.15,
      maxTokens,
      reasoningEffort: 'low',
    }, {
      providerLabel: config.label,
      resolvedSource: 'user',
      usingUserKey: true,
    });
    return result.content;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof AIGatewayError) {
      if (err.category === 'timeout') {
        throw new ApiError(504, 'پاسخ مدل ویراستار بیش از حد طول کشید.');
      }
      if (err.category === 'configuration_error' || err.category === 'authentication_error') {
        throw new ApiError(503, `سرویس ویراستار در دسترس نیست: ${err.message}`);
      }
      throw new ApiError(502, `خطا از مدل ویراستار: ${err.message}`);
    }
    throw new ApiError(502, `خطا در ارتباط با مدل ویراستار: ${(err as Error).message}`);
  }
}

export async function proofreadVoiceTranscript(
  text: string,
  config: LLMConfig | null,
  modelLabel: string
): Promise<VoiceProofreadResult> {
  const clean = compactTranscript(text);
  if (!clean) throw new ApiError(400, 'متنی برای ویراستاری ارسال نشده است.');

  const cacheKey = createHash('sha256').update(`${config?.model ?? 'local'}:${clean}`).digest('hex');
  const hit = proofreadCache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    return { ...hit.value, cached: true };
  }

  if (!config) {
    const local = new LocalProvider();
    const res = await local.run({ action: 'proofread', text: clean, scope: 'document' });
    return {
      editedText: res.output,
      provider: 'local',
      model: 'local-proofreader',
    };
  }

  const chunks = splitTextChunks(clean, MAX_CHUNK_CHARS);
  const outputs: string[] = [];
  for (const ch of chunks) {
    outputs.push(await proofreadSingleChunk(ch, config));
  }
  const editedText = outputs.join('\n\n');

  const out: VoiceProofreadResult = {
    editedText,
    provider: 'openai',
    model: modelLabel || config.model,
  };
  if (proofreadCache.size >= CACHE_MAX) {
    const firstKey = proofreadCache.keys().next().value;
    if (firstKey) proofreadCache.delete(firstKey);
  }
  proofreadCache.set(cacheKey, { value: out, expiresAt: Date.now() + CACHE_TTL_MS });
  return out;
}
