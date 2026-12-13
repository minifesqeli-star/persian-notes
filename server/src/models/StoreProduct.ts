import mongoose, { Schema, model, Document, Types } from 'mongoose';

/* ══════════════════════════════════════════════════════════════════════
   Store Product — محصولات فروشگاه
   دسته‌ها: پلن AI · بستهٔ اعتبار · بستهٔ ویژه · قالب/حاشیه A4 ·
            کادر و جدول آموزشی · آیکون و شکل
   ══════════════════════════════════════════════════════════════════════ */

export type StoreCategory =
  | 'ai_plan'
  | 'ai_credit'
  | 'bundle'
  | 'template_border'
  | 'block_table'
  | 'icon_shape';

export type StoreBillingCycle = 'one_time' | 'monthly' | 'yearly';
export type StoreBadge = 'special' | 'bestseller' | 'discount' | 'free';
export type StorePreviewKind = 'plan' | 'credit' | 'bundle' | 'template' | 'block' | 'icon';

export interface IStorePreviewConfig {
  /** what the live preview canvas renders */
  kind: StorePreviewKind;
  /** built-in Template key this asset unlocks (editor integration) */
  templateKey?: string | null;
  /** subscription Plan slug for AI products (authoritative billing) */
  planSlug?: string | null;
  /** sample labels drawn inside the preview */
  samples?: string[];
}

export interface IStoreProduct extends Document {
  slug: string;
  titleFa: string;
  subtitleFa: string;
  descriptionFa: string;
  category: StoreCategory;
  subCategory: string;
  /** قیمت به تومان (۰ = رایگان) */
  priceToman: number;
  originalPriceToman: number;
  billingCycle: StoreBillingCycle;
  isFeatured: boolean;
  seasonalTag: string | null;
  badgeType: StoreBadge | null;
  includedItemsFa: string[];
  bundleProductIds: Types.ObjectId[];
  colorPalette: string[];
  itemCount: number;
  editorAssetKey: string | null;
  previewConfig: IStorePreviewConfig;
  active: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const PreviewSchema = new Schema<IStorePreviewConfig>(
  {
    kind: {
      type: String,
      enum: ['plan', 'credit', 'bundle', 'template', 'block', 'icon'],
      default: 'template',
    },
    templateKey: { type: String, default: null },
    planSlug: { type: String, default: null },
    samples: [{ type: String }],
  },
  { _id: false }
);

const StoreProductSchema = new Schema<IStoreProduct>(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    titleFa: { type: String, required: true, trim: true },
    subtitleFa: { type: String, default: '' },
    descriptionFa: { type: String, default: '' },
    category: {
      type: String,
      enum: ['ai_plan', 'ai_credit', 'bundle', 'template_border', 'block_table', 'icon_shape'],
      required: true,
      index: true,
    },
    subCategory: { type: String, default: '', index: true },
    priceToman: { type: Number, required: true, min: 0 },
    originalPriceToman: { type: Number, default: 0, min: 0 },
    billingCycle: {
      type: String,
      enum: ['one_time', 'monthly', 'yearly'],
      default: 'one_time',
    },
    isFeatured: { type: Boolean, default: false, index: true },
    seasonalTag: { type: String, default: null },
    badgeType: {
      type: String,
      enum: ['special', 'bestseller', 'discount', 'free', null],
      default: null,
    },
    includedItemsFa: [{ type: String }],
    bundleProductIds: [{ type: Schema.Types.ObjectId, ref: 'StoreProduct' }],
    colorPalette: [{ type: String }],
    itemCount: { type: Number, default: 0, min: 0 },
    editorAssetKey: { type: String, default: null },
    previewConfig: { type: PreviewSchema, default: () => ({ kind: 'template' }) },
    active: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const StoreProduct = model<IStoreProduct>('StoreProduct', StoreProductSchema);
