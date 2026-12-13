import express, { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
import { aiRateLimit } from '../middleware/aiRateLimit.js';
import { aiPayloadLimit } from '../middleware/aiPayloadLimit.js';
import { resolveAIForUser } from '../services/ai/providerConfig.js';
import { getSttConfig, getSttProviders, isSttConfigured, transcribeAudio, type SttProvider } from '../services/ai/stt/index.js';
import { proofreadVoiceTranscript } from '../services/ai/voiceProofread.js';
import {
  ensureCanAffordAction,
  estimateProofreadUnits,
  estimateSttUnits,
  estimateVoicePipelineCost,
  recordAndChargeAction,
} from '../services/ai/costEstimator.js';

const router = Router();
router.use(requireAuth);

const MAX_AUDIO_BYTES = 18 * 1024 * 1024;

router.get(
  '/capabilities',
  asyncHandler(async (req: AuthRequest, res) => {
    const ai = await resolveAIForUser(req.user!.id);
    const stt = getSttConfig();
    res.json({
      sttConfigured: isSttConfigured(),
      sttModel: isSttConfigured() ? stt.model : null,
      sttProviders: getSttProviders(),
      proofreadAvailable: Boolean(ai.config),
      proofreadModel: ai.model,
      proofreadProvider: ai.providerLabel,
      maxAudioMb: 18,
    });
  })
);

const estimateSchema = z.object({
  durationSec: z.number().min(0).max(7200).optional(),
  textChars: z.number().min(0).max(200_000).optional(),
  noteType: z.string().max(40).optional(),
  intensity: z.string().max(40).optional(),
  sttProvider: z.enum(['whisper', 'elevenlabs']).optional(),
});

router.post(
  '/estimate',
  asyncHandler(async (req: AuthRequest, res) => {
    const data = estimateSchema.parse(req.body ?? {});
    const ai = await resolveAIForUser(req.user!.id);
    const estimate = await estimateVoicePipelineCost(req.user!.id, {
      ...data,
      usingUserKey: ai.usingUserKey,
    });
    res.json(estimate);
  })
);

const transcribeJsonSchema = z.object({
  audioBase64: z.string().min(16, 'دادهٔ صوتی ارسال نشده است.'),
  filename: z.string().max(120).optional(),
  mimeType: z.string().max(80).optional(),
  language: z.string().max(12).optional(),
  prompt: z.string().max(500).optional(),
  durationSec: z.number().min(0).max(7200).optional(),
  provider: z.enum(['whisper', 'elevenlabs']).optional(),
});

router.post(
  '/transcribe',
  aiRateLimit('stt'),
  express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '18mb' }),
  asyncHandler(async (req: AuthRequest, res) => {
    let buf: Buffer;
    let filename = 'voice.wav';
    let mimeType = 'audio/wav';
    let language = 'fa';
    let prompt: string | undefined;
    let durationSec: number | undefined;
    let provider: SttProvider = 'whisper';

    if (Buffer.isBuffer(req.body)) {
      buf = req.body;
      mimeType = String(req.headers['content-type'] || 'audio/wav').split(';')[0].trim();
      const qLang = typeof req.query.language === 'string' ? req.query.language : undefined;
      const qFile = typeof req.query.filename === 'string' ? req.query.filename : undefined;
      const qDur = Number(req.query.durationSec);
      const qPrompt = typeof req.query.prompt === 'string' ? req.query.prompt : undefined;
      if (qLang) language = qLang.slice(0, 12);
      if (qFile) filename = qFile.slice(0, 120);
      if (Number.isFinite(qDur) && qDur > 0) durationSec = Math.min(7200, qDur);
      if (qPrompt) prompt = qPrompt.slice(0, 500);
      if (req.query.provider === 'elevenlabs') provider = 'elevenlabs';
    } else {
      const data = transcribeJsonSchema.parse(req.body);
      const raw = data.audioBase64.replace(/^data:[^;]+;base64,/, '');
      buf = Buffer.from(raw, 'base64');
      filename = data.filename ?? 'voice.wav';
      mimeType = data.mimeType ?? 'audio/wav';
      language = data.language ?? 'fa';
      prompt = data.prompt;
      durationSec = data.durationSec;
      if (data.provider === 'elevenlabs') provider = 'elevenlabs';
    }

    if (!buf.length) throw new ApiError(400, 'فایل صوتی معتبر نیست.');
    if (buf.length > MAX_AUDIO_BYTES) {
      throw new ApiError(413, 'حجم قطعهٔ صوتی بیش از حد مجاز است.');
    }

    const est = estimateSttUnits(durationSec ?? 60, provider);
    const { useCoins } = await ensureCanAffordAction(req.user!.id, est.coins);

    const result = await transcribeAudio(buf, {
      filename,
      mimeType,
      language,
      prompt,
      provider,
    });

    const actualUnits = estimateSttUnits(result.durationSec ?? durationSec ?? 60, provider);
    if (!result.cached) {
      await recordAndChargeAction({
        userId: req.user!.id,
        action: 'voice_stt',
        model: result.model,
        promptTokens: actualUnits.tokens,
        completionTokens: Math.ceil(result.text.length / 3),
        useCoins,
        coinCost: actualUnits.coins,
        description: 'تبدیل صدا به متن (Whisper STT)',
        ip: req.ip,
      });
    }

    res.json(result);
  })
);

const proofreadSchema = z.object({
  text: z.string().trim().min(5, 'متن برای ویراستاری خیلی کوتاه است.').max(60_000),
});

router.post(
  '/proofread',
  aiPayloadLimit(512 * 1024),
  aiRateLimit('voice'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = proofreadSchema.parse(req.body);
    const ai = await resolveAIForUser(req.user!.id);
    const est = estimateProofreadUnits(data.text.length);
    const chargeCheck =
      ai.config && !ai.usingUserKey
        ? await ensureCanAffordAction(req.user!.id, est.coins)
        : { useCoins: false };

    const result = await proofreadVoiceTranscript(data.text, ai.config, ai.model ?? '');

    if (ai.config && !ai.usingUserKey && !result.cached) {
      await recordAndChargeAction({
        userId: req.user!.id,
        action: 'voice_proofread',
        model: result.model,
        promptTokens: Math.ceil(data.text.length / 3) + 180,
        completionTokens: Math.ceil(result.editedText.length / 3),
        useCoins: chargeCheck.useCoins,
        coinCost: est.coins,
        description: 'ویراستاری نگارشی و ادبی متن صدا',
        ip: req.ip,
      });
    }

    res.json(result);
  })
);

export default router;
