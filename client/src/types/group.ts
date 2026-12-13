/* ── Groups (foundation milestone) ─────────────────────────────────────
   Mirrors the server's PublicGroup shape. Roles and STATUS are separate
   axes; role is for UI display only — the server is the authority. */

export type GroupRole = 'owner' | 'admin' | 'reviewer' | 'member';
export type GroupMembershipStatus = 'active' | 'pending' | 'suspended' | 'removed';

export interface Group {
  id: string;
  name: string;
  avatar: string | null;
  description: string;
  /** hex accent color or null = system accent — the group's theming hook */
  accentColor: string | null;
  ownerId: string;
  memberCount: number;
  /** security model (mirrors the server) */
  joinPolicy: 'invite' | 'open';
  contentPolicy: 'members' | 'public';
  /** the CALLER's role in this group (null when not a member) */
  myRole: GroupRole | null;
  myStatus: GroupMembershipStatus | null;
  createdAt: string;
  updatedAt: string;
}

export const JOIN_POLICY_LABELS: Record<Group['joinPolicy'], string> = {
  invite: 'فقط با دعوت یا لینک دعوت',
  open: 'پیوستن آزاد',
};

export const CONTENT_POLICY_LABELS: Record<Group['contentPolicy'], string> = {
  members: 'فقط اعضا',
  public: 'عمومی (خواندن با لینک)',
};

export interface GroupMember {
  membershipId: string;
  userId: string;
  name: string;
  avatar: string | null;
  role: GroupRole;
  status: GroupMembershipStatus;
  joinedAt: string | null;
  createdAt: string;
}

export const GROUP_ROLE_LABELS: Record<GroupRole, string> = {
  owner: 'مالک',
  admin: 'مدیر',
  reviewer: 'بازبین',
  member: 'عضو',
};

export const GROUP_ROLE_LABELS_PLURAL: Record<GroupRole, string> = {
  owner: 'مالکان',
  admin: 'مدیران',
  reviewer: 'بازبین‌ها',
  member: 'اعضا',
};

/* ── Invitations (دعوت به گروه) ────────────────────────────────────────
   Mirrors the server's invitation surface: shareable LINK tokens plus
   direct pending invitations the invitee accepts/declines. */

export type GroupInviteStatus = 'active' | 'revoked' | 'expired' | 'exhausted';

export interface GroupInvite {
  id: string;
  token: string;
  uses: number;
  maxUses: number | null;
  expiresAt: string | null;
  revoked: boolean;
  status: GroupInviteStatus;
  createdAt: string;
}

export const INVITE_STATUS_LABELS: Record<GroupInviteStatus, string> = {
  active: 'فعال',
  revoked: 'لغوشده',
  expired: 'منقضی',
  exhausted: 'تکمیل‌شده',
};

/** «دعوت‌نامه‌های من» — one PENDING direct invitation */
export interface GroupInvitation {
  groupId: string;
  name: string;
  avatar: string | null;
  description: string;
  accentColor: string | null;
  memberCount: number;
  inviterName: string | null;
  createdAt: string;
}

/** GET /groups/join/:token — what a link points at (never the notes) */
export interface GroupInvitePreview {
  invite: { token: string; expiresAt: string | null; maxUses: number | null; uses: number };
  group: {
    id: string;
    name: string;
    avatar: string | null;
    description: string;
    accentColor: string | null;
    memberCount: number;
    joinPolicy: Group['joinPolicy'];
    contentPolicy: Group['contentPolicy'];
  };
  alreadyMember: boolean;
  myRole: GroupRole | null;
}
