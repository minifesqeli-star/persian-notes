import mongoose, { Schema, model, Document, Types } from 'mongoose';
import type { PlanInterval } from './Plan.js';

/* ══════════════════════════════════════════════════════════════════════
   PaymentOrder — سفارش خرید/تمدید اشتراک

   Why this model exists: the old `/subscription/purchase` route created an
   ACTIVE subscription straight away (`paymentRef: SIM-…`) and never stored the
   price it charged. There was no order, no payment state and no audit trail —
   so a paid plan could be obtained for free, and a renewal overwrote the
   previous `paidAmount` (revenue history lost).

   An order is the ONLY way to obtain a subscription:
     pending ──settle()──> paid ──activate()──> activated
        │                    │
        ├──> cancelled       └──> failed
        └──> expired (unpaid, older than TTL)

   Money lives on the order and is written by the SERVER only. The plan is
   snapshotted so a later price edit never rewrites an existing order.
   ══════════════════════════════════════════════════════════════════════ */

/* `processing` is the short-lived claim state between «paid» and «activated»:
   it is what makes concurrent activation attempts mutually exclusive. */
export type OrderStatus = 'pending' | 'paid' | 'processing' | 'activated' | 'failed' | 'cancelled' | 'expired';
export type OrderKind = 'purchase' | 'renewal';
/** `manual` = bank transfer confirmed by an admin, `sandbox` = test mode,
 *  `gateway` = an online gateway callback verified by its shared secret. */
export type PaymentProviderId = 'manual' | 'sandbox' | 'gateway';

export interface IOrderPlanSnapshot {
  planId: Types.ObjectId;
  slug: string;
  name: string;
  interval: PlanInterval;
  priceTomans: number;
  initialCoins: number;
  monthlyApiTokens: number;
}

export interface IPaymentOrder extends Document {
  /** human-facing, unique: PN-<base36 time>-<random> */
  orderNumber: string;
  userId: Types.ObjectId;
  kind: OrderKind;
  plan: IOrderPlanSnapshot;
  /** server-computed amounts — never accepted from the client */
  baseAmount: number;
  discountAmount: number;
  payableAmount: number;
  couponId: Types.ObjectId | null;
  couponCode: string | null;
  status: OrderStatus;
  provider: PaymentProviderId;
  /** id supplied by the payment provider (authority / reference id) */
  providerAuthority: string | null;
  /** provider's final transaction reference once verified */
  providerRefId: string | null;
  /** client-supplied key so a retried POST /orders returns the SAME order */
  idempotencyKey: string | null;
  subscriptionId: Types.ObjectId | null;
  paidAt: Date | null;
  activatedAt: Date | null;
  failureReason: string | null;
  /** free-form audit trail (state transitions, provider responses) */
  history: { at: Date; status: OrderStatus; note: string }[];
  createdAt: Date;
  updatedAt: Date;
}

const OrderPlanSchema = new Schema<IOrderPlanSnapshot>(
  {
    planId: { type: Schema.Types.ObjectId, ref: 'Plan', required: true },
    slug: { type: String, required: true },
    name: { type: String, required: true },
    interval: { type: String, enum: ['monthly', 'quarterly', 'yearly', 'lifetime'], required: true },
    priceTomans: { type: Number, required: true, min: 0 },
    initialCoins: { type: Number, default: 0, min: 0 },
    monthlyApiTokens: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const PaymentOrderSchema = new Schema<IPaymentOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: ['purchase', 'renewal'], default: 'purchase' },
    plan: { type: OrderPlanSchema, required: true },
    baseAmount: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    payableAmount: { type: Number, required: true, min: 0 },
    couponId: { type: Schema.Types.ObjectId, ref: 'Coupon', default: null },
    couponCode: { type: String, default: null },
    status: {
      type: String,
      enum: ['pending', 'paid', 'processing', 'activated', 'failed', 'cancelled', 'expired'],
      default: 'pending',
      index: true,
    },
    provider: { type: String, enum: ['manual', 'sandbox', 'gateway'], default: 'manual' },
    providerAuthority: { type: String, default: null },
    providerRefId: { type: String, default: null },
    idempotencyKey: { type: String, default: null },
    subscriptionId: { type: Schema.Types.ObjectId, ref: 'Subscription', default: null },
    paidAt: { type: Date, default: null },
    activatedAt: { type: Date, default: null },
    failureReason: { type: String, default: null },
    history: [
      {
        _id: false,
        at: { type: Date, default: () => new Date() },
        status: { type: String },
        note: { type: String, default: '' },
      },
    ],
  },
  { timestamps: true }
);

/* list «سفارش‌های من» and the admin order queue */
PaymentOrderSchema.index({ userId: 1, status: 1, createdAt: -1 });
PaymentOrderSchema.index({ status: 1, createdAt: -1 });

/* idempotency: two requests with the same key may not create two orders.
   Partial (only when a key is actually present) so old/null rows never clash. */
PaymentOrderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

/* a provider reference may only ever be settled once */
PaymentOrderSchema.index(
  { providerAuthority: 1 },
  { unique: true, partialFilterExpression: { providerAuthority: { $type: 'string' } } }
);

export const PaymentOrder = model<IPaymentOrder>('PaymentOrder', PaymentOrderSchema);

/** generate a collision-resistant, sortable order number */
export function newOrderNumber(): string {
  const time = Date.now().toString(36).toUpperCase();
  const rand = Math.floor(Math.random() * 36 ** 4)
    .toString(36)
    .toUpperCase()
    .padStart(4, '0');
  return `PN-${time}-${rand}`;
}

export type { mongoose };
