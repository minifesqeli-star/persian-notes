import { Schema, model, Document, Types } from 'mongoose';

/* ══════════════════════════════════════════════════════════════════════
   CouponRedemption — یک ردیف برای هر (کد تخفیف × کاربر)

   The old implementation only had `Coupon.usedCount`, incremented inside
   `/purchase` BEFORE anything was granted and with no per-user record at all.
   A single user could therefore reuse the same code on every purchase, and a
   failed purchase still burned a use of the code.

   Redemption rows are written ONLY when an order is actually activated, and
   the unique index below is what makes «حداکثر یک بار برای هر کاربر»
   enforceable under concurrency (a second activation hits E11000).
   ══════════════════════════════════════════════════════════════════════ */

export interface ICouponRedemption extends Document {
  couponId: Types.ObjectId;
  userId: Types.ObjectId;
  orderId: Types.ObjectId;
  code: string;
  discountAmount: number;
  createdAt: Date;
  updatedAt: Date;
}

const CouponRedemptionSchema = new Schema<ICouponRedemption>(
  {
    couponId: { type: Schema.Types.ObjectId, ref: 'Coupon', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'PaymentOrder', required: true },
    code: { type: String, required: true },
    discountAmount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

CouponRedemptionSchema.index({ couponId: 1, userId: 1 }, { unique: true });

export const CouponRedemption = model<ICouponRedemption>('CouponRedemption', CouponRedemptionSchema);
