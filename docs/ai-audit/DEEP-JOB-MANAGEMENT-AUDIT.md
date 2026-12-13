# Deep Job Management Audit — Sampa Note

## 1. Storage location

- File: `server/src/services/ai/notes/jobs.ts`.
- Storage: in-process `Map` (`drafts`, `sources`, `inFlight`) in Node.js heap.
- No database, no Redis, no queue.

## 2. Draft data structure

- `NoteDraft` defined in `server/src/services/ai/notes/types.ts`.
- Fields: id, ownerId, noteType, purpose, intensity, instruction?, title, sections, warnings, provider, partial, progress, edited, createdAt, committedNoteId?.
- Source analysis stored separately in `sources: Map<string, SourceModel>`.

## 3. Draft ID

- `newDraftId()` returns `randomUUID()` from `node:crypto`.

## 4. Ownership

- Every lookup (`getDraft`, `updateDraft`, `discardDraft`) checks `draft.ownerId === ownerId`.
- Route uses `req.user!.id`.
- No cross-account access in code.

## 5. TTL

- `NOTE_GEN_LIMITS.draftTtlMs = 2 * 60 * 60 * 1000` (2 hours).
- `sweep()` deletes drafts older than TTL on `saveDraft`, `getDraft`, `draftCount`.
- Committed drafts are also swept after TTL (late duplicate commit resolves only while present).

## 6. Cleanup

- Lazy sweep only; no timer or background worker.
- `_resetDraftStore()` test hook clears all maps.

## 7. Restart persistence

- Not implemented. Drafts live only in process memory.
- Server restart loses all drafts and source models.

## 8. Concurrent edits

- `updateDraft` does a shallow merge and writes back to the Map.
- No optimistic concurrency or version field.
- Two concurrent updates can overwrite each other (last write wins).

## 9. Commit lock

- `withCommitLock(draftId, fn)` stores a `Promise<string>` in `inFlight`.
- Concurrent commit callers receive the same promise.
- Lock is removed in `.finally()`.

## 10. Re-commit

- `committedNoteId` is stored on the draft.
- `/commit` returns the same note if `committedNoteId` exists and the note still exists.
- If the note was deleted, `committedNoteId` is cleared and re-commit is allowed.

## 11. Commit failure

- Commit runs inside `withCommitLock`.
- QA runs again before write; failure throws 422.
- If DB write fails, lock is released; draft remains (unless TTL expired).
- No partial note creation observed (create happens after validation).

## 12. Resume

- `partial` and `progress` are stored, but no resume endpoint exists.
- User must regenerate.

## 13. Progress

- `progress: { done, total }` stored on draft and returned in `publicDraft`.
- Updated during generation; persisted only if draft saved.

## 14. Multi-instance / multi-process

- Each process has its own Map.
- No shared state.
- A draft created on one instance cannot be committed on another.

## Assessment

Current job management is suitable for a single-process, short-lived preview flow. It is not suitable for long documents, horizontal scaling, or crash recovery. Draft persistence should move to a database or Redis before large-scale expansion.

Verified: `server/src/services/ai/notes/jobs.ts`, `server/src/services/ai/notes/types.ts` (NoteDraft), `server/src/routes/aiNotes.ts` (`/commit`, `/discard`).
