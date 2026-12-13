import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
import { aiRateLimit } from '../middleware/aiRateLimit.js';
import { aiPayloadLimit } from '../middleware/aiPayloadLimit.js';
import { appProviderAvailable, resolveAIForUser } from '../services/ai/providerConfig.js';
import {
  generateTreeFromSource,
  TREE_AI_LIMITS,
  TreeValidationError,
} from '../services/treeDiagram/ai.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/capabilities',
  asyncHandler(async (req: AuthRequest, res) => {
    const ai = await resolveAIForUser(req.user!.id);
    res.json({
      provider: ai.providerLabel,
      aiAvailable: Boolean(ai.config),
      providerSource: ai.source,
      usingUserKey: ai.usingUserKey,
      model: ai.model,
      reason: ai.reason ?? null,
      appAvailable: appProviderAvailable(),
      limits: {
        maxInputChars: TREE_AI_LIMITS.maxInputChars,
        maxNodes: TREE_AI_LIMITS.maxNodes,
        maxDepth: TREE_AI_LIMITS.maxDepth,
        maxChunks: TREE_AI_LIMITS.maxChunks,
      },
    });
  }),
);

const generateSchema = z.object({
  text: z
    .string()
    .trim()
    .min(10, 'متن منبع برای ساخت نمودار کوتاه‌تر از حد لازم است.')
    .max(TREE_AI_LIMITS.maxInputChars),
  language: z.enum(['auto', 'fa', 'en']).optional().default('auto'),
  instruction: z.string().trim().max(TREE_AI_LIMITS.maxInstructionChars).optional(),
  maxNodes: z.number().int().min(4).max(TREE_AI_LIMITS.maxNodes).optional(),
});

router.post(
  '/generate',
  aiPayloadLimit(512 * 1024),
  aiRateLimit('tree'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = generateSchema.parse(req.body);
    const ai = await resolveAIForUser(req.user!.id);
    if (!ai.config) {
      throw new ApiError(
        503,
        ai.reason || 'سرویس هوش مصنوعی برای ساخت خودکار نمودار در دسترس نیست. می‌توانید نمودار را دستی بسازید.',
      );
    }

    try {
      const result = await generateTreeFromSource(ai.config, ai.providerLabel, {
        text: data.text,
        language: data.language,
        instruction: data.instruction,
        maxNodes: data.maxNodes,
      });
      res.json({
        data: result.data,
        meta: {
          provider: result.provider,
          model: result.model,
          providerSource: ai.source,
          usingUserKey: ai.usingUserKey,
          chunked: result.chunked,
          chunkCount: result.chunkCount,
          warnings: result.warnings,
          sourceChars: result.sourceChars,
        },
      });
    } catch (error) {
      if (error instanceof TreeValidationError) {
        throw new ApiError(422, error.message);
      }
      const message = error instanceof Error ? error.message : 'خطای نامشخص در تولید نمودار';
      throw new ApiError(502, `تولید نمودار با هوش مصنوعی انجام نشد: ${message}`);
    }
  }),
);

export default router;
