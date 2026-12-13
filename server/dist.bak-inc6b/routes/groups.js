import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
import { authorize, canManageTarget, getMembership, roleHasPermission, } from '../services/groups/permissions.js';
import { createGroup, listMyGroups, getGroupForUser, updateGroup, deleteGroup, listMembers, setMemberRole, removeMember, } from '../services/groups/groupService.js';
import { createSuggestion, createTextEntry, listSubmissions, reviewSubmission, } from '../services/groups/submissionService.js';
import { applyProposal, createProposal, getProposal, listProposals, rejectProposal, withdrawProposal, } from '../services/proposals/proposalService.js';
import { createProposalSchema, proposalDecisionSchema, proposalQuerySchema, } from '../services/proposals/schema.js';
import { Note } from '../models/Note.js';
import { emitGroupEvent } from '../services/groups/groupEvents.js';
import { createInvite, listInvites, revokeInvite, getInvitePreview, joinByInvite, joinOpenGroup, inviteUserByUsername, listMyInvitations, respondInvitation, } from '../services/groups/groupInviteService.js';
const router = Router();
router.use(requireAuth);
/* ── validation (§8) — zod, matching the existing app conventions ──────── */
const AVATAR_SCHEMA = z
    .string()
    .regex(/^data:image\/(png|jpeg|webp);base64,/, 'قالب تصویر پشتیبانی نمی‌شود')
    .refine((v) => Buffer.byteLength(v, 'utf8') <= 150 * 1024, 'حجم تصویر باید کمتر از ۱۵۰ کیلوبایت باشد');
/* hex accent color (#rgb/#rrggbb) — null resets to the system accent */
const ACCENT_SCHEMA = z
    .string()
    .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'رنگ باید به فرمت HEX باشد')
    .nullable()
    .optional();
const createSchema = z.object({
    name: z.string().trim().min(2, 'نام گروه باید حداقل ۲ حرف باشد').max(80),
    description: z.string().max(500).optional(),
    avatar: AVATAR_SCHEMA.nullable().optional(),
    accentColor: ACCENT_SCHEMA,
});
/* security model (تنظیمات امنیتی) — whitelist enums; the service projects
   them into the settings bag; defaults stay 'invite'/'members' (safe) */
const joinPolicySchema = z.enum(['invite', 'open']).optional();
const contentPolicySchema = z.enum(['members', 'public']).optional();
const updateSchema = z
    .object({
    name: z.string().trim().min(2, 'نام گروه باید حداقل ۲ حرف باشد').max(80).optional(),
    description: z.string().max(500).optional(),
    avatar: AVATAR_SCHEMA.nullable().optional(),
    accentColor: ACCENT_SCHEMA,
    joinPolicy: joinPolicySchema,
    contentPolicy: contentPolicySchema,
})
    .refine((d) => Object.keys(d).length > 0, { message: 'داده‌ای برای بروزرسانی ارسال نشده است.' });
/* assignable roles — 'owner' is NOT settable (owner protection) */
const roleSchema = z.object({
    role: z.enum(['admin', 'editor', 'reviewer', 'contributor', 'member']),
});
/* ── invitations (§ دعوت به گروه) — link options + direct @username ── */
const TOKEN = z
    .string()
    .trim()
    .min(8, 'لینک دعوت نامعتبر است.')
    .max(64, 'لینک دعوت نامعتبر است.');
const createInviteSchema = z.object({
    /* null/omitted = never expires; capped at a year */
    expiresInHours: z.number().int().min(1).max(8760).nullable().optional(),
    /* null/omitted = unlimited joins; capped to keep links from becoming
       a mass-invite vector */
    maxUses: z.number().int().min(1).max(1000).nullable().optional(),
});
const directInviteSchema = z.object({
    /* exact handle match against the indexed partial-unique username */
    username: z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9_-]{3,24}$/, 'آیدی کاربر نامعتبر است'),
});
const ID = z
    .string()
    .refine((v) => mongoose.Types.ObjectId.isValid(v), 'شناسه وارد شده نامعتبر است.');
function requireId(value) {
    const parsed = ID.safeParse(value ?? '');
    if (!parsed.success)
        throw new ApiError(400, 'شناسه وارد شده نامعتبر است.');
    return parsed.data;
}
/* ── POST /groups — create (§3: atomic group + owner membership) ──────── */
router.post('/', asyncHandler(async (req, res) => {
    const data = createSchema.parse(req.body);
    const group = await createGroup(req.user.id, data);
    emitGroupEvent('group.created', req.user.id, group.id, { name: group.name });
    res.status(201).json({ group });
}));
/* ── GET /groups/invitations — the caller's PENDING invitations ─────────
     Declared BEFORE /:groupId so the literal path never falls into the
     parametric route (→ 400 on a malformed ObjectId). */
router.get('/invitations', asyncHandler(async (req, res) => {
    res.json({ invitations: await listMyInvitations(req.user.id) });
}));
/* ── GET /groups/join/:token — invite-link preview (auth-gated app) ───── */
router.get('/join/:token', asyncHandler(async (req, res) => {
    const token = TOKEN.parse(req.params.token);
    res.json({ preview: await getInvitePreview(token, req.user.id) });
}));
/* ── POST /groups/join/:token — join through an active invite link ────── */
router.post('/join/:token', asyncHandler(async (req, res) => {
    const token = TOKEN.parse(req.params.token);
    /* the service emits group.member.joined itself — no double-fire here */
    res.json(await joinByInvite(token, req.user.id));
}));
/* ── GET /groups — My Groups (active memberships only) ────────────────── */
router.get('/', asyncHandler(async (req, res) => {
    const groups = await listMyGroups(req.user.id);
    res.json({ groups });
}));
/* ── POST /groups/:groupId/join — self-join, only when joinPolicy='open' ─ */
router.post('/:groupId/join', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    /* the service emits group.member.joined itself — no double-fire here */
    res.json(await joinOpenGroup(groupId, req.user.id));
}));
/* ── POST /groups/:groupId/invitations/accept — accept a direct invite ── */
router.post('/:groupId/invitations/accept', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    res.json(await respondInvitation(groupId, req.user.id, true));
}));
/* ── POST /groups/:groupId/invitations/decline — decline a direct invite ─ */
router.post('/:groupId/invitations/decline', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    res.json(await respondInvitation(groupId, req.user.id, false));
}));
/* ── GET /groups/:groupId — requires active membership + group.view ───── */
router.get('/:groupId', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const group = await getGroupForUser(groupId, req.user.id);
    res.json({ group });
}));
/* ── PATCH /groups/:groupId — group.manageSettings ────────────────────── */
router.patch('/:groupId', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const data = updateSchema.parse(req.body);
    await authorize(groupId, req.user.id, 'group.manageSettings');
    const group = await updateGroup(groupId, req.user.id, data);
    emitGroupEvent('group.updated', req.user.id, groupId, { fields: Object.keys(data) });
    res.json({ group });
}));
/* ═══════════════════════════════════════════════════════════════════════
   Invitation links — any ACTIVE member holds group.inviteMembers, so the
   whole flow is member-facing; the service still narrows plain members to
   their OWN links for listing/revocation.
   ═══════════════════════════════════════════════════════════════════════ */
/* ── POST /groups/:groupId/invites — mint a shareable invite link ─────── */
router.post('/:groupId/invites', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const data = createInviteSchema.parse(req.body ?? {});
    await authorize(groupId, req.user.id, 'group.inviteMembers');
    const invite = await createInvite(groupId, req.user.id, data);
    emitGroupEvent('group.invitation.sent', req.user.id, groupId, { via: 'link' });
    res.status(201).json({ invite });
}));
/* ── GET /groups/:groupId/invites — the links this viewer may manage ──── */
router.get('/:groupId/invites', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const actor = await authorize(groupId, req.user.id, 'group.inviteMembers');
    res.json({ invites: await listInvites(groupId, { id: req.user.id, role: actor.role }) });
}));
/* ── DELETE /groups/:groupId/invites/:inviteId — revoke a link ────────── */
router.delete('/:groupId/invites/:inviteId', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const inviteId = requireId(req.params.inviteId);
    const actor = await authorize(groupId, req.user.id, 'group.inviteMembers');
    await revokeInvite(groupId, inviteId, { id: req.user.id, role: actor.role });
    res.json({ ok: true });
}));
/* ── POST /groups/:groupId/invites/direct — invite a user by @username ── */
router.post('/:groupId/invites/direct', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const { username } = directInviteSchema.parse(req.body);
    await authorize(groupId, req.user.id, 'group.inviteMembers');
    const result = await inviteUserByUsername(groupId, req.user.id, username);
    res.json(result);
}));
/* ── DELETE /groups/:groupId — group.delete (owner-only) ──────────────── */
router.delete('/:groupId', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    await authorize(groupId, req.user.id, 'group.delete');
    await deleteGroup(groupId);
    emitGroupEvent('group.deleted', req.user.id, groupId, {});
    res.json({ ok: true });
}));
/* ── GET /groups/:groupId/members — group.view ────────────────────────── */
router.get('/:groupId/members', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    await authorize(groupId, req.user.id, 'group.view');
    const members = await listMembers(groupId);
    res.json({ members });
}));
/* ── PATCH /groups/:groupId/members/:userId — group.manageRoles ───────── */
router.patch('/:groupId/members/:userId', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const userId = requireId(req.params.userId);
    const { role } = roleSchema.parse(req.body);
    const actor = await authorize(groupId, req.user.id, 'group.manageRoles');
    const target = await getMembership(groupId, userId);
    if (!target)
        throw new ApiError(404, 'عضو یافت نشد.');
    /* owner protection + admin hierarchy, decided in ONE place */
    if (!canManageTarget(actor.role, target.role, userId, req.user.id)) {
        throw new ApiError(403, 'شما اجازه تغییر نقش این عضو را ندارید.');
    }
    if (!roleHasPermission(actor.role, 'group.manageRoles')) {
        throw new ApiError(403, 'شما اجازه تغییر نقش این عضو را ندارید.');
    }
    const member = await setMemberRole(groupId, userId, role, req.user.id);
    emitGroupEvent('group.member.roleChanged', req.user.id, groupId, { userId, role });
    res.json({ member });
}));
/* ── DELETE /groups/:groupId/members/:userId — group.manageMembers ────── */
router.delete('/:groupId/members/:userId', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const userId = requireId(req.params.userId);
    const actor = await authorize(groupId, req.user.id, 'group.manageMembers');
    const target = await getMembership(groupId, userId);
    if (!target)
        throw new ApiError(404, 'عضو یافت نشد.');
    if (!canManageTarget(actor.role, target.role, userId, req.user.id)) {
        throw new ApiError(403, 'شما اجازه حذف این عضو را ندارید.');
    }
    const selfRemoval = userId === req.user.id;
    const result = await removeMember(groupId, userId, req.user.id, !selfRemoval);
    if (!selfRemoval) {
        emitGroupEvent('group.member.removed', req.user.id, groupId, { userId });
    }
    res.json({ ok: true, member: result });
}));
/* ═══════════════════════════════════════════════════════════════════════
   Group notes (جزوه گروهی) — a Note with groupId. Same Note domain as
   personal notes; group membership is the access boundary (checked HERE,
   once per request — never by the client).
   ═══════════════════════════════════════════════════════════════════════ */
/** list group notes — every ACTIVE member can read (group.view) */
router.get('/:groupId/notes', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    await authorize(groupId, req.user.id, 'group.view');
    const notes = await Note.find({ groupId, trashed: false })
        .sort({ updatedAt: -1 })
        .populate('tags')
        .populate('subjectId', 'name color parentId')
        .limit(500);
    res.json({ notes });
}));
/** create a group note — members+ (group.createNote). userId is the CREATOR
 *  (personal subjects/tags still reference their owner's own sets). */
router.post('/:groupId/notes', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    await authorize(groupId, req.user.id, 'group.createNote');
    const data = z
        .object({
        title: z.string().max(300).optional(),
        chapter: z.string().max(200).optional(),
        section: z.string().max(200).optional(),
        content: z.record(z.unknown()).optional(),
        html: z.string().optional(),
        plainText: z.string().optional(),
    })
        .parse(req.body);
    const note = await Note.create({
        userId: req.user.id,
        groupId,
        title: data.title || 'جزوه گروهی بدون عنوان',
        chapter: data.chapter ?? '',
        section: data.section ?? '',
        content: data.content ?? { type: 'doc', content: [{ type: 'paragraph' }] },
        html: data.html ?? '',
        plainText: data.plainText ?? '',
    });
    res.status(201).json({ note });
}));
/* ═══════════════════════════════════════════════════════════════════════
   The two restricted desks (میز تایپ / ویراستاری علمی).

   A submission is an ADDITIVE row: it can never edit or create a note. The
   note's own read/write rules stay in routes/notes.ts + collab/auth.ts, so a
   contributor and a reviewer remain read-only on the document by construction
   (their roles do not hold group.editAnyNote).
   ═══════════════════════════════════════════════════════════════════════ */
const textEntrySchema = z.object({
    kind: z.literal('text'),
    title: z.string().trim().max(120).optional(),
    body: z
        .string()
        .trim()
        .min(1, 'متنی برای ارسال نوشته نشده است.')
        .max(8000, 'متن حداکثر ۸۰۰۰ نویسه است.'),
    noteId: ID.optional(),
});
const suggestionSchema = z.object({
    kind: z.literal('suggestion'),
    noteId: z
        .string()
        .refine((v) => mongoose.Types.ObjectId.isValid(v), 'جزوهٔ هدف را انتخاب کنید.'),
    quote: z
        .string()
        .trim()
        .min(1, 'بخشی که باید اصلاح شود را بنویسید.')
        .max(500, 'متن موردنظر حداکثر ۵۰۰ نویسه است.'),
    proposal: z.string().trim().max(4000).optional(),
    rationale: z.string().trim().max(1000).optional(),
});
const submissionSchema = z.discriminatedUnion('kind', [textEntrySchema, suggestionSchema]);
const submissionQuerySchema = z.object({
    noteId: ID.optional(),
    kind: z.enum(['text', 'suggestion']).optional(),
});
/* ── POST /groups/:groupId/submissions — typing desk OR review box ───────
   The permission follows the KIND: type-only members hold group.submitText,
   scientific editors hold group.review. Neither can edit the note. */
router.post('/:groupId/submissions', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const data = submissionSchema.parse(req.body);
    await authorize(groupId, req.user.id, data.kind === 'text' ? 'group.submitText' : 'group.review');
    const submission = data.kind === 'text'
        ? await createTextEntry(groupId, req.user.id, {
            title: data.title,
            body: data.body,
            noteId: data.noteId ?? null,
        })
        : await createSuggestion(groupId, req.user.id, {
            noteId: data.noteId,
            quote: data.quote,
            proposal: data.proposal,
            rationale: data.rationale,
        });
    emitGroupEvent('group.submission.created', req.user.id, groupId, { kind: submission.kind });
    res.status(201).json({ submission });
}));
/* ── GET /groups/:groupId/submissions ───────────────────────────────────
   Triage holders see the group inbox; everyone else sees their OWN rows. */
router.get('/:groupId/submissions', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const query = submissionQuerySchema.parse(req.query ?? {});
    const membership = await authorize(groupId, req.user.id, 'group.view');
    const canSeeAll = roleHasPermission(membership.role, 'group.manageSubmissions');
    res.json({
        submissions: await listSubmissions(groupId, {
            viewerId: req.user.id,
            canSeeAll,
            noteId: query.noteId ?? null,
            kind: query.kind ?? null,
        }),
        canSeeAll,
    });
}));
/* ── PATCH /groups/:groupId/submissions/:submissionId — accept / reject ─ */
const reviewSchema = z.object({
    status: z.enum(['accepted', 'rejected']),
    reviewNote: z.string().trim().max(1000).optional(),
});
router.patch('/:groupId/submissions/:submissionId', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const submissionId = requireId(req.params.submissionId);
    const data = reviewSchema.parse(req.body);
    await authorize(groupId, req.user.id, 'group.manageSubmissions');
    const submission = await reviewSubmission(groupId, submissionId, req.user.id, data);
    emitGroupEvent('group.submission.reviewed', req.user.id, groupId, { status: data.status });
    res.json({ submission });
}));
/* ═══════════════════════════════════════════════════════════════════════
   ACTIONABLE PROPOSALS (scientific editing → apply)

   A proposal is a typed operation with a stable target. Creation only
   validates/dry-runs; the decision endpoint is the single path that may
   mutate the canonical note (revision-guarded, single-flight, audited).
   Staged rollout: the whole surface stays hidden unless the server sets
   PROPOSALS_ENABLED=true — deploying the foundation cannot change any
   existing user flow.
   ═══════════════════════════════════════════════════════════════════════ */
const proposalsEnabled = () => (process.env.PROPOSALS_ENABLED ?? 'false').toLowerCase() === 'true';
router.use('/:groupId/proposals', (_req, _res, next) => {
    if (proposalsEnabled())
        return next();
    next(new ApiError(404, 'مسیر درخواستی یافت نشد.'));
});
/* ── POST /groups/:groupId/proposals — author an actionable proposal ──── */
router.post('/:groupId/proposals', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const data = createProposalSchema.parse(req.body);
    await authorize(groupId, req.user.id, 'group.proposal.create');
    const proposal = await createProposal(groupId, req.user.id, data);
    emitGroupEvent('group.proposal.created', req.user.id, groupId, {
        proposalId: proposal.id,
        noteId: proposal.noteId,
        op: proposal.op.type,
    });
    res.status(201).json({ proposal });
}));
/* ── GET /groups/:groupId/proposals — review queue or my proposals ────── */
router.get('/:groupId/proposals', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const query = proposalQuerySchema.parse(req.query ?? {});
    const membership = await authorize(groupId, req.user.id, 'group.view');
    const canReview = roleHasPermission(membership.role, 'group.proposal.apply');
    res.json({
        proposals: await listProposals(groupId, req.user.id, {
            canSeeAll: canReview,
            noteId: query.noteId ?? null,
            status: query.status ?? null,
        }),
        canReview,
    });
}));
/* ── GET /groups/:groupId/proposals/:proposalId — details + live preview ─ */
router.get('/:groupId/proposals/:proposalId', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const proposalId = requireId(req.params.proposalId);
    const membership = await authorize(groupId, req.user.id, 'group.view');
    const canReview = roleHasPermission(membership.role, 'group.proposal.apply');
    res.json({ proposal: await getProposal(groupId, proposalId, req.user.id, canReview), canReview });
}));
/* ── POST /groups/:groupId/proposals/:proposalId/withdraw — author only ── */
router.post('/:groupId/proposals/:proposalId/withdraw', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const proposalId = requireId(req.params.proposalId);
    await authorize(groupId, req.user.id, 'group.view');
    const proposal = await withdrawProposal(groupId, proposalId, req.user.id);
    emitGroupEvent('group.proposal.withdrawn', req.user.id, groupId, { proposalId: proposal.id });
    res.json({ proposal });
}));
/* ── POST /groups/:groupId/proposals/:proposalId/decision — apply/reject ─ */
router.post('/:groupId/proposals/:proposalId/decision', asyncHandler(async (req, res) => {
    const groupId = requireId(req.params.groupId);
    const proposalId = requireId(req.params.proposalId);
    const data = proposalDecisionSchema.parse(req.body);
    await authorize(groupId, req.user.id, 'group.proposal.apply');
    const proposal = data.decision === 'apply'
        ? await applyProposal(groupId, proposalId, req.user.id)
        : await rejectProposal(groupId, proposalId, req.user.id, data.reviewNote ?? '');
    emitGroupEvent(data.decision === 'apply' ? 'group.proposal.applied' : 'group.proposal.rejected', req.user.id, groupId, { proposalId: proposal.id, noteId: proposal.noteId, revision: proposal.appliedRevision });
    res.json({ proposal });
}));
export default router;
