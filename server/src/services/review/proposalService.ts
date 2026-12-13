/* ═══════════════════════════════════════════════════════════════════════
   § Proposal service — the review workflow's read/write surface.

   Authorization rules live HERE (and in permissions.ts), never in the route:
     read          → same access the note itself has (group.view / owner)
     propose       → any active member of the note's group (note.propose);
                     on a PERSONAL note only its owner
     decide        → proposal.review (owner/admin/reviewer) or system admin;
                     on a personal note its owner
     edit/withdraw → the proposal's author, while it is still pending

   Creating a proposal applies the operation to a COPY to prove it is valid
   and actually changes something. The canonical note's revision is never
   touched from this file before approval.
   ═══════════════════════════════════════════════════════════════════════ */
import type { FilterQuery } from 'mongoose';
import { Proposal, type IProposal, type ProposalStatus } from '../../models/Proposal.js';
import { ApiError } from '../../middleware/error.js';
import { getMembership } from '../groups/permissions.js';
import { maybeCreateVersion, resolveNoteAccess } from '../../routes/notes.js';
import { Note, type INote } from '../../models/Note.js';
import { plainTextOf, wordCountOf } from '../../collab/docJson.js';
import type { CollabRoom } from '../../collab/rooms.js';
import {
  applyOperation,
  describeOperation,
  docFingerprint,
  nodeText,
  operationKind,
  operationSchema,
  type ProposalOperation,
} from './operations.js';
import { operationEditMode, type EditMode } from './editingContract.js';
import {
  documentSchemaVersionOf,
  documentValidationMessage,
  documentValidationStatus,
  validateDocument,
} from '../document/documentContract.js';

const MAX_PENDING_PER_NOTE = 25;
const MAX_TITLE = 300;

export interface ProposalActor {
  id: string;
  isAdmin: boolean;
}

interface NoteContext {
  note: INote;
  /** the caller's group role (null for a personal note) */
  role: string | null;
}

async function loadNoteFor(noteId: string, actorId: string, mode: 'read' | 'edit'): Promise<NoteContext> {
  const note = await resolveNoteAccess(noteId, actorId, mode);
  const membership = note.groupId ? await getMembership(String(note.groupId), actorId) : null;
  return { note: note as unknown as INote, role: membership?.status === 'active' ? membership.role : null };
}

/** schema-version + TipTap shape gate for every path that reads or writes
 *  the document through the editing contract. Legacy v0 passes; a future
 *  version is never silently treated as current. */
function assertDocumentContract(note: INote): void {
  const check = validateDocument(documentSchemaVersionOf(note), note.content);
  if (!check.ok) {
    throw new ApiError(documentValidationStatus(check.code), documentValidationMessage(check.code), {
      code: check.code,
      reason: check.reason,
      schemaVersion: check.schemaVersion,
    });
  }
}

function resolveEditMode(operation: ProposalOperation, requested?: EditMode): EditMode {
  const derived = operationEditMode(operation);
  if (requested !== undefined && requested !== derived) {
    throw new ApiError(400, 'حالت ویرایش با نوع عملیات پیشنهادی سازگار نیست.');
  }
  return derived;
}

/** who may submit a proposal against this note */
function assertCanPropose(ctx: NoteContext, actor: ProposalActor) {
  if (ctx.note.trashed) throw new ApiError(400, 'این جزوه در سطل زباله است و پیشنهاد نمی‌پذیرد.');
  if (!ctx.note.groupId) {
    /* personal note: only its owner can propose against it */
    if (String(ctx.note.userId) !== actor.id) throw new ApiError(404, 'یادداشت یافت نشد.');
    return;
  }
  if (!ctx.role) throw new ApiError(403, 'شما عضو فعال این گروه نیستید.');
}

/** who may approve/reject — mirrored by the route layer through the service */
export function canDecide(ctx: NoteContext, actor: ProposalActor): boolean {
  if (!ctx.note.groupId) return String(ctx.note.userId) === actor.id;
  if (actor.isAdmin) return true;
  return ctx.role === 'owner' || ctx.role === 'admin' || ctx.role === 'reviewer';
}

export interface ProposalView {
  id: string;
  noteId: string;
  noteTitle: string;
  groupId: string | null;
  kind: 'content' | 'format' | 'design';
  /** M3 hybrid contract mode: selection or block */
  editMode: EditMode;
  title: string;
  description: string;
  operation: Record<string, unknown>;
  operationLabel: string;
  baseRevision: number;
  targetText: string;
  status: ProposalStatus;
  author: { id: string; name: string; avatar: string | null } | null;
  decidedBy: { id: string; name: string; avatar: string | null } | null;
  decidedAt: string | null;
  decisionReason: string;
  appliedRevision: number | null;
  /** true when the caller is the author — the only user who may withdraw */
  isMine: boolean;
  createdAt: string;
  updatedAt: string;
}

type Populated = Record<string, unknown> & {
  _id?: unknown;
  name?: string;
  avatar?: string | null;
};

function person(value: unknown): ProposalView['author'] {
  if (!value || typeof value !== 'object') return null;
  const p = value as Populated;
  if (!p._id) return null;
  return { id: String(p._id), name: String(p.name ?? ''), avatar: (p.avatar as string | null) ?? null };
}

export function publicProposal(
  p: IProposal | (Record<string, unknown> & { _id?: unknown }),
  viewerId?: string
): ProposalView {
  const doc = p as unknown as Record<string, unknown>;
  const op = doc.operation as ProposalOperation;
  const noteRef = doc.noteId;
  const noteTitle =
    noteRef && typeof noteRef === 'object' ? String((noteRef as Populated).title ?? '') : '';
  return {
    id: String(doc._id),
    noteId: noteRef && typeof noteRef === 'object' ? String((noteRef as Populated)._id) : String(noteRef),
    noteTitle,
    groupId: doc.groupId ? String(doc.groupId) : null,
    kind: doc.kind as ProposalView['kind'],
    editMode: (doc.editMode as EditMode | undefined) ?? operationEditMode(op),
    title: String(doc.title ?? ''),
    description: String(doc.description ?? ''),
    operation: op as unknown as Record<string, unknown>,
    operationLabel: describeOperation(op),
    baseRevision: Number(doc.baseRevision ?? 0),
    targetText: String(doc.targetText ?? ''),
    status: doc.status as ProposalStatus,
    author: person(doc.authorId),
    decidedBy: person(doc.decidedBy),
    decidedAt: doc.decidedAt ? new Date(doc.decidedAt as string).toISOString() : null,
    decisionReason: String(doc.decisionReason ?? ''),
    appliedRevision: doc.appliedRevision === null || doc.appliedRevision === undefined ? null : Number(doc.appliedRevision),
    isMine: viewerId
      ? String((doc.authorId as { _id?: unknown } | undefined)?._id ?? doc.authorId) === viewerId
      : false,
    createdAt: new Date(doc.createdAt as string).toISOString(),
    updatedAt: new Date(doc.updatedAt as string).toISOString(),
  };
}

function targetTextOf(note: INote, op: ProposalOperation): string {
  if (op.kind === 'node.setAttrs') return nodeText(note.content, op.path) ?? '';
  return op.target.quote;
}

export interface ProposalCapabilities {
  canPropose: boolean;
  canReview: boolean;
  /** the revision the caller should base a new proposal on */
  noteRevision: number;
  groupId: string | null;
}

/** what THIS user may do on THIS note — the client's only source of truth
 *  for showing/hiding the propose and review controls */
export async function proposalCapabilities(
  actor: ProposalActor,
  noteId: string
): Promise<ProposalCapabilities> {
  const ctx = await loadNoteFor(noteId, actor.id, 'read');
  const canPropose =
    !ctx.note.trashed && (ctx.note.groupId ? ctx.role !== null : String(ctx.note.userId) === actor.id);
  return {
    canPropose,
    canReview: ctx.note.trashed ? false : canDecide(ctx, actor),
    noteRevision: ctx.note.revision ?? 0,
    groupId: ctx.note.groupId ? String(ctx.note.groupId) : null,
  };
}

export interface CreateProposalInput {
  noteId: string;
  operation: ProposalOperation;
  title?: string;
  description?: string;
  baseRevision?: number;
  /** new revision-aware contract marker; the route requires baseRevision
   *  when this is 1. Legacy callers may omit both. */
  contractVersion?: number;
  editMode?: EditMode;
}

export async function createProposal(
  actor: ProposalActor,
  input: CreateProposalInput
): Promise<{ proposal: ProposalView; created: boolean }> {
  const ctx = await loadNoteFor(input.noteId, actor.id, 'read');
  assertCanPropose(ctx, actor);
  const note = ctx.note;
  assertDocumentContract(note);
  const editMode = resolveEditMode(input.operation, input.editMode);

  if (input.contractVersion === 1 && input.baseRevision === undefined) {
    throw new ApiError(400, 'قرارداد جدید ویرایش نیازمند baseRevision است.');
  }
  if (input.baseRevision !== undefined && input.baseRevision !== (note.revision ?? 0)) {
    throw new ApiError(409, 'این جزوه بعد از انتخاب شما تغییر کرده است. صفحه را تازه کنید و دوباره تلاش کنید.', {
      code: 'revision_conflict',
      revision: note.revision ?? 0,
    });
  }

  const preview = applyOperation(note.content, input.operation);
  if (!preview.ok) {
    if (preview.stale) {
      throw new ApiError(409, 'متنی که انتخاب کرده بودید دیگر در جزوه پیدا نمی‌شود؛ صفحه را تازه کنید.', {
        code: 'target_missing',
        revision: note.revision ?? 0,
      });
    }
    throw new ApiError(400, 'این تغییر روی جزوه قابل اعمال نیست.');
  }
  if (docFingerprint(preview.doc) === docFingerprint(note.content)) {
    throw new ApiError(400, 'این پیشنهاد هیچ تغییری در جزوه ایجاد نمی‌کند.');
  }

  const sameOp = await Proposal.findOne({
    noteId: note._id,
    authorId: actor.id,
    status: 'pending',
    baseRevision: note.revision ?? 0,
  });
  if (sameOp && JSON.stringify(sameOp.operation) === JSON.stringify(input.operation)) {
    /* idempotent: a double-clicked submit returns the existing pending row */
    const existing = await Proposal.findById(sameOp._id)
      .populate('authorId', 'name avatar')
      .populate('decidedBy', 'name avatar')
      .populate('noteId', 'title');
    return { proposal: publicProposal(existing as unknown as IProposal, actor.id), created: false };
  }

  const pendingCount = await Proposal.countDocuments({ noteId: note._id, authorId: actor.id, status: 'pending' });
  if (pendingCount >= MAX_PENDING_PER_NOTE) {
    throw new ApiError(429, 'تعداد پیشنهادهای باز شما برای این جزوه زیاد است؛ ابتدا پیشنهادهای قبلی تعیین تکلیف شوند.');
  }

  const created = await Proposal.create({
    noteId: note._id,
    groupId: note.groupId ?? null,
    authorId: actor.id,
    kind: operationKind(input.operation),
    editMode,
    title: (input.title ?? '').slice(0, MAX_TITLE),
    description: (input.description ?? '').slice(0, 4000),
    operation: input.operation as unknown as Record<string, unknown>,
    baseRevision: note.revision ?? 0,
    baseDocHash: docFingerprint(note.content),
    targetText: targetTextOf(note, input.operation).slice(0, 4000),
    status: 'pending',
    history: [{ action: 'created', by: actor.id, at: new Date(), note: '' }],
  });

  const populated = await Proposal.findById(created._id)
    .populate('authorId', 'name avatar')
    .populate('decidedBy', 'name avatar')
    .populate('noteId', 'title');
  return { proposal: publicProposal(populated as unknown as IProposal, actor.id), created: true };
}

export interface ListProposalsInput {
  noteId?: string;
  groupId?: string;
  status?: ProposalStatus;
  mine?: boolean;
  limit?: number;
}

export async function listProposals(
  actor: ProposalActor,
  input: ListProposalsInput
): Promise<ProposalView[]> {
  const filter: FilterQuery<IProposal> = {};
  if (input.status) filter.status = input.status;

  if (input.noteId) {
    await loadNoteFor(input.noteId, actor.id, 'read');
    filter.noteId = input.noteId;
  } else if (input.groupId) {
    const membership = await getMembership(input.groupId, actor.id);
    if (!membership || membership.status !== 'active') {
      throw new ApiError(403, 'شما عضو فعال این گروه نیستید.');
    }
    filter.groupId = input.groupId;
  } else if (!input.mine) {
    throw new ApiError(400, 'شناسهٔ جزوه یا گروه لازم است.');
  }

  if (input.mine) filter.authorId = actor.id;
  else if (!input.noteId && !input.groupId) filter.authorId = actor.id;

  const rows = await Proposal.find(filter)
    .sort({ createdAt: -1 })
    .limit(Math.min(Math.max(input.limit ?? 100, 1), 200))
    .populate('authorId', 'name avatar')
    .populate('decidedBy', 'name avatar')
    .populate('noteId', 'title');
  return rows.map((r) => publicProposal(r as unknown as IProposal, actor.id));
}

export async function getProposal(actor: ProposalActor, id: string): Promise<ProposalView> {
  const row = await Proposal.findById(id)
    .populate('authorId', 'name avatar')
    .populate('decidedBy', 'name avatar')
    .populate('noteId', 'title');
  if (!row) throw new ApiError(404, 'پیشنهاد یافت نشد.');
  await loadNoteFor(String(row.noteId?._id ?? row.noteId), actor.id, 'read');
  return publicProposal(row as unknown as IProposal, actor.id);
}

export interface UpdateProposalInput {
  title?: string;
  description?: string;
  operation?: ProposalOperation;
}

/** the author may refine a pending proposal — the note stays untouched */
export async function updateProposal(
  actor: ProposalActor,
  id: string,
  input: UpdateProposalInput
): Promise<ProposalView> {
  const row = await Proposal.findById(id);
  if (!row) throw new ApiError(404, 'پیشنهاد یافت نشد.');
  if (String(row.authorId) !== actor.id) {
    throw new ApiError(403, 'فقط نویسندهٔ پیشنهاد می‌تواند آن را تغییر دهد.');
  }
  if (row.status !== 'pending') {
    throw new ApiError(409, 'این پیشنهاد دیگر قابل تغییر نیست.');
  }

  const ctx = await loadNoteFor(String(row.noteId), actor.id, 'read');
  if (row.groupId && !ctx.role) throw new ApiError(403, 'شما عضو فعال این گروه نیستید.');

  if (input.operation) {
    assertDocumentContract(ctx.note);
    const editMode = resolveEditMode(input.operation);
    const preview = applyOperation(ctx.note.content, input.operation);
    if (!preview.ok) {
      if (preview.stale) {
        throw new ApiError(409, 'متنی که پیشنهاد به آن اشاره دارد دیگر پیدا نمی‌شود؛ صفحه را تازه کنید.', {
          code: 'target_missing',
          revision: ctx.note.revision ?? 0,
        });
      }
      throw new ApiError(400, 'این تغییر روی جزوه قابل اعمال نیست.');
    }
    if (docFingerprint(preview.doc) === docFingerprint(ctx.note.content)) {
      throw new ApiError(400, 'این پیشنهاد هیچ تغییری در جزوه ایجاد نمی‌کند.');
    }
    row.operation = input.operation as unknown as Record<string, unknown>;
    row.kind = operationKind(input.operation);
    row.editMode = editMode;
    row.baseRevision = ctx.note.revision ?? 0;
    row.baseDocHash = docFingerprint(ctx.note.content);
    row.targetText = targetTextOf(ctx.note, input.operation).slice(0, 4000);
  }
  if (input.title !== undefined) row.title = input.title.slice(0, MAX_TITLE);
  if (input.description !== undefined) row.description = input.description.slice(0, 4000);

  row.history.push({ action: 'updated', by: actor.id, at: new Date(), note: '' } as never);
  await row.save();

  return publicProposal(
    (await Proposal.findById(row._id)
      .populate('authorId', 'name avatar')
      .populate('decidedBy', 'name avatar')
      .populate('noteId', 'title')) as unknown as IProposal
  );
}

export async function withdrawProposal(actor: ProposalActor, id: string): Promise<ProposalView> {
  const row = await Proposal.findById(id);
  if (!row) throw new ApiError(404, 'پیشنهاد یافت نشد.');
  if (String(row.authorId) !== actor.id) {
    throw new ApiError(403, 'فقط نویسندهٔ پیشنهاد می‌تواند آن را پس بگیرد.');
  }
  if (row.status === 'withdrawn') {
    return publicProposal(
      (await Proposal.findById(row._id)
        .populate('authorId', 'name avatar')
        .populate('decidedBy', 'name avatar')
        .populate('noteId', 'title')) as unknown as IProposal
    );
  }
  if (row.status !== 'pending') throw new ApiError(409, 'این پیشنهاد تعیین تکلیف شده و قابل پس‌گرفتن نیست.');
  row.status = 'withdrawn';
  row.decidedAt = new Date();
  row.history.push({ action: 'withdrawn', by: actor.id, at: new Date(), note: '' } as never);
  await row.save();
  return publicProposal(
    (await Proposal.findById(row._id)
      .populate('authorId', 'name avatar')
      .populate('decidedBy', 'name avatar')
      .populate('noteId', 'title')) as unknown as IProposal
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   DECISIONS — the only place a proposal becomes a change to the note.

   Safety properties:
     · the decision is CLAIMED atomically (findOneAndUpdate on status:pending)
       so a double-clicked approve can never apply the operation twice;
     · the note write is a compare-and-set on its revision, so it can never
       silently overwrite a concurrent REST/Yjs save;
     · a target that no longer exists is reported as `stale` (not applied);
     · a pre-change version snapshot is written before the first mutation;
     · a live collaboration room receives the approved document through the
       SAME system-restore path version restore uses.
   ═══════════════════════════════════════════════════════════════════════ */

export type ProposalDecision = 'approve' | 'reject';

export interface DecisionResult {
  proposal: ProposalView;
  noteId: string;
  noteRevision: number | null;
}

export async function decideProposal(
  actor: ProposalActor,
  id: string,
  decision: ProposalDecision,
  reason = ''
): Promise<DecisionResult> {
  const row = await Proposal.findById(id);
  if (!row) throw new ApiError(404, 'پیشنهاد یافت نشد.');

  const ctx = await loadNoteFor(String(row.noteId), actor.id, 'read');
  if (!canDecide(ctx, actor)) {
    throw new ApiError(403, 'شما اجازهٔ تعیین تکلیف این پیشنهاد را ندارید.');
  }
  if (decision === 'approve') assertDocumentContract(ctx.note);

  const targetStatus = decision === 'approve' ? 'approved' : 'rejected';
  if (row.status === targetStatus) {
    /* idempotent: the same decision again returns the same outcome */
    return {
      proposal: await getProposal(actor, id),
      noteId: String(row.noteId),
      noteRevision: row.appliedRevision ?? null,
    };
  }
  if (row.status !== 'pending') {
    throw new ApiError(409, 'این پیشنهاد قبلاً تعیین تکلیف شده است.');
  }

  const cleanReason = reason.slice(0, 2000);
  const claimed = await Proposal.findOneAndUpdate(
    { _id: id, status: 'pending' },
    {
      $set: {
        status: targetStatus,
        decidedBy: actor.id,
        decidedAt: new Date(),
        decisionReason: cleanReason,
      },
      $push: {
        history: {
          action: targetStatus,
          by: actor.id,
          at: new Date(),
          note: cleanReason.slice(0, 500),
        },
      },
    },
    { new: true }
  );
  if (!claimed) {
    const now = await Proposal.findById(id);
    if (now && now.status === targetStatus) {
      return {
        proposal: await getProposal(actor, id),
        noteId: String(now.noteId),
        noteRevision: now.appliedRevision ?? null,
      };
    }
    throw new ApiError(409, 'این پیشنهاد همین حالا توسط شخص دیگری تعیین تکلیف شد.');
  }

  if (decision === 'reject') {
    return {
      proposal: await getProposal(actor, id),
      noteId: String(claimed.noteId),
      noteRevision: null,
    };
  }

  const op = claimed.operation as unknown as ProposalOperation;
  const proposalBaseRevision = claimed.baseRevision ?? 0;
  let noteDoc: INote | null = null;
  let appliedDoc: Record<string, unknown> | null = null;
  let failure: ChoiceFailure | null = null;

  /* One live room may exist. If it has unsaved edits, the proposal is based
     on durable state that is already behind the editors; reject it instead
     of applying a document that would lose those edits. When the room is
     clean, lock it for the duration of the commit: incoming client updates
     are queued and applied AFTER the system restore, so a concurrent edit
     is merged, never silently overwritten. */
  let room: CollabRoom | null = null;
  let roomLocked = false;
  try {
    try {
      const { getRoom } = await import('../../collab/rooms.js');
      room = getRoom(String(claimed.noteId)) ?? null;
    } catch {
      room = null; /* collab infra not booted (tests) */
    }

    for (let attempt = 0; attempt < 2 && !noteDoc; attempt++) {
      const fresh = await resolveNoteAccess(String(claimed.noteId), actor.id, 'read');

      /* target identity first: a removed quote keeps the existing
         `proposal_stale` diagnostic instead of being masked by the revision
         check. Then the STRICT M3 precondition: the proposal is only valid
         against the revision it was generated from, even when the quoted
         text still exists — never blind-apply over intervening changes. */
      const res = applyOperation(fresh.content, op);
      if (!res.ok) {
        failure = { reason: res.reason, stale: res.stale };
        break;
      }

      if ((fresh.revision ?? 0) !== proposalBaseRevision) {
        failure = {
          reason: 'base-revision-mismatch',
          stale: true,
          code: 'revision_conflict',
          revision: fresh.revision ?? 0,
        };
        break;
      }

      if (room && (room.dirtySince || room.persistedRevision !== (fresh.revision ?? 0))) {
        failure = {
          reason: 'room-has-unsaved-changes',
          stale: true,
          code: 'room_conflict',
          revision: fresh.revision ?? 0,
        };
        break;
      }
      if (room && !roomLocked) {
        const { beginSystemCommit } = await import('../../collab/rooms.js');
        beginSystemCommit(room);
        roomLocked = true;
      }

      if (fresh.trashed) {
        failure = { reason: 'note-trashed' };
        break;
      }

      /* snapshot the pre-change document (deduped by the version service) */
      await maybeCreateVersion(
        String(fresh._id),
        actor.id,
        fresh.title,
        fresh.content as object,
        fresh.html,
        fresh.wordCount,
        'پشتیبان قبل از تأیید پیشنهاد',
        true
      );

      const updated = await Note.findOneAndUpdate(
        { _id: claimed.noteId, revision: fresh.revision ?? 0 },
        {
          $set: {
            content: res.doc,
            plainText: plainTextOf(res.doc),
            wordCount: wordCountOf(res.doc),
          },
          $inc: { revision: 1 },
        },
        { new: true }
      );
      if (updated) {
        noteDoc = updated as unknown as INote;
        appliedDoc = res.doc;
      } else {
        /* a concurrent autosave/collab flush won the race — re-read and retry
           ONCE against the new text; a second loss is reported, not forced */
        failure = { reason: 'revision-race', stale: true, code: 'revision_conflict' };
      }
    }

    if (!noteDoc || !appliedDoc) {
      const stale = failure?.stale === true || failure?.reason === 'note-trashed';
      await Proposal.updateOne(
        { _id: id, status: 'approved' },
        {
          $set: {
            status: stale ? 'stale' : 'pending',
            decidedBy: null,
            decidedAt: null,
            decisionReason: '',
          },
          $push: {
            history: { action: 'stale', by: actor.id, at: new Date(), note: failure?.reason ?? 'apply-failed' },
          },
        }
      );
      const code = failure?.code ?? (stale ? 'proposal_stale' : 'apply_failed');
      const message =
        code === 'revision_conflict'
          ? 'این جزوه بعد از ساخت پیشنهاد تغییر کرده است؛ برای جلوگیری از بازنویسی تغییرات، پیشنهاد اعمال نشد. لطفاً صفحه را تازه کنید و پیشنهاد تازه بسازید.'
          : code === 'room_conflict'
            ? 'ویرایش‌های ذخیره‌نشدهٔ کاربران در این جزوه وجود دارد؛ پیشنهاد اعمال نشد تا تغییری از بین نرود. لطفاً پس از ذخیرهٔ ویرایش‌ها دوباره تلاش کنید.'
            : stale
              ? 'این پیشنهاد دیگر روی متن فعلی جزوه قابل اعمال نیست؛ متن تغییر کرده است. لطفاً پیشنهاد را ببینید و رد کنید.'
              : 'اعمال این پیشنهاد ممکن نشد؛ جزوه بدون تغییر ماند.';
      throw new ApiError(409, message, {
        code,
        reason: failure?.reason ?? 'unknown',
        ...(failure?.revision !== undefined ? { revision: failure.revision } : {}),
      });
    }

    /* propagation: a LIVE room receives the approved document as a system
       restore, exactly like version restore, so connected editors reconcile
       instead of flushing the pre-approval state back over it. */
    try {
      const { applySystemRestore } = await import('../../collab/rooms.js');
      if (room) {
        applySystemRestore(room, appliedDoc);
        const { broadcastRestored } = await import('../../collab/hub.js');
        broadcastRestored(String(noteDoc._id), appliedDoc);
      }
    } catch (err) {
      /* the note is already canonical; a room that refused the same document
         is logged rather than turning a successful approval into a failure */
      console.error('[proposals] room propagation failed:', (err as Error).message);
    }

    await Proposal.updateOne({ _id: id }, { $set: { appliedRevision: noteDoc.revision } });

    return {
      proposal: await getProposal(actor, id),
      noteId: String(noteDoc._id),
      noteRevision: noteDoc.revision,
    };
  } finally {
    if (roomLocked && room) {
      try {
        const { endSystemCommit } = await import('../../collab/rooms.js');
        endSystemCommit(room);
      } catch {
        /* room already gone — queued updates belonged to a dead room */
      }
    }
  }
}

type ChoiceFailure = {
  reason: string;
  stale?: boolean;
  code?: 'revision_conflict' | 'room_conflict';
  revision?: number;
};

/** read-only before/after preview — never writes, never bumps a revision */
export interface ProposalPreview {
  id: string;
  status: ProposalStatus;
  applicable: boolean;
  stale: boolean;
  reason: string | null;
  operationLabel: string;
  beforeText: string;
  afterText: string;
  noteRevision: number;
}

export async function previewProposal(actor: ProposalActor, id: string): Promise<ProposalPreview> {
  const row = await Proposal.findById(id);
  if (!row) throw new ApiError(404, 'پیشنهاد یافت نشد.');
  const ctx = await loadNoteFor(String(row.noteId), actor.id, 'read');
  assertDocumentContract(ctx.note);
  const op = row.operation as unknown as ProposalOperation;
  const revisionMismatch = row.status === 'pending' && (ctx.note.revision ?? 0) !== (row.baseRevision ?? 0);
  const res = revisionMismatch ? null : applyOperation(ctx.note.content, op);
  const path = op.kind === 'node.setAttrs' ? op.path : op.target.path;
  const beforeText = nodeText(ctx.note.content, path) ?? '';
  const afterText = res?.ok ? nodeText(res.doc, path) ?? '' : '';
  return {
    id: String(row._id),
    status: row.status,
    applicable: res?.ok === true,
    stale: revisionMismatch || (res !== null && !res.ok && res.stale === true),
    reason: revisionMismatch ? 'revision-conflict' : res && !res.ok ? res.reason : null,
    operationLabel: describeOperation(op),
    beforeText,
    afterText,
    noteRevision: ctx.note.revision ?? 0,
  };
}

/** parse a body operation with a Persian error instead of a zod dump */
export function parseOperation(value: unknown): ProposalOperation {
  const parsed = operationSchema.safeParse(value);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new ApiError(400, first?.message ? `تغییر پیشنهادی معتبر نیست: ${first.message}` : 'تغییر پیشنهادی معتبر نیست.');
  }
  return parsed.data as ProposalOperation;
}
