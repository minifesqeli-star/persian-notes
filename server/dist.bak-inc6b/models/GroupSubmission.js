import { Schema, model } from 'mongoose';
const GroupSubmissionSchema = new Schema({
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    noteId: { type: Schema.Types.ObjectId, ref: 'Note', default: null },
    kind: { type: String, enum: ['text', 'suggestion'], required: true },
    title: { type: String, default: '', maxlength: 120 },
    body: { type: String, default: '', maxlength: 8000 },
    quote: { type: String, default: '', maxlength: 500 },
    proposal: { type: String, default: '', maxlength: 4000 },
    rationale: { type: String, default: '', maxlength: 1000 },
    status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending', required: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewNote: { type: String, default: '', maxlength: 1000 },
    reviewedAt: { type: Date, default: null },
}, { timestamps: true });
/* inbox per group (newest first) and «my submissions» per author */
GroupSubmissionSchema.index({ groupId: 1, status: 1, createdAt: -1 });
GroupSubmissionSchema.index({ groupId: 1, authorId: 1, createdAt: -1 });
GroupSubmissionSchema.index({ groupId: 1, noteId: 1, createdAt: -1 });
export const GroupSubmission = model('GroupSubmission', GroupSubmissionSchema);
