import mongoose, { Schema, model, Document, Types } from 'mongoose';

/* ═══════════════════════════════════════════════════════════════════════
   § Proposal — «پیشنهاد ویرایش» of the review workflow.

   A proposal is a TYPED, reviewable change request against one note. It is
   stored separately from the note and never touches the canonical document
   until an authorized reviewer approves it (the approval service is the only
   writer of the note from this path).

   Backward compatibility: additive collection, no migration. Existing notes
   and personal workflows are untouched; notes simply have zero proposals.
   ═══════════════════════════════════════════════════════════════════════ */

export type ProposalStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn' | 'stale';
export type ProposalKind = 'content' | 'format' | 'design';
/** M3 hybrid contract: selection = quote-anchored inline edit, block = path
 *  targeted block design edit. Derived from the operation, never trusted
 *  from the client without a consistency check. */
export type ProposalEditMode = 'selection' | 'block';

export interface ProposalHistoryEntry {
  action: 'created' | 'updated' | 'approved' | 'rejected' | 'withdrawn' | 'stale';
  by: Types.ObjectId;
  at: Date;
  /** short Persian note (rejection reason, bulk batch id, …) */
  note?: string;
}

export interface IProposal extends Document {
  /** the note this proposal targets (canonical document lives there) */
  noteId: Types.ObjectId;
  /** mirrors the note's group: null for a personal note */
  groupId: Types.ObjectId | null;
  /** TRUSTED author identity — always req.user.id, never a body field */
  authorId: Types.ObjectId;
  kind: ProposalKind;
  editMode: ProposalEditMode;
  /** short Persian headline shown in the review list */
  title: string;
  /** the reviewer-facing explanation */
  description: string;
  /** one typed operation (validated by services/review/operations.ts) */
  operation: Record<string, unknown>;
  /** the note revision the proposal was written against */
  baseRevision: number;
  /** whole-document fingerprint at creation — detects a moved/changed doc */
  baseDocHash: string;
  /** the exact quoted text the operation targets ('' for design ops) */
  targetText: string;
  status: ProposalStatus;
  decidedBy: Types.ObjectId | null;
  decidedAt: Date | null;
  /** reviewer's rejection reason / approval note */
  decisionReason: string;
  /** the note revision produced by the approval, when applied */
  appliedRevision: number | null;
  /** who approved — audit trail is embedded and bounded */
  history: ProposalHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const HistorySchema = new Schema<ProposalHistoryEntry>(
  {
    action: {
      type: String,
      enum: ['created', 'updated', 'approved', 'rejected', 'withdrawn', 'stale'],
      required: true,
    },
    by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    at: { type: Date, default: Date.now },
    note: { type: String, default: '', maxlength: 500 },
  },
  { _id: false }
);

const ProposalSchema = new Schema<IProposal>(
  {
    noteId: { type: Schema.Types.ObjectId, ref: 'Note', required: true, index: true },
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', default: null, index: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: ['content', 'format', 'design'], required: true },
    editMode: { type: String, enum: ['selection', 'block'], default: 'selection' },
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
  },
  { timestamps: true }
);

/* the review queue of one note, newest first */
ProposalSchema.index({ noteId: 1, status: 1, createdAt: -1 });
/* a group's pending queue */
ProposalSchema.index({ groupId: 1, status: 1, createdAt: -1 });
/* «پیشنهادهای من» */
ProposalSchema.index({ authorId: 1, createdAt: -1 });
/* one author cannot spam the same note with identical pending proposals */
ProposalSchema.index({ noteId: 1, authorId: 1, status: 1 });

export const Proposal = model<IProposal>('Proposal', ProposalSchema);
