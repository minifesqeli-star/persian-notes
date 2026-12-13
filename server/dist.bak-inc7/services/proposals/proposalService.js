/* ═══════════════════════════════════════════════════════════════════════
   Proposal service — the ONLY writer of actionable proposals and the only
   path that may apply one to a canonical note.

   Guarantees:
     · creation never mutates the note (it only dry-runs the operation),
     · apply is single-flight per proposal (atomic pending → applying claim),
     · apply is revision-guarded for notes without a live room, and goes
       through the room's SYSTEM replacement when collaboration is live, so
       connected editors converge instead of being overwritten later,
     · a stale target (text changed under the proposal) is refused and the
       row is marked `stale` — never applied to the wrong passage,
     · nobody may approve or reject their own proposal.
   ═══════════════════════════════════════════════════════════════════════ */
import mongoose from 'mongoose';
import { ApiError } from '../../middleware/error.js';
import { Proposal } from '../../models/Proposal.js';
import { Note } from '../../models/Note.js';
import { applyOpToDoc } from './docOps.js';
import { getRoom, applySystemRestore, persistRoom } from '../../collab/rooms.js';
import { broadcastSystemUpdate } from '../../collab/hub.js';
import { docJsonFromYRoom } from '../../collab/roomDoc.js';
import { plainTextOf, wordCountOf } from '../../collab/docJson.js';
import { maybeCreateVersion } from '../../routes/notes.js';
function authorOf(row) {
    const author = row.authorId;
    return {
        id: String(author?._id ?? row.authorId),
        name: author?.name ?? 'کاربر حذف‌شده',
        avatar: author?.avatar ?? null,
    };
}
function toPublic(row, viewerId, preview = null) {
    const note = row.noteId;
    const author = authorOf(row);
    return {
        id: String(row._id),
        noteId: String(note?._id ?? row.noteId),
        noteTitle: note?.title ?? null,
        status: row.status,
        rationale: row.rationale ?? '',
        op: row.op,
        target: {
            pageId: row.target.pageId,
            blockPath: row.target.blockPath,
            from: row.target.from,
            to: row.target.to,
            expected: row.target.expected,
        },
        baseRevision: row.baseRevision ?? 0,
        appliedRevision: row.appliedRevision ?? null,
        author,
        reviewNote: row.reviewNote ?? '',
        reviewedAt: row.reviewedAt ? new Date(row.reviewedAt).toISOString() : null,
        createdAt: new Date(row.createdAt).toISOString(),
        updatedAt: new Date(row.updatedAt).toISOString(),
        mine: author.id === viewerId,
        preview,
    };
}
async function populate(id) {
    const row = await Proposal.findById(id)
        .populate('authorId', 'name avatar')
        .populate('noteId', 'title')
        .lean();
    if (!row)
        throw new ApiError(404, 'این پیشنهاد پیدا نشد.');
    return row;
}
/** the canonical document right now: the live room wins over the persisted
 *  copy while it exists (the room is the merge point during collaboration). */
function currentDoc(note) {
    const room = getRoom(String(note._id));
    if (room) {
        const projected = docJsonFromYRoom(room);
        if (projected)
            return projected;
    }
    return (note.content ?? {});
}
async function loadGroupNote(noteId, groupId) {
    const note = await Note.findById(noteId).select('groupId content revision trashed title');
    if (!note || note.trashed || String(note.groupId ?? '') !== groupId) {
        throw new ApiError(404, 'جزوهٔ هدف پیدا نشد.');
    }
    return note;
}
function previewOf(doc, target, op) {
    try {
        const outcome = applyOpToDoc(doc, target, op);
        return { before: outcome.before, after: outcome.after, stale: false, reason: null };
    }
    catch (err) {
        const code = err?.meta?.code;
        return {
            before: '',
            after: '',
            stale: code === 'proposal_stale',
            reason: err instanceof ApiError ? err.message : 'پیش‌نمایش ممکن نیست.',
        };
    }
}
export async function createProposal(groupId, userId, input) {
    const note = await loadGroupNote(input.noteId, groupId);
    const doc = currentDoc(note);
    /* Dry-run against the real document: a proposal that cannot be applied is
       never stored. This also validates bounds, block support and `expected`. */
    const draft = { ...input.target, fingerprint: '' };
    const outcome = applyOpToDoc(doc, draft, input.op);
    const created = await Proposal.create({
        groupId,
        noteId: note._id,
        authorId: userId,
        target: { ...input.target, fingerprint: outcome.fingerprint },
        op: input.op,
        rationale: (input.rationale ?? '').trim(),
        baseRevision: note.revision ?? 0,
        status: 'pending',
    });
    const row = await populate(created._id);
    return toPublic(row, userId, previewOf(doc, row.target, row.op));
}
export async function listProposals(groupId, viewerId, opts) {
    const filter = { groupId };
    if (!opts.canSeeAll)
        filter.authorId = viewerId;
    if (opts.noteId)
        filter.noteId = opts.noteId;
    if (opts.status)
        filter.status = opts.status;
    const rows = await Proposal.find(filter)
        .sort({ createdAt: -1 })
        .limit(200)
        .populate('authorId', 'name avatar')
        .populate('noteId', 'title content')
        .lean();
    const docs = new Map();
    return rows.map((row) => {
        const note = row.noteId;
        const noteKey = String(note?._id ?? row.noteId);
        if (!docs.has(noteKey)) {
            /* preview against the LIVE room when one exists — the editor queue
               must not describe a document that is already older than the one
               the reviewers are looking at */
            docs.set(noteKey, currentDoc({ _id: noteKey, content: note?.content ?? {} }));
        }
        return toPublic(row, viewerId, previewOf(docs.get(noteKey), row.target, row.op));
    });
}
export async function getProposal(groupId, proposalId, viewerId, canSeeAll) {
    const row = await populate(proposalId);
    if (String(row.groupId) !== groupId)
        throw new ApiError(404, 'این پیشنهاد پیدا نشد.');
    if (!canSeeAll && authorOf(row).id !== viewerId) {
        throw new ApiError(403, 'شما به این پیشنهاد دسترسی ندارید.');
    }
    const note = await Note.findById(row.noteId).select('content');
    const doc = note ? currentDoc(note) : {};
    return toPublic(row, viewerId, previewOf(doc, row.target, row.op));
}
export async function withdrawProposal(groupId, proposalId, actorId) {
    const row = await Proposal.findOne({ _id: proposalId, groupId });
    if (!row)
        throw new ApiError(404, 'این پیشنهاد پیدا نشد.');
    if (String(row.authorId) !== actorId)
        throw new ApiError(403, 'فقط نویسندهٔ پیشنهاد می‌تواند آن را پس بگیرد.');
    if (row.status !== 'pending')
        throw new ApiError(409, 'این پیشنهاد دیگر قابل پس‌گرفتن نیست.');
    row.status = 'withdrawn';
    await row.save();
    return toPublic(await populate(row._id), actorId);
}
export async function rejectProposal(groupId, proposalId, actorId, reviewNote = '') {
    const row = await Proposal.findOne({ _id: proposalId, groupId });
    if (!row)
        throw new ApiError(404, 'این پیشنهاد پیدا نشد.');
    if (String(row.authorId) === actorId) {
        throw new ApiError(403, 'پیشنهاد خودتان را نمی‌توانید رد کنید؛ آن را پس بگیرید.');
    }
    if (row.status !== 'pending')
        throw new ApiError(409, 'این پیشنهاد قبلاً بررسی شده است.');
    row.status = 'rejected';
    row.reviewNote = reviewNote.trim().slice(0, 1000);
    row.reviewedBy = new mongoose.Types.ObjectId(actorId);
    row.reviewedAt = new Date();
    await row.save();
    return toPublic(await populate(row._id), actorId);
}
/**
 * Apply an approved proposal to the canonical note.
 * Idempotent: re-applying an applied proposal returns it unchanged.
 */
export async function applyProposal(groupId, proposalId, actorId) {
    const existing = await Proposal.findOne({ _id: proposalId, groupId });
    if (!existing)
        throw new ApiError(404, 'این پیشنهاد پیدا نشد.');
    if (existing.status === 'applied')
        return toPublic(await populate(existing._id), actorId);
    if (String(existing.authorId) === actorId) {
        throw new ApiError(403, 'پیشنهاد خودتان را نمی‌توانید تأیید و اعمال کنید.');
    }
    if (existing.status !== 'pending') {
        throw new ApiError(409, 'این پیشنهاد دیگر قابل اعمال نیست.');
    }
    /* single-flight claim: two concurrent approvals can never both apply */
    const claim = await Proposal.findOneAndUpdate({ _id: proposalId, groupId, status: 'pending' }, { $set: { status: 'applying', lockedAt: new Date() } }, { new: true });
    if (!claim) {
        const row = await Proposal.findById(proposalId);
        if (row?.status === 'applied')
            return toPublic(await populate(row._id), actorId);
        throw new ApiError(409, 'این پیشنهاد همین حالا در حال بررسی است.');
    }
    try {
        const note = await Note.findById(claim.noteId).select('content revision trashed title groupId');
        if (!note || note.trashed)
            throw new ApiError(409, 'جزوهٔ هدف حذف یا جابه‌جا شده است.');
        if (String(note.groupId ?? '') !== groupId)
            throw new ApiError(409, 'این پیشنهاد به این گروه تعلق ندارد.');
        const target = claim.target;
        const op = claim.op;
        const room = getRoom(String(note._id));
        const doc = room ? (docJsonFromYRoom(room) ?? currentDoc(note)) : currentDoc(note);
        const outcome = applyOpToDoc(doc, target, op);
        let newRevision;
        if (room) {
            /* SYSTEM replacement into the live room — exactly the version-restore
               path: the update is fanned out to connected editors so their bound
               fragments converge, then the room's generation-guarded flush
               persists the new canonical state. */
            const update = applySystemRestore(room, outcome.doc);
            broadcastSystemUpdate(String(note._id), update);
            await persistRoom(room);
            const fresh = await Note.findById(note._id).select('revision');
            newRevision = fresh?.revision ?? (note.revision ?? 0);
        }
        else {
            const res = await Note.updateOne({ _id: note._id, trashed: { $ne: true }, revision: note.revision ?? 0 }, {
                $set: {
                    content: outcome.doc,
                    html: '',
                    plainText: plainTextOf(outcome.doc),
                    wordCount: wordCountOf(outcome.doc),
                },
                $inc: { revision: 1 },
            });
            if (res.modifiedCount === 0) {
                throw new ApiError(409, 'جزوه هم‌زمان تغییر کرد؛ پیشنهاد دوباره بررسی شود.', { code: 'note_conflict' });
            }
            newRevision = (note.revision ?? 0) + 1;
        }
        await maybeCreateVersion(String(note._id), actorId, note.title, outcome.doc, '', wordCountOf(outcome.doc), 'اعمال پیشنهاد ویراستاری', true);
        claim.status = 'applied';
        claim.appliedRevision = newRevision;
        claim.reviewedBy = new mongoose.Types.ObjectId(actorId);
        claim.reviewedAt = new Date();
        claim.lockedAt = null;
        await claim.save();
        return toPublic(await populate(claim._id), actorId, {
            before: outcome.before,
            after: outcome.after,
            stale: false,
            reason: null,
        });
    }
    catch (err) {
        const latest = await Proposal.findById(proposalId);
        if (latest && latest.status === 'applying') {
            const stale = err instanceof ApiError && err.meta?.code === 'proposal_stale';
            latest.status = stale ? 'stale' : 'pending';
            latest.lockedAt = null;
            if (stale) {
                latest.reviewedBy = new mongoose.Types.ObjectId(actorId);
                latest.reviewedAt = new Date();
            }
            await latest.save();
        }
        throw err;
    }
}
