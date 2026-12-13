/* ════════════════════════════════════════════════════════════════════════
   DESIGN STORE — the production store for the design executor.

   It writes `content.noteDesign` on the real Note document and uses the
   note's monotonic `revision` for optimistic concurrency. A commit only
   succeeds when the stored revision still equals the revision the operation
   loaded, so two concurrent writers cannot both win.

   Idempotency survives a restart because `appliedOperations` lives inside
   the note's own `noteDesign.designMeta`.
   ════════════════════════════════════════════════════════════════════════ */

import type { DesignErrorCode, DesignStore } from './designExecutor.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export const mongoDesignStore: DesignStore = {
  async load(id) {
    const { Note } = await import('../../../models/Note.js');
    const note = await Note.findById(id).select('content revision');
    if (!note) return null;
    const content = isRecord(note.content) ? note.content : {};
    const design = isRecord(content.noteDesign) ? content.noteDesign : null;
    return { design: design ? JSON.parse(JSON.stringify(design)) as Record<string, unknown> : null, revision: note.revision ?? 0 };
  },

  async commit(id, design, expectedRevision) {
    const { Note } = await import('../../../models/Note.js');
    const updated = await Note.findOneAndUpdate(
      { _id: id, revision: expectedRevision },
      { $set: { 'content.noteDesign': design }, $inc: { revision: 1 } },
      { new: true },
    );
    if (!updated) return { ok: false, code: 'DESIGN_REVISION_CONFLICT' as DesignErrorCode };
    return { ok: true, revision: updated.revision ?? expectedRevision + 1 };
  },
};
