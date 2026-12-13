import { Schema, model } from 'mongoose';
const CouponRedemptionSchema = new Schema({
    couponId: { type: Schema.Types.ObjectId, ref: 'Coupon', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'PaymentOrder', required: true },
    code: { type: String, required: true },
    discountAmount: { type: Number, default: 0, min: 0 },
}, { timestamps: true });
CouponRedemptionSchema.index({ couponId: 1, userId: 1 }, { unique: true });
export const CouponRedemption = model('CouponRedemption', CouponRedemptionSchema);
