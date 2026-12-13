import { Schema, model } from 'mongoose';
const PendingEmailSchema = new Schema({
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    codeHash: { type: String, default: null },
    expiresAt: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    attempts: { type: Number, default: 0 },
    verifiedAt: { type: Date, default: null },
}, { timestamps: true });
/* expired rows are garbage — let Mongo clean them up instead of a cron */
PendingEmailSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const PendingEmail = model('PendingEmail', PendingEmailSchema);
