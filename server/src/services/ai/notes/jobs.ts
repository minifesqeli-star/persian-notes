/* ════════════════════════════════════════════════════════════════════════
   DRAFT STORE.

   A generated draft lives here between «تولید» and «ایجاد جزوه در ویرایشگر»,
   so the client never has to send document JSON back for approval — the
   commit route reads the SERVER-validated draft, re-checks it, and creates
   exactly one note. That is also what makes a retried approval harmless
   (committedNoteId is written once) and a cancelled flow a no-op.

   Scope: process memory, per-account, TTL. It holds only generated drafts
   (no lesson source beyond the generated text), and every lookup is scoped
   by ownerId — a draft can never be committed or read by another account.
   ════════════════════════════════════════════════════════════════════════ */

import { randomUUID } from 'node:crypto';
import { NOTE_GEN_LIMITS, type NoteDraft } from './types.js';
import type { SourceModel } from './source.js';

const drafts = new Map<string, NoteDraft>();
/** per-draft source analysis — needed by «ویرایش پیش‌نویس» to re-run the
 *  fidelity checks without re-reading (or storing) the whole lesson again */
const sources = new Map<string, SourceModel>();
/** drafts currently being committed — a double-click must not create two notes */
const inFlight = new Map<string, Promise<string>>();

function sweep(now = Date.now()) {
  for (const [id, draft] of drafts) {
    const age = now - draft.createdAt;
    /* a committed draft is kept for the TTL as well: a late duplicate commit
       must still resolve to the SAME note instead of generating a new one */
    if (age > NOTE_GEN_LIMITS.draftTtlMs) {
      drafts.delete(id);
      sources.delete(id);
    }
  }
}

export function newDraftId(): string {
  return randomUUID();
}

export function saveDraft(draft: NoteDraft): NoteDraft {
  sweep();
  drafts.set(draft.id, draft);
  return draft;
}

export function getDraft(id: string, ownerId: string): NoteDraft | null {
  sweep();
  const draft = drafts.get(id);
  if (!draft) return null;
  if (draft.ownerId !== ownerId) return null;
  return draft;
}

export function updateDraft(id: string, ownerId: string, patch: Partial<NoteDraft>): NoteDraft | null {
  const draft = getDraft(id, ownerId);
  if (!draft) return null;
  const next = { ...draft, ...patch };
  drafts.set(id, next);
  return next;
}

export function saveSourceModel(draftId: string, model: SourceModel): void {
  sources.set(draftId, model);
}

export function getSourceModel(draftId: string): SourceModel | null {
  return sources.get(draftId) ?? null;
}

export function discardDraft(id: string, ownerId: string): boolean {
  const draft = getDraft(id, ownerId);
  if (!draft) return false;
  drafts.delete(id);
  sources.delete(id);
  return true;
}

/** run `fn` at most once per draft while it is in flight; concurrent callers
 *  receive the same resulting note id */
export function withCommitLock(draftId: string, fn: () => Promise<string>): Promise<string> {
  const running = inFlight.get(draftId);
  if (running) return running;
  const promise = fn().finally(() => inFlight.delete(draftId));
  inFlight.set(draftId, promise);
  return promise;
}

export function draftCount(): number {
  sweep();
  return drafts.size;
}

/** test hook — keeps node:test cases independent */
export function _resetDraftStore() {
  drafts.clear();
  sources.clear();
  inFlight.clear();
}
