import { Schema, model } from 'mongoose';
const ApiUsageSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    action: { type: String, required: true },
    aiModel: { type: String, default: '' },
    promptTokens: { type: Number, default: 0, min: 0 },
    completionTokens: { type: Number, default: 0, min: 0 },
    totalTokens: { type: Number, default: 0, min: 0 },
    coinCost: { type: Number, default: 0, min: 0 },
    ip: { type: String, default: null },
}, { timestamps: true });
ApiUsageSchema.index({ userId: 1, createdAt: -1 });
/* for monthly aggregation queries */
ApiUsageSchema.index({ userId: 1, createdAt: 1 });
export const ApiUsage = model('ApiUsage', ApiUsageSchema);
