import { api } from './client';
import type {
  AppSettings,
  AIActionId,
  AIResult,
  AIStatus,
  AINoteCapabilities,
  AINoteDraft,
  AINotePurpose,
  AIEditIntensity,
  AINoteType,
  AIProviderId,
  AISettingsSummary,
  AISettingsSave,
  Group,
  GroupInvite,
  GroupInvitation,
  GroupInvitePreview,
  GroupMember,
  Note,
  SearchHit,
  Subject,
  Tag,
  Template,
  User,
  VersionSummary,
  GroupRole,
  AdminOverview,
  AdminStoreRequestList,
  AdminUserRow,
  AdminNoteRow,
  AdminGroupRow,
  AdminTemplateRow,
  Proposal,
  ProposalCapabilities,
  ProposalOperation,
  ProposalPreview,
  ProposalStatus,
} from '@/types';
// ---------- auth ----------
export const authApi = {
  /* silent401: a rejected LOGIN is 'wrong credentials', not a dead session —
     the server's Persian message must reach the form, no global cascade */
  login: (email: string, password: string) =>
    api<{ token: string; user: User }>('/auth/login', { method: 'POST', body: { email, password }, silent401: true }),
  register: (
    name: string,
    email: string,
    password: string,
    username?: string,
    emailProof?: string,
    /** the two consents from the last signup step (terms are mandatory) */
    consent?: { acceptTerms: boolean; marketingOptIn: boolean },
  ) =>
    api<{ token: string; user: User }>('/auth/register', {
      method: 'POST',
      body: {
        name,
        email,
        password,
        ...(username ? { username } : {}),
        ...(emailProof ? { emailProof } : {}),
        ...(consent ? { acceptTerms: consent.acceptTerms, marketingOptIn: consent.marketingOptIn } : {}),
      },
      silent401: true,
    }),
  /* password recovery — both answer generically: /password/forgot says
     {ok:true} for an unknown address too, so nothing here can be used to
     discover whether an email has an account */
  forgotPassword: (email: string) =>
    api<{ ok: boolean }>('/auth/password/forgot', { method: 'POST', body: { email }, silent401: true }),
  /* the reset signs this device in: the server returns a fresh token and the
     old one (and every other device) is dead */
  resetPassword: (email: string, code: string, password: string) =>
    api<{ token: string; user: User }>('/auth/password/reset', {
      method: 'POST',
      body: { email, code, password },
      silent401: true,
    }),
  /* capability probe — the signup wizard asks this before it draws the code
     step, so an install without a mail provider keeps the 3-step flow */
  features: (signal?: AbortSignal) =>
    api<{ emailVerification: boolean; googleClientId: string | null }>('/auth/features', { signal }),
  /* Google Identity Services hands the browser a one-time authorization code
     (never a password, never a token); the server trades it with Google and
     answers with the same session shape as /login. */
  loginWithGoogle: (code: string) =>
    api<{ token: string; user: User }>('/auth/google', {
      method: 'POST',
      body: { code },
      silent401: true,
    }),
  /* the code is mailed BEFORE the account exists (email → code → password) */
  startEmailCode: (email: string) => api<{ ok: boolean }>('/auth/email/start', { method: 'POST', body: { email } }),
  confirmEmailCode: (email: string, code: string) =>
    api<{ emailProof: string }>('/auth/email/confirm', { method: 'POST', body: { email, code } }),
  me: () => api<{ user: User }>('/auth/me'),
  /* email ownership — a 6-digit code (see server/routes/auth.ts). A 429 here
     means the 60-second resend window is still open. */
  sendVerifyEmail: () => api<{ ok: boolean; alreadyVerified?: boolean }>('/auth/email/send', { method: 'POST' }),
  verifyEmail: (code: string) => api<{ user: User }>('/auth/email/verify', { method: 'POST', body: { code } }),
  /* returns a FRESH token too when the password changed — this session
     survives, every other device's token is dead (server-side version bump) */
  updateMe: (data: { name?: string; avatar?: string | null; username?: string | null; currentPassword?: string; password?: string }) =>
    api<{ user: User; token?: string }>('/auth/me', { method: 'PUT', body: data }),
  /* server-side session invalidation (bumps tokenVersion — every earlier
     token dies even if a copy was stolen) */
  logout: () => api<{ ok: boolean }>('/auth/logout', { method: 'POST', silent401: true }),
};

// ---------- notes ----------
export const notesApi = {
  list: (params: { trashed?: boolean; subjectId?: string; favorite?: boolean; tagId?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.trashed) q.set('trashed', 'true');
    if (params.subjectId) q.set('subjectId', params.subjectId);
    if (params.favorite) q.set('favorite', 'true');
    if (params.tagId) q.set('tagId', params.tagId);
    return api<{ notes: Note[] }>(`/notes?${q.toString()}`);
  },
  get: (id: string) => api<{ note: Note }>(`/notes/${id}`),
  create: (data: Partial<Note>) => api<{ note: Note }>('/notes', { method: 'POST', body: data }),
  update: (id: string, data: Partial<Note> & { versionReason?: string; baseRevision?: number }) =>
    api<{ note: Note }>(`/notes/${id}`, { method: 'PATCH', body: data }),
  remove: (id: string) => api<{ ok: boolean }>(`/notes/${id}`, { method: 'DELETE' }),
  /** clone a note (often a template) as a new editable note */
  clone: (id: string) => api<{ note: Note }>(`/notes/${id}/clone`, { method: 'POST' }),
};

// ---------- collaboration (real-time layer preflight) ----------
export const collabApi = {
  /** ONE advisory call when a note opens: may this user connect, can they
   *  edit, and how many editing seats are taken right now. The WS hub
   *  re-verifies everything server-side on every frame. */
  preflight: (noteId: string) =>
    api<{ collaborative: boolean; canEdit: boolean; maxEditors: number; activeEditors: number; editors: Array<{ userId: string; displayName: string; avatar: string | null; pageId: string | null }> }>(
      '/collab/preflight', { method: 'POST', body: { noteId } }
    ),
};

// ---------- subjects ----------
export const subjectsApi = {
  list: () => api<{ subjects: Subject[] }>('/subjects'),
  create: (data: { name: string; color?: string; parentId?: string | null }) =>
    api<{ subject: Subject }>('/subjects', { method: 'POST', body: data }),
  update: (id: string, data: Partial<Subject>) =>
    api<{ subject: Subject }>(`/subjects/${id}`, { method: 'PATCH', body: data }),
  remove: (id: string) => api<{ ok: boolean }>(`/subjects/${id}`, { method: 'DELETE' }),
};

// ---------- tags ----------
export const tagsApi = {
  list: () => api<{ tags: Tag[] }>('/tags'),
  create: (name: string, color?: string) =>
    api<{ tag: Tag }>('/tags', { method: 'POST', body: { name, color } }),
  remove: (id: string) => api<{ ok: boolean }>(`/tags/${id}`, { method: 'DELETE' }),
};

// ---------- templates ----------
export const templatesApi = {
  list: () => api<{ templates: Template[] }>('/templates'),
  get: (id: string) => api<{ template: Template }>(`/templates/${id}`),
};

// ---------- versions ----------
export const versionsApi = {
  list: (noteId: string) => api<{ versions: VersionSummary[] }>(`/versions/note/${noteId}`),
  get: (id: string) =>
    api<{ version: { _id: string; content: Record<string, unknown>; html: string; title: string; createdAt: string } }>(
      `/versions/${id}`
    ),
  restore: (id: string) => api<{ note: Note }>(`/versions/${id}/restore`, { method: 'POST' }),
};

// ---------- AI ----------
export const aiApi = {
  status: () => api<AIStatus>('/ai/status'),
  run: (data: {
    action: AIActionId;
    text: string;
    scope: 'selection' | 'paragraph' | 'section' | 'document';
    instruction?: string;
    noteId?: string;
  }) => api<AIResult>('/ai/run', { method: 'POST', body: data }),
};

// ---------- AI note generator (ساخت جزوه با هوش مصنوعی) ----------
// ---------- tree diagram AI (generate only; never creates a note) ----------
export const treeApi = {
  capabilities: () =>
    api<{
      provider: string;
      aiAvailable: boolean;
      providerSource: 'app' | 'user' | 'local';
      usingUserKey: boolean;
      model: string | null;
      reason: string | null;
      appAvailable: boolean;
      limits: { maxInputChars: number; maxNodes: number; maxDepth: number; maxChunks: number };
    }>('/ai/tree/capabilities'),
  generate: (data: { text: string; language?: 'auto' | 'fa' | 'en'; instruction?: string; maxNodes?: number }) =>
    api<{
      data: unknown;
      meta: {
        provider: string;
        model: string | null;
        providerSource: string;
        usingUserKey: boolean;
        chunked: boolean;
        chunkCount: number;
        warnings: string[];
        sourceChars: number;
      };
    }>('/ai/tree/generate', { method: 'POST', body: data }),
};

export const aiNotesApi = {
  capabilities: () => api<AINoteCapabilities>('/ai/notes/capabilities'),
  /** analyse + generate a DRAFT — this never creates a note */
  generate: (data: {
    noteDesign?: import('@/types').NoteDesign;
    text: string;
    noteType: AINoteType;
    title?: string;
    /** optional — the AI picks sensible defaults when omitted */
    purpose?: AINotePurpose;
    intensity?: AIEditIntensity;
    instruction?: string;
  }) =>
    api<{
      draft: AINoteDraft;
      draftText: string;
      doc: Record<string, unknown>;
      pageCount?: number;
      provider: string;
      providerSource?: 'user' | 'app' | 'local';
      usingUserKey?: boolean;
      model?: string | null;
      providerReason?: string | null;
    }>('/ai/notes/generate', { method: 'POST', body: data }),
  /** re-parse the edited draft text and re-run the fidelity checks */
  revise: (data: { draftId: string; text: string }) =>
    api<{ draft: AINoteDraft; draftText: string; doc: Record<string, unknown>; pageCount?: number; errors: string[] }>(
      '/ai/notes/revise',
      { method: 'POST', body: data }
    ),
  /** server gate before inserting the reviewed document into an existing
   *  note: same node subset + page-break format + text equality as commit */
  validateDoc: (data: { draftId: string; doc: Record<string, unknown> }) =>
    api<{ ok: boolean; pageCount: number; nodeCount: number; textChars: number }>(
      '/ai/notes/validate-doc',
      { method: 'POST', body: data }
    ),
  /** «تغییر هدفمند» — one bounded model pass over the CURRENT draft text
   *  with the user's instruction. Requires a configured model; the local
   *  engine cannot follow free-text editing requests. */
  refine: (data: { draftId: string; instruction: string }) =>
    api<{
      draft: AINoteDraft;
      draftText: string;
      doc: Record<string, unknown>;
      pageCount?: number;
      provider: string;
      providerSource?: 'user' | 'app' | 'local';
      usingUserKey?: boolean;
      model?: string | null;
      providerReason?: string | null;
    }>('/ai/notes/refine', { method: 'POST', body: data }),
  /** the ONE explicit approval that creates the note (idempotent per draft).
   *  `doc` is the browser-refined, validated paginated document and
   *  `noteDesign` the design studio values — both are optional and re-checked
   *  on the server. */
  commit: (data: {
    draftId: string;
    title?: string;
    subjectId?: string | null;
    clientToken?: string;
    doc?: Record<string, unknown>;
    noteDesign?: Record<string, unknown> | null;
    /** «ادامهٔ همان جزوه» — write the approved document into this existing
     *  note (append its pages or replace them) instead of creating a new one */
    noteId?: string;
    mode?: 'append' | 'replace';
  }) => api<{ note: Note; draft: AINoteDraft; created: boolean }>('/ai/notes/commit', { method: 'POST', body: data }),
  discard: (draftId: string) => api<{ ok: boolean }>('/ai/notes/discard', { method: 'POST', body: { draftId } }),
};

// ---------- search ----------
export const searchApi = {
  run: (params: { q?: string; subjectId?: string; tagId?: string; favorite?: boolean; days?: number }) => {
    const q = new URLSearchParams();
    if (params.q) q.set('q', params.q);
    if (params.subjectId) q.set('subjectId', params.subjectId);
    if (params.tagId) q.set('tagId', params.tagId);
    if (params.favorite) q.set('favorite', 'true');
    if (params.days) q.set('days', String(params.days));
    return api<{ results: SearchHit[]; query: string }>(`/search?${q.toString()}`);
  },
};

// ---------- settings ----------
export const settingsApi = {
  get: () => api<{ settings: AppSettings }>('/settings'),
  update: (data: Partial<AppSettings>) => api<{ settings: AppSettings }>('/settings', { method: 'PUT', body: data }),
};

// ---------- «تنظیمات هوش مصنوعی» (per-user, encrypted key) ----------
export const aiSettingsApi = {
  get: () => api<{ settings: AISettingsSummary }>('/ai/settings'),
  save: (data: AISettingsSave) =>
    api<{ settings: AISettingsSummary }>('/ai/settings', { method: 'PUT', body: data }),
  removeKey: () => api<{ settings: AISettingsSummary }>('/ai/settings/key', { method: 'DELETE' }),
  /** tests the form values; a typed key is never saved by this call */
  test: (data: { provider?: AIProviderId; baseUrl?: string; model?: string; apiKey?: string }) =>
    api<{ ok: boolean; provider: string; model: string; latencyMs: number; message: string }>(
      '/ai/settings/test',
      { method: 'POST', body: data }
    ),
};

// ---------- export ----------
export const exportApi = {
  docx: (data: {
    title: string;
    html: string;
    subject?: string;
    chapter?: string;
    headerText?: string;
    footerText?: string;
    /** document font — the editor's fontFamily setting */
    bodyFontFamily?: string;
    /** document font size in px — the editor's own setting */
    fontSizePx?: number;
    /** document line-height — the editor's own setting */
    lineHeight?: number;
    /** edu-block customization CSS, prebuilt client-side (unscoped) */
    eduCss?: string;
    /** ornamental page frame as VML — embedded in the Word page header so
     *  it repeats on every page (like the editor sheet and the PDF) */
    headerHtml?: string;
    /** footer HTML carrying a real PAGE field for the page number */
    footerHtml?: string;
  }) => apiBlob('/export/docx', data),
  html: (data: { title: string; html: string; subject?: string; chapter?: string }) => apiBlob('/export/html', data),
};

async function apiBlob(path: string, body: unknown): Promise<Blob> {
  const token = localStorage.getItem('pn_token');
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('تولید فایل خروجی ناموفق بود.');
  return res.blob();
}

// ---------- groups ----------
export const groupsApi = {
  list: () => api<{ groups: Group[] }>('/groups'),
  get: (groupId: string) => api<{ group: Group }>(`/groups/${groupId}`),
  create: (data: { name: string; description?: string; avatar?: string | null; accentColor?: string | null }) =>
    api<{ group: Group }>('/groups', { method: 'POST', body: data }),
  update: (groupId: string, data: { name?: string; description?: string; avatar?: string | null; accentColor?: string | null; joinPolicy?: 'invite' | 'open'; contentPolicy?: 'members' | 'public' }) =>
    api<{ group: Group }>(`/groups/${groupId}`, { method: 'PATCH', body: data }),
  remove: (groupId: string) => api<{ ok: boolean }>(`/groups/${groupId}`, { method: 'DELETE' }),
  members: (groupId: string) => api<{ members: GroupMember[] }>(`/groups/${groupId}/members`),
  setMemberRole: (groupId: string, userId: string, role: GroupRole) =>
    api<{ member: GroupMember }>(`/groups/${groupId}/members/${userId}`, { method: 'PATCH', body: { role } }),
  removeMember: (groupId: string, userId: string) =>
    api<{ ok: boolean }>(`/groups/${groupId}/members/${userId}`, { method: 'DELETE' }),
  /* group notes (جزوه گروهی) — create is member+, list is member+ */
  groupNotes: (groupId: string) => api<{ notes: Note[] }>(`/groups/${groupId}/notes`),
  createGroupNote: (groupId: string, data: { title?: string; content?: Record<string, unknown> }) =>
    api<{ note: Note }>(`/groups/${groupId}/notes`, { method: 'POST', body: data }),

  /* ── invitations (دعوت به گروه) ──────────────────────────────────────
     Any active member holds group.inviteMembers; the server narrows plain
     members to their OWN links when listing/revoking. */
  createInvite: (groupId: string, data: { expiresInHours?: number | null; maxUses?: number | null } = {}) =>
    api<{ invite: GroupInvite }>(`/groups/${groupId}/invites`, { method: 'POST', body: data }),
  listInvites: (groupId: string) => api<{ invites: GroupInvite[] }>(`/groups/${groupId}/invites`),
  revokeInvite: (groupId: string, inviteId: string) =>
    api<{ ok: boolean }>(`/groups/${groupId}/invites/${inviteId}`, { method: 'DELETE' }),
  /** direct invite by exact @username → a pending invitation the user accepts */
  inviteByUsername: (groupId: string, username: string) =>
    api<{ status: 'invited' | 'already_member'; name: string }>(`/groups/${groupId}/invites/direct`, {
      method: 'POST',
      body: { username },
    }),
  /** «دعوت‌نامه‌های من» — pending invitations addressed to the caller */
  myInvitations: () => api<{ invitations: GroupInvitation[] }>('/groups/invitations'),
  respondInvitation: (groupId: string, accept: boolean) =>
    api<{ status: 'active' | 'declined' }>(`/groups/${groupId}/invitations/${accept ? 'accept' : 'decline'}`, {
      method: 'POST',
    }),
  /* joining — link preview/join + open-policy self-join */
  invitePreview: (token: string) =>
    api<{ preview: GroupInvitePreview }>(`/groups/join/${encodeURIComponent(token)}`),
  joinByInvite: (token: string) =>
    api<{ group: Group; alreadyMember: boolean }>(`/groups/join/${encodeURIComponent(token)}`, { method: 'POST' }),
  joinOpen: (groupId: string) =>
    api<{ group: Group; alreadyMember: boolean }>(`/groups/${groupId}/join`, { method: 'POST' }),
};

// ---------- admin (مدیریت کاربران و منابع) ----------
type AdminPage<T> = { total: number; page: number; pages: number } & T;

function adminQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined || v === '') continue;
    q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}

export const adminApi = {
  overview: () => api<AdminOverview>('/admin/overview'),

  users: (params: { q?: string; role?: string; status?: string; page?: number } = {}) =>
    api<AdminPage<{ users: AdminUserRow[] }>>(`/admin/users${adminQuery(params)}`),
  updateUser: (id: string, data: { name?: string; role?: 'user' | 'admin'; blocked?: boolean }) =>
    api<{ user: AdminUserRow & { sessionsRevoked: boolean } }>(`/admin/users/${id}`, { method: 'PATCH', body: data }),
  revokeSessions: (id: string) =>
    api<{ ok: boolean }>(`/admin/users/${id}/revoke-sessions`, { method: 'POST' }),
  removeUser: (id: string) =>
    api<{ ok: boolean; removed: { notes: number; groups: number } }>(`/admin/users/${id}`, { method: 'DELETE' }),

  notes: (params: { q?: string; trashed?: boolean; page?: number } = {}) =>
    api<AdminPage<{ notes: AdminNoteRow[] }>>(`/admin/notes${adminQuery(params)}`),
  removeNote: (id: string) => api<{ ok: boolean; title: string }>(`/admin/notes/${id}`, { method: 'DELETE' }),
  restoreNote: (id: string) => api<{ ok: boolean; title: string }>(`/admin/notes/${id}/restore`, { method: 'POST' }),
  purgeTrash: () => api<{ ok: boolean; removed: number }>('/admin/notes/purge-trash', { method: 'POST' }),

  groups: (params: { q?: string; page?: number } = {}) =>
    api<AdminPage<{ groups: AdminGroupRow[] }>>(`/admin/groups${adminQuery(params)}`),
  removeGroup: (id: string) =>
    api<{ ok: boolean; name: string; removedNotes: number }>(`/admin/groups/${id}`, { method: 'DELETE' }),

  templates: (params: { q?: string; page?: number } = {}) =>
    api<AdminPage<{ templates: AdminTemplateRow[] }>>(`/admin/templates${adminQuery(params)}`),
  removeTemplate: (id: string) => api<{ ok: boolean; name: string }>(`/admin/templates/${id}`, { method: 'DELETE' }),

  /* درخواست خرید فروشگاه — فقط مدیر می‌بیند و تأیید/رد می‌کند */
  storeRequests: (params: { status?: string; page?: number } = {}) =>
    api<AdminStoreRequestList>(`/admin/store-requests${adminQuery(params)}`),
  approveStoreRequest: (id: string, note?: string) =>
    api<{ ok: boolean }>(`/admin/store-requests/${id}/approve`, {
      method: 'POST',
      body: { note: note ?? null },
    }),
  rejectStoreRequest: (id: string, note?: string) =>
    api<{ ok: boolean }>(`/admin/store-requests/${id}/reject`, {
      method: 'POST',
      body: { note: note ?? null },
    }),
};

// ---------- review workflow (پیشنهاد ویرایش) ----------
export const proposalsApi = {
  /** note-scoped list ALSO returns what this user may do on the note */
  list: (params: { noteId?: string; groupId?: string; status?: ProposalStatus; mine?: boolean; limit?: number }) => {
    const q = new URLSearchParams();
    if (params.noteId) q.set('noteId', params.noteId);
    if (params.groupId) q.set('groupId', params.groupId);
    if (params.status) q.set('status', params.status);
    if (params.mine) q.set('mine', '1');
    if (params.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return api<{ proposals: Proposal[]; capabilities: ProposalCapabilities | null }>(
      `/proposals${qs ? `?${qs}` : ''}`
    );
  },
  create: (data: {
    noteId: string;
    operation: ProposalOperation;
    title?: string;
    description?: string;
    /** revision-aware contract: when contractVersion=1 the server requires
     *  baseRevision and rejects a missing value instead of assuming current */
    baseRevision?: number;
    contractVersion?: 1;
    editMode?: 'selection' | 'block';
  }) => api<{ proposal: Proposal; created: boolean }>('/proposals', { method: 'POST', body: data }),
  get: (id: string) => api<{ proposal: Proposal }>(`/proposals/${id}`),
  update: (id: string, data: { operation?: ProposalOperation; title?: string; description?: string }) =>
    api<{ proposal: Proposal }>(`/proposals/${id}`, { method: 'PATCH', body: data }),
  withdraw: (id: string) => api<{ proposal: Proposal }>(`/proposals/${id}/withdraw`, { method: 'POST' }),
  preview: (id: string) => api<{ preview: ProposalPreview }>(`/proposals/${id}/preview`),
  approve: (id: string, reason?: string) =>
    api<{ proposal: Proposal; noteId: string; noteRevision: number | null }>(`/proposals/${id}/approve`, {
      method: 'POST',
      body: { reason: reason ?? '' },
    }),
  reject: (id: string, reason?: string) =>
    api<{ proposal: Proposal; noteId: string; noteRevision: number | null }>(`/proposals/${id}/reject`, {
      method: 'POST',
      body: { reason: reason ?? '' },
    }),
};

// ---------- seed ----------
export const seedApi = {
  addSampleData: () => api<{ ok: boolean; created: number }>('/seed/sample-data', { method: 'POST' }),
  removeSampleData: () => api<{ ok: boolean; removed: number }>('/seed/sample-data', { method: 'DELETE' }),
};

export interface AIVoiceCapabilities {
  sttConfigured: boolean;
  sttModel: string | null;
  sttProviders?: {
    whisper: { configured: boolean; model: string };
    elevenlabs: { configured: boolean; model: string };
  };
  proofreadAvailable: boolean;
  proofreadModel: string;
  proofreadProvider: string;
  maxAudioMb: number;
}

export interface StepCostItem {
  step: 1 | 2 | 3 | 4 | 5;
  title: string;
  tokens: number;
  coins: number;
  usd: number;
  coveredByPlan: boolean;
  free: boolean;
  pendingInput: boolean;
}

export interface PipelineCostEstimate {
  billing: {
    planName: string;
    monthlyLimit: number;
    monthlyUsed: number;
    monthlyRemaining: number;
    coinBalance: number;
  };
  steps: StepCostItem[];
  totalTokens: number;
  totalCoinsNeeded: number;
  totalUsd: number;
  quotaPercent: number;
  projectedQuotaPercent: number;
  canAfford: boolean;
}

export const aiVoiceApi = {
  capabilities: () => api<AIVoiceCapabilities>('/ai/voice/capabilities'),
  estimate: (data: { durationSec?: number; textChars?: number; noteType?: string; intensity?: string; sttProvider?: 'whisper' | 'elevenlabs' }) =>
    api<PipelineCostEstimate>('/ai/voice/estimate', { method: 'POST', body: data }),
  transcribe: (data: { audioBase64: string; filename?: string; mimeType?: string; language?: string; prompt?: string; durationSec?: number }) =>
    api<{ text: string; model: string; durationSec?: number }>('/ai/voice/transcribe', { method: 'POST', body: data }),
  transcribeBlob: async (blob: Blob, opts: { filename?: string; language?: string; durationSec?: number; prompt?: string; provider?: 'whisper' | 'elevenlabs' } = {}) => {
    const q = new URLSearchParams();
    if (opts.filename) q.set('filename', opts.filename);
    if (opts.language) q.set('language', opts.language);
    if (opts.durationSec) q.set('durationSec', String(opts.durationSec));
    if (opts.prompt) q.set('prompt', opts.prompt);
    if (opts.provider) q.set('provider', opts.provider);
    const token = localStorage.getItem('pn_token');
    let lastErr: Error | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      let res: Response;
      try {
        res = await fetch(`/api/ai/voice/transcribe?${q.toString()}`, {
          method: 'POST',
          headers: {
            'Content-Type': blob.type || 'audio/wav',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: blob,
        });
      } catch {
        lastErr = new Error('ارتباط با سرور برای ارسال صدا برقرار نشد.');
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        continue;
      }
      const payload = await res.json().catch(() => ({}));
      if (res.ok) {
        return payload as { text: string; model: string; durationSec?: number };
      }
      if (res.status === 408) {
        lastErr = new Error('زمان ارسال قطعهٔ صوتی به سرور به پایان رسید (۴۰۸). لطفاً اینترنت خود را بررسی کنید.');
      } else {
        lastErr = new Error((payload as { message?: string })?.message || `خطای سرور (کد ${res.status})`);
      }
      if (res.status !== 408) {
        throw lastErr;
      }
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
    }
    throw lastErr || new Error('ارسال صدا ناموفق بود.');
  },
  proofread: (text: string) =>
    api<{ editedText: string; provider: string; model: string }>('/ai/voice/proofread', { method: 'POST', body: { text } }),
};
