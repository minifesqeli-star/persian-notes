import { Schema, model } from 'mongoose';
const StoreEntitlementSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'StoreProduct', required: true },
    slug: { type: String, required: true },
    source: {
        type: String,
        enum: ['purchase', 'bundle', 'admin', 'free'],
        default: 'purchase',
    },
    orderId: { type: Schema.Types.ObjectId, ref: 'StoreOrder', default: null },
}, { timestamps: true });
/* the ONE invariant: a product is owned at most once per user */
StoreEntitlementSchema.index({ userId: 1, productId: 1 }, { unique: true });
export const StoreEntitlement = model('StoreEntitlement', StoreEntitlementSchema);
