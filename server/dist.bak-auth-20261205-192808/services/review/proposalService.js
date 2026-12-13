import { Proposal } from '../../models/Proposal.js';
import { ApiError } from '../../middleware/error.js';
import { getMembership } from '../groups/permissions.js';
import { maybeCreateVersion, resolveNoteAccess } from '../../routes/notes.js';
import { Note } from '../../models/Note.js';
import { plainTextOf, wordCountOf } from '../../collab/docJson.js';
import { applyOperation, describeOperation, docFingerprint, nodeText, operationKind, operationSchema, } from './operations.js';
const MAX_PENDING_PER_NOTE = 25;
const MAX_TITLE = 300;
async function loadNoteFor(noteId, actorId, mode) {
    const note = await resolveNoteAccess(noteId, actorId, mode);
    const membership = note.groupId ? await getMembership(String(note.groupId), actorId) : null;
    return { note: note, role: membership?.status === 'active' ? membership.role : null };
}
/** who may submit a proposal against this note */
function assertCanPropose(ctx, actor) {
    if (ctx.note.trashed)
        throw new ApiError(400, 'این جزوه در سطل زباله است و پیشنهاد نمی‌پذیرد.');
    if (!ctx.note.groupId) {
        /* personal note: only its owner can propose against it */
        if (String(ctx.note.userId) !== actor.id)
            throw new ApiError(404, 'یادداشت یافت نشد.');
        return;
    }
    if (!ctx.role)
        throw new ApiError(403, 'شما عضو فعال این گروه نیستید.');
}
/** who may approve/reject — mirrored by the route layer through the service */
export function canDecide(ctx, actor) {
    if (!ctx.note.groupId)
        return String(ctx.note.userId) === actor.id;
    if (actor.isAdmin)
        return true;
    return ctx.role === 'owner' || ctx.role === 'admin' || ctx.role === 'reviewer';
}
function person(value) {
    if (!value || typeof value !== 'object')
        return null;
    const p = value;
    if (!p._id)
        return null;
    return { id: String(p._id), name: String(p.name ?? ''), avatar: p.avatar ?? null };
}
export function publicProposal(p, viewerId) {
    const doc = p;
    const op = doc.operation;
    const noteRef = doc.noteId;
    const noteTitle = noteRef && typeof noteRef === 'object' ? String(noteRef.title ?? '') : '';
    return {
        id: String(doc._id),
        noteId: noteRef && typeof noteRef === 'object' ? String(noteRef._id) : String(noteRef),
        noteTitle,
        groupId: doc.groupId ? String(doc.groupId) : null,
        kind: doc.kind,
        title: String(doc.title ?? ''),
        description: String(doc.description ?? ''),
        operation: op,
        operationLabel: describeOperation(op),
        baseRevision: Number(doc.baseRevision ?? 0),
        targetText: String(doc.targetText ?? ''),
        status: doc.status,
        author: person(doc.authorId),
        decidedBy: person(doc.decidedBy),
        decidedAt: doc.decidedAt ? new Date(doc.decidedAt).toISOString() : null,
        decisionReason: String(doc.decisionReason ?? ''),
        appliedRevision: doc.appliedRevision === null || doc.appliedRevision === undefined ? null : Number(doc.appliedRevision),
        isMine: viewerId
            ? String(doc.authorId?._id ?? doc.authorId) === viewerId
            : false,
        createdAt: new Date(doc.createdAt).toISOString(),
        updatedAt: new Date(doc.updatedAt).toISOString(),
    };
}
function targetTextOf(note, op) {
    if (op.kind === 'node.setAttrs')
        return nodeText(note.content, op.path) ?? '';
    return op.target.quote;
}
/** what THIS user may do on THIS note — the client's only source of truth
 *  for showing/hiding the propose and review controls */
export async function proposalCapabilities(actor, noteId) {
    const ctx = await loadNoteFor(noteId, actor.id, 'read');
    const canPropose = !ctx.note.trashed && (ctx.note.groupId ? ctx.role !== null : String(ctx.note.userId) === actor.id);
    return {
        canPropose,
        canReview: ctx.note.trashed ? false : canDecide(ctx, actor),
        noteRevision: ctx.note.revision ?? 0,
        groupId: ctx.note.groupId ? String(ctx.note.groupId) : null,
    };
}
export async function createProposal(actor, input) {
    const ctx = await loadNoteFor(input.noteId, actor.id, 'read');
    assertCanPropose(ctx, actor);
    const note = ctx.note;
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
        return { proposal: publicProposal(existing, actor.id), created: false };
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
        title: (input.title ?? '').slice(0, MAX_TITLE),
        description: (input.description ?? '').slice(0, 4000),
        operation: input.operation,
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
    return { proposal: publicProposal(populated, actor.id), created: true };
}
export async function listProposals(actor, input) {
    const filter = {};
    if (input.status)
        filter.status = input.status;
    if (input.noteId) {
        await loadNoteFor(input.noteId, actor.id, 'read');
        filter.noteId = input.noteId;
    }
    else if (input.groupId) {
        const membership = await getMembership(input.groupId, actor.id);
        if (!membership || membership.status !== 'active') {
            throw new ApiError(403, 'شما عضو فعال این گروه نیستید.');
        }
        filter.groupId = input.groupId;
    }
    else if (!input.mine) {
        throw new ApiError(400, 'شناسهٔ جزوه یا گروه لازم است.');
    }
    if (input.mine)
        filter.authorId = actor.id;
    else if (!input.noteId && !input.groupId)
        filter.authorId = actor.id;
    const rows = await Proposal.find(filter)
        .sort({ createdAt: -1 })
        .limit(Math.min(Math.max(input.limit ?? 100, 1), 200))
        .populate('authorId', 'name avatar')
        .populate('decidedBy', 'name avatar')
        .populate('noteId', 'title');
    return rows.map((r) => publicProposal(r, actor.id));
}
export async function getProposal(actor, id) {
    const row = await Proposal.findById(id)
        .populate('authorId', 'name avatar')
        .populate('decidedBy', 'name avatar')
        .populate('noteId', 'title');
    if (!row)
        throw new ApiError(404, 'پیشنهاد یافت نشد.');
    await loadNoteFor(String(row.noteId?._id ?? row.noteId), actor.id, 'read');
    return publicProposal(row, actor.id);
}
/** the author may refine a pending proposal — the note stays untouched */
export async function updateProposal(actor, id, input) {
    const row = await Proposal.findById(id);
    if (!row)
        throw new ApiError(404, 'پیشنهاد یافت نشد.');
    if (String(row.authorId) !== actor.id) {
        throw new ApiError(403, 'فقط نویسندهٔ پیشنهاد می‌تواند آن را تغییر دهد.');
    }
    if (row.status !== 'pending') {
        throw new ApiError(409, 'این پیشنهاد دیگر قابل تغییر نیست.');
    }
    const ctx = await loadNoteFor(String(row.noteId), actor.id, 'read');
    if (row.groupId && !ctx.role)
        throw new ApiError(403, 'شما عضو فعال این گروه نیستید.');
    if (input.operation) {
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
        row.operation = input.operation;
        row.kind = operationKind(input.operation);
        row.baseRevision = ctx.note.revision ?? 0;
        row.baseDocHash = docFingerprint(ctx.note.content);
        row.targetText = targetTextOf(ctx.note, input.operation).slice(0, 4000);
    }
    if (input.title !== undefined)
        row.title = input.title.slice(0, MAX_TITLE);
    if (input.description !== undefined)
        row.description = input.description.slice(0, 4000);
    row.history.push({ action: 'updated', by: actor.id, at: new Date(), note: '' });
    await row.save();
    return publicProposal((await Proposal.findById(row._id)
        .populate('authorId', 'name avatar')
        .populate('decidedBy', 'name avatar')
        .populate('noteId', 'title')));
}
export async function withdrawProposal(actor, id) {
    const row = await Proposal.findById(id);
    if (!row)
        throw new ApiError(404, 'پیشنهاد یافت نشد.');
    if (String(row.authorId) !== actor.id) {
        throw new ApiError(403, 'فقط نویسندهٔ پیشنهاد می‌تواند آن را پس بگیرد.');
    }
    if (row.status === 'withdrawn') {
        return publicProposal((await Proposal.findById(row._id)
            .populate('authorId', 'name avatar')
            .populate('decidedBy', 'name avatar')
            .populate('noteId', 'title')));
    }
    if (row.status !== 'pending')
        throw new ApiError(409, 'این پیشنهاد تعیین تکلیف شده و قابل پس‌گرفتن نیست.');
    row.status = 'withdrawn';
    row.decidedAt = new Date();
    row.history.push({ action: 'withdrawn', by: actor.id, at: new Date(), note: '' });
    await row.save();
    return publicProposal((await Proposal.findById(row._id)
        .populate('authorId', 'name avatar')
        .populate('decidedBy', 'name avatar')
        .populate('noteId', 'title')));
}
export async function decideProposal(actor, id, decision, reason = '') {
    const row = await Proposal.findById(id);
    if (!row)
        throw new ApiError(404, 'پیشنهاد یافت نشد.');
    const ctx = await loadNoteFor(String(row.noteId), actor.id, 'read');
    if (!canDecide(ctx, actor)) {
        throw new ApiError(403, 'شما اجازهٔ تعیین تکلیف این پیشنهاد را ندارید.');
    }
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
    const claimed = await Proposal.findOneAndUpdate({ _id: id, status: 'pending' }, {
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
    }, { new: true });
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
    const op = claimed.operation;
    let noteDoc = null;
    let appliedDoc = null;
    let failure = null;
    for (let attempt = 0; attempt < 2 && !noteDoc; attempt++) {
        const fresh = await resolveNoteAccess(String(claimed.noteId), actor.id, 'read');
        const res = applyOperation(fresh.content, op);
        if (!res.ok) {
            failure = { reason: res.reason, stale: res.stale };
            break;
        }
        if (fresh.trashed) {
            failure = { reason: 'note-trashed' };
            break;
        }
        /* snapshot the pre-change document (deduped by the version service) */
        await maybeCreateVersion(String(fresh._id), actor.id, fresh.title, fresh.content, fresh.html, fresh.wordCount, 'پشتیبان قبل از تأیید پیشنهاد', true);
        const updated = await Note.findOneAndUpdate({ _id: claimed.noteId, revision: fresh.revision ?? 0 }, {
            $set: {
                content: res.doc,
                plainText: plainTextOf(res.doc),
                wordCount: wordCountOf(res.doc),
            },
            $inc: { revision: 1 },
        }, { new: true });
        if (updated) {
            noteDoc = updated;
            appliedDoc = res.doc;
        }
        else {
            /* a concurrent autosave/collab flush won the race — re-read and retry
               ONCE against the new text; a second loss is reported, not forced */
            failure = { reason: 'revision-race', stale: true };
        }
    }
    if (!noteDoc || !appliedDoc) {
        const stale = failure?.stale === true || failure?.reason === 'note-trashed';
        await Proposal.updateOne({ _id: id, status: 'approved' }, {
            $set: {
                status: stale ? 'stale' : 'pending',
                decidedBy: null,
                decidedAt: null,
                decisionReason: '',
            },
            $push: {
                history: { action: 'stale', by: actor.id, at: new Date(), note: failure?.reason ?? 'apply-failed' },
            },
        });
        throw new ApiError(409, stale
            ? 'این پیشنهاد دیگر روی متن فعلی جزوه قابل اعمال نیست؛ متن تغییر کرده است. لطفاً پیشنهاد را ببینید و رد کنید.'
            : 'اعمال این پیشنهاد ممکن نشد؛ جزوه بدون تغییر ماند.', { code: stale ? 'proposal_stale' : 'apply_failed', reason: failure?.reason ?? 'unknown' });
    }
    /* propagation: a LIVE room receives the approved document as a system
       restore, exactly like version restore, so connected editors reconcile
       instead of flushing the pre-approval state back over it. */
    try {
        const { getRoom, applySystemRestore } = await import('../../collab/rooms.js');
        const room = getRoom(String(noteDoc._id));
        if (room) {
            applySystemRestore(room, appliedDoc);
            const { broadcastRestored } = await import('../../collab/hub.js');
            broadcastRestored(String(noteDoc._id), appliedDoc);
        }
    }
    catch (err) {
        /* the note is already canonical; a room that refused the same document
           is logged rather than turning a successful approval into a failure */
        console.error('[proposals] room propagation failed:', err.message);
    }
    await Proposal.updateOne({ _id: id }, { $set: { appliedRevision: noteDoc.revision } });
    return {
        proposal: await getProposal(actor, id),
        noteId: String(noteDoc._id),
        noteRevision: noteDoc.revision,
    };
}
export async function previewProposal(actor, id) {
    const row = await Proposal.findById(id);
    if (!row)
        throw new ApiError(404, 'پیشنهاد یافت نشد.');
    const ctx = await loadNoteFor(String(row.noteId), actor.id, 'read');
    const op = row.operation;
    const res = applyOperation(ctx.note.content, op);
    const path = op.kind === 'node.setAttrs' ? op.path : op.target.path;
    const beforeText = nodeText(ctx.note.content, path) ?? '';
    const afterText = res.ok ? nodeText(res.doc, path) ?? '' : '';
    return {
        id: String(row._id),
        status: row.status,
        applicable: res.ok,
        stale: !res.ok && res.stale === true,
        reason: res.ok ? null : res.reason,
        operationLabel: describeOperation(op),
        beforeText,
        afterText,
        noteRevision: ctx.note.revision ?? 0,
    };
}
/** parse a body operation with a Persian error instead of a zod dump */
export function parseOperation(value) {
    const parsed = operationSchema.safeParse(value);
    if (!parsed.success) {
        const first = parsed.error.issues[0];
        throw new ApiError(400, first?.message ? `تغییر پیشنهادی معتبر نیست: ${first.message}` : 'تغییر پیشنهادی معتبر نیست.');
    }
    return parsed.data;
}
