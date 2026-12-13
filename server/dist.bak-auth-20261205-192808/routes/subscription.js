import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Plan } from '../models/Plan.js';
import { Subscription } from '../models/Subscription.js';
import { CoinWallet } from '../models/CoinWallet.js';
import { ApiUsage } from '../models/ApiUsage.js';
import { Coupon } from '../models/Coupon.js';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
import { startOfMonth } from '../services/billing/dates.js';
import { getEntitlements, getFreePlan } from '../services/billing/entitlements.js';
import { normalizeCouponCode, quoteWithCoupon } from '../services/billing/pricing.js';
import { cancelOrder, createOrder, findOpenOrders, getOrderForUser, paymentInstructions, toOrderView, } from '../services/billing/orders.js';
const router = Router();
router.use(requireAuth);
/** A paid order needs an address the receipt can actually reach — that is the
 *  point of verifying the email. Only enforced when verification is enabled
 *  AND a provider exists (see env.mail): the check must never lock people out
 *  of checkout because no mail key was configured. */
async function assertEmailVerified(userId) {
    if (!env.mail.verificationEnabled)
        return;
    const user = await User.findById(userId).select('emailVerified');
    if (user && user.emailVerified === false) {
        throw new ApiError(403, 'برای ثبت سفارش، ابتدا ایمیل حسابتان را تأیید کنید.');
    }
}
/* ════════════════════════════════════════════════════════════════════════
   پلن‌ها
   ════════════════════════════════════════════════════════════════════════ */
router.get('/plans', asyncHandler(async (_req, res) => {
    const plans = await Plan.find({ active: true }).sort({ sortOrder: 1, priceTomans: 1 }).lean();
    const freePlan = await getFreePlan();
    res.json({
        plans,
        freePlan: freePlan
            ? { slug: freePlan.slug, name: freePlan.name, monthlyApiTokens: freePlan.monthlyApiTokens, features: freePlan.features }
            : null,
        payment: paymentInstructions(),
    });
}));
router.get('/plans/:slug', asyncHandler(async (req, res) => {
    const plan = await Plan.findOne({ slug: req.params.slug, active: true }).lean();
    if (!plan)
        throw new ApiError(404, 'پلن پیدا نشد.');
    res.json({ plan });
}));
/* ════════════════════════════════════════════════════════════════════════
   وضعیت اشتراک کاربر — the ONE status endpoint the UI renders
   ════════════════════════════════════════════════════════════════════════ */
router.get('/my', asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const entitlements = await getEntitlements(userId);
    const [wallet, usageAgg, pendingOrders, freePlan] = await Promise.all([
        CoinWallet.findOne({ userId }).lean(),
        ApiUsage.aggregate([
            {
                $match: {
                    userId: new mongoose.Types.ObjectId(userId),
                    createdAt: { $gte: startOfMonth() },
                },
            },
            { $group: { _id: null, totalTokens: { $sum: '$totalTokens' }, count: { $sum: 1 }, coins: { $sum: '$coinCost' } } },
        ]),
        findOpenOrders(userId),
        getFreePlan(),
    ]);
    const usage = usageAgg[0] ?? { totalTokens: 0, count: 0, coins: 0 };
    const limit = entitlements.monthlyApiTokens;
    const sub = entitlements.subscription;
    res.json({
        subscription: sub
            ? {
                id: sub.id,
                plan: sub.plan,
                status: sub.status,
                startDate: sub.startDate,
                endDate: sub.endDate,
                autoRenew: sub.autoRenew,
                daysLeft: sub.daysLeft,
                paidAmount: sub.paidAmount,
                couponCode: sub.couponCode,
                renewalCount: sub.renewalCount,
                cancelledButActive: sub.cancelledButActive,
            }
            : null,
        /* the plan whose limits currently apply — free when there is no sub */
        currentPlan: entitlements.plan
            ? {
                slug: entitlements.plan.slug,
                name: entitlements.plan.name,
                monthlyApiTokens: entitlements.plan.monthlyApiTokens,
                priceTomans: entitlements.plan.priceTomans,
                interval: entitlements.plan.interval,
                features: entitlements.plan.features,
            }
            : freePlan
                ? { slug: freePlan.slug, name: freePlan.name, monthlyApiTokens: freePlan.monthlyApiTokens, priceTomans: 0, interval: 'monthly', features: freePlan.features }
                : null,
        isPaid: entitlements.isPaid,
        wallet: wallet
            ? { balance: wallet.balance, totalEarned: wallet.totalEarned, totalSpent: wallet.totalSpent }
            : { balance: 0, totalEarned: 0, totalSpent: 0 },
        apiUsage: {
            monthlyTokensUsed: usage.totalTokens,
            monthlyRequestCount: usage.count,
            monthlyCoins: usage.coins,
            monthlyLimit: limit,
            usagePercent: limit > 0 ? Math.min(100, Math.round((usage.totalTokens / limit) * 100)) : 0,
        },
        pendingOrders,
        payment: paymentInstructions(),
    });
}));
/* ════════════════════════════════════════════════════════════════════════
   استعلام قیمت (checkout) — server-authoritative, never a client calculation
   ════════════════════════════════════════════════════════════════════════ */
const quoteSchema = z.object({
    planSlug: z.string().min(1),
    couponCode: z.string().max(40).optional(),
});
router.post('/quote', asyncHandler(async (req, res) => {
    const data = quoteSchema.parse(req.body);
    const plan = await Plan.findOne({ slug: data.planSlug, active: true });
    if (!plan)
        throw new ApiError(404, 'پلن پیدا نشد.');
    if (!data.couponCode?.trim()) {
        res.json({
            plan: { slug: plan.slug, name: plan.name, interval: plan.interval, priceTomans: plan.priceTomans },
            baseAmount: plan.priceTomans,
            discountAmount: 0,
            payableAmount: plan.priceTomans,
            coupon: null,
        });
        return;
    }
    const quote = await quoteWithCoupon({ plan, code: data.couponCode, userId: req.user.id });
    res.json({
        plan: { slug: plan.slug, name: plan.name, interval: plan.interval, priceTomans: plan.priceTomans },
        baseAmount: quote.baseAmount,
        discountAmount: quote.discountAmount,
        payableAmount: quote.payableAmount,
        coupon: quote.coupon
            ? {
                code: quote.coupon.code,
                discountType: quote.coupon.discountType,
                discountValue: quote.coupon.discountValue,
            }
            : null,
    });
}));
/* ════════════════════════════════════════════════════════════════════════
   سفارش‌ها — the only way to buy or renew
   ════════════════════════════════════════════════════════════════════════ */
const orderSchema = z.object({
    planSlug: z.string().min(1),
    couponCode: z.string().max(40).optional(),
    /** client-generated key: retrying the request returns the SAME order */
    idempotencyKey: z.string().min(8).max(80).optional(),
});
function orderResponse(order) {
    return {
        order: toOrderView(order.order),
        payment: order.payment,
        activated: order.activatedNow,
        message: order.activatedNow
            ? 'اشتراک با موفقیت فعال شد!'
            : 'سفارش شما ثبت شد و در انتظار تأیید پرداخت است.',
    };
}
router.post('/orders', asyncHandler(async (req, res) => {
    const data = orderSchema.parse(req.body);
    await assertEmailVerified(req.user.id);
    const result = await createOrder({
        userId: req.user.id,
        planSlug: data.planSlug,
        couponCode: data.couponCode,
        idempotencyKey: data.idempotencyKey,
    });
    res.status(result.activatedNow ? 200 : 201).json(orderResponse(result));
}));
router.get('/orders/:id', asyncHandler(async (req, res) => {
    const order = await getOrderForUser(req.params.id, req.user.id);
    res.json({ order, payment: paymentInstructions() });
}));
router.post('/orders/:id/cancel', asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
        throw new ApiError(400, 'شناسه سفارش نامعتبر است.');
    const order = await cancelOrder(req.params.id, req.user.id);
    res.json({ order: toOrderView(order), message: 'سفارش لغو شد.' });
}));
/* ════════════════════════════════════════════════════════════════════════
   سازگاری با نسخه قبلی کلاینت (purchase / renew)
   هر دو اکنون از همان ماشین حالت سفارش عبور می‌کنند.
   ════════════════════════════════════════════════════════════════════════ */
router.post('/purchase', asyncHandler(async (req, res) => {
    const data = orderSchema.parse(req.body);
    await assertEmailVerified(req.user.id);
    const result = await createOrder({
        userId: req.user.id,
        planSlug: data.planSlug,
        couponCode: data.couponCode,
        idempotencyKey: data.idempotencyKey,
    });
    res.json({ ...orderResponse(result), subscription: result.activatedNow ? toOrderView(result.order) : null });
}));
router.post('/renew', asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const entitlements = await getEntitlements(userId);
    if (!entitlements.subscription)
        throw new ApiError(404, 'اشتراکی برای تمدید پیدا نشد.');
    await assertEmailVerified(req.user.id);
    const result = await createOrder({
        userId,
        planSlug: entitlements.subscription.plan.slug,
        idempotencyKey: req.body?.idempotencyKey,
    });
    res.json(orderResponse(result));
}));
/* ════════════════════════════════════════════════════════════════════════
   لغو اشتراک — «لغو تمدید»، نه «قطع دسترسی»
   کاربر تا پایان دوره‌ای که پرداخت کرده دسترسی دارد؛ وضعیت هم همین را
   نشان می‌دهد (cancelled ولی معتبر) تا UI با واقعیت یکی باشد.
   ════════════════════════════════════════════════════════════════════════ */
router.post('/cancel', asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const sub = await Subscription.findOne({
        userId,
        status: 'active',
        endDate: { $gt: new Date() },
    }).sort({ endDate: -1 });
    if (!sub)
        throw new ApiError(404, 'اشتراک فعالی برای لغو پیدا نشد.');
    sub.status = 'cancelled';
    sub.autoRenew = false;
    await sub.save();
    res.json({
        message: 'تمدید اشتراک لغو شد. تا پایان دوره فعلی دسترسی شما باقی می‌ماند.',
        endDate: sub.endDate,
        daysLeft: Math.max(0, Math.ceil((sub.endDate.getTime() - Date.now()) / 86_400_000)),
    });
}));
/* ════════════════════════════════════════════════════════════════════════
   اعتبارسنجی کد تخفیف — exactly the same rules as the order
   ════════════════════════════════════════════════════════════════════════ */
router.post('/validate-coupon', asyncHandler(async (req, res) => {
    const schema = z.object({ code: z.string().min(1).max(40), planSlug: z.string().optional() });
    const { code, planSlug } = schema.parse(req.body ?? {});
    if (planSlug) {
        const plan = await Plan.findOne({ slug: planSlug, active: true });
        if (!plan)
            throw new ApiError(404, 'پلن پیدا نشد.');
        const quote = await quoteWithCoupon({ plan, code, userId: req.user.id });
        res.json({
            valid: true,
            discountType: quote.coupon?.discountType ?? 'percent',
            discountValue: quote.coupon?.discountValue ?? 0,
            baseAmount: quote.baseAmount,
            discountAmount: quote.discountAmount,
            discountedPrice: quote.payableAmount,
            code: quote.coupon?.code ?? normalizeCouponCode(code),
        });
        return;
    }
    /* no plan selected yet: validate the code itself (no price math) */
    const normalized = normalizeCouponCode(code);
    const coupon = await Coupon.findOne({ code: normalized, active: true });
    if (!coupon)
        throw new ApiError(400, 'کد تخفیف نامعتبر است.');
    if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now())
        throw new ApiError(400, 'کد تخفیف منقضی شده است.');
    if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses)
        throw new ApiError(400, 'ظرفیت استفاده از این کد تخفیف پر شده.');
    res.json({
        valid: true,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        discountedPrice: null,
        code: coupon.code,
    });
}));
export default router;
