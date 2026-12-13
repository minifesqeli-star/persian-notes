import { Schema, model } from 'mongoose';
const CoinWalletSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    balance: { type: Number, default: 0, min: 0 },
    totalEarned: { type: Number, default: 0, min: 0 },
    totalSpent: { type: Number, default: 0, min: 0 },
}, { timestamps: true });
export const CoinWallet = model('CoinWallet', CoinWalletSchema);
