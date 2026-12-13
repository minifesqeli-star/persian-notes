import { Schema, model } from 'mongoose';
const CoinTransactionSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['earn', 'spend', 'refund', 'admin_grant', 'subscription_bonus'], required: true },
    amount: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    description: { type: String, default: '' },
    refModel: { type: String, default: null },
    refId: { type: Schema.Types.ObjectId, default: null },
}, { timestamps: true });
CoinTransactionSchema.index({ userId: 1, createdAt: -1 });
export const CoinTransaction = model('CoinTransaction', CoinTransactionSchema);
