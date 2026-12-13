/** Admin panel contracts — the client's view of /api/admin. */

/** درخواست خرید فروشگاه — تا تأیید مدیر هیچ دارایی‌ای فعال نمی‌شود */
export interface AdminStoreRequestRow {
  id: string;
  orderNumber: string;
  status: 'pending' | 'paid' | 'cancelled';
  items: Array<{ productId: string; slug: string; titleFa: string; priceToman: number }>;
  subtotal: number;
  discount: number;
  total: number;
  couponCode: string | null;
  createdAt: string;
  paymentRef: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  user: { id: string; name: string; email: string; username: string | null };
}

export interface AdminStoreRequestList {
  requests: AdminStoreRequestRow[];
  total: number;
  pending: number;
  pages: number;
}

export interface AdminPaged<T> {
  total: number;
  page: number;
  pages: number;
  [key: string]: T[] | number;
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  username: string | null;
  avatar: string | null;
  role: 'user' | 'admin';
  blocked: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  notes: number;
  /** characters across the user's notes (html + plainText) */
  contentChars: number;
  ownedGroups: number;
}

export interface AdminNoteRow {
  id: string;
  title: string;
  ownerId: string;
  owner: string;
  ownerEmail: string;
  group: string | null;
  trashed: boolean;
  wordCount: number;
  chars: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminGroupRow {
  id: string;
  name: string;
  description: string;
  owner: string;
  ownerEmail: string;
  members: number;
  notes: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminTemplateRow {
  id: string;
  name: string;
  description: string;
  category: string;
  key: string | null;
  builtin: boolean;
  owner: string | null;
  createdAt: string;
}

export interface AdminOverview {
  stats: {
    users: { total: number; blocked: number; admins: number; newThisWeek: number; activeThisWeek: number };
    notes: { total: number; trashed: number; group: number };
    groups: { total: number; activeMembers: number; activeInvites: number };
    templates: { total: number; builtin: number; user: number };
    subjects: number;
    tags: number;
    versions: number;
    notifications: number;
    contentChars: number;
  };
  recentUsers: Array<{
    id: string;
    name: string;
    email: string;
    username: string | null;
    role: 'user' | 'admin';
    blocked: boolean;
    createdAt: string;
    lastLoginAt: string | null;
  }>;
  recentNotes: Array<{
    id: string;
    title: string;
    owner: string;
    trashed: boolean;
    group: boolean;
    wordCount: number;
    updatedAt: string;
  }>;
}
