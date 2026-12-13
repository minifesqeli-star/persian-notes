import mongoose, { Schema, model, Document, Types } from 'mongoose';

/* ══════════════════════════════════════════════════════════════════════
   Subscription — اشتراک فعال کاربر
   ══════════════════════════════════════════════════════════════════════ */

export type SubStatus = 'active' | 'expired' | 'cancelled' | 'pending';

export interface ISubscription extends Document {
  userId: Types.ObjectId;
  planId: Types.ObjectId;
  /** وضعیت اشتراک */
  status: SubStatus;
  /** تاریخ شروع */
  startDate: Date;
  /** تاریخ پایان */
  endDate: Date;
  /** آیا تمدید خودکار فعال است */
  autoRenew: boolean;
  /** شناسه پرداخت (از درگاه) */
  paymentRef: string | null;
  /** برای اشتراک کلاسی: آیدی گروه */
  groupId: Types.ObjectId | null;
  /** مبلغ پرداخت‌شده (آخرین سفارش دوره جاری) */
  paidAmount: number;
  /** کد تخفیف استفاده‌شده */
  couponCode: string | null;
  /** سفارشی که این دوره را فعال/تمدید کرد */
  lastOrderId: Types.ObjectId | null;
  /** چند بار تمدید شده */
  renewalCount: number;
  /** سفارش‌هایی که روی این اشتراک اعمال شده‌اند — «هر سفارش دقیقاً یک بار» */
  appliedOrders: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const SubscriptionSchema = new Schema<ISubscription>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    planId: { type: Schema.Types.ObjectId, ref: 'Plan', required: true },
    status: { type: String, enum: ['active', 'expired', 'cancelled', 'pending'], default: 'pending', index: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true, index: true },
    autoRenew: { type: Boolean, default: false },
    paymentRef: { type: String, default: null },
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', default: null },
    paidAmount: { type: Number, default: 0, min: 0 },
    couponCode: { type: String, default: null },
    lastOrderId: { type: Schema.Types.ObjectId, ref: 'PaymentOrder', default: null },
    renewalCount: { type: Number, default: 0, min: 0 },
    /* idempotency fence: an order id may appear at most once, so replaying an
       activation (duplicate callback, admin retry, crash recovery) can never
       extend the period twice. The guarded `$addToSet` is what enforces it. */
    appliedOrders: [{ type: Schema.Types.ObjectId, ref: 'PaymentOrder' }],
  },
  { timestamps: true }
);

/* compound index: quickly find active sub for a user */
SubscriptionSchema.index({ userId: 1, status: 1, endDate: -1 });
/* one subscription per originating order — turns «create the sub» into an
   idempotent upsert even if the order document update was lost mid-flight */
SubscriptionSchema.index(
  { lastOrderId: 1 },
  { unique: true, partialFilterExpression: { lastOrderId: { $type: 'objectId' } } }
);

export const Subscription = model<ISubscription>('Subscription', SubscriptionSchema);
