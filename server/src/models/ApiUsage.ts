import mongoose, { Schema, model, Document, Types } from 'mongoose';

/* ══════════════════════════════════════════════════════════════════════
   ApiUsage — مصرف توکن API هر کاربر
   هر رکورد = یک درخواست AI
   ══════════════════════════════════════════════════════════════════════ */

export interface IApiUsage extends Document {
  userId: Types.ObjectId;
  /** عملیات انجام‌شده */
  action: string;
  /** مدل استفاده‌شده */
  aiModel: string;
  /** توکن ورودی (prompt) */
  promptTokens: number;
  /** توکن خروجی (completion) */
  completionTokens: number;
  /** مجموع توکن‌ها */
  totalTokens: number;
  /** کوین کسر‌شده */
  coinCost: number;
  /** IP درخواست */
  ip: string | null;
  createdAt: Date;
}

const ApiUsageSchema = new Schema<IApiUsage>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    action: { type: String, required: true },
    aiModel: { type: String, default: '' },
    promptTokens: { type: Number, default: 0, min: 0 },
    completionTokens: { type: Number, default: 0, min: 0 },
    totalTokens: { type: Number, default: 0, min: 0 },
    coinCost: { type: Number, default: 0, min: 0 },
    ip: { type: String, default: null },
  },
  { timestamps: true }
);

ApiUsageSchema.index({ userId: 1, createdAt: -1 });
/* for monthly aggregation queries */
ApiUsageSchema.index({ userId: 1, createdAt: 1 });

export const ApiUsage = model<IApiUsage>('ApiUsage', ApiUsageSchema);
