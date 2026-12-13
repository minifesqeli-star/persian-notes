import { Schema, model, Document, Types } from 'mongoose';

/* ══════════════════════════════════════════════════════════════════════
   Store Order — سفارش فروشگاه (تاریخچهٔ خرید)
   مبالغ فقط سمت سرور محاسبه می‌شوند؛ کلاینت هیچ قیمتی نمی‌فرستد.
   ══════════════════════════════════════════════════════════════════════ */

export type StoreOrderStatus = 'pending' | 'paid' | 'cancelled';

export interface IStoreOrderItem {
  productId: Types.ObjectId;
  slug: string;
  titleFa: string;
  priceToman: number;
}

export interface IStoreOrder extends Document {
  userId: Types.ObjectId;
  orderNumber: string;
  items: IStoreOrderItem[];
  subtotal: number;
  discount: number;
  total: number;
  couponCode: string | null;
  status: StoreOrderStatus;
  paymentRef: string | null;
  /** کلید ایجاد سفارش — ارسال دوبارهٔ درخواست، سفارش دوم نمی‌سازد */
  idempotencyKey: string | null;
  /** چه کسی و چه زمانی درخواست را بررسی کرد (پنل مدیریت) */
  reviewedBy: Types.ObjectId | null;
  reviewedAt: Date | null;
  /** توضیح مدیر هنگام رد/تأیید — فقط برای همین سفارش */
  reviewNote: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemSchema = new Schema<IStoreOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'StoreProduct', required: true },
    slug: { type: String, required: true },
    titleFa: { type: String, required: true },
    priceToman: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const StoreOrderSchema = new Schema<IStoreOrder>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    orderNumber: { type: String, required: true, unique: true },
    items: { type: [OrderItemSchema], default: [] },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    couponCode: { type: String, default: null },
    status: {
      type: String,
      enum: ['pending', 'paid', 'cancelled'],
      default: 'pending',
      index: true,
    },
    paymentRef: { type: String, default: null },
    idempotencyKey: { type: String, default: null },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

StoreOrderSchema.index({ userId: 1, status: 1, createdAt: -1 });
/* a retried checkout (same key, same user) returns the FIRST order */
StoreOrderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

export const StoreOrder = model<IStoreOrder>('StoreOrder', StoreOrderSchema);
