import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Plan } from '../models/Plan.js';
import { Subscription } from '../models/Subscription.js';
import { CoinWallet } from '../models/CoinWallet.js';
import { CoinTransaction } from '../models/CoinTransaction.js';
import { ApiUsage } from '../models/ApiUsage.js';
import { Coupon } from '../models/Coupon.js';
import { PaymentOrder } from '../models/PaymentOrder.js';
import { User } from '../models/User.js';
import { requireAuth, requireAdmin, type AuthRequest } from '../middleware/auth.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
import { earnCoins } from './coins.js';
import { addInterval } from '../services/billing/dates.js';
import { activateOrder, markPaid, toOrderView } from '../services/billing/orders.js';

const router = Router();
router.use(requireAuth, requireAdmin);

const oid = (s: string) => new mongoose.Types.ObjectId(s);

/* ════════════════════════════════════════════════════════════════════════
   مدیریت پلن‌ها
   ════════════════════════════════════════════════════════════════════════ */

const planSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(50),
  description: z.string().max(1000).optional(),
  priceTomans: z.number().min(0),
  interval: z.enum(['monthly', 'quarterly', 'yearly', 'lifetime']).optional(),
  target: z.enum(['individual', 'classroom', 'both']).optional(),
  maxMembers: z.number().min(1).optional(),
  initialCoins: z.number().min(0).optional(),
  monthlyApiTokens: z.number().min(0).optional(),
  features: z.array(z.string()).optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().optional(),
  accentColor: z.string().optional(),
  icon: z.string().optional(),
});

router.get(
  '/plans',
  asyncHandler(async (_req, res) => {
    const plans = await Plan.find().sort({ sortOrder: 1 }).lean();
    res.json({ plans });
  })
);

router.post(
  '/plans',
  asyncHandler(async (req, res) => {
    const data = planSchema.parse(req.body);
    const existing = await Plan.findOne({ slug: data.slug });
    if (existing) throw new ApiError(400, 'این slug قبلاً استفاده شده.');
    const plan = await Plan.create(data);
    res.status(201).json({ plan });
  })
);

router.put(
  '/plans/:id',
  asyncHandler(async (req, res) => {
    const data = planSchema.partial().parse(req.body);
    const plan = await Plan.findByIdAndUpdate(req.params.id, { $set: data }, { new: true });
    if (!plan) throw new ApiError(404, 'پلن پیدا نشد.');
    res.json({ plan });
  })
);

router.delete(
  '/plans/:id',
  asyncHandler(async (req, res) => {
    const activeSubs = await Subscription.countDocuments({ planId: oid(req.params.id), status: 'active' });
    if (activeSubs > 0) throw new ApiError(400, `${activeSubs} اشتراک فعال روی این پلن وجود دارد. ابتدا آنها را منتقل کنید.`);
    await Plan.deleteOne({ _id: oid(req.params.id) });
    res.json({ ok: true });
  })
);

/* ════════════════════════════════════════════════════════════════════════
   مدیریت اشتراک‌ها
   ════════════════════════════════════════════════════════════════════════ */

router.get(
  '/subscriptions',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;
    const filter: Record<string, unknown> = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.userId) filter.userId = oid(req.query.userId as string);

    const [total, subs] = await Promise.all([
      Subscription.countDocuments(filter),
      Subscription.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('planId', 'name slug').populate('userId', 'name email').lean(),
    ]);

    res.json({
      subscriptions: subs.map((s: any) => ({
        id: s._id,
        user: s.userId ? { id: s.userId._id, name: s.userId.name, email: s.userId.email } : null,
        plan: s.planId ? { id: s.planId._id, name: s.planId.name, slug: s.planId.slug } : null,
        status: s.status,
        startDate: s.startDate,
        endDate: s.endDate,
        paidAmount: s.paidAmount,
        createdAt: s.createdAt,
      })),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
    });
  })
);

/** اضافه/تمدید اشتراک توسط ادمین */
router.post(
  '/subscriptions/grant',
  asyncHandler(async (req, res) => {
    const { userId, planId, days } = z.object({
      userId: z.string(),
      planId: z.string(),
      days: z.number().min(1).max(3650).optional(),
    }).parse(req.body);

    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'کاربر پیدا نشد.');
    const plan = await Plan.findById(planId);
    if (!plan) throw new ApiError(404, 'پلن پیدا نشد.');

    const startDate = new Date();
    const endDate = days
      ? new Date(startDate.getTime() + days * 86_400_000)
      : addInterval(startDate, plan.interval);

    /* Supersede the previous subscription. Setting status alone is not enough
       any more: «cancelled» keeps access until endDate, so a longer old period
       would win over the newly granted plan. The admin action therefore ends
       the old period now (dates are not rewritten, paidAmount is untouched). */
    await Subscription.updateMany(
      { userId: oid(userId), status: { $in: ['active', 'cancelled'] }, endDate: { $gt: startDate } },
      { $set: { status: 'cancelled', endDate: startDate } }
    );

    const sub = await Subscription.create({
      userId: oid(userId),
      planId: oid(planId),
      status: 'active',
      startDate,
      endDate,
      paidAmount: 0,
      paymentRef: `ADMIN-${Date.now()}`,
    });

    // Award coins
    if (plan.initialCoins > 0) {
      await earnCoins(userId, plan.initialCoins, `کوین هدیه اشتراک توسط مدیر`, 'admin_grant', 'Subscription', String(sub._id));
    }

    res.json({ subscription: sub, message: `اشتراک «${plan.name}» برای ${user.name} فعال شد.` });
  })
);

/* ════════════════════════════════════════════════════════════════════════
   سفارش‌ها — the payment queue

   With no online gateway configured, this is how a payment becomes a
   subscription: the admin confirms the bank transfer. Confirmation runs the
   exact same idempotent activation the gateway callback uses, so confirming
   twice can never grant two periods or two coin bonuses.
   ════════════════════════════════════════════════════════════════════════ */

router.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;
    const filter: Record<string, unknown> = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.userId) filter.userId = oid(req.query.userId as string);

    const [total, orders] = await Promise.all([
      PaymentOrder.countDocuments(filter),
      PaymentOrder.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('userId', 'name email')
        .lean(),
    ]);

    res.json({
      orders: orders.map((o: any) => ({
        id: String(o._id),
        orderNumber: o.orderNumber,
        kind: o.kind,
        user: o.userId ? { id: String(o.userId._id), name: o.userId.name, email: o.userId.email } : null,
        plan: { slug: o.plan?.slug, name: o.plan?.name, interval: o.plan?.interval },
        baseAmount: o.baseAmount,
        discountAmount: o.discountAmount,
        payableAmount: o.payableAmount,
        couponCode: o.couponCode ?? null,
        status: o.status,
        provider: o.provider,
        createdAt: o.createdAt,
        paidAt: o.paidAt,
        activatedAt: o.activatedAt,
        failureReason: o.failureReason ?? null,
      })),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
    });
  })
);

const confirmOrderSchema = z.object({
  refId: z.string().max(120).optional(),
  note: z.string().max(300).optional(),
});

router.post(
  '/orders/:id/confirm',
  asyncHandler(async (req, res) => {
    const data = confirmOrderSchema.parse(req.body ?? {});
    const order = await PaymentOrder.findById(req.params.id);
    if (!order) throw new ApiError(404, 'سفارش پیدا نشد.');

    if (order.status === 'activated') {
      res.json({ order: toOrderView(order), alreadyProcessed: true, message: 'این سفارش قبلاً فعال شده است.' });
      return;
    }
    if (order.status !== 'pending' && order.status !== 'paid') {
      throw new ApiError(409, 'این سفارش در وضعیت قابل تأیید نیست.');
    }

    await markPaid(String(order._id), {
      provider: 'manual',
      providerRefId: data.refId || `ADMIN-${Date.now()}`,
      note: data.note || 'پرداخت به‌صورت دستی توسط مدیر تأیید شد.',
    });
    const activated = await activateOrder(String(order._id));

    res.json({
      order: activated ? toOrderView(activated) : null,
      message: 'پرداخت تأیید و اشتراک فعال شد.',
    });
  })
);

router.post(
  '/orders/:id/reject',
  asyncHandler(async (req, res) => {
    const { reason } = z.object({ reason: z.string().max(300).optional() }).parse(req.body ?? {});
    const order = await PaymentOrder.findByIdAndUpdate(
      req.params.id,
      {
        $set: { status: 'cancelled', failureReason: reason || 'توسط مدیر رد شد.' },
        $push: { history: { at: new Date(), status: 'cancelled', note: reason || 'توسط مدیر رد شد.' } },
      },
      { new: true }
    );
    if (!order) throw new ApiError(404, 'سفارش پیدا نشد.');
    res.json({ order: toOrderView(order), message: 'سفارش رد شد.' });
  })
);

/* ════════════════════════════════════════════════════════════════════════
   مدیریت کوین
   ════════════════════════════════════════════════════════════════════════ */

router.post(
  '/coins/grant',
  asyncHandler(async (req, res) => {
    const { userId, amount, description } = z.object({
      userId: z.string(),
      amount: z.number().min(1).max(1000000),
      description: z.string().max(200).optional(),
    }).parse(req.body);

    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'کاربر پیدا نشد.');

    const newBalance = await earnCoins(userId, amount, description || `هدیه کوین توسط مدیر`, 'admin_grant');
    res.json({ balance: newBalance, message: `${amount} کوین به ${user.name} اهدا شد.` });
  })
);

/** آمار کلی اشتراک و درآمد */
router.get(
  '/billing/stats',
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [activeSubs, totalRevenue, monthRevenue, totalUsers, activeUsers] = await Promise.all([
      Subscription.countDocuments({ status: 'active', endDate: { $gt: now } }),
      Subscription.aggregate([{ $group: { _id: null, total: { $sum: '$paidAmount' } } }]),
      Subscription.aggregate([{ $match: { createdAt: { $gte: monthStart } } }, { $group: { _id: null, total: { $sum: '$paidAmount' } } }]),
      User.countDocuments(),
      User.countDocuments({ lastLoginAt: { $gte: new Date(Date.now() - 30 * 86400000) } }),
    ]);

    const totalApiTokens = await ApiUsage.aggregate([{ $group: { _id: null, total: { $sum: '$totalTokens' } } }]);

    res.json({
      activeSubscriptions: activeSubs,
      totalRevenue: totalRevenue[0]?.total ?? 0,
      monthRevenue: monthRevenue[0]?.total ?? 0,
      totalUsers,
      activeUsers,
      totalApiTokensConsumed: totalApiTokens[0]?.total ?? 0,
    });
  })
);

/* ════════════════════════════════════════════════════════════════════════
   مدیریت کدهای تخفیف
   ════════════════════════════════════════════════════════════════════════ */

const couponSchema = z.object({
  code: z.string().min(3).max(30),
  discountType: z.enum(['percent', 'fixed']),
  /** percent is clamped to 0..100 by the pricing service */
  discountValue: z.number().min(0).max(10_000_000),
  maxUses: z.number().min(0).optional(),
  /** 0 = unlimited per user (default), 1 = one redemption per user */
  maxUsesPerUser: z.number().min(0).optional(),
  expiresAt: z.string().optional(),
  applicablePlans: z.array(z.string()).optional(),
  active: z.boolean().optional(),
});

router.get(
  '/coupons',
  asyncHandler(async (_req, res) => {
    const coupons = await Coupon.find().sort({ createdAt: -1 }).lean();
    res.json({ coupons });
  })
);

router.post(
  '/coupons',
  asyncHandler(async (req, res) => {
    const data = couponSchema.parse(req.body);
    const existing = await Coupon.findOne({ code: data.code.toUpperCase().trim() });
    if (existing) throw new ApiError(400, 'این کد تخفیف قبلاً وجود دارد.');
    const coupon = await Coupon.create({
      ...data,
      code: data.code.toUpperCase().trim(),
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      applicablePlans: data.applicablePlans?.map((id) => oid(id)) ?? [],
      maxUsesPerUser: data.maxUsesPerUser ?? 1,
    });
    res.status(201).json({ coupon });
  })
);

router.delete(
  '/coupons/:id',
  asyncHandler(async (req, res) => {
    await Coupon.deleteOne({ _id: oid(req.params.id) });
    res.json({ ok: true });
  })
);

/* ════════════════════════════════════════════════════════════════════════
   مصرف API کل کاربرها (ادمین)
   ════════════════════════════════════════════════════════════════════════ */

router.get(
  '/api-usage',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    // Top users by token usage this month
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const topUsers = await ApiUsage.aggregate([
      { $match: { createdAt: { $gte: monthStart } } },
      { $group: { _id: '$userId', totalTokens: { $sum: '$totalTokens' }, requests: { $sum: 1 }, coins: { $sum: '$coinCost' } } },
      { $sort: { totalTokens: -1 } },
      { $skip: skip },
      { $limit: limit },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
      { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
    ]);

    const totalUsersCount = await ApiUsage.aggregate([
      { $match: { createdAt: { $gte: monthStart } } },
      { $group: { _id: '$userId' } },
      { $count: 'total' },
    ]);

    res.json({
      users: topUsers.map((u: any) => ({
        userId: u._id,
        name: u.user?.name ?? '—',
        email: u.user?.email ?? '',
        totalTokens: u.totalTokens,
        requests: u.requests,
        coinCost: u.coins,
      })),
      total: totalUsersCount[0]?.total ?? 0,
      page,
      pages: Math.max(1, Math.ceil((totalUsersCount[0]?.total ?? 0) / limit)),
    });
  })
);

export default router;
