import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
import {
  authorize,
  canManageTarget,
  getMembership,
  roleHasPermission,
} from '../services/groups/permissions.js';
import {
  createGroup,
  listMyGroups,
  getGroupForUser,
  updateGroup,
  deleteGroup,
  listMembers,
  setMemberRole,
  removeMember,
} from '../services/groups/groupService.js';
import type { GroupRole } from '../models/GroupMembership.js';
import { Note } from '../models/Note.js';
import { CURRENT_DOCUMENT_SCHEMA_VERSION } from '../services/document/schemaVersion.js';
import {
  documentValidationMessage,
  documentValidationStatus,
  validateDocument,
} from '../services/document/documentContract.js';
import { emitGroupEvent } from '../services/groups/groupEvents.js';
import {
  createInvite,
  listInvites,
  revokeInvite,
  getInvitePreview,
  joinByInvite,
  joinOpenGroup,
  inviteUserByUsername,
  listMyInvitations,
  respondInvitation,
} from '../services/groups/groupInviteService.js';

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

const roleSchema = z.object({
  // 'owner' is NOT settable — owner protection. 'reviewer' is the review
  // workflow's read+propose+approve role (never direct editing).
  role: z.enum(['admin', 'reviewer', 'member']),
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

function requireId(value: string | undefined): string {
  const parsed = ID.safeParse(value ?? '');
  if (!parsed.success) throw new ApiError(400, 'شناسه وارد شده نامعتبر است.');
  return parsed.data;
}

/* ── POST /groups — create (§3: atomic group + owner membership) ──────── */
router.post(
  '/',
  asyncHandler(async (req: AuthRequest, res) => {
    const data = createSchema.parse(req.body);
    const group = await createGroup(req.user!.id, data);
    emitGroupEvent('group.created', req.user!.id, group.id, { name: group.name });
    res.status(201).json({ group });
  })
);

/* ── GET /groups/invitations — the caller's PENDING invitations ─────────
     Declared BEFORE /:groupId so the literal path never falls into the
     parametric route (→ 400 on a malformed ObjectId). */
router.get(
  '/invitations',
  asyncHandler(async (req: AuthRequest, res) => {
    res.json({ invitations: await listMyInvitations(req.user!.id) });
  })
);

/* ── GET /groups/join/:token — invite-link preview (auth-gated app) ───── */
router.get(
  '/join/:token',
  asyncHandler(async (req: AuthRequest, res) => {
    const token = TOKEN.parse(req.params.token);
    res.json({ preview: await getInvitePreview(token, req.user!.id) });
  })
);

/* ── POST /groups/join/:token — join through an active invite link ────── */
router.post(
  '/join/:token',
  asyncHandler(async (req: AuthRequest, res) => {
    const token = TOKEN.parse(req.params.token);
    /* the service emits group.member.joined itself — no double-fire here */
    res.json(await joinByInvite(token, req.user!.id));
  })
);

/* ── GET /groups — My Groups (active memberships only) ────────────────── */
router.get(
  '/',
  asyncHandler(async (req: AuthRequest, res) => {
    const groups = await listMyGroups(req.user!.id);
    res.json({ groups });
  })
);

/* ── POST /groups/:groupId/join — self-join, only when joinPolicy='open' ─ */
router.post(
  '/:groupId/join',
  asyncHandler(async (req: AuthRequest, res) => {
    const groupId = requireId(req.params.groupId);
    /* the service emits group.member.joined itself — no double-fire here */
    res.json(await joinOpenGroup(groupId, req.user!.id));
  })
);

/* ── POST /groups/:groupId/invitations/accept — accept a direct invite ── */
router.post(
  '/:groupId/invitations/accept',
  asyncHandler(async (req: AuthRequest, res) => {
    const groupId = requireId(req.params.groupId);
    res.json(await respondInvitation(groupId, req.user!.id, true));
  })
);

/* ── POST /groups/:groupId/invitations/decline — decline a direct invite ─ */
router.post(
  '/:groupId/invitations/decline',
  asyncHandler(async (req: AuthRequest, res) => {
    const groupId = requireId(req.params.groupId);
    res.json(await respondInvitation(groupId, req.user!.id, false));
  })
);

/* ── GET /groups/:groupId — requires active membership + group.view ───── */
router.get(
  '/:groupId',
  asyncHandler(async (req: AuthRequest, res) => {
    const groupId = requireId(req.params.groupId);
    const group = await getGroupForUser(groupId, req.user!.id);
    res.json({ group });
  })
);

/* ── PATCH /groups/:groupId — group.manageSettings ────────────────────── */
router.patch(
  '/:groupId',
  asyncHandler(async (req: AuthRequest, res) => {
    const groupId = requireId(req.params.groupId);
    const data = updateSchema.parse(req.body);
    await authorize(groupId, req.user!.id, 'group.manageSettings');
    const group = await updateGroup(groupId, req.user!.id, data);
    emitGroupEvent('group.updated', req.user!.id, groupId, { fields: Object.keys(data) });
    res.json({ group });
  })
);

/* ═══════════════════════════════════════════════════════════════════════
   Invitation links — any ACTIVE member holds group.inviteMembers, so the
   whole flow is member-facing; the service still narrows plain members to
   their OWN links for listing/revocation.
   ═══════════════════════════════════════════════════════════════════════ */

/* ── POST /groups/:groupId/invites — mint a shareable invite link ─────── */
router.post(
  '/:groupId/invites',
  asyncHandler(async (req: AuthRequest, res) => {
    const groupId = requireId(req.params.groupId);
    const data = createInviteSchema.parse(req.body ?? {});
    await authorize(groupId, req.user!.id, 'group.inviteMembers');
    const invite = await createInvite(groupId, req.user!.id, data);
    emitGroupEvent('group.invitation.sent', req.user!.id, groupId, { via: 'link' });
    res.status(201).json({ invite });
  })
);

/* ── GET /groups/:groupId/invites — the links this viewer may manage ──── */
router.get(
  '/:groupId/invites',
  asyncHandler(async (req: AuthRequest, res) => {
    const groupId = requireId(req.params.groupId);
    const actor = await authorize(groupId, req.user!.id, 'group.inviteMembers');
    res.json({ invites: await listInvites(groupId, { id: req.user!.id, role: actor.role }) });
  })
);

/* ── DELETE /groups/:groupId/invites/:inviteId — revoke a link ────────── */
router.delete(
  '/:groupId/invites/:inviteId',
  asyncHandler(async (req: AuthRequest, res) => {
    const groupId = requireId(req.params.groupId);
    const inviteId = requireId(req.params.inviteId);
    const actor = await authorize(groupId, req.user!.id, 'group.inviteMembers');
    await revokeInvite(groupId, inviteId, { id: req.user!.id, role: actor.role });
    res.json({ ok: true });
  })
);

/* ── POST /groups/:groupId/invites/direct — invite a user by @username ── */
router.post(
  '/:groupId/invites/direct',
  asyncHandler(async (req: AuthRequest, res) => {
    const groupId = requireId(req.params.groupId);
    const { username } = directInviteSchema.parse(req.body);
    await authorize(groupId, req.user!.id, 'group.inviteMembers');
    const result = await inviteUserByUsername(groupId, req.user!.id, username);
    res.json(result);
  })
);

/* ── DELETE /groups/:groupId — group.delete (owner-only) ──────────────── */
router.delete(
  '/:groupId',
  asyncHandler(async (req: AuthRequest, res) => {
    const groupId = requireId(req.params.groupId);
    await authorize(groupId, req.user!.id, 'group.delete');
    await deleteGroup(groupId);
    emitGroupEvent('group.deleted', req.user!.id, groupId, {});
    res.json({ ok: true });
  })
);

/* ── GET /groups/:groupId/members — group.view ────────────────────────── */
router.get(
  '/:groupId/members',
  asyncHandler(async (req: AuthRequest, res) => {
    const groupId = requireId(req.params.groupId);
    await authorize(groupId, req.user!.id, 'group.view');
    const members = await listMembers(groupId);
    res.json({ members });
  })
);

/* ── PATCH /groups/:groupId/members/:userId — group.manageRoles ───────── */
router.patch(
  '/:groupId/members/:userId',
  asyncHandler(async (req: AuthRequest, res) => {
    const groupId = requireId(req.params.groupId);
    const userId = requireId(req.params.userId);
    const { role } = roleSchema.parse(req.body);

    const actor = await authorize(groupId, req.user!.id, 'group.manageRoles');
    const target = await getMembership(groupId, userId);
    if (!target) throw new ApiError(404, 'عضو یافت نشد.');

    /* owner protection + admin hierarchy, decided in ONE place */
    if (!canManageTarget(actor.role, target.role as GroupRole, userId, req.user!.id)) {
      throw new ApiError(403, 'شما اجازه تغییر نقش این عضو را ندارید.');
    }
    if (!roleHasPermission(actor.role, 'group.manageRoles')) {
      throw new ApiError(403, 'شما اجازه تغییر نقش این عضو را ندارید.');
    }

    const member = await setMemberRole(groupId, userId, role as GroupRole, req.user!.id);
    emitGroupEvent('group.member.roleChanged', req.user!.id, groupId, { userId, role });
    res.json({ member });
  })
);

/* ── DELETE /groups/:groupId/members/:userId — group.manageMembers ────── */
router.delete(
  '/:groupId/members/:userId',
  asyncHandler(async (req: AuthRequest, res) => {
    const groupId = requireId(req.params.groupId);
    const userId = requireId(req.params.userId);

    const actor = await authorize(groupId, req.user!.id, 'group.manageMembers');
    const target = await getMembership(groupId, userId);
    if (!target) throw new ApiError(404, 'عضو یافت نشد.');

    if (!canManageTarget(actor.role, target.role as GroupRole, userId, req.user!.id)) {
      throw new ApiError(403, 'شما اجازه حذف این عضو را ندارید.');
    }

    const selfRemoval = userId === req.user!.id;
    const result = await removeMember(groupId, userId, req.user!.id, !selfRemoval);
    if (!selfRemoval) {
      emitGroupEvent('group.member.removed', req.user!.id, groupId, { userId });
    }
    res.json({ ok: true, member: result });
  })
);

/* ═══════════════════════════════════════════════════════════════════════
   Group notes (جزوه گروهی) — a Note with groupId. Same Note domain as
   personal notes; group membership is the access boundary (checked HERE,
   once per request — never by the client).
   ═══════════════════════════════════════════════════════════════════════ */

/** list group notes — every ACTIVE member can read (group.view) */
router.get(
  '/:groupId/notes',
  asyncHandler(async (req: AuthRequest, res) => {
    const groupId = requireId(req.params.groupId);
    await authorize(groupId, req.user!.id, 'group.view');
    const notes = await Note.find({ groupId, trashed: false })
      .sort({ updatedAt: -1 })
      .populate('tags')
      .populate('subjectId', 'name color parentId')
      .limit(500);
    res.json({ notes });
  })
);

/** create a group note — members+ (group.createNote). userId is the CREATOR
 *  (personal subjects/tags still reference their owner's own sets). */
router.post(
  '/:groupId/notes',
  asyncHandler(async (req: AuthRequest, res) => {
    const groupId = requireId(req.params.groupId);
    await authorize(groupId, req.user!.id, 'group.createNote');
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

    const content = data.content ?? { type: 'doc', content: [{ type: 'paragraph' }] };
    const documentCheck = validateDocument(CURRENT_DOCUMENT_SCHEMA_VERSION, content);
    if (!documentCheck.ok) {
      throw new ApiError(documentValidationStatus(documentCheck.code), documentValidationMessage(documentCheck.code), {
        code: documentCheck.code,
        reason: documentCheck.reason,
      });
    }
    const note = await Note.create({
      userId: req.user!.id,
      groupId,
      title: data.title || 'جزوه گروهی بدون عنوان',
      chapter: data.chapter ?? '',
      section: data.section ?? '',
      content,
      schemaVersion: CURRENT_DOCUMENT_SCHEMA_VERSION,
      html: data.html ?? '',
      plainText: data.plainText ?? '',
    });
    res.status(201).json({ note });
  })
);

export default router;
