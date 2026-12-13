import { Coupon } from '../../models/Coupon.js';
import { CouponRedemption } from '../../models/CouponRedemption.js';
import { PaymentOrder } from '../../models/PaymentOrder.js';
import { ApiError } from '../../middleware/error.js';
export function normalizeCouponCode(raw) {
    return String(raw ?? '')
        .trim()
        .toUpperCase();
}
/** Clamp a discount so a bad coupon can never produce a negative price. */
function applyDiscount(base, coupon) {
    if (coupon.discountType === 'percent') {
        const percent = Math.min(100, Math.max(0, coupon.discountValue));
        return Math.max(0, Math.round(base * (1 - percent / 100)));
    }
    return Math.max(0, Math.round(base - Math.max(0, coupon.discountValue)));
}
/**
 * Validate a coupon for THIS user and THIS plan, and compute the final price.
 * Throws ApiError(400) with a message safe to show in the checkout UI.
 *
 * `userId` is required: per-user limits and «already used» errors are part of
 * validation, not an afterthought (the old code checked them nowhere).
 */
export async function quoteWithCoupon(params) {
    const code = normalizeCouponCode(params.code);
    if (!code)
        return { baseAmount: params.plan.priceTomans, discountAmount: 0, payableAmount: params.plan.priceTomans, coupon: null };
    const coupon = await Coupon.findOne({ code, active: true });
    if (!coupon)
        throw new ApiError(400, 'کد تخفیف نامعتبر است.');
    if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
        throw new ApiError(400, 'کد تخفیف منقضی شده است.');
    }
    if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) {
        throw new ApiError(400, 'ظرفیت استفاده از این کد تخفیف پر شده.');
    }
    if (coupon.applicablePlans.length > 0 && !coupon.applicablePlans.some((p) => String(p) === String(params.plan._id))) {
        throw new ApiError(400, 'این کد تخفیف برای این پلن قابل استفاده نیست.');
    }
    /* per-user cap: a redemption row, plus any order still in flight that has
       reserved the same code, both count. Terminal orders (cancelled/failed/
       expired) do NOT count, so an abandoned checkout does not burn the code. */
    if (coupon.maxUsesPerUser > 0) {
        const [redeemed, inFlight] = await Promise.all([
            CouponRedemption.countDocuments({ couponId: coupon._id, userId: params.userId }),
            PaymentOrder.countDocuments({
                userId: params.userId,
                couponId: coupon._id,
                status: { $in: ['pending', 'paid'] },
            }),
        ]);
        if (redeemed + inFlight >= coupon.maxUsesPerUser) {
            throw new ApiError(400, 'شما قبلاً از این کد تخفیف استفاده کرده‌اید.');
        }
    }
    const payableAmount = applyDiscount(params.plan.priceTomans, coupon);
    return {
        baseAmount: params.plan.priceTomans,
        discountAmount: params.plan.priceTomans - payableAmount,
        payableAmount,
        coupon: {
            coupon,
            code: coupon.code,
            discountType: coupon.discountType,
            discountValue: coupon.discountValue,
            discountAmount: params.plan.priceTomans - payableAmount,
            payableAmount,
        },
    };
}
/** Price without any coupon (used when an order has no code). */
export function plainQuote(baseAmount) {
    return { baseAmount, discountAmount: 0, payableAmount: Math.max(0, baseAmount), coupon: null };
}
