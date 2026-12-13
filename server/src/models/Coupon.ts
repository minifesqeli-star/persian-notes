import mongoose, { Schema, model, Document, Types } from 'mongoose';

/* ══════════════════════════════════════════════════════════════════════
   Coupon — کد تخفیف
   ══════════════════════════════════════════════════════════════════════ */

export type DiscountType = 'percent' | 'fixed';

export interface ICoupon extends Document {
  code: string;
  discountType: DiscountType;
  /** مقدار تخفیف (درصد یا تومان) */
  discountValue: number;
  /** حداکثر استفاده (۰ = نامحدود) */
  maxUses: number;
  /** سقف استفاده برای هر کاربر (۰ = نامحدود) */
  maxUsesPerUser: number;
  /** تعداد استفاده‌شده */
  usedCount: number;
  /** تاریخ انقضا */
  expiresAt: Date | null;
  /** فعال بودن */
  active: boolean;
  /** فقط برای پلن‌های خاص */
  applicablePlans: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const CouponSchema = new Schema<ICoupon>(
  {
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
  },
  { timestamps: true }
);

export const Coupon = model<ICoupon>('Coupon', CouponSchema);
