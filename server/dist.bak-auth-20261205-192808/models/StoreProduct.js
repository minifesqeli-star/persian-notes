import { Schema, model } from 'mongoose';
const PreviewSchema = new Schema({
    kind: {
        type: String,
        enum: ['plan', 'credit', 'bundle', 'template', 'block', 'icon'],
        default: 'template',
    },
    templateKey: { type: String, default: null },
    planSlug: { type: String, default: null },
    samples: [{ type: String }],
}, { _id: false });
const StoreProductSchema = new Schema({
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
}, { timestamps: true });
export const StoreProduct = model('StoreProduct', StoreProductSchema);
