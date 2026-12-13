import { Schema, model } from 'mongoose';
const PlanSchema = new Schema({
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
}, { timestamps: true });
export const Plan = model('Plan', PlanSchema);
