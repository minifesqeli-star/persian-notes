# Draft and Job Persistence Baseline

## 1. Current Storage & Lifecycle (`CONFIRMED`, `server/src/services/ai/notes/jobs.ts`)
- **In-Memory Maps Only (`jobs.ts:L19-24`):**
  - `drafts = new Map<string, NoteDraft>()`
  - `sources = new Map<string, SourceModel>()`
  - `inFlight = new Map<string, Promise<string>>()` (commit mutex)
- **TTL & Cleanup (`jobs.ts:L26-36`):**
  - `sweep()` runs lazily on `saveDraft()`, `getDraft()`, `draftCount()`. Deletes entries older than `NOTE_GEN_LIMITS.draftTtlMs`.
  - No background sweeper interval; expired drafts sit in memory until next store call.
- **Ownership & Authorization (`jobs.ts:L48-54,L72-78`):**
  - `getDraft(id, ownerId)` and `discardDraft(id, ownerId)` enforce `draft.ownerId === ownerId` (returns `null`/`false` on mismatch).

## 2. Commit Idempotency & Concurrency (`CONFIRMED`)
- **Single-process lock (`jobs.ts:L82-88`):** `withCommitLock(draftId, fn)` deduplicates concurrent commits in the **same Node process** using `inFlight`.
- **Committed Note Id (`aiNotes.ts:L375`):** Re-committing a draft that already has `committedNoteId` returns the existing note ID within `draftTtlMs`.

## 3. Gaps & Blockers for Persistent Drafts / Jobs (`CONFIRMED / BLOCKER`)
| Requirement | Current State | Evidence | Status |
|---|---|---|---|
| Persistent AI drafts | Lost on restart / deploy | `jobs.ts:L19-24` (`Map` in RAM) | **BLOCKER (M4)** |
| MongoDB-backed jobs | No `AiJob` or `AiDraft` Mongoose model exists | `server/src/models/` listing | **BLOCKER (M4)** |
| Job recovery after restart | Generation runs inline in HTTP `POST /generate` (`pipeline.ts:L123`); interrupted requests are lost | `aiNotes.ts:L144-215` | **BLOCKER (M4)** |
| Multi-instance safety | `inFlight`, `drafts`, `sources`, `sttCache`, `proofreadCache` are process-local | `jobs.ts`, `stt/index.ts`, `voiceProofread.ts` | **BLOCKER (M4)** |
