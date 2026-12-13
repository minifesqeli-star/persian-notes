import { AiRateLimit } from '../../models/AiRateLimit.js';

export type AiRateLimitCategory = 'edit' | 'generation' | 'tree' | 'voice' | 'stt';

export interface RateLimitStore {
  increment(key: string, expiresAt: Date): Promise<number>;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: Date;
  retryAfterSec: number;
}

export class RateLimitIdentityError extends Error {
  constructor() {
    super('هویت درخواست برای اعمال محدودیت مشخص نیست.');
    this.name = 'RateLimitIdentityError';
  }
}

export class RateLimitStorageError extends Error {
  constructor(cause?: unknown) {
    super('سرویس محدودیت درخواست در دسترس نیست.');
    this.name = 'RateLimitStorageError';
  }
}

function envInt(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

export const AI_RATE_LIMIT_WINDOW_MS = Math.max(
  1_000,
  envInt('AI_RATE_LIMIT_WINDOW_MS', 60_000),
);

export const AI_RATE_LIMIT_DEFAULTS: Record<AiRateLimitCategory, number> = {
  edit: envInt('AI_RATE_LIMIT_EDIT', 30),
  generation: envInt('AI_RATE_LIMIT_GENERATION', 10),
  tree: envInt('AI_RATE_LIMIT_TREE', 10),
  voice: envInt('AI_RATE_LIMIT_VOICE', 20),
  stt: envInt('AI_RATE_LIMIT_STT', 10),
};

export function rateLimitIdentity(userId?: string | null, ip?: string | null): string | null {
  if (userId && userId.trim()) return `u:${userId.trim()}`;
  if (ip && ip.trim()) return `ip:${ip.trim()}`;
  return null;
}

const mongoStore: RateLimitStore = {
  async increment(key: string, expiresAt: Date): Promise<number> {
    const run = async () => {
      const doc = await AiRateLimit.findOneAndUpdate(
        { key },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ).lean();
      return doc?.count ?? 1;
    };

    try {
      return await run();
    } catch (err) {
      /* Two concurrent first-hits can both attempt the upsert before the
         unique index settles. Retry once; the second call increments the
         winner's bucket instead of creating a duplicate. */
      if ((err as { code?: number })?.code === 11000) {
        return await run();
      }
      throw new RateLimitStorageError(err);
    }
  },
};

export async function consumeRateLimit(input: {
  identity: string | null;
  category: AiRateLimitCategory;
  limit?: number;
  windowMs?: number;
  now?: number;
  store?: RateLimitStore;
}): Promise<RateLimitResult> {
  if (!input.identity || !input.identity.trim()) throw new RateLimitIdentityError();

  const limit = Math.max(0, Math.floor(input.limit ?? AI_RATE_LIMIT_DEFAULTS[input.category]));
  const windowMs = Math.max(1_000, Math.floor(input.windowMs ?? AI_RATE_LIMIT_WINDOW_MS));
  const now = input.now ?? Date.now();
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const resetAt = new Date(windowStart + windowMs);
  const key = `ai-rate:${input.category}:${input.identity}:${windowStart}`;
  const store = input.store ?? mongoStore;

  let count: number;
  try {
    count = await store.increment(key, resetAt);
  } catch (err) {
    if (err instanceof RateLimitStorageError) throw err;
    throw new RateLimitStorageError(err);
  }

  return {
    allowed: count <= limit,
    limit,
    remaining: Math.max(0, limit - count),
    resetAt,
    retryAfterSec: Math.max(1, Math.ceil((resetAt.getTime() - now) / 1000)),
  };
}
