import { Schema, model } from 'mongoose';
const TargetSchema = new Schema({
    pageId: { type: String, required: true, maxlength: 64 },
    blockPath: { type: [Number], required: true },
    from: { type: Number, required: true, min: 0 },
    to: { type: Number, required: true, min: 0 },
    expected: { type: String, default: '', maxlength: 8000 },
    fingerprint: { type: String, required: true, maxlength: 64 },
}, { _id: false });
const ProposalSchema = new Schema({
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    noteId: { type: Schema.Types.ObjectId, ref: 'Note', required: true, index: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    target: { type: TargetSchema, required: true },
    op: { type: Schema.Types.Mixed, required: true },
    rationale: { type: String, default: '', maxlength: 2000 },
    baseRevision: { type: Number, default: 0 },
    status: {
        type: String,
        enum: ['pending', 'applying', 'applied', 'rejected', 'withdrawn', 'stale'],
        default: 'pending',
        required: true,
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewNote: { type: String, default: '', maxlength: 1000 },
    reviewedAt: { type: Date, default: null },
    appliedRevision: { type: Number, default: null },
    lockedAt: { type: Date, default: null },
}, { timestamps: true });
ProposalSchema.index({ groupId: 1, noteId: 1, status: 1, createdAt: -1 });
ProposalSchema.index({ groupId: 1, authorId: 1, createdAt: -1 });
export const Proposal = model('Proposal', ProposalSchema);
