import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { AI_ACTION_LABELS, type AIAction, type AIResult } from '../services/ai/types.js';
import { LocalProvider } from '../services/ai/localProvider.js';
import { resolveAIForUser } from '../services/ai/providerConfig.js';
import { AIGatewayError, aiGateway } from '../services/ai/gateway.js';
import { buildSystemPrompt, buildUserPrompt } from '../services/ai/prompts.js';
import { aiRateLimit } from '../middleware/aiRateLimit.js';
import { aiPayloadLimit } from '../middleware/aiPayloadLimit.js';
import { Note } from '../models/Note.js';
import { Subject } from '../models/Subject.js';
import { Settings } from '../models/Settings.js';
import { CoinWallet } from '../models/CoinWallet.js';
import { ApiUsage } from '../models/ApiUsage.js';
import { maybeCreateVersion } from './notes.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
import { trackApiUsage } from './apiUsage.js';
import { spendCoins } from './coins.js';
import { getEntitlements } from '../services/billing/entitlements.js';
import { startOfMonth } from '../services/billing/dates.js';

const router = Router();
router.use(requireAuth);

const ACTIONS = Object.keys(AI_ACTION_LABELS) as AIAction[];

router.get(
  '/status',
  asyncHandler(async (req: AuthRequest, res) => {
    const ai = await resolveAIForUser(req.user!.id);
    const cloud = Boolean(ai.config);
    res.json({
      provider: cloud ? 'openai-compatible' : 'local-rules',
      actions: ACTIONS.map((a) => ({
        id: a,
        label: AI_ACTION_LABELS[a],
        available: cloud || a !== 'continue',
      })),
    });
  })
);

const runSchema = z.object({
  action: z.enum(ACTIONS as [AIAction, ...AIAction[]]),
  text: z.string().min(1, 'متنی برای پردازش انتخاب نشده است').max(20000),
  scope: z.enum(['selection', 'paragraph', 'section', 'document']).default('selection'),
  instruction: z.string().max(500).optional(),
  noteId: z.string().optional(),
});

router.post(
  '/run',
  aiPayloadLimit(256 * 1024),
  aiRateLimit('edit'),
  asyncHandler(async (req: AuthRequest, res) => {
    const userId = req.user!.id;
    const data = runSchema.parse(req.body);
    const ai = await resolveAIForUser(userId);

    if (!ai.config && data.action === 'continue') {
      throw new ApiError(
        503,
        '«ادامه بده» نیاز به تولید محتوای تازه دارد و با موتور محلی انجام نمی‌شود؛ برای این عمل یک مدل زبانی لازم است.',
      );
    }

    // Token limit & coin verification for app-key actions
    const isCloudAction = Boolean(ai.config);
    const usesAppKey = Boolean(ai.config && !ai.usingUserKey);
    let userWallet = null;

    if (usesAppKey) {
      /* the SAME entitlement read the subscription page and the usage tab use
         — no second opinion, no per-route fallback constant */
      const [entitlements, monthlyTokensAgg, wallet] = await Promise.all([
        getEntitlements(userId),
        ApiUsage.aggregate([
          { $match: { userId: new mongoose.Types.ObjectId(userId), createdAt: { $gte: startOfMonth() } } },
          { $group: { _id: null, total: { $sum: '$totalTokens' } } },
        ]),
        CoinWallet.findOne({ userId }),
      ]);

      userWallet = wallet;
      const monthlyTokensUsed = monthlyTokensAgg[0]?.total ?? 0;
      const monthlyLimit = entitlements.monthlyApiTokens;

      // If user exceeded monthly plan limit and has no coins
      if (monthlyLimit > 0 && monthlyTokensUsed >= monthlyLimit) {
        if (!wallet || wallet.balance < 1) {
          throw new ApiError(
            403,
            `سقف مصرف توکن هوش مصنوعی این ماه شما (${monthlyLimit.toLocaleString('fa-IR')} توکن) به پایان رسیده است. برای ادامه، اشتراک خود را تمدید کنید یا بسته کوین بخرید.`
          );
        }
      }
    }

    // context awareness: resolve note + subject path if provided
    let noteContext: { title?: string; subject?: string; chapter?: string; sectionTitle?: string } = {};
    let noteDoc = null;
    if (data.noteId) {
      noteDoc = await Note.findOne({ _id: data.noteId, userId });
      if (noteDoc) {
        noteContext = {
          title: noteDoc.title,
          chapter: noteDoc.chapter || undefined,
          sectionTitle: data.scope === 'section' || data.scope === 'document' ? noteDoc.section || undefined : undefined,
        };
        if (noteDoc.subjectId) {
          const subject = await Subject.findById(noteDoc.subjectId);
          if (subject) noteContext.subject = subject.name;
        }
      }
    }

    // safety net: snapshot the note before AI transformation
    if (noteDoc) {
      const settings = await Settings.findOne({ userId });
      if (settings?.ai.autoVersionBeforeAI !== false) {
        await maybeCreateVersion(
          String(noteDoc._id),
          userId,
          noteDoc.title,
          noteDoc.content as object,
          noteDoc.html,
          noteDoc.wordCount,
          `پشتیبان خودکار قبل از «${AI_ACTION_LABELS[data.action]}»`,
          true
        );
      }
    }

    let result: AIResult;
    let promptTokens = Math.max(1, Math.ceil(data.text.length / 3));
    let completionTokens = 0;
    let usageModel = ai.model ?? 'openai-compatible';

    try {
      if (ai.config) {
        const response = await aiGateway.chatWithConfig(ai.config, {
          operation: `ai.run.${data.action}`,
          messages: [
            { role: 'system', content: buildSystemPrompt(data.action) },
            { role: 'user', content: buildUserPrompt({ ...data, note: noteContext }) },
          ],
          temperature: data.action === 'continue' ? 0.7 : 0.2,
          maxTokens: ai.config.maxTokens,
          reasoningEffort: ai.config.reasoningEffort ?? null,
        }, {
          providerLabel: ai.providerLabel,
          resolvedSource: ai.source,
          usingUserKey: ai.usingUserKey,
        });

        promptTokens = response.usage.inputTokens ?? promptTokens;
        completionTokens = response.usage.outputTokens ?? Math.max(1, Math.ceil(response.content.length / 3));
        usageModel = response.model;
        result = {
          action: data.action,
          output: response.content,
          provider: `openai-compatible:${response.model}`,
        };
      } else {
        const local = new LocalProvider();
        result = await local.run({ ...data, note: noteContext });
        completionTokens = Math.max(1, Math.ceil((result.output?.length ?? 0) / 3));
      }

      // Track API usage & coin consumption
      if (isCloudAction) {
        try {
          await trackApiUsage({
            userId,
            action: data.action,
            model: usageModel,
            promptTokens,
            completionTokens,
            coinCost: 0,
            ip: req.ip,
          });
        } catch (e) {
          console.error('[trackApiUsage] failed to track:', (e as Error)?.message);
        }
      }

      res.json(result);
    } catch (err) {
      if (err instanceof AIGatewayError) {
        const status =
          err.category === 'timeout' ? 504 :
          err.category === 'configuration_error' || err.category === 'authentication_error' ? 503 :
          502;
        throw new ApiError(status, err.message);
      }
      throw err;
    }
  })
);

export default router;
