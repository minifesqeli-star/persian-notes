/** Offline rate-limit regressions: npx tsx --test server/src/test/ai.ratelimit.test.mts */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  consumeRateLimit,
  rateLimitIdentity,
  RateLimitIdentityError,
  RateLimitStorageError,
  type RateLimitStore,
} from '../services/ai/rateLimit.js';
import { aiPayloadLimit } from '../middleware/aiPayloadLimit.js';
import { ApiError } from '../middleware/error.js';

function fakeStore(): { store: RateLimitStore; map: Map<string, number> } {
  const map = new Map<string, number>();
  return {
    map,
    store: {
      async increment(key: string) {
        const next = (map.get(key) ?? 0) + 1;
        map.set(key, next);
        return next;
      },
    },
  };
}

describe('rate-limit identity', () => {
  it('prefers the authenticated user over the IP', () => {
    assert.equal(rateLimitIdentity('user-1', '10.0.0.1'), 'u:user-1');
  });

  it('falls back to the IP when no user exists', () => {
    assert.equal(rateLimitIdentity(null, '10.0.0.1'), 'ip:10.0.0.1');
  });

  it('returns null when no identity is available', () => {
    assert.equal(rateLimitIdentity(null, null), null);
  });
});

describe('rate-limit consumption', () => {
  it('allows requests below the limit and reports the remaining count', async () => {
    const { store } = fakeStore();
    const result = await consumeRateLimit({
      identity: 'u:user-1',
      category: 'edit',
      limit: 3,
      windowMs: 60_000,
      now: 10_000,
      store,
    });

    assert.equal(result.allowed, true);
    assert.equal(result.limit, 3);
    assert.equal(result.remaining, 2);
    assert.equal(result.resetAt.getTime(), 60_000);
  });

  it('denies the request that exceeds the limit', async () => {
    const { store } = fakeStore();
    for (let i = 0; i < 3; i += 1) {
      await consumeRateLimit({ identity: 'u:user-1', category: 'edit', limit: 3, now: 10_000, store });
    }
    const result = await consumeRateLimit({
      identity: 'u:user-1',
      category: 'edit',
      limit: 3,
      now: 10_000,
      store,
    });

    assert.equal(result.allowed, false);
    assert.equal(result.remaining, 0);
    assert.equal(result.retryAfterSec, 50);
  });

  it('keeps independent users independent', async () => {
    const { store } = fakeStore();
    const first = await consumeRateLimit({ identity: 'u:user-1', category: 'edit', limit: 1, now: 10_000, store });
    const second = await consumeRateLimit({ identity: 'u:user-2', category: 'edit', limit: 1, now: 10_000, store });

    assert.equal(first.allowed, true);
    assert.equal(second.allowed, true);
  });

  it('keeps independent IPs independent', async () => {
    const { store } = fakeStore();
    const first = await consumeRateLimit({ identity: 'ip:10.0.0.1', category: 'edit', limit: 1, now: 10_000, store });
    const second = await consumeRateLimit({ identity: 'ip:10.0.0.2', category: 'edit', limit: 1, now: 10_000, store });

    assert.equal(first.allowed, true);
    assert.equal(second.allowed, true);
  });

  it('shares one bucket across routes in the same category', async () => {
    const { store } = fakeStore();
    await consumeRateLimit({ identity: 'u:user-1', category: 'generation', limit: 1, now: 10_000, store });
    const second = await consumeRateLimit({
      identity: 'u:user-1',
      category: 'generation',
      limit: 1,
      now: 10_000,
      store,
    });

    assert.equal(second.allowed, false);
  });

  it('does not share buckets between categories', async () => {
    const { store } = fakeStore();
    await consumeRateLimit({ identity: 'u:user-1', category: 'edit', limit: 1, now: 10_000, store });
    const second = await consumeRateLimit({
      identity: 'u:user-1',
      category: 'generation',
      limit: 1,
      now: 10_000,
      store,
    });

    assert.equal(second.allowed, true);
  });

  it('counts concurrent requests without losing increments', async () => {
    const { store } = fakeStore();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => consumeRateLimit({
        identity: 'u:user-1',
        category: 'edit',
        limit: 4,
        now: 10_000,
        store,
      })),
    );

    assert.equal(results.filter((r) => r.allowed).length, 4);
    assert.equal(results.filter((r) => !r.allowed).length, 1);
  });

  it('resets when the time window changes', async () => {
    const { store } = fakeStore();
    await consumeRateLimit({ identity: 'u:user-1', category: 'edit', limit: 1, windowMs: 1_000, now: 1_000, store });
    const sameWindow = await consumeRateLimit({
      identity: 'u:user-1', category: 'edit', limit: 1, windowMs: 1_000, now: 1_500, store,
    });
    const nextWindow = await consumeRateLimit({
      identity: 'u:user-1', category: 'edit', limit: 1, windowMs: 1_000, now: 2_100, store,
    });

    assert.equal(sameWindow.allowed, false);
    assert.equal(nextWindow.allowed, true);
  });

  it('rejects a missing identity', async () => {
    const { store } = fakeStore();
    await assert.rejects(
      () => consumeRateLimit({ identity: null, category: 'edit', limit: 1, now: 10_000, store }),
      RateLimitIdentityError,
    );
  });

  it('fails closed when storage is unavailable', async () => {
    const store: RateLimitStore = {
      async increment() {
        throw new Error('db down');
      },
    };
    await assert.rejects(
      () => consumeRateLimit({ identity: 'u:user-1', category: 'edit', limit: 1, now: 10_000, store }),
      RateLimitStorageError,
    );
  });
});

describe('AI payload limit', () => {
  function run(body: unknown, headers: Record<string, string> = {}): unknown {
    let captured: unknown = null;
    const req = { body, headers } as never;
    aiPayloadLimit(1_024)(req, {} as never, ((err?: unknown) => {
      captured = err ?? null;
    }) as never);
    return captured;
  }

  it('accepts a body at or below the configured size', () => {
    assert.equal(run({ text: 'x'.repeat(100) }), null);
  });

  it('rejects an oversized JSON body', () => {
    const error = run({ text: 'x'.repeat(2_000) });
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 413);
  });

  it('rejects an oversized declared content length before reading the body', () => {
    const error = run({}, { 'content-length': '2048' });
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 413);
  });
});
