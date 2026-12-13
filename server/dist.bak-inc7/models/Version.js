import { Schema, model } from 'mongoose';
const VersionSchema = new Schema({
    noteId: { type: Schema.Types.ObjectId, ref: 'Note', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    content: { type: Schema.Types.Mixed, required: true },
    html: { type: String, default: '' },
    reason: { type: String, default: 'ذخیره خودکار نسخه' },
    wordCount: { type: Number, default: 0 },
}, { timestamps: { createdAt: true, updatedAt: false } });
// keep only the latest versions per note — trimmed by the versions service
VersionSchema.index({ noteId: 1, createdAt: -1 });
export const Version = model('Version', VersionSchema);
export const MAX_VERSIONS_PER_NOTE = 50;
