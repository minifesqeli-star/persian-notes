import { Router } from 'express';
import mongoose from 'mongoose';
import { ApiUsage } from '../models/ApiUsage.js';
import { requireAuth } from '../middleware/auth.js';
import { getEntitlements } from '../services/billing/entitlements.js';
import { asyncHandler } from '../middleware/error.js';
const router = Router();
router.use(requireAuth);
/* ════════════════════════════════════════════════════════════════════════
   خلاصه مصرف توکن API ماه جاری
   ════════════════════════════════════════════════════════════════════════ */
router.get('/summary', asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const oid = new mongoose.Types.ObjectId(userId);
    // Current month
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const [monthAgg, todayAgg, totalAgg] = await Promise.all([
        ApiUsage.aggregate([
            { $match: { userId: oid, createdAt: { $gte: monthStart } } },
            {
                $group: {
                    _id: null,
                    totalTokens: { $sum: '$totalTokens' },
                    promptTokens: { $sum: '$promptTokens' },
                    completionTokens: { $sum: '$completionTokens' },
                    totalCoins: { $sum: '$coinCost' },
                    count: { $sum: 1 },
                },
            },
        ]),
        ApiUsage.aggregate([
            {
                $match: {
                    userId: oid,
                    createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
                },
            },
            {
                $group: {
                    _id: null,
                    totalTokens: { $sum: '$totalTokens' },
                    count: { $sum: 1 },
                },
            },
        ]),
        ApiUsage.aggregate([
            { $match: { userId: oid } },
            { $group: { _id: null, totalTokens: { $sum: '$totalTokens' }, count: { $sum: 1 } } },
        ]),
    ]);
    const month = monthAgg[0] ?? { totalTokens: 0, promptTokens: 0, completionTokens: 0, totalCoins: 0, count: 0 };
    const today = todayAgg[0] ?? { totalTokens: 0, count: 0 };
    const total = totalAgg[0] ?? { totalTokens: 0, count: 0 };
    /* monthly limit comes from the central entitlement service (subscription →
       its plan, otherwise the free plan row from the DB) */
    const entitlements = await getEntitlements(userId);
    const monthlyLimit = entitlements.monthlyApiTokens;
    const planName = entitlements.plan?.name ?? null;
    const planSlug = entitlements.plan?.slug ?? null;
    res.json({
        plan: { name: planName, slug: planSlug, isPaid: entitlements.isPaid },
        month: {
            totalTokens: month.totalTokens,
            promptTokens: month.promptTokens,
            completionTokens: month.completionTokens,
            coinCost: month.totalCoins,
            requests: month.count,
            limit: monthlyLimit,
            remaining: Math.max(0, monthlyLimit - month.totalTokens),
            usagePercent: monthlyLimit > 0 ? Math.min(100, Math.round((month.totalTokens / monthlyLimit) * 100)) : 0,
        },
        today: { totalTokens: today.totalTokens, requests: today.count },
        allTime: { totalTokens: total.totalTokens, requests: total.count },
    });
}));
/* ════════════════════════════════════════════════════════════════════════
   تاریخچه مصرف
   ════════════════════════════════════════════════════════════════════════ */
router.get('/history', asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
    const skip = (page - 1) * limit;
    const filter = { userId: new mongoose.Types.ObjectId(userId) };
    if (req.query.action)
        filter.action = req.query.action;
    const [total, records] = await Promise.all([
        ApiUsage.countDocuments(filter),
        ApiUsage.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ]);
    res.json({
        records: records.map((r) => ({
            id: r._id,
            action: r.action,
            model: r.aiModel,
            promptTokens: r.promptTokens,
            completionTokens: r.completionTokens,
            totalTokens: r.totalTokens,
            coinCost: r.coinCost,
            createdAt: r.createdAt,
        })),
        total,
        page,
        pages: Math.max(1, Math.ceil(total / limit)),
    });
}));
/* ════════════════════════════════════════════════════════════════════════
   نمودار مصرف روزانه (آخرین ۳۰ روز)
   ════════════════════════════════════════════════════════════════════════ */
router.get('/chart', asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const days = Math.min(90, Math.max(7, Number(req.query.days) || 30));
    const since = new Date();
    since.setDate(since.getDate() - days);
    since.setHours(0, 0, 0, 0);
    const dailyAgg = await ApiUsage.aggregate([
        { $match: { userId: new mongoose.Types.ObjectId(userId), createdAt: { $gte: since } } },
        {
            $group: {
                _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                totalTokens: { $sum: '$totalTokens' },
                requests: { $sum: 1 },
                coins: { $sum: '$coinCost' },
            },
        },
        { $sort: { _id: 1 } },
    ]);
    res.json({ chart: dailyAgg.map((d) => ({ date: d._id, totalTokens: d.totalTokens, requests: d.requests, coins: d.coins })) });
}));
/* ════════════════════════════════════════════════════════════════════════
   Helper: ثبت مصرف توکن API (فراخوانی از ai route)
   ════════════════════════════════════════════════════════════════════════ */
export async function trackApiUsage(params) {
    await ApiUsage.create({
        userId: new mongoose.Types.ObjectId(params.userId),
        action: params.action,
        aiModel: params.model,
        promptTokens: params.promptTokens,
        completionTokens: params.completionTokens,
        totalTokens: params.promptTokens + params.completionTokens,
        coinCost: params.coinCost ?? 0,
        ip: params.ip ?? null,
    });
}
export default router;
