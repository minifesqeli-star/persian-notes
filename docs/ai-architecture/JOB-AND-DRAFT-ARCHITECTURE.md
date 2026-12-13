# Job and Draft Architecture — Sampa Note

## 1. Current state

VERIFIED CURRENT: drafts are stored in in-memory Maps in `server/src/services/ai/notes/jobs.ts`.

## 2. Target lifecycle

Request → Job creation → Queue → Worker execution → Progress updates → Intermediate persistence → Draft creation → Preview → Validation → Commit → Completion.

## 3. Options

### Option A: Minimal (MongoDB only)
- Store jobs and drafts in MongoDB.
- Use polling for progress.
- No new infrastructure.
- Lower operational complexity.

### Option B: Scalable (MongoDB + Redis + queue)
- Use Redis for queue and locks.
- Use workers for background processing.
- Higher scalability and recovery.
- Higher operational complexity.

## 4. Recommendation

PROPOSED TARGET: start with Option A (MongoDB-backed jobs) and move to Option B only when load requires it.

## 5. Required entities

- `AIJob`: status, progress, ownerId, type, createdAt, updatedAt, error, resultRef.
- `AIDraft`: persistent version of current in-memory draft.

## 6. Concurrency and idempotency

- Use job IDs and draft IDs.
- Commit lock per draft.
- Idempotent commit via `committedNoteId`.

## 7. Expiration

- TTL 2 hours for drafts (current behavior).
- Cleanup job for expired drafts.

## 8. Migration

- Keep in-memory store during transition.
- Add persistent store behind the same interface.
- Migrate route by route.