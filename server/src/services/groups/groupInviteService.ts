import crypto from 'node:crypto';
import { GroupInvite, type IGroupInvite } from '../../models/GroupInvite.js';
import { Group, readSecuritySettings, type IGroup } from '../../models/Group.js';
import { GroupMembership, type GroupRole } from '../../models/GroupMembership.js';
import { User } from '../../models/User.js';
import { Notification } from '../../models/Notification.js';
import { ApiError } from '../../middleware/error.js';
import {
  activateMembership,
  countActiveMembers,
  getGroupForUser,
  type PublicGroup,
} from './groupService.js';
import { emitGroupEvent } from './groupEvents.js';

/* ═══════════════════════════════════════════════════════════════════════
   Group invitation service — three ways into a group, all landing on the
   SAME membership invariant (one row per user, status transitions):
     1. shareable LINK  (/groups/join/:token) — bearer token, optional
        expiry + usage cap, minted by any active member (group.inviteMembers)
     2. direct invite   (invite by @username) — a 'pending' membership row
        the invitee accepts/declines from «دعوت‌نامه‌های من»
     3. open join       (joinPolicy === 'open') — no credential needed
   Nothing here trusts the client: token validity, policy and membership
   state are re-read from the DB on every call.
   ═══════════════════════════════════════════════════════════════════════ */

export type InviteStatus = 'active' | 'revoked' | 'expired' | 'exhausted';

export interface GroupInvitePublic {
  id: string;
  token: string;
  uses: number;
  maxUses: number | null;
  expiresAt: string | null;
  revoked: boolean;
  status: InviteStatus;
  createdAt: string;
}

/** derived freshness — never stored, so a clock change can't strand rows */
function inviteStatus(i: IGroupInvite): InviteStatus {
  if (i.revoked) return 'revoked';
  if (i.expiresAt && i.expiresAt.getTime() <= Date.now()) return 'expired';
  if (i.maxUses !== null && i.uses >= i.maxUses) return 'exhausted';
  return 'active';
}

function publicInvite(i: IGroupInvite): GroupInvitePublic {
  return {
    id: String(i._id),
    token: i.token,
    uses: i.uses,
    maxUses: i.maxUses,
    expiresAt: i.expiresAt ? i.expiresAt.toISOString() : null,
    revoked: i.revoked,
    status: inviteStatus(i),
    createdAt: i.createdAt.toISOString(),
  };
}

/** ≥128 bits of entropy — the link is a bearer credential */
function newToken(): string {
  return crypto.randomBytes(16).toString('base64url');
}

export interface CreateInviteInput {
  expiresInHours?: number | null;
  maxUses?: number | null;
}

/** CREATE a shareable invite link. Caller must hold group.inviteMembers
 *  (checked by the route). The unique-token index makes collisions a
 *  regenerate-and-retry, never an error surfaced to the user. */
export async function createInvite(
  groupId: string,
  actorId: string,
  input: CreateInviteInput = {}
): Promise<GroupInvitePublic> {
  const group = await Group.findById(groupId).select('_id').lean();
  if (!group) throw new ApiError(404, 'گروه یافت نشد.');

  const hours = input.expiresInHours ?? null;
  const maxUses = input.maxUses ?? null;
  const expiresAt = hours ? new Date(Date.now() + hours * 3_600_000) : null;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const invite = await GroupInvite.create({
        groupId,
        token: newToken(),
        createdBy: actorId,
        maxUses,
        expiresAt,
      });
      return publicInvite(invite);
    } catch (err) {
      /* duplicate token (cryptographically unlikely) → regenerate */
      if ((err as { code?: number })?.code !== 11000 || attempt === 2) throw err;
    }
  }
  /* unreachable — loop either returns or throws */
  throw new ApiError(500, 'خطای داخلی سرور. لطفاً دوباره تلاش کنید.');
}

/** LIST the group's links. Plain members only see the links THEY created;
 *  owner/admins see (and can revoke) every link — so a member cannot spy on
 *  nor sabotage the owner's links, while still sharing their own. */
export async function listInvites(
  groupId: string,
  viewer: { id: string; role: GroupRole }
): Promise<GroupInvitePublic[]> {
  const rows = await GroupInvite.find({ groupId }).sort({ createdAt: -1 }).limit(100);
  const visible =
    viewer.role === 'member' ? rows.filter((r) => String(r.createdBy) === viewer.id) : rows;
  return visible.map(publicInvite);
}

/** REVOKE a link — owner/admin: any of the group; plain member: own links. */
export async function revokeInvite(
  groupId: string,
  inviteId: string,
  actor: { id: string; role: GroupRole }
): Promise<void> {
  const invite = await GroupInvite.findOne({ _id: inviteId, groupId });
  if (!invite) throw new ApiError(404, 'لینک دعوت یافت نشد.');
  if (actor.role === 'member' && String(invite.createdBy) !== actor.id) {
    throw new ApiError(403, 'فقط سازندهٔ لینک یا مدیران گروه می‌توانند آن را لغو کنند.');
  }
  if (!invite.revoked) {
    invite.revoked = true;
    await invite.save();
  }
}

/** load + validate a token for use; the ONE place link validity is decided */
async function resolveActiveInvite(token: string): Promise<IGroupInvite> {
  const invite = await GroupInvite.findOne({ token });
  if (!invite) throw new ApiError(404, 'این لینک دعوت معتبر نیست یا حذف شده است.');
  const status = inviteStatus(invite);
  if (status === 'revoked') throw new ApiError(410, 'این لینک دعوت توسط سازنده یا مدیر گروه لغو شده است.');
  if (status === 'expired') throw new ApiError(410, 'این لینک دعوت منقضی شده است.');
  if (status === 'exhausted') throw new ApiError(410, 'ظرفیت این لینک دعوت تکمیل شده است.');
  return invite;
}

export interface InvitePreview {
  invite: { token: string; expiresAt: string | null; maxUses: number | null; uses: number };
  /** minimal group identity — enough to decide, never the notes */
  group: {
    id: string;
    name: string;
    avatar: string | null;
    description: string;
    accentColor: string | null;
    memberCount: number;
    joinPolicy: 'invite' | 'open';
    contentPolicy: 'members' | 'public';
  };
  alreadyMember: boolean;
  myRole: GroupRole | null;
}

/** PREVIEW what a link points at (auth required — the app is auth-gated).
 *  Exposes only the group's public card: name/avatar/description/counts. */
export async function getInvitePreview(token: string, userId: string): Promise<InvitePreview> {
  const invite = await resolveActiveInvite(token);
  const group = await Group.findById(invite.groupId);
  if (!group) throw new ApiError(404, 'این گروه دیگر وجود ندارد.');

  const m = await GroupMembership.findOne({
    groupId: group._id,
    userId,
    status: 'active',
  }).lean();
  const security = readSecuritySettings(group);
  return {
    invite: {
      token: invite.token,
      expiresAt: invite.expiresAt ? invite.expiresAt.toISOString() : null,
      maxUses: invite.maxUses,
      uses: invite.uses,
    },
    group: {
      id: String(group._id),
      name: group.name,
      avatar: group.avatar ?? null,
      description: group.description ?? '',
      accentColor: group.accentColor ?? null,
      memberCount: await countActiveMembers(String(group._id)),
      joinPolicy: security.joinPolicy,
      contentPolicy: security.contentPolicy,
    },
    alreadyMember: m !== null,
    myRole: (m?.role as GroupRole) ?? null,
  };
}

/** best-effort inbox row — a notification failure never breaks the flow */
async function notify(
  userId: string,
  type: string,
  title: string,
  message: string,
  metadata: Record<string, unknown>
): Promise<void> {
  try {
    await Notification.create({ userId, type, title, message, severity: 'info', metadata });
  } catch {
    /* deliberate no-op */
  }
}

/** activate a (possibly pending/removed) membership and make sure joinedAt
 *  is stamped — activateMembership only sets it on INSERT, so a pending
 *  invitee accepting later would otherwise stay «هنوز عضو نشده» forever. */
async function activateWithJoinDate(groupId: string, userId: string, grantedBy?: string): Promise<void> {
  await activateMembership(groupId, userId, 'member', grantedBy);
  await GroupMembership.updateOne({ groupId, userId, joinedAt: null }, { $set: { joinedAt: new Date() } });
}

async function notifyOwnerOfJoin(groupId: string, joinerId: string, via: string): Promise<void> {
  const group = await Group.findById(groupId).select('name ownerId').lean();
  if (!group || String(group.ownerId) === joinerId) return;
  const joiner = await User.findById(joinerId).select('name').lean();
  void notify(
    String(group.ownerId),
    'group:member_joined',
    'عضو جدید در گروه',
    `${joiner?.name ?? 'کاربر جدید'} از طریق ${via === 'invite_link' ? 'لینک دعوت' : 'پیوستن آزاد'} به گروه «${group.name}» پیوست.`,
    { groupId }
  );
}

/** JOIN through an active invite link. Already-active members get a gentle
 *  no-op (alreadyMember: true); suspended members are REFUSED — a link must
 *  never become a backdoor around a suspension. */
export async function joinByInvite(
  token: string,
  userId: string
): Promise<{ group: PublicGroup; alreadyMember: boolean }> {
  const invite = await resolveActiveInvite(token);
  const groupId = String(invite.groupId);

  const existing = await GroupMembership.findOne({ groupId, userId });
  if (existing?.status === 'active') {
    return { group: await getGroupForUser(groupId, userId), alreadyMember: true };
  }
  if (existing?.status === 'suspended') {
    throw new ApiError(403, 'دسترسی شما به این گروه معلق است.');
  }

  await activateWithJoinDate(groupId, userId, String(invite.createdBy));
  invite.uses += 1;
  await invite.save();

  emitGroupEvent('group.member.joined', userId, groupId, { via: 'invite_link' });
  await notifyOwnerOfJoin(groupId, userId, 'invite_link');

  return { group: await getGroupForUser(groupId, userId), alreadyMember: false };
}

/** JOIN an open group without any credential (joinPolicy === 'open'). */
export async function joinOpenGroup(
  groupId: string,
  userId: string
): Promise<{ group: PublicGroup; alreadyMember: boolean }> {
  const group = await Group.findById(groupId);
  if (!group) throw new ApiError(404, 'گروه یافت نشد.');
  if (readSecuritySettings(group).joinPolicy !== 'open') {
    throw new ApiError(403, 'عضویت در این گروه فقط با دعوت ممکن است.');
  }

  const existing = await GroupMembership.findOne({ groupId, userId });
  if (existing?.status === 'active') {
    return { group: await getGroupForUser(groupId, userId), alreadyMember: true };
  }
  if (existing?.status === 'suspended') {
    throw new ApiError(403, 'دسترسی شما به این گروه معلق است.');
  }

  await activateWithJoinDate(groupId, userId);
  emitGroupEvent('group.member.joined', userId, groupId, { via: 'open_join' });
  await notifyOwnerOfJoin(groupId, userId, 'open_join');

  return { group: await getGroupForUser(groupId, userId), alreadyMember: false };
}

/* ── direct invite by @username → pending membership the invitee accepts ── */

export interface DirectInviteResult {
  status: 'invited' | 'already_member';
  name: string;
}

/** INVITE a registered user by their exact @username. Creates a 'pending'
 *  membership (the row the model reserves for exactly this) + an inbox
 *  notification; the invitee accepts/declines from «دعوت‌نامه‌های من». */
export async function inviteUserByUsername(
  groupId: string,
  actorId: string,
  rawUsername: string
): Promise<DirectInviteResult> {
  const group = await Group.findById(groupId).select('name').lean();
  if (!group) throw new ApiError(404, 'گروه یافت نشد.');

  const username = rawUsername.trim().toLowerCase();
  const user = await User.findOne({ username }).select('_id name').lean();
  if (!user) throw new ApiError(404, 'کاربری با این آیدی پیدا نشد.');
  if (String(user._id) === actorId) throw new ApiError(400, 'خودتان را نمی‌توانید دعوت کنید.');

  const existing = await GroupMembership.findOne({ groupId, userId: user._id });
  if (existing?.status === 'active') return { status: 'already_member', name: user.name };
  if (existing?.status === 'suspended') {
    throw new ApiError(403, 'دسترسی این کاربر به این گروه معلق است.');
  }

  /* one row per (group,user): a removed/pending row is REUSED and flipped
     back to pending (never a second row, never silently activated) */
  await GroupMembership.updateOne(
    { groupId, userId: user._id },
    { $set: { role: 'member', status: 'pending', grantedBy: actorId, leftAt: null } },
    { upsert: true }
  );

  const actor = await User.findById(actorId).select('name').lean();
  void notify(
    String(user._id),
    'group:invited',
    'دعوت‌نامه به گروه',
    `${actor?.name ?? 'یکی از اعضا'} شما را به گروه «${group.name}» دعوت کرد. از بخش «گروه‌های من» بپذیرید یا رد کنید.`,
    { groupId, inviterId: actorId }
  );
  emitGroupEvent('group.invitation.sent', actorId, groupId, { invitedUserId: String(user._id) });

  return { status: 'invited', name: user.name };
}

export interface MyInvitation {
  groupId: string;
  name: string;
  avatar: string | null;
  description: string;
  accentColor: string | null;
  memberCount: number;
  inviterName: string | null;
  createdAt: string;
}

/** «دعوت‌نامه‌های من» — every PENDING membership of the caller, newest first */
export async function listMyInvitations(userId: string): Promise<MyInvitation[]> {
  const rows = await GroupMembership.find({ userId, status: 'pending' })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  if (rows.length === 0) return [];

  const groupIds = rows.map((r) => r.groupId);
  const [groups, inviters, counts] = await Promise.all([
    Group.find({ _id: { $in: groupIds } }).lean<IGroup[]>(),
    User.find({ _id: { $in: rows.map((r) => r.grantedBy).filter(Boolean) } })
      .select('name')
      .lean<{ _id: unknown; name: string }[]>(),
    GroupMembership.aggregate<{ _id: unknown; n: number }>([
      { $match: { groupId: { $in: groupIds }, status: 'active' } },
      { $group: { _id: '$groupId', n: { $sum: 1 } } },
    ]),
  ]);
  const groupById = new Map(groups.map((g) => [String(g._id), g]));
  const inviterById = new Map(inviters.map((u) => [String(u._id), u.name]));
  const countById = new Map(counts.map((c) => [String(c._id), c.n]));

  const out: MyInvitation[] = [];
  for (const r of rows) {
    const g = groupById.get(String(r.groupId));
    if (!g) continue; // group deleted → stale invitation silently dropped
    out.push({
      groupId: String(g._id),
      name: g.name,
      avatar: g.avatar ?? null,
      description: g.description ?? '',
      accentColor: g.accentColor ?? null,
      memberCount: countById.get(String(g._id)) ?? 0,
      inviterName: r.grantedBy ? inviterById.get(String(r.grantedBy)) ?? null : null,
      createdAt: r.createdAt.toISOString(),
    });
  }
  return out;
}

/** ACCEPT / DECLINE a direct invitation — caller identity comes from the
 *  auth middleware, never from the body. */
export async function respondInvitation(
  groupId: string,
  userId: string,
  accept: boolean
): Promise<{ status: 'active' | 'declined' }> {
  const m = await GroupMembership.findOne({ groupId, userId });
  if (!m || m.status !== 'pending') {
    throw new ApiError(404, 'دعوت‌نامه‌ای برای شما در این گروه وجود ندارد.');
  }

  if (accept) {
    await activateWithJoinDate(groupId, userId, m.grantedBy ? String(m.grantedBy) : undefined);
    emitGroupEvent('group.member.joined', userId, groupId, { via: 'direct_invite' });
    if (m.grantedBy) {
      const joiner = await User.findById(userId).select('name').lean();
      const group = await Group.findById(groupId).select('name').lean();
      void notify(
        String(m.grantedBy),
        'group:invitation_accepted',
        'دعوت‌نامه پذیرفته شد',
        `${joiner?.name ?? 'کاربر'} دعوت شما برای گروه «${group?.name ?? 'گروه'}» را پذیرفت.`,
        { groupId }
      );
    }
    emitGroupEvent('group.invitation.accepted', userId, groupId, {});
    return { status: 'active' };
  }

  m.status = 'removed';
  m.leftAt = new Date();
  await m.save();
  emitGroupEvent('group.invitation.declined', userId, groupId, {});
  return { status: 'declined' };
}
