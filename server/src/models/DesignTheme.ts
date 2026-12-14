import { Schema, model } from 'mongoose';

const schema = new Schema({
  ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true, maxlength: 72 },
  description: { type: String, default: '', maxlength: 256 },
  version: { type: Number, default: 1 },
  history: { type: [Schema.Types.Mixed], default: [], select: false },
  schemaVersion: { type: Number, default: 1 },
  design: { type: Schema.Types.Mixed, required: true },
  constraints: Schema.Types.Mixed,
  basedOnPreset: String,
}, { timestamps: true, minimize: false });
schema.index({ ownerId: 1, updatedAt: -1 });
export const DesignTheme = model('DesignTheme', schema);
