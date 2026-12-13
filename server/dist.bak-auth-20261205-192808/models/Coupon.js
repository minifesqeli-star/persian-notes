import { Schema, model } from 'mongoose';
const CouponSchema = new Schema({
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    discountType: { type: String, enum: ['percent', 'fixed'], default: 'percent' },
    discountValue: { type: Number, required: true, min: 0 },
    maxUses: { type: Number, default: 0 },
    /* per-user cap — enforced with the unique index on CouponRedemption.
       Default 1: a discount code is a one-time offer unless the admin says
       otherwise. 0 keeps the old «no per-user limit» behaviour. */
    maxUsesPerUser: { type: Number, default: 0, min: 0 },
    usedCount: { type: Number, default: 0 },
    expiresAt: { type: Date, default: null },
    active: { type: Boolean, default: true },
    applicablePlans: [{ type: Schema.Types.ObjectId, ref: 'Plan' }],
}, { timestamps: true });
export const Coupon = model('Coupon', CouponSchema);
