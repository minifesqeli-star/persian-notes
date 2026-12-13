import { Schema, model, Document, Types } from 'mongoose';

/* ══════════════════════════════════════════════════════════════════════
   Store Entitlement — دارایی خریداری‌شدهٔ کاربر
   یک ردیف برای هر (کاربر، محصول) — کلید یکتای ترکیبی یعنی «خرید دوباره»
   هیچ‌وقت دو ردیف نمی‌سازد. بررسی مالکیت فقط با همین جدول انجام می‌شود.
   ══════════════════════════════════════════════════════════════════════ */

export type EntitlementSource = 'purchase' | 'bundle' | 'admin' | 'free';

export interface IStoreEntitlement extends Document {
  userId: Types.ObjectId;
  productId: Types.ObjectId;
  slug: string;
  source: EntitlementSource;
  orderId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const StoreEntitlementSchema = new Schema<IStoreEntitlement>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'StoreProduct', required: true },
    slug: { type: String, required: true },
    source: {
      type: String,
      enum: ['purchase', 'bundle', 'admin', 'free'],
      default: 'purchase',
    },
    orderId: { type: Schema.Types.ObjectId, ref: 'StoreOrder', default: null },
  },
  { timestamps: true }
);

/* the ONE invariant: a product is owned at most once per user */
StoreEntitlementSchema.index({ userId: 1, productId: 1 }, { unique: true });

export const StoreEntitlement = model<IStoreEntitlement>(
  'StoreEntitlement',
  StoreEntitlementSchema
);
