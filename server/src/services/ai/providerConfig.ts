/* ════════════════════════════════════════════════════════════════════════
   AI PROVIDER CONFIGURATION + SSRF GUARD.

   One adapter speaks the OpenAI-compatible chat-completions contract; the
   provider choice only changes the default base URL/model label. User keys
   are read per account from Settings, decrypted in memory, and never reused
   for another user.

   Custom base URLs are the SSRF-sensitive part:
     • https only (private/self-hosted http requires an explicit server env)
     • no credentials in the URL
     • localhost / private / link-local / metadata hostnames rejected
     • DNS is resolved before every request and every answer must be public
     • redirects are disabled (a 302 cannot bounce the request into the LAN)
     • bounded timeout + response size
   ════════════════════════════════════════════════════════════════════════ */

import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { env } from '../../config/env.js';
import { Settings } from '../../models/Settings.js';
import { decryptSecret } from './keyVault.js';

export type AIProviderId = 'openai' | 'openrouter' | 'groq' | 'custom';

/** effort levels accepted by the reasoning models that support the knob */
export type ReasoningEffort = 'low' | 'medium' | 'high';

export interface LLMConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
  /** human-readable provider label — never includes the key */
  label: string;
  /** hard cap on the completion budget; omitted = provider default */
  maxTokens?: number;
  /** reasoning effort; sent only for models that accept it */
  reasoningEffort?: ReasoningEffort | null;
}

export interface UserAISettings {
  useOwnKey: boolean;
  provider: AIProviderId;
  baseUrl: string;
  model: string;
  apiKey: string | null;
  keyHint: string;
  fallback: 'app' | 'local' | 'none';
  /** optional completion budget for the user's own model */
  maxTokens?: number;
  /** optional reasoning effort for reasoning-capable models */
  reasoningEffort?: ReasoningEffort | null;
}

export interface AIResolution {
  config: LLMConfig | null;
  source: 'user' | 'app' | 'local';
  usingUserKey: boolean;
  providerLabel: string;
  model: string | null;
  fallback: 'app' | 'local' | 'none';
  /** why a requested user key was not used (safe, no secrets) */
  reason?: string;
}

export const PROVIDER_DEFAULTS: Record<AIProviderId, { baseUrl: string; model: string; label: string }> = {
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', label: 'OpenAI' },
  openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', label: 'OpenRouter' },
  groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', label: 'Groq' },
  custom: { baseUrl: '', model: '', label: 'سرویس سازگار سفارشی' },
};

export function isProviderId(v: unknown): v is AIProviderId {
  return v === 'openai' || v === 'openrouter' || v === 'groq' || v === 'custom';
}

function privateIpv4(ip: string): boolean {
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) return true;
  const [a, b] = p;
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function privateIpv6(ip: string): boolean {
  const v = ip.toLowerCase();
  if (v === '::1' || v === '::') return true;
  if (v.startsWith('fc') || v.startsWith('fd')) return true; // unique-local
  if (v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb')) return true; // link-local
  if (v.startsWith('ff')) return true; // multicast
  if (v.startsWith('::ffff:')) {
    const mapped = v.slice('::ffff:'.length);
    if (isIP(mapped) === 4) return privateIpv4(mapped);
    /* URL normalisation turns ::ffff:127.0.0.1 into ::ffff:7f00:1 */
    const hex = mapped.split(':');
    if (hex.length === 2) {
      const hi = Number.parseInt(hex[0], 16);
      const lo = Number.parseInt(hex[1], 16);
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        return privateIpv4(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`);
      }
    }
  }
  return false;
}

export function isPrivateAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return privateIpv4(ip);
  if (kind === 6) return privateIpv6(ip);
  return true;
}

/** validate structure + resolve every DNS answer; throws an actionable error */
export async function assertSafeBaseUrl(raw: string): Promise<string> {
  const value = String(raw ?? '').trim();
  if (!value) throw new Error('آدرس Base URL را وارد کنید.');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('آدرس Base URL معتبر نیست.');
  }
  if (url.username || url.password) throw new Error('آدرس نباید نام کاربری یا رمز داشته باشد.');
  const privateAllowed = env.ai.allowPrivateBaseUrls;
  if (!privateAllowed && url.protocol !== 'https:') {
    throw new Error('آدرس سرویس هوش مصنوعی باید https باشد.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('فقط آدرس‌های http/https پشتیبانی می‌شوند.');
  }
  if (!privateAllowed && url.port && url.port !== '443') {
    throw new Error('برای امنیت، فقط پورت 443 در آدرس سفارشی مجاز است.');
  }
  /* URL keeps IPv6 literals in brackets; isIP() needs the bare address */
  const host = url.hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
  if (!host) throw new Error('آدرس Base URL معتبر نیست.');
  if (!privateAllowed) {
    if (
      host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') ||
      host.endsWith('.internal') || host.endsWith('.home.arpa') ||
      host === 'metadata.google.internal'
    ) {
      throw new Error('آدرس‌های داخلی/محلی مجاز نیستند.');
    }
    if (isIP(host) && isPrivateAddress(host)) throw new Error('آدرس‌های شبکهٔ داخلی مجاز نیستند.');
    let answers: Array<{ address: string }>;
    try {
      answers = await lookup(host, { all: true, verbatim: true });
    } catch {
      throw new Error('نام میزبان سرویس هوش مصنوعی پیدا نشد.');
    }
    if (!answers.length || answers.some((a) => isPrivateAddress(a.address))) {
      throw new Error('میزبان سرویس هوش مصنوعی به یک آدرس داخلی اشاره می‌کند و مجاز نیست.');
    }
  }
  return value.replace(/\/+$/, '');
}

export function chatEndpoint(baseUrl: string): string {
  const base = baseUrl.replace(/\/+$/, '');
  return /\/chat\/completions$/i.test(base) ? base : `${base}/chat/completions`;
}

/* ── model capabilities ────────────────────────────────────────────────
   Reasoning models (o1/o3/o4/gpt-5 family) reject the legacy `max_tokens`
   and the classic `temperature` knob; they expect `max_completion_tokens`
   and `reasoning_effort`. Legacy models (gpt-4o, gpt-3.5, llama, …) only
   understand `max_tokens` and `temperature`. The request builder therefore
   has to be MODEL-AWARE, not globally switched.
   ──────────────────────────────────────────────────────────────────── */

/** model ids that behave like OpenAI reasoning models */
const REASONING_MODEL_PATTERNS: RegExp[] = [
  /^o[134](?:[-.]|$)/i,       // o1, o3, o4-mini, o1-preview
  /^gpt-5/i,                  // gpt-5, gpt-5-mini, gpt-5.1
  /^gpt-6/i,                  // gpt-6, gpt-6-luna (reasoning family)
  /^gpt-oss/i,                // gpt-oss-120b
  /reasoner/i,                // deepseek-reasoner, qwq-reasoner
  /^qwq/i,                    // qwq-32b (reasoning variant)
];

/** true when the model speaks the reasoning-model request contract */
export function isReasoningModel(model: string): boolean {
  const m = String(model ?? '').trim().toLowerCase();
  if (!m) return false;
  /* strip an OpenRouter-style namespace: "openai/o3-mini" */
  const bare = m.includes('/') ? m.slice(m.lastIndexOf('/') + 1) : m;
  return REASONING_MODEL_PATTERNS.some((p) => p.test(bare));
}

/**
 * Build the chat-completions body for one call.
 *
 * • reasoning models → `max_completion_tokens` (+ `reasoning_effort` when
 *   configured), and NO `temperature` (the API rejects it);
 * • legacy models → `max_tokens` + `temperature`.
 */
export function buildChatBody(params: {
  model: string;
  messages: Array<{ role: 'system' | 'user'; content: string }>;
  temperature?: number;
  maxTokens?: number;
  reasoningEffort?: ReasoningEffort | null;
}): Record<string, unknown> {
  const { model, messages } = params;
  const reasoning = isReasoningModel(model);
  const body: Record<string, unknown> = { model, messages };

  if (reasoning) {
    if (isValidBudget(params.maxTokens)) {
      body.max_completion_tokens = Math.floor(params.maxTokens as number);
    }
    const effort = params.reasoningEffort;
    if (effort === 'low' || effort === 'medium' || effort === 'high') {
      body.reasoning_effort = effort;
    }
  } else {
    if (typeof params.temperature === 'number' && Number.isFinite(params.temperature)) {
      body.temperature = params.temperature;
    }
    if (isValidBudget(params.maxTokens)) {
      body.max_tokens = Math.floor(params.maxTokens as number);
    }
  }
  return body;
}

/**
 * The assistant text of a chat completion.
 *
 * OpenAI-compatible servers return `content` as a string, but some gateways
 * (and the GPT-6 family) also answer with an array of content parts, and
 * reasoning models may push the answer into `reasoning_content`. All of these
 * shapes carry the same final answer, so all of them are read here.
 */
export function extractAssistantContent(data: unknown): string {
  const message = (data as { choices?: Array<{ message?: { content?: unknown; reasoning_content?: unknown } }> })
    ?.choices?.[0]?.message;
  if (!message) return '';
  const parts = (value: unknown): string => {
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) {
      return value
        .map((p) => (typeof p === 'string' ? p : (p as { text?: unknown })?.text))
        .filter((t): t is string => typeof t === 'string')
        .join('');
    }
    return '';
  };
  const content = parts(message.content).trim();
  if (content) return content;
  return parts(message.reasoning_content).trim();
}

/**
 * Reasoning effort used when the operator configured none.
 *
 * The GPT-6 family returns `reasoning_details` next to the answer unless a
 * reasoning effort is requested; the note pipeline only ever needs the final
 * JSON, so `low` keeps the trace short without disabling reasoning entirely.
 * The live provider accepts `low`, `medium` and `high`.
 */
export function defaultReasoningEffort(model: string): ReasoningEffort | null {
  const m = String(model ?? '').trim().toLowerCase();
  const bare = m.includes('/') ? m.slice(m.lastIndexOf('/') + 1) : m;
  if (/^gpt-6/i.test(bare)) return 'low';
  return null;
}

/** a usable completion budget: a finite integer ≥ 1 */
function isValidBudget(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1;
}

export function appConfig(): LLMConfig | null {
  if (env.ai.provider !== 'openai' || !env.ai.openai.apiKey) return null;
  return {
    apiKey: env.ai.openai.apiKey,
    baseUrl: env.ai.openai.baseUrl,
    model: env.ai.openai.model,
    timeoutMs: env.ai.openai.timeoutMs,
    label: `app:${env.ai.openai.model}`,
    maxTokens: env.ai.openai.maxTokens,
    reasoningEffort: env.ai.openai.reasoningEffort ?? defaultReasoningEffort(env.ai.openai.model),
  };
}

export function appProviderAvailable(): boolean {
  return Boolean(appConfig());
}

export function userSettingsFromDoc(doc: {
  ai?: {
    useOwnKey?: boolean; provider?: unknown; baseUrl?: string; model?: string;
    apiKeyEnc?: string; keyHint?: string; fallback?: unknown;
    maxTokens?: unknown; reasoningEffort?: unknown;
  };
} | null | undefined): UserAISettings {
  const ai = doc?.ai ?? {};
  const provider = isProviderId(ai.provider) ? ai.provider : 'openai';
  const fallback = ai.fallback === 'app' || ai.fallback === 'none' ? ai.fallback : 'local';
  const key = decryptSecret(ai.apiKeyEnc);
  const maxTokens = typeof ai.maxTokens === 'number' && Number.isFinite(ai.maxTokens) && ai.maxTokens > 0
    ? Math.floor(ai.maxTokens)
    : undefined;
  const effort = ai.reasoningEffort;
  return {
    useOwnKey: Boolean(ai.useOwnKey),
    provider,
    baseUrl: (ai.baseUrl || PROVIDER_DEFAULTS[provider].baseUrl).trim(),
    model: (ai.model || PROVIDER_DEFAULTS[provider].model).trim(),
    apiKey: key,
    keyHint: ai.keyHint ?? '',
    fallback,
    maxTokens,
    reasoningEffort: effort === 'low' || effort === 'medium' || effort === 'high' ? effort : null,
  };
}

export function buildUserLLMConfig(settings: UserAISettings): LLMConfig {
  if (!settings.apiKey) throw new Error('کلید API ذخیره نشده است.');
  if (!settings.baseUrl) throw new Error('آدرس Base URL تنظیم نشده است.');
  if (!settings.model) throw new Error('نام مدل تنظیم نشده است.');
  return {
    apiKey: settings.apiKey,
    baseUrl: settings.baseUrl,
    model: settings.model,
    timeoutMs: 60_000,
    label: `own:${settings.provider}:${settings.model}`,
    maxTokens: settings.maxTokens,
    reasoningEffort: settings.reasoningEffort ?? defaultReasoningEffort(settings.model),
  };
}

/**
 * Resolve the provider for ONE user. While no personal key is selected the
 * app service is the default (the storing fallback applies to own-key mode);
 * in own-key mode the stored fallback decides what happens when it is
 * missing/broken, and 'app' requires an explicit user choice in the UI.
 */
export async function resolveAIForUser(userId: string): Promise<AIResolution> {
  const doc = await Settings.findOne({ userId }).lean().catch(() => null);
  const user = userSettingsFromDoc(doc as { ai?: Record<string, unknown> } | null);
  const app = appConfig();

  if (user.useOwnKey) {
    if (user.apiKey) {
      try {
        await assertSafeBaseUrl(user.baseUrl);
        return {
          config: buildUserLLMConfig(user),
          source: 'user',
          usingUserKey: true,
          providerLabel: `${PROVIDER_DEFAULTS[user.provider].label} (کلید شما)`,
          model: user.model,
          fallback: user.fallback,
        };
      } catch (err) {
        if (user.fallback === 'none') {
          return {
            config: null, source: 'local', usingUserKey: false,
            providerLabel: 'بدون سرویس', model: null, fallback: user.fallback,
            reason: (err as Error).message,
          };
        }
      }
    }
    if (user.fallback === 'app' && app) {
      return {
        config: app, source: 'app', usingUserKey: false,
        providerLabel: `سرویس برنامه (${app.model})`, model: app.model, fallback: user.fallback,
        ...(user.apiKey ? {} : { reason: 'کلید شخصی ذخیره نشده است؛ طبق انتخاب شما از سرویس برنامه استفاده می‌شود.' }),
      };
    }
    if (user.fallback === 'local') {
      return {
        config: null, source: 'local', usingUserKey: false,
        providerLabel: 'موتور ساختاری داخلی', model: null, fallback: user.fallback,
        reason: user.apiKey ? 'سرویس شخصی در دسترس نبود؛ موتور داخلی استفاده می‌شود.' : 'کلید شخصی ذخیره نشده است؛ موتور داخلی استفاده می‌شود.',
      };
    }
    return {
      config: null, source: 'local', usingUserKey: false,
      providerLabel: 'بدون سرویس', model: null, fallback: user.fallback,
      reason: user.apiKey ? 'کلید شخصی قابل استفاده نیست.' : 'کلید شخصی ذخیره نشده است.',
    };
  }

  if (app) {
    return {
      config: app, source: 'app', usingUserKey: false,
      providerLabel: `سرویس برنامه (${app.model})`, model: app.model, fallback: user.fallback,
    };
  }
  return {
    config: null, source: 'local', usingUserKey: false,
    providerLabel: 'موتور ساختاری داخلی', model: null, fallback: user.fallback,
  };
}

/* ── transport ───────────────────────────────────────────────────────── */

export interface ProviderReply {
  ok: boolean;
  status: number;
  text: string;
}

function friendlyStatus(status: number): string {
  if (status === 401 || status === 403) return 'کلید API نامعتبر است یا اجازهٔ دسترسی ندارد.';
  if (status === 404) return 'مدل یا مسیر سرویس پیدا نشد؛ نام مدل و Base URL را بررسی کنید.';
  if (status === 429) return 'سهمیه/محدودیت نرخ سرویس پر شده است؛ بعداً تلاش کنید یا حساب سرویس را بررسی کنید.';
  if (status >= 500) return 'سرویس هوش مصنوعی موقتاً در دسترس نیست.';
  return 'سرویس هوش مصنوعی درخواست را نپذیرفت.';
}

/** one bounded OpenAI-compatible POST; never follows redirects, never logs
 *  the key, and re-checks the host on every call */
export async function providerPost(
  config: LLMConfig,
  endpointPath: string,
  body: Record<string, unknown>,
  timeoutMs = config.timeoutMs,
): Promise<ProviderReply> {
  await assertSafeBaseUrl(config.baseUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(5_000, Math.min(120_000, timeoutMs)));
  try {
    const url = endpointPath === 'chat' ? chatEndpoint(config.baseUrl) : `${config.baseUrl.replace(/\/+$/, '')}/${endpointPath.replace(/^\/+/, '')}`;
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
    });
    const raw = await res.text().catch(() => '');
    /* an upstream error body must never echo the credential back into a log,
       an API error, or the UI */
    const redacted = config.apiKey ? raw.split(config.apiKey).join('[redacted]') : raw;
    return { ok: res.ok, status: res.status, text: redacted.slice(0, 200_000) };
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw new Error('پاسخ سرویس هوش مصنوعی بیش از حد طول کشید (Timeout).');
    }
    if ((err as Error).message?.includes('fetch failed')) {
      throw new Error('اتصال به سرویس هوش مصنوعی برقرار نشد؛ آدرس و شبکه را بررسی کنید.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function providerChat(
  config: LLMConfig,
  body: Record<string, unknown>,
  timeoutMs = config.timeoutMs,
): Promise<{ ok: boolean; status: number; data: unknown; text: string }> {
  const reply = await providerPost(config, 'chat', body, timeoutMs);
  let data: unknown = null;
  if (reply.ok) {
    try { data = JSON.parse(reply.text); } catch { data = null; }
  }
  return { ...reply, data };
}

export function providerError(status: number, body: string): string {
  const detail = body.replace(/\s+/g, ' ').slice(0, 160);
  return `${friendlyStatus(status)}${detail ? ` (${detail})` : ''}`;
}

/** connection test — a tiny completion proves key + model + URL together */
export async function testProviderConnection(config: LLMConfig): Promise<{ latencyMs: number; model: string }> {
  const started = Date.now();
  /* A reasoning model spends part of its budget on thinking; a 1-token cap
     can exhaust the completion before any answer is produced, so reasoning
     models get a small but usable budget. */
  const reasoning = isReasoningModel(config.model);
  const reply = await providerChat(config, buildChatBody({
    model: config.model,
    temperature: 0,
    maxTokens: reasoning ? 64 : 1,
    reasoningEffort: config.reasoningEffort ?? defaultReasoningEffort(config.model),
    messages: [
      { role: 'system', content: 'Reply with the single word OK.' },
      { role: 'user', content: 'ping' },
    ],
  }), Math.min(config.timeoutMs, 25_000));
  if (!reply.ok) throw new Error(providerError(reply.status, reply.text));
  const latencyMs = Date.now() - started;
  return { latencyMs, model: config.model };
}
