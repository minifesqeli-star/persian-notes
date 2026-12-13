/* ── Review workflow (پیشنهاد ویرایش) ──────────────────────────────────
   Mirrors the server's proposal surface. The server is the authority:
   these types only shape the UI, and every action is re-checked there. */

export type ProposalStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn' | 'stale';
export type ProposalKind = 'content' | 'format' | 'design';

export interface ProposalPerson {
  id: string;
  name: string;
  avatar: string | null;
}

/** one typed operation — only the supported shapes exist in the UI */
export interface ProposalTarget {
  path: number[];
  quote: string;
  occurrence?: number;
}

export interface ProposalOperation {
  kind:
    | 'text.replace'
    | 'text.insert'
    | 'text.delete'
    | 'mark.add'
    | 'mark.remove'
    | 'node.setAttrs';
  target?: ProposalTarget;
  text?: string;
  side?: 'before' | 'after';
  mark?: { type: string; attrs?: Record<string, unknown> };
  markType?: string;
  path?: number[];
  attrs?: Record<string, unknown>;
}

export interface Proposal {
  id: string;
  noteId: string;
  noteTitle: string;
  groupId: string | null;
  kind: ProposalKind;
  /** M3 hybrid contract mode */
  editMode: 'selection' | 'block';
  title: string;
  description: string;
  operation: ProposalOperation;
  operationLabel: string;
  baseRevision: number;
  targetText: string;
  status: ProposalStatus;
  author: ProposalPerson | null;
  decidedBy: ProposalPerson | null;
  decidedAt: string | null;
  decisionReason: string;
  appliedRevision: number | null;
  /** the caller is the author — only the author may withdraw */
  isMine: boolean;
  createdAt: string;
  updatedAt: string;
}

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

export interface ProposalCapabilities {
  canPropose: boolean;
  canReview: boolean;
  noteRevision: number;
  groupId: string | null;
}

export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  pending: 'در انتظار بررسی',
  approved: 'تأییدشده',
  rejected: 'ردشده',
  withdrawn: 'پس‌گرفته‌شده',
  stale: 'کهنه (قابل اعمال نیست)',
};

export const PROPOSAL_KIND_LABELS: Record<ProposalKind, string> = {
  content: 'متن',
  format: 'قالب‌بندی',
  design: 'طراحی',
};
