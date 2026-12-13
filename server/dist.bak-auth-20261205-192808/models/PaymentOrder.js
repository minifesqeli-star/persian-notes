import { Schema, model } from 'mongoose';
const OrderPlanSchema = new Schema({
    planId: { type: Schema.Types.ObjectId, ref: 'Plan', required: true },
    slug: { type: String, required: true },
    name: { type: String, required: true },
    interval: { type: String, enum: ['monthly', 'quarterly', 'yearly', 'lifetime'], required: true },
    priceTomans: { type: Number, required: true, min: 0 },
    initialCoins: { type: Number, default: 0, min: 0 },
    monthlyApiTokens: { type: Number, default: 0, min: 0 },
}, { _id: false });
const PaymentOrderSchema = new Schema({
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
}, { timestamps: true });
/* list «سفارش‌های من» and the admin order queue */
PaymentOrderSchema.index({ userId: 1, status: 1, createdAt: -1 });
PaymentOrderSchema.index({ status: 1, createdAt: -1 });
/* idempotency: two requests with the same key may not create two orders.
   Partial (only when a key is actually present) so old/null rows never clash. */
PaymentOrderSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });
/* a provider reference may only ever be settled once */
PaymentOrderSchema.index({ providerAuthority: 1 }, { unique: true, partialFilterExpression: { providerAuthority: { $type: 'string' } } });
export const PaymentOrder = model('PaymentOrder', PaymentOrderSchema);
/** generate a collision-resistant, sortable order number */
export function newOrderNumber() {
    const time = Date.now().toString(36).toUpperCase();
    const rand = Math.floor(Math.random() * 36 ** 4)
        .toString(36)
        .toUpperCase()
        .padStart(4, '0');
    return `PN-${time}-${rand}`;
}
