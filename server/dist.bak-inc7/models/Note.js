import { Schema, model } from 'mongoose';
const NoteSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', default: null, index: true },
    title: { type: String, required: true, trim: true, default: 'بدون عنوان' },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', default: null, index: true },
    chapter: { type: String, default: '', trim: true },
    section: { type: String, default: '', trim: true },
    content: { type: Schema.Types.Mixed, required: true },
    html: { type: String, default: '' },
    plainText: { type: String, default: '' },
    tags: [{ type: Schema.Types.ObjectId, ref: 'Tag' }],
    favorite: { type: Boolean, default: false, index: true },
    trashed: { type: Boolean, default: false, index: true },
    isTemplate: { type: Boolean, default: false, index: true },
    trashedAt: { type: Date, default: null },
    wordCount: { type: Number, default: 0 },
    revision: { type: Number, default: 0 },
    roomGeneration: { type: Number, default: 0 },
    metadata: { type: Schema.Types.Mixed, default: {} },
}, { timestamps: true });
NoteSchema.index({ title: 'text', plainText: 'text' });
export const Note = model('Note', NoteSchema);
