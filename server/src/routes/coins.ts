import { Router } from 'express';
import mongoose from 'mongoose';
import { CoinWallet } from '../models/CoinWallet.js';
import { CoinTransaction } from '../models/CoinTransaction.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';
import { ensureWallet, spendCoins, earnCoins } from '../services/billing/wallet.js';

const router = Router();
router.use(requireAuth);

/* The money-moving helpers live in services/billing/wallet.ts (atomic, single
   implementation). They are re-exported here because existing callers import
   them from this route module. */
export { spendCoins, earnCoins };

/* ════════════════════════════════════════════════════════════════════════
   موجودی کوین
   ════════════════════════════════════════════════════════════════════════ */

router.get(
  '/balance',
  asyncHandler(async (req: AuthRequest, res) => {
    const wallet = await ensureWallet(req.user!.id);
    res.json({
      balance: wallet.balance,
      totalEarned: wallet.totalEarned,
      totalSpent: wallet.totalSpent,
    });
  })
);

/* ════════════════════════════════════════════════════════════════════════
   تاریخچه تراکنش‌ها (ledger — never edited, never recalculated)
   ════════════════════════════════════════════════════════════════════════ */

router.get(
  '/transactions',
  asyncHandler(async (req: AuthRequest, res) => {
    const userId = req.user!.id;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = { userId: new mongoose.Types.ObjectId(userId) };
    if (req.query.type) filter.type = req.query.type;

    const [total, transactions] = await Promise.all([
      CoinTransaction.countDocuments(filter),
      CoinTransaction.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ]);

    res.json({
      transactions: transactions.map((t) => ({
        id: t._id,
        type: t.type,
        amount: t.amount,
        balanceAfter: t.balanceAfter,
        description: t.description,
        createdAt: t.createdAt,
      })),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
    });
  })
);

/* ════════════════════════════════════════════════════════════════════════
   کیف پول — خرید کوین با تومان وجود ندارد، پس هیچ endpoint «شارژ» ساخته
   نمی‌شود. موجودی فقط از هدیه اشتراک و اقدام مدیر افزایش می‌یابد.
   ════════════════════════════════════════════════════════════════════════ */

export default router;

/* keep a typed helper for other modules that need the raw doc */
export async function getWalletSnapshot(userId: string) {
  const wallet = await CoinWallet.findOne({ userId }).lean();
  return wallet
    ? { balance: wallet.balance, totalEarned: wallet.totalEarned, totalSpent: wallet.totalSpent }
    : { balance: 0, totalEarned: 0, totalSpent: 0 };
}

