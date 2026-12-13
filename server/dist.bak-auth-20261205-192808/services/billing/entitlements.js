import { Subscription } from '../../models/Subscription.js';
import { Plan } from '../../models/Plan.js';
import { daysLeft as computeDaysLeft } from './dates.js';
/* ════════════════════════════════════════════════════════════════════════
   ENTITLEMENTS — the single source of truth for «این کاربر چه چیزی دارد؟»

   Before: four independent, subtly different queries decided the same thing
   (`/subscription/my`, `/ai/*`, `/api-usage/summary`, and the admin stats),
   each with its own fallback (`?? 10000`, `else 1000`). Consequences seen in
   production: a page could show «اشتراک فعال» while the AI route refused the
   request, the free plan in the `plans` collection was never actually used,
   and a cancelled-but-not-expired subscription lost access immediately even
   though the API told the user «تا پایان دوره دسترسی دارید».

   Access rule (ONE rule, used everywhere):
     status ∈ {active, cancelled} AND endDate > now
   `cancelled` means «تمدید نشود», not «قطع شود» — the user paid through
   endDate, so the entitlement lasts until endDate. Expiry is a stored state
   (`expired`) written by `sweepExpired`, so every surface agrees.
   ════════════════════════════════════════════════════════════════════════ */
export const ACCESS_STATUSES = ['active', 'cancelled'];
/** Free-plan fallbacks — used only if the `free` plan row is missing from the
 *  DB (e.g. a fresh import). The DB row always wins when it exists. */
const FREE_FALLBACK = { monthlyApiTokens: 1000 };
let freePlanCache = { at: 0, plan: null };
const FREE_PLAN_TTL_MS = 60_000;
export async function getFreePlan() {
    if (Date.now() - freePlanCache.at < FREE_PLAN_TTL_MS)
        return freePlanCache.plan;
    const plan = await Plan.findOne({ slug: 'free', active: true });
    freePlanCache = { at: Date.now(), plan };
    return plan;
}
/** flip subscriptions whose paid period ended to `expired` (per user) */
export async function sweepExpired(userId) {
    const filter = {
        status: { $in: ACCESS_STATUSES },
        endDate: { $lte: new Date() },
    };
    if (userId)
        filter.userId = userId;
    await Subscription.updateMany(filter, { $set: { status: 'expired' } });
}
function toView(sub) {
    return {
        id: String(sub._id),
        plan: sub.planId,
        status: sub.status,
        startDate: sub.startDate,
        endDate: sub.endDate,
        autoRenew: Boolean(sub.autoRenew),
        paidAmount: sub.paidAmount,
        couponCode: sub.couponCode ?? null,
        renewalCount: sub.renewalCount ?? 0,
        daysLeft: computeDaysLeft(sub.endDate),
        cancelledButActive: sub.status === 'cancelled',
    };
}
/**
 * The subscription that grants access right now.
 * Deterministic: when (legacy) rows overlap, the one with the latest endDate
 * wins — never an arbitrary `findOne`, so every surface picks the same row.
 */
export async function getAccessSubscription(userId) {
    await sweepExpired(userId);
    const sub = await Subscription.findOne({
        userId,
        status: { $in: ACCESS_STATUSES },
        endDate: { $gt: new Date() },
    })
        .sort({ endDate: -1, _id: -1 })
        .populate('planId');
    if (!sub || !sub.planId)
        return null;
    /* `populate` narrows planId to the Plan document at runtime; mongoose's
       generic still types the field as an ObjectId, hence the double cast */
    return toView(sub);
}
/** Everything a feature needs in order to decide what this user may do. */
export async function getEntitlements(userId) {
    sweepExpired(userId).catch(() => {
        /* sweep is housekeeping — never fail an entitlement read on it */
    });
    const subscription = await getAccessSubscription(userId);
    if (subscription) {
        return {
            subscription,
            plan: subscription.plan,
            monthlyApiTokens: Math.max(0, subscription.plan.monthlyApiTokens ?? 0),
            isPaid: subscription.plan.priceTomans > 0,
            source: 'subscription',
        };
    }
    const free = await getFreePlan();
    return {
        subscription: null,
        plan: free,
        monthlyApiTokens: Math.max(0, free?.monthlyApiTokens ?? FREE_FALLBACK.monthlyApiTokens),
        isPaid: false,
        source: 'free',
    };
}
