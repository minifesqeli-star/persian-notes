import { Schema, model } from 'mongoose';
const HistorySchema = new Schema({
    action: {
        type: String,
        enum: ['created', 'updated', 'approved', 'rejected', 'withdrawn', 'stale'],
        required: true,
    },
    by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    at: { type: Date, default: Date.now },
    note: { type: String, default: '', maxlength: 500 },
}, { _id: false });
const ProposalSchema = new Schema({
    noteId: { type: Schema.Types.ObjectId, ref: 'Note', required: true, index: true },
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', default: null, index: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: ['content', 'format', 'design'], required: true },
    title: { type: String, default: '', maxlength: 300 },
    description: { type: String, default: '', maxlength: 4000 },
    operation: { type: Schema.Types.Mixed, required: true },
    baseRevision: { type: Number, default: 0, min: 0 },
    baseDocHash: { type: String, default: '', maxlength: 64 },
    targetText: { type: String, default: '', maxlength: 4000 },
    status: {
        type: String,
        enum: ['pending', 'approved', 'rejected', 'withdrawn', 'stale'],
        default: 'pending',
        index: true,
    },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
    decisionReason: { type: String, default: '', maxlength: 2000 },
    appliedRevision: { type: Number, default: null },
    history: { type: [HistorySchema], default: [] },
}, { timestamps: true });
/* the review queue of one note, newest first */
ProposalSchema.index({ noteId: 1, status: 1, createdAt: -1 });
/* a group's pending queue */
ProposalSchema.index({ groupId: 1, status: 1, createdAt: -1 });
/* «پیشنهادهای من» */
ProposalSchema.index({ authorId: 1, createdAt: -1 });
/* one author cannot spam the same note with identical pending proposals */
ProposalSchema.index({ noteId: 1, authorId: 1, status: 1 });
export const Proposal = model('Proposal', ProposalSchema);
