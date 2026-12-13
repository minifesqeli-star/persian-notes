import { Schema, model } from 'mongoose';
const SubjectSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    color: { type: String, default: '#2563eb' },
    parentId: { type: Schema.Types.ObjectId, ref: 'Subject', default: null },
    order: { type: Number, default: 0 },
}, { timestamps: true });
export const Subject = model('Subject', SubjectSchema);
