import mongoose, { Schema, model, Document, Types } from 'mongoose';

/* ══════════════════════════════════════════════════════════════════════
   CoinWallet — کیف پول کوین کاربر
   ══════════════════════════════════════════════════════════════════════ */

export interface ICoinWallet extends Document {
  userId: Types.ObjectId;
  /** موجودی فعلی کوین */
  balance: number;
  /** کل کوین دریافت‌شده */
  totalEarned: number;
  /** کل کوین مصرف‌شده */
  totalSpent: number;
  createdAt: Date;
  updatedAt: Date;
}

const CoinWalletSchema = new Schema<ICoinWallet>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    balance: { type: Number, default: 0, min: 0 },
    totalEarned: { type: Number, default: 0, min: 0 },
    totalSpent: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

export const CoinWallet = model<ICoinWallet>('CoinWallet', CoinWalletSchema);
