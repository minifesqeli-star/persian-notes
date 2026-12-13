import { GroupMembership } from '../../models/GroupMembership.js';
import { ApiError } from '../../middleware/error.js';
/* ═══════════════════════════════════════════════════════════════════════
   Centralized Group permission layer.

   The ONLY place role→permission mapping lives. Routes never branch on
   `role === 'admin'` themselves — they ask for a permission and this file
   decides which roles hold it. Backend is the authoritative source; the
   frontend's role display is UX only.

   The roles are capability SETS, not a ladder:

     owner        everything, incl. group.delete
     admin        management + notes + triage of submissions
     editor       writes/edits the group notes + triage of submissions
     reviewer     «ویراستار علمی»: reads + proposes changes, never edits
     contributor  «میز تایپ»: submits raw text, never edits a note
     member       LEGACY: unchanged capabilities of previous releases
   ═══════════════════════════════════════════════════════════════════════ */
export const GROUP_PERMISSIONS = [
    'group.view',
    'group.update',
    'group.delete',
    'group.manageMembers',
    'group.manageRoles',
    'group.manageSettings',
    'group.inviteMembers',
    'group.createNote',
    'group.editAnyNote',
    /** typing desk — submit raw text into the group's staging area */
    'group.submitText',
    /** scientific/literary editing — submit «این را این‌طور کن» proposals */
    'group.review',
    /** accept/reject submissions that arrived from the two desks */
    'group.manageSubmissions',
    /** author an actionable proposal on a group note */
    'group.proposal.create',
    /** review + apply/reject actionable proposals (never on one's own) */
    'group.proposal.apply',
];
/** role → permissions. Single source of truth. */
export const ROLE_PERMISSIONS = {
    owner: GROUP_PERMISSIONS,
    admin: [
        'group.view',
        'group.update',
        'group.manageMembers',
        'group.manageRoles',
        'group.manageSettings',
        'group.inviteMembers',
        'group.createNote',
        'group.editAnyNote',
        'group.manageSubmissions',
        'group.proposal.create',
        'group.proposal.apply',
    ],
    editor: [
        'group.view',
        'group.inviteMembers',
        'group.createNote',
        'group.editAnyNote',
        'group.manageSubmissions',
        'group.proposal.create',
        'group.proposal.apply',
    ],
    reviewer: ['group.view', 'group.review', 'group.proposal.create', 'group.proposal.apply'],
    contributor: ['group.view', 'group.submitText'],
    member: ['group.view', 'group.inviteMembers', 'group.createNote'],
};
/** the roles an admin/owner may ASSIGN (owner is never assignable) */
export const ASSIGNABLE_ROLES = [
    'admin',
    'editor',
    'reviewer',
    'contributor',
    'member',
];
export function isGroupRole(value) {
    return (value === 'owner' ||
        value === 'admin' ||
        value === 'editor' ||
        value === 'reviewer' ||
        value === 'contributor' ||
        value === 'member');
}
export function roleHasPermission(role, permission) {
    return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
/** load the caller's membership row (any status) — routes use this when the
 *  STATUS itself matters (e.g. reactivating a removed member, listing) */
export async function getMembership(groupId, userId) {
    const m = await GroupMembership.findOne({ groupId, userId }).lean();
    if (!m)
        return null;
    return {
        membershipId: String(m._id),
        groupId: String(m.groupId),
        userId: String(m.userId),
        role: m.role,
        status: m.status,
    };
}
/** hasActiveMembership — the collaboration/share layer asks exactly this
 *  question: "is this user an ACTIVE member of this group?" */
export async function hasActiveMembership(groupId, userId) {
    const m = await GroupMembership.findOne({ groupId, userId, status: 'active' }).select('_id').lean();
    return m !== null;
}
/**
 * The single authorization gate for every group API:
 *   authenticated user → group exists → membership lookup → status ACTIVE
 *   → role → permission → allow / deny.
 * Denials are uniform 403s: no signal about WHICH check failed.
 */
export async function authorize(groupId, userId, permission) {
    const membership = await getMembership(groupId, userId);
    if (!membership || membership.status !== 'active') {
        throw new ApiError(403, 'شما به این گروه دسترسی ندارید.');
    }
    if (!roleHasPermission(membership.role, permission)) {
        throw new ApiError(403, 'شما به این گروه دسترسی ندارید.');
    }
    return membership;
}
/** Permission over a TARGET user (member management). Encapsulates the owner
 *  protection rules so every route gets them identically:
 *  - nobody (not even admin) manages the owner through this path
 *  - admins may not act on other admins — owner-only
 *  - a user always implicitly "manages" themselves (leave/self-demotion) */
export function canManageTarget(actorRole, targetRole, targetUserId, actorUserId) {
    if (targetRole === 'owner')
        return false;
    if (targetUserId === actorUserId)
        return true;
    if (actorRole === 'owner')
        return true;
    if (actorRole === 'admin')
        return targetRole !== 'admin';
    return false;
}
