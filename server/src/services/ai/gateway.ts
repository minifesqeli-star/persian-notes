/* ════════════════════════════════════════════════════════════════════════
   UNIFIED AI GATEWAY (M1).

   This is an additive application-level boundary around the existing
   providerConfig transport. It does not replace any route or provider.

   Responsibilities:
     • normalize one chat request;
     • resolve the provider for one user through resolveAIForUser();
     • execute through the existing providerChat() transport;
     • normalize content, usage, finish reason and errors;
     • apply a bounded, centralized retry policy.

   Security, key decryption, base-URL validation and SSRF checks stay in
   providerConfig.ts. This file does not duplicate them.
   ════════════════════════════════════════════════════════════════════════ */

import {
  buildChatBody,
  extractAssistantContent,
  providerChat,
  providerError,
  resolveAIForUser,
  type AIResolution,
  type LLMConfig,
  type ReasoningEffort,
} from './providerConfig.js';

export type AIGatewayMessage = {
  role: 'system' | 'user';
  content: string;
};

export type AIGatewayErrorCategory =
  | 'configuration_error'
  | 'authentication_error'
  | 'invalid_request'
  | 'rate_limited'
  | 'provider_unavailable'
  | 'network_error'
  | 'timeout'
  | 'malformed_response'
  | 'internal_error';

export type AIGatewayUsageSource = 'provider' | 'mixed' | 'estimated' | 'unavailable';

export interface AIGatewayUsage {
  /** provider-reported input tokens, when available */
  inputTokens: number | null;
  /** provider-reported output tokens, when available */
  outputTokens: number | null;
  /** provider-reported total tokens, when available */
  totalTokens: number | null;
  inputEstimated: boolean;
  outputEstimated: boolean;
  totalEstimated: boolean;
  /** true when any value is estimated */
  isEstimated: boolean;
  source: AIGatewayUsageSource;
  /** raw provider usage object, preserved for audit/debug */
  raw: unknown;
}

export interface AIGatewayRequest {
  userId: string;
  /** stable feature name, e.g. "ai.run", "notes.generate", "voice.proofread" */
  operation: string;
  messages: AIGatewayMessage[];
  temperature?: number;
  maxTokens?: number;
  reasoningEffort?: ReasoningEffort | null;
  /** optional application-level model choice; provider rules still apply */
  model?: string;
  timeoutMs?: number;
  requestId?: string;
  metadata?: Record<string, unknown>;
  /** @internal pre-resolved provider, used only by services that already
   *  called resolveAIForUser(); normal callers must omit it. */
  resolved?: AIResolution;
}

export interface AIGatewayResponse {
  content: string;
  provider: string;
  model: string;
  providerRequestId: string | null;
  finishReason: string | null;
  usage: AIGatewayUsage;
  meta: {
    operation: string;
    requestId: string | null;
    resolvedSource: AIResolution['source'];
    usingUserKey: boolean;
    attempts: number;
    latencyMs: number;
    timeoutMs: number;
  };
}

export interface AIGatewayTransportReply {
  ok: boolean;
  status: number;
  data: unknown;
  text: string;
}

export type AIGatewayResolver = (userId: string) => Promise<AIResolution>;
export type AIGatewayTransport = (
  config: LLMConfig,
  body: Record<string, unknown>,
  timeoutMs: number,
) => Promise<AIGatewayTransportReply>;

export interface AIGatewayDependencies {
  resolve?: AIGatewayResolver;
  transport?: AIGatewayTransport;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  maxRetries?: number;
  retryDelayMs?: number;
}

export class AIGatewayError extends Error {
  readonly category: AIGatewayErrorCategory;
  readonly retryable: boolean;
  readonly providerStatus?: number;
  readonly requestId?: string;
  readonly safeDetail?: string;

  constructor(
    category: AIGatewayErrorCategory,
    message: string,
    options: {
      retryable?: boolean;
      providerStatus?: number;
      requestId?: string;
      safeDetail?: string;
    } = {},
  ) {
    super(message);
    this.name = 'AIGatewayError';
    this.category = category;
    this.retryable = options.retryable ?? false;
    this.providerStatus = options.providerStatus;
    this.requestId = options.requestId;
    this.safeDetail = options.safeDetail;
  }
}

const DEFAULT_TIMEOUT_MS = 60_000;
const MIN_TIMEOUT_MS = 5_000;
const MAX_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_RETRIES = 1;
const DEFAULT_RETRY_DELAY_MS = 250;

function clampTimeout(value: number | undefined, fallback: number): number {
  const base = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(MIN_TIMEOUT_MS, Math.min(MAX_TIMEOUT_MS, Math.floor(base)));
}

function readNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return Math.floor(value);
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed >= 0) return Math.floor(parsed);
  }
  return null;
}

function estimatedTokens(chars: number): number {
  return Math.max(1, Math.ceil(chars / 3));
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function extractGatewayUsage(
  data: unknown,
  messages: AIGatewayMessage[],
  content: string,
): AIGatewayUsage {
  const root = asRecord(data);
  const usage = asRecord(root?.usage);

  const input = usage
    ? readNumber(usage.prompt_tokens ?? usage.input_tokens ?? usage.promptTokens ?? usage.inputTokens)
    : null;
  const output = usage
    ? readNumber(usage.completion_tokens ?? usage.output_tokens ?? usage.completionTokens ?? usage.outputTokens)
    : null;
  const total = usage
    ? readNumber(usage.total_tokens ?? usage.totalTokens)
    : null;

  const hasProviderUsage = input !== null || output !== null || total !== null;

  if (!hasProviderUsage) {
    const inputEstimated = estimatedTokens(messages.reduce((sum, m) => sum + m.content.length, 0));
    const outputEstimated = estimatedTokens(content.length);
    return {
      inputTokens: inputEstimated,
      outputTokens: outputEstimated,
      totalTokens: inputEstimated + outputEstimated,
      inputEstimated: true,
      outputEstimated: true,
      totalEstimated: true,
      isEstimated: true,
      source: 'estimated',
      raw: usage ?? null,
    };
  }

  const inputEstimated = input === null;
  const outputEstimated = output === null;
  const inputTokens = input ?? estimatedTokens(messages.reduce((sum, m) => sum + m.content.length, 0));
  const outputTokens = output ?? estimatedTokens(content.length);
  const totalEstimated = total === null;
  const totalTokens = total ?? inputTokens + outputTokens;
  const isEstimated = inputEstimated || outputEstimated || totalEstimated;

  return {
    inputTokens,
    outputTokens,
    totalTokens,
    inputEstimated,
    outputEstimated,
    totalEstimated,
    isEstimated,
    source: isEstimated ? 'mixed' : 'provider',
    raw: usage ?? null,
  };
}

export function redactSecrets(value: string, secrets: Array<string | null | undefined>): string {
  let output = value;
  for (const secret of secrets) {
    if (!secret || secret.length < 4) continue;
    output = output.split(secret).join('[redacted]');
  }
  return output;
}

function safeDetail(value: string, config?: LLMConfig): string {
  return redactSecrets(value.replace(/\s+/g, ' ').trim(), [config?.apiKey]).slice(0, 240);
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

function mapResolutionError(err: unknown, requestId?: string): AIGatewayError {
  const message = err instanceof Error ? err.message : 'خطا در پیکربندی سرویس هوش مصنوعی.';
  return new AIGatewayError('configuration_error', message, {
    requestId,
    safeDetail: safeDetail(message),
  });
}

function mapTransportError(err: unknown, config: LLMConfig, requestId?: string): AIGatewayError {
  if (err instanceof AIGatewayError) return err;
  const message = err instanceof Error ? err.message : String(err);
  const detail = safeDetail(message, config);

  if (isAbortError(err) || /timeout|long|طول کشید/i.test(message)) {
    return new AIGatewayError('timeout', 'پاسخ سرویس هوش مصنوعی بیش از حد طول کشید.', {
      retryable: false,
      requestId,
      safeDetail: detail,
    });
  }
  if (/fetch failed|ECONN|ENOTFOUND|EAI_AGAIN|network|اتصال/i.test(message)) {
    return new AIGatewayError('network_error', 'اتصال به سرویس هوش مصنوعی برقرار نشد.', {
      retryable: true,
      requestId,
      safeDetail: detail,
    });
  }
  return new AIGatewayError('internal_error', 'خطای داخلی در تماس با سرویس هوش مصنوعی.', {
    requestId,
    safeDetail: detail,
  });
}

function mapHttpError(
  status: number,
  body: string,
  config: LLMConfig,
  requestId?: string,
): AIGatewayError {
  const detail = safeDetail(body, config);
  const safeMessage = providerError(status, detail);

  if (status === 401 || status === 403) {
    return new AIGatewayError('authentication_error', safeMessage, {
      providerStatus: status,
      requestId,
      safeDetail: detail,
    });
  }
  if (status === 408) {
    return new AIGatewayError('timeout', safeMessage, {
      providerStatus: status,
      requestId,
      safeDetail: detail,
    });
  }
  if (status === 429) {
    return new AIGatewayError('rate_limited', safeMessage, {
      retryable: true,
      providerStatus: status,
      requestId,
      safeDetail: detail,
    });
  }
  if (status >= 500) {
    return new AIGatewayError('provider_unavailable', safeMessage, {
      retryable: status === 500 || status === 502 || status === 503 || status === 504,
      providerStatus: status,
      requestId,
      safeDetail: detail,
    });
  }
  return new AIGatewayError('invalid_request', safeMessage, {
    providerStatus: status,
    requestId,
    safeDetail: detail,
  });
}

function validateRequest(request: AIGatewayRequest): void {
  if (!request || typeof request !== 'object') {
    throw new AIGatewayError('invalid_request', 'درخواست هوش مصنوعی معتبر نیست.');
  }
  if (!request.userId || typeof request.userId !== 'string') {
    throw new AIGatewayError('invalid_request', 'شناسه کاربر برای درخواست هوش مصنوعی لازم است.');
  }
  if (!request.operation || typeof request.operation !== 'string') {
    throw new AIGatewayError('invalid_request', 'نام عملیات هوش مصنوعی لازم است.');
  }
  if (!Array.isArray(request.messages) || request.messages.length === 0) {
    throw new AIGatewayError('invalid_request', 'دست‌کم یک پیام برای سرویس هوش مصنوعی لازم است.');
  }
  for (const message of request.messages) {
    if (
      !message ||
      (message.role !== 'system' && message.role !== 'user') ||
      typeof message.content !== 'string'
    ) {
      throw new AIGatewayError('invalid_request', 'ساختار پیام‌های هوش مصنوعی معتبر نیست.');
    }
  }
  if (request.timeoutMs !== undefined && (!Number.isFinite(request.timeoutMs) || request.timeoutMs <= 0)) {
    throw new AIGatewayError('invalid_request', 'مقدار زمان انتظار معتبر نیست.');
  }
}

function responseMeta(data: unknown): { id: string | null; finishReason: string | null } {
  const root = asRecord(data);
  const id = typeof root?.id === 'string' ? root.id : null;
  const choices = Array.isArray(root?.choices) ? root.choices : [];
  const first = asRecord(choices[0]);
  const finishReason = typeof first?.finish_reason === 'string' ? first.finish_reason : null;
  return { id, finishReason };
}

export interface AIGatewayConfigContext {
  providerLabel?: string;
  resolvedSource?: AIResolution['source'];
  usingUserKey?: boolean;
}

export interface AIGateway {
  chat(request: AIGatewayRequest): Promise<AIGatewayResponse>;
  /** Execute with a provider config that the caller already resolved. */
  chatWithConfig(
    config: LLMConfig,
    request: Omit<AIGatewayRequest, 'userId' | 'resolved'> & { userId?: string },
    context?: AIGatewayConfigContext,
  ): Promise<AIGatewayResponse>;
}

export function createAIGateway(deps: AIGatewayDependencies = {}): AIGateway {
  const resolve = deps.resolve ?? resolveAIForUser;
  const transport = deps.transport ?? providerChat;
  const now = deps.now ?? (() => Date.now());
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolveSleep) => setTimeout(resolveSleep, ms)));
  const maxRetries = Math.max(0, Math.min(2, deps.maxRetries ?? DEFAULT_MAX_RETRIES));
  const retryDelayMs = Math.max(0, deps.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS);

  return {
    async chat(request: AIGatewayRequest): Promise<AIGatewayResponse> {
      validateRequest(request);
      const started = now();
      const requestId = request.requestId ?? null;

      let resolution: AIResolution;
      if (request.resolved) {
        resolution = request.resolved;
      } else {
        try {
          resolution = await resolve(request.userId);
        } catch (err) {
          throw mapResolutionError(err, requestId ?? undefined);
        }
      }

      if (!resolution.config) {
        throw new AIGatewayError(
          'configuration_error',
          resolution.reason || 'سرویس هوش مصنوعی برای این کاربر تنظیم نشده است.',
          { requestId: requestId ?? undefined },
        );
      }

      const baseConfig = resolution.config;
      const config: LLMConfig = request.model
        ? { ...baseConfig, model: request.model }
        : baseConfig;
      const timeoutMs = clampTimeout(request.timeoutMs ?? config.timeoutMs, DEFAULT_TIMEOUT_MS);
      const body = buildChatBody({
        model: config.model,
        messages: request.messages,
        temperature: request.temperature,
        maxTokens: request.maxTokens ?? config.maxTokens,
        reasoningEffort:
          request.reasoningEffort !== undefined
            ? request.reasoningEffort
            : (config.reasoningEffort ?? null),
      });

      let lastError: AIGatewayError | null = null;

      for (let attempt = 1; attempt <= maxRetries + 1; attempt += 1) {
        try {
          const reply = await transport(config, body, timeoutMs);

          if (!reply.ok) {
            const mapped = mapHttpError(reply.status, reply.text, config, requestId ?? undefined);
            if (mapped.retryable && attempt <= maxRetries) {
              lastError = mapped;
              await sleep(retryDelayMs * attempt);
              continue;
            }
            throw mapped;
          }

          if (!reply.data || typeof reply.data !== 'object') {
            throw new AIGatewayError('malformed_response', 'پاسخ سرویس هوش مصنوعی قابل خواندن نبود.', {
              requestId: requestId ?? undefined,
            });
          }

          const content = extractAssistantContent(reply.data).trim();
          if (!content) {
            throw new AIGatewayError('malformed_response', 'پاسخ خالی از سرویس هوش مصنوعی دریافت شد.', {
              requestId: requestId ?? undefined,
            });
          }

          const { id, finishReason } = responseMeta(reply.data);
          return {
            content,
            provider: resolution.providerLabel,
            model: config.model,
            providerRequestId: id,
            finishReason,
            usage: extractGatewayUsage(reply.data, request.messages, content),
            meta: {
              operation: request.operation,
              requestId,
              resolvedSource: resolution.source,
              usingUserKey: resolution.usingUserKey,
              attempts: attempt,
              latencyMs: Math.max(0, now() - started),
              timeoutMs,
            },
          };
        } catch (err) {
          const mapped = err instanceof AIGatewayError
            ? err
            : mapTransportError(err, config, requestId ?? undefined);

          if (mapped.retryable && attempt <= maxRetries) {
            lastError = mapped;
            await sleep(retryDelayMs * attempt);
            continue;
          }
          throw mapped;
        }
      }

      throw lastError ?? new AIGatewayError('internal_error', 'تماس با سرویس هوش مصنوعی ناموفق بود.', {
        requestId: requestId ?? undefined,
      });
    },

    async chatWithConfig(
      config: LLMConfig,
      request: Omit<AIGatewayRequest, 'userId' | 'resolved'> & { userId?: string },
      context: AIGatewayConfigContext = {},
    ): Promise<AIGatewayResponse> {
      const resolution: AIResolution = {
        config,
        source: context.resolvedSource ?? 'user',
        usingUserKey: context.usingUserKey ?? false,
        providerLabel: context.providerLabel ?? config.label,
        model: config.model,
        fallback: 'local',
      };
      return this.chat({
        ...request,
        userId: request.userId ?? '__resolved__',
        resolved: resolution,
      });
    },
  };
}

/** Shared default instance for future route integrations. No route uses it in M1. */
export const aiGateway = createAIGateway();
