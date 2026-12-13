import mongoose, { Schema, model, Document, Types } from 'mongoose';

/* ══════════════════════════════════════════════════════════════════════
   CoinTransaction — تراکنش کوین
   ══════════════════════════════════════════════════════════════════════ */

export type CoinTxType = 'earn' | 'spend' | 'refund' | 'admin_grant' | 'subscription_bonus';

export interface ICoinTransaction extends Document {
  userId: Types.ObjectId;
  type: CoinTxType;
  amount: number;
  /** موجودی بعد از تراکنش */
  balanceAfter: number;
  /** توضیح */
  description: string;
  /** مرجع (مثلاً آیدی اشتراک، آیدی یادداشت AI، ...) */
  refModel: string | null;
  refId: Types.ObjectId | null;
  createdAt: Date;
}

const CoinTransactionSchema = new Schema<ICoinTransaction>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['earn', 'spend', 'refund', 'admin_grant', 'subscription_bonus'], required: true },
    amount: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    description: { type: String, default: '' },
    refModel: { type: String, default: null },
    refId: { type: Schema.Types.ObjectId, default: null },
  },
  { timestamps: true }
);

CoinTransactionSchema.index({ userId: 1, createdAt: -1 });

export const CoinTransaction = model<ICoinTransaction>('CoinTransaction', CoinTransactionSchema);
