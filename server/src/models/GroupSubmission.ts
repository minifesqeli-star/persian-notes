import mongoose, { Schema, model, Document, Types } from 'mongoose';

/* ═══════════════════════════════════════════════════════════════════════
   Group submissions — the two restricted desks of a group:

     kind 'text'       «میز تایپ»: a contributor types raw material (a
                       passage, a definition, notes from class). It is NOT a
                       note and never edits one; it waits in the staging area
                       until an editor/admin accepts it.
     kind 'suggestion' «ویراستاری علمی»: a reviewer points at a passage of
                       a group note and proposes the corrected text, plus an
                       optional rationale. Reviewers never edit the note.

   Both are additive rows: nothing here can mutate a note. That keeps the
   permission boundary simple — reading/writing a note still goes through the
   existing note + collab authorization.
   ═══════════════════════════════════════════════════════════════════════ */

export type SubmissionKind = 'text' | 'suggestion';
export type SubmissionStatus = 'pending' | 'accepted' | 'rejected';

export interface IGroupSubmission extends Document {
  groupId: Types.ObjectId;
  authorId: Types.ObjectId;
  /** the group note a suggestion targets (optional for plain text entries) */
  noteId: Types.ObjectId | null;
  kind: SubmissionKind;
  /** short heading for a text entry (optional) */
  title: string;
  /** the typed material — the body of a text entry, empty for suggestions */
  body: string;
  /** suggestion: the exact passage that should change */
  quote: string;
  /** suggestion: the proposed replacement wording */
  proposal: string;
  /** suggestion: why (scientific/literary rationale) */
  rationale: string;
  status: SubmissionStatus;
  reviewedBy: Types.ObjectId | null;
  reviewNote: string;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const GroupSubmissionSchema = new Schema<IGroupSubmission>(
  {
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
  },
  { timestamps: true }
);

/* inbox per group (newest first) and «my submissions» per author */
GroupSubmissionSchema.index({ groupId: 1, status: 1, createdAt: -1 });
GroupSubmissionSchema.index({ groupId: 1, authorId: 1, createdAt: -1 });
GroupSubmissionSchema.index({ groupId: 1, noteId: 1, createdAt: -1 });

export const GroupSubmission = model<IGroupSubmission>('GroupSubmission', GroupSubmissionSchema);
