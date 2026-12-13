import mongoose, { Schema, model, Document, Types } from 'mongoose';

/* ══════════════════════════════════════════════════════════════════════
   Subscription Plan — پلن‌های اشتراک سایت
   هر پلن شامل: نام، قیمت، مدت، ویژگی‌ها، سقف کوین و توکن API
   ══════════════════════════════════════════════════════════════════════ */

export type PlanInterval = 'monthly' | 'quarterly' | 'yearly' | 'lifetime';
export type PlanTarget = 'individual' | 'classroom' | 'both';

export interface IPlan extends Document {
  name: string;
  slug: string;
  description: string;
  /** قیمت به تومان */
  priceTomans: number;
  /** مدت اشتراک */
  interval: PlanInterval;
  /** برای فرد یا کلاس */
  target: PlanTarget;
  /** حداکثر تعداد اعضا (فقط برای کلاس) */
  maxMembers: number;
  /** کوین اولیه‌ای که با خرید اشتراک داده می‌شه */
  initialCoins: number;
  /** سقف توکن API ماهانه */
  monthlyApiTokens: number;
  /** امکانات فعال‌شده */
  features: string[];
  /** فعال بودن پلن برای خرید */
  active: boolean;
  /** ترتیب نمایش */
  sortOrder: number;
  /** رنگ نمایشی */
  accentColor: string;
  /** آیکون */
  icon: string;
  createdAt: Date;
  updatedAt: Date;
}

const PlanSchema = new Schema<IPlan>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '' },
    priceTomans: { type: Number, required: true, min: 0 },
    interval: { type: String, enum: ['monthly', 'quarterly', 'yearly', 'lifetime'], default: 'monthly' },
    target: { type: String, enum: ['individual', 'classroom', 'both'], default: 'both' },
    maxMembers: { type: Number, default: 1, min: 1 },
    initialCoins: { type: Number, default: 0, min: 0 },
    monthlyApiTokens: { type: Number, default: 10000, min: 0 },
    features: [{ type: String }],
    active: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
    accentColor: { type: String, default: '#6366f1' },
    icon: { type: String, default: 'crown' },
  },
  { timestamps: true }
);

export const Plan = model<IPlan>('Plan', PlanSchema);
