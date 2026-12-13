/** Offline gateway regressions: npx tsx --test server/src/test/ai.gateway.test.mts */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  AIGatewayError,
  createAIGateway,
  extractGatewayUsage,
  redactSecrets,
  type AIGatewayTransport,
  type AIGatewayTransportReply,
} from '../services/ai/gateway.js';
import type { AIResolution, LLMConfig } from '../services/ai/providerConfig.js';

const CONFIG: LLMConfig = {
  apiKey: 'sk-test-secret',
  baseUrl: 'https://api.example.com/v1',
  model: 'gpt-4o-mini',
  timeoutMs: 30_000,
  label: 'own:openai:gpt-4o-mini',
  maxTokens: 1200,
  reasoningEffort: null,
};

function resolution(overrides: Partial<AIResolution> = {}): AIResolution {
  return {
    config: CONFIG,
    source: 'user',
    usingUserKey: true,
    providerLabel: 'OpenAI (کلید شما)',
    model: CONFIG.model,
    fallback: 'local',
    ...overrides,
  };
}

function ok(data: unknown): AIGatewayTransportReply {
  return { ok: true, status: 200, data, text: JSON.stringify(data) };
}

function completion(content = 'پاسخ تست') {
  return {
    id: 'chatcmpl-test',
    choices: [{ message: { content }, finish_reason: 'stop' }],
  };
}

function gatewayWith(
  transport: AIGatewayTransport,
  resolver: (userId: string) => Promise<AIResolution> = async () => resolution(),
) {
  return createAIGateway({
    resolve: resolver,
    transport,
    sleep: async () => {},
    maxRetries: 1,
    retryDelayMs: 0,
    now: () => 100,
  });
}

const REQUEST = {
  userId: 'user-1',
  operation: 'test.chat',
  messages: [
    { role: 'system' as const, content: 'system' },
    { role: 'user' as const, content: 'user text' },
  ],
  temperature: 0.2,
};

describe('gateway resolution', () => {
  it('uses the user-specific resolver and returns normalized metadata', async () => {
    let seenUser = '';
    const gw = gatewayWith(async () => ok(completion()), async (userId) => {
      seenUser = userId;
      return resolution();
    });

    const result = await gw.chat(REQUEST);

    assert.equal(seenUser, 'user-1');
    assert.equal(result.content, 'پاسخ تست');
    assert.equal(result.provider, 'OpenAI (کلید شما)');
    assert.equal(result.model, 'gpt-4o-mini');
    assert.equal(result.meta.resolvedSource, 'user');
    assert.equal(result.meta.usingUserKey, true);
    assert.equal(result.meta.operation, 'test.chat');
    assert.equal(result.meta.attempts, 1);
  });

  it('maps provider-resolution failures to configuration_error', async () => {
    let transportCalled = false;
    const gw = gatewayWith(async () => {
      transportCalled = true;
      return ok(completion());
    }, async () => {
      throw new Error('کلید API ذخیره نشده است.');
    });

    await assert.rejects(
      () => gw.chat(REQUEST),
      (err: unknown) => err instanceof AIGatewayError && err.category === 'configuration_error',
    );
    assert.equal(transportCalled, false);
  });

  it('returns configuration_error when no provider is available', async () => {
    const gw = gatewayWith(async () => ok(completion()), async () => resolution({
      config: null,
      source: 'local',
      usingUserKey: false,
      providerLabel: 'موتور ساختاری داخلی',
      model: null,
      reason: 'سرویس شخصی در دسترس نیست.',
    }));

    await assert.rejects(
      () => gw.chat(REQUEST),
      (err: unknown) => err instanceof AIGatewayError && err.category === 'configuration_error',
    );
  });
});

describe('gateway request normalization', () => {
  it('builds a provider-neutral chat body from the resolved config', async () => {
    const captured: { body: Record<string, unknown> | null } = { body: null };
    const gw = gatewayWith(async (_config, requestBody) => {
      captured.body = requestBody;
      return ok(completion());
    });

    await gw.chat(REQUEST);

    const body = captured.body;
    assert.ok(body);
    assert.equal(body.model, 'gpt-4o-mini');
    assert.deepEqual(body.messages, REQUEST.messages);
    assert.equal(body.temperature, 0.2);
    assert.equal(body.max_tokens, 1200);
  });

  it('allows an application-level model choice without changing provider resolution', async () => {
    const captured: { body: Record<string, unknown> | null } = { body: null };
    const gw = gatewayWith(async (_config, requestBody) => {
      captured.body = requestBody;
      return ok(completion());
    });

    await gw.chat({ ...REQUEST, model: 'gpt-4o' });

    assert.equal(captured.body?.model, 'gpt-4o');
  });

  it('rejects an empty message list before calling the provider', async () => {
    let called = false;
    const gw = gatewayWith(async () => {
      called = true;
      return ok(completion());
    });

    await assert.rejects(
      () => gw.chat({ ...REQUEST, messages: [] }),
      (err: unknown) => err instanceof AIGatewayError && err.category === 'invalid_request',
    );
    assert.equal(called, false);
  });
});

describe('gateway response normalization', () => {
  it('returns content, request id, finish reason and usage', async () => {
    const data = {
      ...completion('متن نهایی'),
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    };
    const gw = gatewayWith(async () => ok(data));

    const result = await gw.chat(REQUEST);

    assert.equal(result.content, 'متن نهایی');
    assert.equal(result.providerRequestId, 'chatcmpl-test');
    assert.equal(result.finishReason, 'stop');
    assert.equal(result.usage.inputTokens, 10);
    assert.equal(result.usage.outputTokens, 5);
    assert.equal(result.usage.totalTokens, 15);
    assert.equal(result.usage.isEstimated, false);
    assert.equal(result.usage.source, 'provider');
  });

  it('estimates usage when the provider returns none and marks it estimated', async () => {
    const gw = gatewayWith(async () => ok(completion('خروجی')));

    const result = await gw.chat(REQUEST);

    assert.equal(result.usage.isEstimated, true);
    assert.equal(result.usage.source, 'estimated');
    assert.equal(result.usage.inputEstimated, true);
    assert.equal(result.usage.outputEstimated, true);
    assert.ok((result.usage.totalTokens ?? 0) > 0);
  });

  it('accepts alternate and string usage fields', () => {
    const usage = extractGatewayUsage(
      {
        choices: [{ message: { content: 'خروجی' } }],
        usage: { input_tokens: '11', output_tokens: '4', total_tokens: '15' },
      },
      REQUEST.messages,
      'خروجی',
    );

    assert.equal(usage.inputTokens, 11);
    assert.equal(usage.outputTokens, 4);
    assert.equal(usage.totalTokens, 15);
    assert.equal(usage.isEstimated, false);
  });

  it('marks partial usage as mixed', () => {
    const usage = extractGatewayUsage(
      {
        choices: [{ message: { content: 'خروجی' } }],
        usage: { prompt_tokens: 9 },
      },
      REQUEST.messages,
      'خروجی',
    );

    assert.equal(usage.inputTokens, 9);
    assert.equal(usage.isEstimated, true);
    assert.equal(usage.source, 'mixed');
  });

  it('rejects a malformed provider payload', async () => {
    const gw = gatewayWith(async () => ok({ noChoices: true }));

    await assert.rejects(
      () => gw.chat(REQUEST),
      (err: unknown) => err instanceof AIGatewayError && err.category === 'malformed_response',
    );
  });
});

describe('gateway timeout and retry policy', () => {
  it('does not retry an uncertain timeout', async () => {
    let calls = 0;
    const gw = gatewayWith(async () => {
      calls += 1;
      const err = new Error('aborted');
      err.name = 'AbortError';
      throw err;
    });

    await assert.rejects(
      () => gw.chat(REQUEST),
      (err: unknown) => err instanceof AIGatewayError && err.category === 'timeout',
    );
    assert.equal(calls, 1);
  });

  it('retries a transient 503 once and then succeeds', async () => {
    let calls = 0;
    const gw = gatewayWith(async () => {
      calls += 1;
      if (calls === 1) return { ok: false, status: 503, data: null, text: 'busy' };
      return ok(completion());
    });

    const result = await gw.chat(REQUEST);

    assert.equal(calls, 2);
    assert.equal(result.meta.attempts, 2);
  });

  it('stops after the bounded retry limit', async () => {
    let calls = 0;
    const gw = gatewayWith(async () => {
      calls += 1;
      return { ok: false, status: 503, data: null, text: 'busy' };
    });

    await assert.rejects(
      () => gw.chat(REQUEST),
      (err: unknown) => err instanceof AIGatewayError && err.category === 'provider_unavailable',
    );
    assert.equal(calls, 2);
  });

  it('never retries a non-retryable 4xx response', async () => {
    let calls = 0;
    const gw = gatewayWith(async () => {
      calls += 1;
      return { ok: false, status: 400, data: null, text: 'bad request' };
    });

    await assert.rejects(
      () => gw.chat(REQUEST),
      (err: unknown) => err instanceof AIGatewayError && err.category === 'invalid_request',
    );
    assert.equal(calls, 1);
  });
});

describe('gateway error normalization and redaction', () => {
  it('maps authentication failures', async () => {
    const gw = gatewayWith(async () => ({
      ok: false,
      status: 401,
      data: null,
      text: 'invalid key',
    }));

    await assert.rejects(
      () => gw.chat(REQUEST),
      (err: unknown) => err instanceof AIGatewayError && err.category === 'authentication_error',
    );
  });

  it('maps rate limits and marks them retryable', async () => {
    const gw = gatewayWith(async () => ({
      ok: false,
      status: 429,
      data: null,
      text: 'slow down',
    }));

    await assert.rejects(
      () => gw.chat(REQUEST),
      (err: unknown) => err instanceof AIGatewayError
        && err.category === 'rate_limited'
        && err.retryable === true,
    );
  });

  it('never puts the API key into a client-facing error', async () => {
    const gw = gatewayWith(async () => ({
      ok: false,
      status: 401,
      data: null,
      text: `bad key ${CONFIG.apiKey}`,
    }));

    await assert.rejects(
      () => gw.chat(REQUEST),
      (err: unknown) => {
        assert.ok(err instanceof AIGatewayError);
        assert.equal(err.message.includes(CONFIG.apiKey), false);
        assert.equal(err.safeDetail?.includes(CONFIG.apiKey), false);
        assert.ok(err.message.includes('[redacted]') || err.safeDetail?.includes('[redacted]'));
        return true;
      },
    );
  });

  it('redacts all configured secrets from arbitrary text', () => {
    assert.equal(
      redactSecrets('key=sk-test-secret other=sk-test-secret', ['sk-test-secret']),
      'key=[redacted] other=[redacted]',
    );
  });

  it('preserves resolver-level SSRF/configuration failures', async () => {
    const gw = gatewayWith(async () => ok(completion()), async () => {
      throw new Error('آدرس‌های شبکهٔ داخلی مجاز نیستند.');
    });

    await assert.rejects(
      () => gw.chat(REQUEST),
      (err: unknown) => err instanceof AIGatewayError
        && err.category === 'configuration_error'
        && err.message.includes('داخلی'),
    );
  });

  it('maps unexpected transport failures to internal_error', async () => {
    const gw = gatewayWith(async () => {
      throw new Error('unexpected failure');
    });

    await assert.rejects(
      () => gw.chat(REQUEST),
      (err: unknown) => err instanceof AIGatewayError && err.category === 'internal_error',
    );
  });
});
