import mongoose from 'mongoose';
import { ApiError } from '../../middleware/error.js';
import { ApiUsage } from '../../models/ApiUsage.js';
import { CoinWallet } from '../../models/CoinWallet.js';
import { Subscription } from '../../models/Subscription.js';
import { spendCoins } from '../../routes/coins.js';
import { trackApiUsage } from '../../routes/apiUsage.js';

/* ════════════════════════════════════════════════════════════════════════
   Dynamic Cost Estimator (Tokens + USD) & Quota/Coin Integration
   Provider pricing calibration:
     - Whisper STT: $0.006 / minute (~450 token-eq / min, 1 coin / started min)
     - ChatGPT 6 Luna (gpt-6-luna): $0.0025 / 1K input tokens, $0.010 / 1K output tokens
   ════════════════════════════════════════════════════════════════════════ */

const NOTE_TYPE_MULTIPLIER: Record<string, number> = {
  summary: 0.85,
  exam: 1.05,
  flashcards: 1.15,
  tree: 1.25,
  full: 1.3,
};

const INTENSITY_MULTIPLIER: Record<string, number> = {
  light: 0.8,
  balanced: 1.0,
  deep: 1.2,
};

const TOKENS_PER_COIN = 1200;
const WHISPER_USD_PER_MIN = 0.006 * 1.2; // GapGPT + 20% margin ($0.0072/min)
const ELEVENLABS_USD_PER_MIN = (0.22 / 60) * 1.2; // ElevenLabs Scribe + 20% margin ($0.0044/min)
const LUNA_INPUT_USD_PER_1K = 0.0001 * 1.2; // GapGPT gpt-6-luna + 20% margin ($0.00012/1K)
const LUNA_OUTPUT_USD_PER_1K = 0.0005 * 1.2; // GapGPT gpt-6-luna + 20% margin ($0.00060/1K)

function roundUsd(v: number): number {
  return Math.round(v * 10000) / 10000;
}

export interface BillingSnapshot {
  planName: string;
  monthlyLimit: number;
  monthlyUsed: number;
  monthlyRemaining: number;
  coinBalance: number;
}

export async function getUserBillingSnapshot(userId: string): Promise<BillingSnapshot> {
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [sub, monthlyAgg, wallet] = await Promise.all([
    Subscription.findOne({ userId, status: 'active', endDate: { $gt: new Date() } }).populate('planId'),
    ApiUsage.aggregate([
      { $match: { userId: new mongoose.Types.ObjectId(userId), createdAt: { $gte: monthStart } } },
      { $group: { _id: null, total: { $sum: '$totalTokens' } } },
    ]),
    CoinWallet.findOne({ userId }),
  ]);

  const planObj = sub?.planId as { name?: string; monthlyApiTokens?: number } | undefined;
  const planName = planObj?.name || 'رایگان';
  const monthlyLimit = sub ? (planObj?.monthlyApiTokens ?? 10000) : 1000;
  const monthlyUsed = monthlyAgg[0]?.total ?? 0;
  const monthlyRemaining = Math.max(0, monthlyLimit - monthlyUsed);
  const coinBalance = wallet?.balance ?? 0;

  return {
    planName,
    monthlyLimit,
    monthlyUsed,
    monthlyRemaining,
    coinBalance,
  };
}

export function estimateSttUnits(durationSec: number, sttProvider: 'whisper' | 'elevenlabs' = 'whisper'): { tokens: number; coins: number; usd: number } {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return { tokens: 0, coins: 0, usd: 0 };
  const exactMin = durationSec / 60;
  const startedMin = Math.max(1, Math.ceil(exactMin));
  return {
    tokens: startedMin * 450,
    coins: startedMin,
    usd: roundUsd(Math.max(0.001, exactMin * (sttProvider === 'elevenlabs' ? ELEVENLABS_USD_PER_MIN : WHISPER_USD_PER_MIN))),
  };
}

export function estimateProofreadUnits(textChars: number): { tokens: number; coins: number; usd: number } {
  if (!Number.isFinite(textChars) || textChars <= 0) return { tokens: 0, coins: 0, usd: 0 };
  const promptTokens = Math.max(100, Math.ceil(textChars / 3) + 120);
  const completionTokens = Math.max(100, Math.ceil(textChars / 3));
  const tokens = promptTokens + completionTokens;
  const usd = roundUsd((promptTokens / 1000) * LUNA_INPUT_USD_PER_1K + (completionTokens / 1000) * LUNA_OUTPUT_USD_PER_1K);
  return {
    tokens,
    coins: Math.max(1, Math.ceil(tokens / TOKENS_PER_COIN)),
    usd,
  };
}

export function estimateGenerateUnits(
  textChars: number,
  noteType = 'full',
  intensity = 'balanced'
): { tokens: number; coins: number; usd: number } {
  if (!Number.isFinite(textChars) || textChars <= 0) return { tokens: 0, coins: 0, usd: 0 };
  const typeMul = NOTE_TYPE_MULTIPLIER[noteType] ?? 1.2;
  const intMul = INTENSITY_MULTIPLIER[intensity] ?? 1.0;
  const promptTokens = Math.max(220, Math.ceil(textChars / 3) + 360);
  const completionTokens = Math.max(260, Math.ceil((textChars / 2.7) * typeMul * intMul));
  const tokens = promptTokens + completionTokens;
  const usd = roundUsd((promptTokens / 1000) * LUNA_INPUT_USD_PER_1K + (completionTokens / 1000) * LUNA_OUTPUT_USD_PER_1K);
  return {
    tokens,
    coins: Math.max(1, Math.ceil(tokens / TOKENS_PER_COIN)),
    usd,
  };
}

export interface StepCostItem {
  step: 1 | 2 | 3 | 4 | 5;
  title: string;
  tokens: number;
  coins: number;
  usd: number;
  coveredByPlan: boolean;
  free: boolean;
  pendingInput: boolean;
}

export interface PipelineCostEstimate {
  billing: BillingSnapshot;
  steps: StepCostItem[];
  totalTokens: number;
  totalCoinsNeeded: number;
  totalUsd: number;
  quotaPercent: number;
  projectedQuotaPercent: number;
  canAfford: boolean;
}

export async function estimateVoicePipelineCost(
  userId: string,
  input: {
    durationSec?: number;
    textChars?: number;
    noteType?: string;
    intensity?: string;
    sttProvider?: 'whisper' | 'elevenlabs';
    usingUserKey?: boolean;
  }
): Promise<PipelineCostEstimate> {
  const billing = await getUserBillingSnapshot(userId);
  const limit = Math.max(1, billing.monthlyLimit);
  const quotaPercent = Math.min(100, Math.round((billing.monthlyUsed / limit) * 100));

  const hasInput = (input.durationSec ?? 0) > 0 || (input.textChars ?? 0) > 0;

  if (input.usingUserKey) {
    return {
      billing,
      steps: [
        { step: 1, title: 'برش صدا', tokens: 0, coins: 0, usd: 0, coveredByPlan: true, free: true, pendingInput: false },
        { step: 2, title: 'متن و ویراستاری', tokens: 0, coins: 0, usd: 0, coveredByPlan: true, free: false, pendingInput: !hasInput },
        { step: 3, title: 'ساخت جزوه', tokens: 0, coins: 0, usd: 0, coveredByPlan: true, free: false, pendingInput: !hasInput },
        { step: 4, title: 'تم و پالت', tokens: 0, coins: 0, usd: 0, coveredByPlan: true, free: true, pendingInput: false },
        { step: 5, title: 'ویراست دستی', tokens: 0, coins: 0, usd: 0, coveredByPlan: true, free: true, pendingInput: false },
      ],
      totalTokens: 0,
      totalCoinsNeeded: 0,
      totalUsd: 0,
      quotaPercent,
      projectedQuotaPercent: quotaPercent,
      canAfford: true,
    };
  }

  const stt = estimateSttUnits(input.durationSec ?? 0, input.sttProvider);
  const effectiveChars =
    (input.textChars ?? 0) > 0
      ? input.textChars!
      : Math.round(((input.durationSec ?? 0) / 60) * 650);
  const proof = estimateProofreadUnits(effectiveChars);
  const gen = estimateGenerateUnits(effectiveChars, input.noteType, input.intensity);

  let remainingPlan = billing.monthlyRemaining;
  const allocate = (tokens: number, coins: number) => {
    if (tokens === 0) return { coveredByPlan: true, coinsNeeded: 0 };
    if (remainingPlan >= tokens) {
      remainingPlan -= tokens;
      return { coveredByPlan: true, coinsNeeded: 0 };
    }
    remainingPlan = 0;
    return { coveredByPlan: false, coinsNeeded: coins };
  };

  const step2Tokens = stt.tokens + proof.tokens;
  const step2Coins = stt.coins + proof.coins;
  const step2Usd = roundUsd(stt.usd + proof.usd);
  const s2 = allocate(step2Tokens, step2Coins);
  const s3 = allocate(gen.tokens, gen.coins);

  const totalTokens = step2Tokens + gen.tokens;
  const totalCoinsNeeded = s2.coinsNeeded + s3.coinsNeeded;
  const totalUsd = roundUsd(step2Usd + gen.usd);
  const projectedQuotaPercent = Math.min(100, Math.round(((billing.monthlyUsed + totalTokens) / limit) * 100));

  return {
    billing,
    steps: [
      { step: 1, title: 'برش صدا', tokens: 0, coins: 0, usd: 0, coveredByPlan: true, free: true, pendingInput: false },
      {
        step: 2,
        title: 'متن و ویراستاری',
        tokens: step2Tokens,
        coins: s2.coinsNeeded,
        usd: step2Usd,
        coveredByPlan: s2.coveredByPlan,
        free: false,
        pendingInput: !hasInput,
      },
      {
        step: 3,
        title: 'ساخت جزوه',
        tokens: gen.tokens,
        coins: s3.coinsNeeded,
        usd: gen.usd,
        coveredByPlan: s3.coveredByPlan,
        free: false,
        pendingInput: !hasInput,
      },
      { step: 4, title: 'تم و پالت', tokens: 0, coins: 0, usd: 0, coveredByPlan: true, free: true, pendingInput: false },
      { step: 5, title: 'ویراست دستی', tokens: 0, coins: 0, usd: 0, coveredByPlan: true, free: true, pendingInput: false },
    ],
    totalTokens,
    totalCoinsNeeded,
    totalUsd,
    quotaPercent,
    projectedQuotaPercent,
    canAfford: totalCoinsNeeded === 0 || billing.coinBalance >= totalCoinsNeeded,
  };
}

export async function ensureCanAffordAction(
  userId: string,
  estimatedCoins: number
): Promise<{ useCoins: boolean; snapshot: BillingSnapshot }> {
  const snapshot = await getUserBillingSnapshot(userId);
  if (snapshot.monthlyRemaining > 0) {
    return { useCoins: false, snapshot };
  }
  const needed = Math.max(1, estimatedCoins);
  if (snapshot.coinBalance < needed) {
    throw new ApiError(
      403,
      `سهمیهٔ ماهانهٔ اشتراک شما (${snapshot.monthlyLimit.toLocaleString('fa-IR')} توکن) به پایان رسیده و برای این عملیات به ${needed.toLocaleString('fa-IR')} کوین نیاز است (موجودی: ${snapshot.coinBalance.toLocaleString('fa-IR')} کوین).`
    );
  }
  return { useCoins: true, snapshot };
}

export async function recordAndChargeAction(params: {
  userId: string;
  action: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  useCoins: boolean;
  coinCost: number;
  description: string;
  ip?: string;
}): Promise<{ coinCost: number }> {
  let charged = 0;
  if (params.useCoins && params.coinCost > 0) {
    const res = await spendCoins(
      params.userId,
      params.coinCost,
      params.description,
      'ApiUsage',
      undefined
    );
    if (res.success) charged = params.coinCost;
  }

  try {
    await trackApiUsage({
      userId: params.userId,
      action: params.action,
      model: params.model,
      promptTokens: params.promptTokens,
      completionTokens: params.completionTokens,
      coinCost: charged,
      ip: params.ip,
    });
  } catch (e) {
    console.error('[costEstimator] trackApiUsage failed:', (e as Error)?.message);
  }

  return { coinCost: charged };
}
