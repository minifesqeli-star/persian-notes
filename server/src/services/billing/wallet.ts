import mongoose from 'mongoose';
import { CoinWallet } from '../../models/CoinWallet.js';
import { CoinTransaction, type CoinTxType } from '../../models/CoinTransaction.js';

/* ════════════════════════════════════════════════════════════════════════
   WALLET — atomic, append-only coin ledger

   The old helpers did `findOne` → `wallet.balance -= amount` → `save()`. That
   is a read-modify-write race: two concurrent spends both read balance 100,
   both pass the `balance >= 60` test, and the ledger ends up disagreeing with
   the balance (or the second save overwrites the first). Every mutation here
   is a single conditional UPDATE, and the balance guard lives in the query.

   `earnCoins` is idempotent when a `refId` is supplied: replaying the same
   bonus (duplicate callback / retried activation) inserts nothing.
   ════════════════════════════════════════════════════════════════════════ */

export async function ensureWallet(userId: string) {
  const existing = await CoinWallet.findOne({ userId });
  if (existing) return existing;
  try {
    return await CoinWallet.create({ userId, balance: 0, totalEarned: 0, totalSpent: 0 });
  } catch (err) {
    /* unique index on userId — a parallel call created it first */
    if ((err as { code?: number })?.code === 11000) return (await CoinWallet.findOne({ userId }))!;
    throw err;
  }
}

export interface SpendResult {
  success: boolean;
  balance: number;
  error?: string;
}

/**
 * Deduct coins. The `balance: { $gte: amount }` condition is evaluated by
 * MongoDB in the same operation that writes, so a balance can never go
 * negative and two concurrent spends can never both succeed on the same coins.
 */
export async function spendCoins(
  userId: string,
  amount: number,
  description: string,
  refModel?: string,
  refId?: string
): Promise<SpendResult> {
  const cost = Math.max(0, Math.round(amount));
  if (cost === 0) return { success: true, balance: (await ensureWallet(userId)).balance };

  await ensureWallet(userId);

  const updated = await CoinWallet.findOneAndUpdate(
    { userId, balance: { $gte: cost } },
    { $inc: { balance: -cost, totalSpent: cost } },
    { new: true }
  );

  if (!updated) {
    const wallet = await CoinWallet.findOne({ userId }).lean();
    return { success: false, balance: wallet?.balance ?? 0, error: 'موجودی کوین کافی نیست.' };
  }

  await CoinTransaction.create({
    userId: new mongoose.Types.ObjectId(userId),
    type: 'spend' as CoinTxType,
    amount: -cost,
    balanceAfter: updated.balance,
    description,
    refModel: refModel ?? null,
    refId: refId ? new mongoose.Types.ObjectId(refId) : null,
  });

  return { success: true, balance: updated.balance };
}

/** Add coins. With `refId`, the same (refModel, refId, type) is applied once. */
export async function earnCoins(
  userId: string,
  amount: number,
  description: string,
  type: CoinTxType = 'earn',
  refModel?: string,
  refId?: string
): Promise<number> {
  const credit = Math.max(0, Math.round(amount));
  await ensureWallet(userId);
  if (credit === 0) return (await CoinWallet.findOne({ userId }).lean())?.balance ?? 0;

  const refObjectId = refId && mongoose.isValidObjectId(refId) ? new mongoose.Types.ObjectId(refId) : null;

  if (refObjectId && refModel) {
    const already = await CoinTransaction.exists({ userId, refModel, refId: refObjectId, type });
    if (already) return (await CoinWallet.findOne({ userId }).lean())?.balance ?? 0;
  }

  const updated = await CoinWallet.findOneAndUpdate(
    { userId },
    { $inc: { balance: credit, totalEarned: credit } },
    { new: true }
  );

  await CoinTransaction.create({
    userId: new mongoose.Types.ObjectId(userId),
    type,
    amount: credit,
    balanceAfter: updated?.balance ?? 0,
    description,
    refModel: refModel ?? null,
    refId: refObjectId,
  });

  return updated?.balance ?? 0;
}

/** Refund a previously spent amount (admin/refund flows). */
export async function refundCoins(
  userId: string,
  amount: number,
  description: string,
  refModel?: string,
  refId?: string
): Promise<number> {
  return earnCoins(userId, amount, description, 'refund', refModel, refId);
}
