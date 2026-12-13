/* ════════════════════════════════════════════════════════════════════════
   «تنظیمات هوش مصنوعی» — per-user provider configuration.

   Security contract:
     • the API key is write-only: PUT accepts it, GET returns only hasKey +
       the last four characters, DELETE clears it;
     • it is encrypted at rest (AES-256-GCM, keyVault) and never logged;
     • custom base URLs pass the SSRF guard before they are saved and again
       before every request;
     • the app service is the default only while no personal key is selected;
       in own-key mode the stored fallback ('app' | 'local' | 'none') is
       explicit, and 'none' never falls through to another provider.
   ════════════════════════════════════════════════════════════════════════ */

import { Router } from 'express';
import { z } from 'zod';
import { Settings } from '../models/Settings.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
import { aiRateLimit } from '../middleware/aiRateLimit.js';
import { aiPayloadLimit } from '../middleware/aiPayloadLimit.js';
import { encryptSecret, decryptSecret, keyHint } from '../services/ai/keyVault.js';
import {
  PROVIDER_DEFAULTS,
  appProviderAvailable,
  assertSafeBaseUrl,
  buildUserLLMConfig,
  testProviderConnection,
  userSettingsFromDoc,
  type AIProviderId,
} from '../services/ai/providerConfig.js';
import { env } from '../config/env.js';

const router = Router();
router.use(requireAuth);

async function getOrCreate(userId: string) {
  let s = await Settings.findOne({ userId });
  if (!s) s = await Settings.create({ userId });
  return s;
}

function summary(doc: Awaited<ReturnType<typeof getOrCreate>>) {
  const u = userSettingsFromDoc(doc as unknown as { ai?: Record<string, unknown> });
  return {
    useOwnKey: u.useOwnKey,
    provider: u.provider,
    baseUrl: u.baseUrl,
    model: u.model,
    fallback: u.fallback,
    maxTokens: u.maxTokens ?? null,
    reasoningEffort: u.reasoningEffort ?? null,
    keyHint: u.keyHint,
    hasKey: Boolean(u.apiKey),
    providerLabel: PROVIDER_DEFAULTS[u.provider].label,
    app: {
      available: appProviderAvailable(),
      model: appProviderAvailable() ? env.ai.openai.model : null,
    },
    defaultNoteDesign: (doc as unknown as { ai?: { defaultNoteDesign?: unknown } }).ai?.defaultNoteDesign ?? null,
  };
}

router.get(
  '/',
  asyncHandler(async (req: AuthRequest, res) => {
    res.json({ settings: summary(await getOrCreate(req.user!.id)) });
  })
);

const providerEnum = z.enum(['openai', 'openrouter', 'groq', 'custom']);
const effortEnum = z.enum(['low', 'medium', 'high']);
const saveSchema = z.object({
  useOwnKey: z.boolean().optional(),
  provider: providerEnum.optional(),
  baseUrl: z.string().max(500).optional(),
  model: z.string().max(160).optional(),
  /** write-only — never echoed back */
  apiKey: z.string().max(400).optional(),
  fallback: z.enum(['app', 'local', 'none']).optional(),
  /** optional completion budget (max_completion_tokens / max_tokens) */
  maxTokens: z.number().int().min(1).max(200000).optional(),
  /** optional reasoning effort — only sent to reasoning models */
  reasoningEffort: effortEnum.optional(),
});

router.put(
  '/',
  asyncHandler(async (req: AuthRequest, res) => {
    const data = saveSchema.parse(req.body);
    const s = await getOrCreate(req.user!.id);
    const provider = (data.provider ?? s.ai.provider ?? 'openai') as AIProviderId;
    const providerChanged = Boolean(data.provider && data.provider !== s.ai.provider);
    const useOwnKey = data.useOwnKey ?? s.ai.useOwnKey;

    const baseUrl = (
      data.baseUrl !== undefined
        ? data.baseUrl.trim()
        : providerChanged
          ? PROVIDER_DEFAULTS[provider].baseUrl
          : s.ai.baseUrl || PROVIDER_DEFAULTS[provider].baseUrl
    ).replace(/\/+$/, '');
    const model = (
      data.model !== undefined
        ? data.model.trim()
        : providerChanged
          ? PROVIDER_DEFAULTS[provider].model
          : s.ai.model || PROVIDER_DEFAULTS[provider].model
    );

    if (useOwnKey && !model) throw new ApiError(400, 'نام مدل را وارد کنید.');
    if (useOwnKey && !baseUrl) throw new ApiError(400, 'آدرس Base URL را وارد کنید.');
    if (baseUrl) {
      try {
        await assertSafeBaseUrl(baseUrl);
      } catch (err) {
        throw new ApiError(400, (err as Error).message);
      }
    }

    if (data.apiKey !== undefined && data.apiKey.trim()) {
      const plain = data.apiKey.trim();
      if (plain.length < 8) throw new ApiError(400, 'کلید API معتبر به نظر نمی‌رسد.');
      s.ai.apiKeyEnc = encryptSecret(plain);
      s.ai.keyHint = keyHint(plain);
    }

    s.ai.provider = provider;
    s.ai.baseUrl = baseUrl;
    s.ai.model = model;
    s.ai.useOwnKey = useOwnKey;
    if (data.fallback) {
      s.ai.fallback = data.fallback;
    } else if (providerChanged && s.ai.fallback === 'app') {
      /* switching provider is a deliberate credential action; keep the
         explicit app fallback only if the user still chooses it */
      s.ai.fallback = 'local';
    }
    if (data.maxTokens !== undefined) {
      s.ai.maxTokens = data.maxTokens;
    }
    if (data.reasoningEffort !== undefined) {
      s.ai.reasoningEffort = data.reasoningEffort;
    }
    await s.save();
    res.json({ settings: summary(s) });
  })
);

router.delete(
  '/key',
  asyncHandler(async (req: AuthRequest, res) => {
    const s = await getOrCreate(req.user!.id);
    s.ai.apiKeyEnc = '';
    s.ai.keyHint = '';
    s.ai.useOwnKey = false;
    await s.save();
    res.json({ settings: summary(s) });
  })
);

const testSchema = z.object({
  provider: providerEnum.optional(),
  baseUrl: z.string().max(500).optional(),
  model: z.string().max(160).optional(),
  /** a newly typed key that has not been saved yet; omitted = stored key */
  apiKey: z.string().max(400).optional(),
});

router.post(
  '/test',
  aiPayloadLimit(32 * 1024),
  aiRateLimit('edit'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = testSchema.parse(req.body);
    const s = await getOrCreate(req.user!.id);
    const provider = (data.provider ?? s.ai.provider ?? 'openai') as AIProviderId;
    const baseUrl = (
      data.baseUrl?.trim() ||
      s.ai.baseUrl ||
      PROVIDER_DEFAULTS[provider].baseUrl
    ).replace(/\/+$/, '');
    const model = data.model?.trim() || s.ai.model || PROVIDER_DEFAULTS[provider].model;
    const apiKey = data.apiKey?.trim() || decryptSecret(s.ai.apiKeyEnc);
    if (!baseUrl) throw new ApiError(400, 'آدرس Base URL را وارد کنید.');
    if (!model) throw new ApiError(400, 'نام مدل را وارد کنید.');
    if (!apiKey) throw new ApiError(400, 'برای آزمایش اتصال، کلید API را وارد یا ذخیره کنید.');

    let config;
    try {
      await assertSafeBaseUrl(baseUrl);
      config = buildUserLLMConfig({
        useOwnKey: true,
        provider,
        baseUrl,
        model,
        apiKey,
        keyHint: '',
        fallback: 'local',
        maxTokens: s.ai.maxTokens,
        reasoningEffort: s.ai.reasoningEffort ?? null,
      });
    } catch (err) {
      throw new ApiError(400, (err as Error).message);
    }

    try {
      const result = await testProviderConnection(config);
      res.json({
        ok: true,
        provider,
        model: result.model,
        latencyMs: result.latencyMs,
        message: 'اتصال برقرار شد و مدل پاسخ داد.',
      });
    } catch (err) {
      throw new ApiError(400, (err as Error).message);
    }
  })
);

export default router;
