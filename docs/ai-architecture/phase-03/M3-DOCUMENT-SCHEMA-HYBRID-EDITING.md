# M3 — Document Schema Versioning & Hybrid Editing Contract

Status: **COMPLETE** (server contract and integration tests pass; see limitations).

This milestone adds two things without replacing the editor, TipTap, Yjs, or the
existing document format:

1. an explicit, centralized document schema version with a non-destructive
   legacy v0 path;
2. a revision-aware hybrid edit contract for selection-based and block-based
   AI proposals, with preview, accept, reject, conflict handling, Yjs
   propagation, and rollback through the existing version history.

No production data was migrated, no service was restarted, and nothing was
deployed.

---

## 1. Schema versioning architecture

`Note.content` is still the existing TipTap JSON document. No second document
representation was introduced.

The schema version lives on the same persisted document:

```ts
// server/src/models/Note.ts
schemaVersion?: number;
```

- `server/src/services/document/schemaVersion.ts` is the only source of version
  numbers:
  - `CURRENT_DOCUMENT_SCHEMA_VERSION = 1`
  - `LEGACY_DOCUMENT_SCHEMA_VERSION = 0`
- A missing or `null` field resolves to **v0**.
- An explicit `0` is valid v0.
- A future version (for example `99`) is **unsupported** and is never silently
  read as the current version.
- A non-integer/negative value is **malformed**.
- New Mongoose documents are stamped once by a `pre('validate')` hook. An
  existing document is not `isNew`, so saving a legacy row does not invent a
  version and does not start a migration.
- Ordinary content edits, AI commits, and rollbacks never change
  `schemaVersion`.

### Relationship to revision and history

| Field | Meaning | Changes on edit? |
|---|---|---|
| `schemaVersion` | shape of the persisted document | only on creation / explicit migration |
| `revision` | monotonic optimistic-concurrency counter | yes, every persisted change |
| `Version` rows | content snapshots for rollback | yes, at snapshot points |
| `roomGeneration` | Yjs persistence generation | yes, on collaborative state changes |

These are independent by construction and by test.

---

## 2. Legacy v0 compatibility

- Reads of rows without `schemaVersion` work unchanged.
- Legacy rows remain editable.
- A malformed legacy row can be repaired by sending a valid document through
  `PATCH /api/notes/:id`; the schema version is not changed by the repair.
- No destructive migration utility was added. A migration remains optional and
  out of scope for M3.

---

## 3. Document validation and normalization

`server/src/services/document/documentContract.ts` wraps the **existing**
`collab/validateDoc.ts` structural validator. It returns four distinct
outcomes:

- valid legacy v0;
- valid current version;
- unsupported future version (`422`);
- malformed version or malformed document (`400`).

Validation is applied at:

- note creation (personal and group notes);
- note content PATCH (incoming payload);
- note clone source;
- AI note continuation target and merged result;
- version restore payload;
- AI proposal creation / update / approval / preview.

The validator **detects** and rejects. It does not silently normalize or
repair content. The only structural recovery retained from the existing
collaboration layer is the duplicate-page sanitizer already used at room
boundaries.

---

## 4. Hybrid editing contract

The existing typed operation union in
`server/src/services/review/operations.ts` is reused. No new targeting
mechanism and no new IR were added.

| Mode | Operations | Target |
|---|---|---|
| `selection` | `text.replace`, `text.insert`, `text.delete`, `mark.add`, `mark.remove` | `path` + exact `quote` + optional `occurrence` |
| `block` | `node.setAttrs` | `path` + expected block attributes |

`server/src/services/review/editingContract.ts` derives the mode from the
operation. A client may send `editMode`, but a mismatch is rejected with `400`.
The stored proposal records `editMode` for the review UI.

### Selection-based editing

- The quote must still exist verbatim at the target path.
- `occurrence` disambiguates repeated matches.
- Numeric offsets are never trusted without the quote and path validation.
- A missing target is a structured stale conflict (`target_missing` /
  `proposal_stale`).
- A proposal never applies to a different passage silently.

### Block-based editing

- Reuses the existing path-based `node.setAttrs` operation.
- Missing paths are `target_missing`.
- Attributes cannot rewrite `type` or `content`.
- Neighbouring blocks are covered by tests.

---

## 5. Proposal lifecycle

```
AI/user creates proposal
        │
        ▼
Schema + target validation  ── invalid ──► 400 / 409, note unchanged
        │
        ▼
Preview (read-only)        ── never writes, never bumps revision
        │
        ▼
User decision
   ├── reject ──────────────► status=rejected, note/revision unchanged
   └── approve
           │
           ▼
   ownership + status + baseRevision + target + room checks
           │
           ├── conflict ────► status=stale, 409 structured conflict
           │
           ▼
   pre-change Version snapshot
           │
           ▼
   conditional Mongo write (revision CAS), revision + 1
           │
           ▼
   live Yjs room: system restore + broadcast; queued client updates merge
           │
           ▼
   appliedRevision recorded
```

### Revision-aware request contract

New requests can set `contractVersion: 1`. In that mode `baseRevision` is
**required**; a missing value is a `400`, never “current”.

Legacy requests without `contractVersion` keep working. They still store the
current revision as `baseRevision`, so approval is revision-aware even for the
legacy call shape.

The new frontend calls use `contractVersion: 1` when they have a real base
revision. If they do not, they keep the legacy shape rather than sending a
missing revision under the new contract.

### Approval preconditions

1. document ownership/access;
2. document exists and is not trashed;
3. document schema version is supported;
4. proposal is still pending and is claimed atomically;
5. target still exists and the operation applies;
6. current `revision` equals the proposal’s `baseRevision`;
7. live room has no unsaved edits;
8. Mongo compare-and-set succeeds on that revision.

If step 6 fails, approval returns `409 revision_conflict` and marks the
proposal `stale`. It does not overwrite the newer document, even when the
quoted text still exists.

If step 7 fails, approval returns `409 room_conflict` and leaves the note
unchanged.

---

## 6. Conflict handling

Structured codes returned to the client:

| Code | Meaning |
|---|---|
| `target_missing` | creation/preview could not find the quote/path |
| `proposal_stale` | approval target disappeared |
| `revision_conflict` | note revision moved past the proposal base |
| `room_conflict` | live room has unsaved collaborative edits |
| `apply_failed` | operation could not be applied; note unchanged |

A conflict never partially applies an operation.

---

## 7. Yjs integration

The existing room architecture is preserved.

- A proposal approval with a **dirty** live room is rejected before the Mongo
  write. This prevents losing unsaved collaborative edits.
- A **clean** room receives the accepted document through the existing
  `applySystemRestore` path, exactly like version restore.
- During the commit the room is locked (`beginSystemCommit`). Incoming client
  Yjs updates are queued by the hub, then applied **after** the system restore
  (`endSystemCommit`), so a concurrent edit is merged rather than overwritten.
- `roomGeneration` and the existing generation guard remain in effect.
- `broadcastRestored` tells connected clients to reconcile.
- The API does not write Yjs state directly.

Tested integration boundary: dirty-room rejection, clean-room propagation,
room generation advancement, and queued-update merge path.

---

## 8. Undo / Redo behavior

- A rejected proposal creates **no** Yjs transaction and no undo step.
- An accepted commit is applied as a normal local-origin Yjs system
  transaction. A client `Y.UndoManager` that tracks the local origin can undo
  and redo it. This is tested at the Yjs level with the real room document.
- The client editor’s TipTap history was not exercised in a browser in this
  milestone; the server did not add a parallel AI undo stack or change the
  existing editor history configuration.
- Recovery is also available through the existing version history.

---

## 9. Rollback semantics

- Before the first AI mutation, the service calls the existing
  `maybeCreateVersion(..., force = true)`.
- Identical snapshots are deduped by the existing version service; the latest
  pre-change snapshot remains the rollback point.
- Rollback uses `POST /api/versions/:versionId/restore`, which snapshots the
  current state first and writes the old content back.
- The note’s `schemaVersion` is intentionally unchanged by rollback.
- No second history system was added.
- The existing `MAX_VERSIONS_PER_NOTE = 50` limit is respected.

---

## 10. API compatibility

Existing routes are preserved:

- `POST /api/proposals`
- `PATCH /api/proposals/:id`
- `GET /api/proposals/:id/preview`
- `POST /api/proposals/:id/approve`
- `POST /api/proposals/:id/reject`
- `PATCH /api/notes/:id`
- `POST /api/versions/:versionId/restore`

Additive request fields on proposal creation:

```json
{
  "baseRevision": 12,
  "contractVersion": 1,
  "editMode": "selection"
}
```

Additive response field: `proposal.editMode`.

`GET /api/notes/:id` returns `schemaVersion` for new documents. A legacy row
omits the field, which means v0.

Legacy `PATCH /api/notes/:id` without `baseRevision` is still accepted by
design, so old clients keep saving. This is the documented legacy gap; the new
AI proposal contract does not use it.

---

## 11. New files

- `server/src/services/document/schemaVersion.ts`
- `server/src/services/document/documentContract.ts`
- `server/src/services/review/editingContract.ts`
- `server/src/test/schemaVersion.test.mts`
- `server/src/test/hybridEditing.test.mts`
- `docs/ai-architecture/phase-03/M3-DOCUMENT-SCHEMA-HYBRID-EDITING.md`

## 12. Modified files

- `server/src/models/Note.ts`
- `server/src/models/Proposal.ts`
- `server/src/routes/notes.ts`
- `server/src/routes/versions.ts`
- `server/src/routes/groups.ts`
- `server/src/routes/aiNotes.ts`
- `server/src/routes/proposals.ts`
- `server/src/seed/index.ts`
- `server/src/services/review/proposalService.ts`
- `server/src/collab/rooms.ts`
- `server/src/collab/hub.ts`
- `server/package.json`
- `server/src/test/proposals.api.test.mts`
- `server/src/test/groups.test.mts`
- `client/src/api/endpoints.ts`
- `client/src/types/review.ts`
- `client/src/components/review/ProposalPanel.tsx`
- `client/src/components/groups/GroupProposalsPanel.tsx`
- `client/src/editor/proposals/useNoteGroupReview.ts`

---

## 13. Tests executed (exact results)

Command environment:

```bash
EMAIL_VERIFICATION=false \
MONGOMS_SYSTEM_BINARY=/usr/bin/mongod \
MONGOMS_SYSTEM_BINARY_VERSION_CHECK=false
```

| Suite | Result |
|---|---|
| `test:schema` | **7 / 7 pass** |
| `test:hybrid` | **12 / 12 pass** |
| `test:proposals` | **39 / 39 pass** |
| `collab.test.mts` | **50 / 50 pass** |
| `test:groups` | **19 / 19 pass** |
| `test:ainotes` | **67 tests, 66 pass, 1 fail** (baseline) |
| `ainotes.engine.test.mts` | **10 tests, 1 pass, 9 fail** (baseline) |
| server `npm run typecheck` | **pass** |
| server `npm run build` | **pass** |
| client `npm run typecheck` | **pass** |
| client `npm run build` | **pass** |

The two baseline failures are the M0/M2 known failures:

- 9 in `ainotes.engine.test.mts` (mocked provider / DNS guard).
- 1 in `ainotes.smart.test.mts` (`formatting-only keeps source sentences
  verbatim and adds no boxes` — unexpected keyterm).

They are not caused by M3.

The test harness now sets `EMAIL_VERIFICATION=false` after loading `.env` so
tests run against isolated configuration. Production `.env` was not changed.

---

## 14. Known limitations

- The TipTap/ProseMirror client history was not driven through a browser. The
  Yjs undo/redo path is tested; browser-level keyboard undo/redo remains a
  manual check.
- The legacy `PATCH /api/notes/:id` endpoint still allows a missing
  `baseRevision` for old clients. New AI proposal requests do not.
- A live room with unsaved edits rejects AI approval by design. The user must
  let the room persist, then retry with a fresh proposal.
- There is no persistent AI draft/job system, no RAG, no Redis, and no separate
  AI history.

---

## 15. Remaining risks

- A client update that arrives exactly during a system commit is queued and
  merged by the CRDT. The merge is safe, but the final visual result depends on
  CRDT conflict resolution when both sides changed the same text.
- A proposal whose base revision is older than the persisted note is always
  rejected, even if the target text is intact. This is intentional and may
  require the user to recreate the proposal.
- Legacy documents with a malformed shape remain readable but content writes
  are rejected unless the client sends a valid replacement document.

---

## 16. Deviations from the approved architecture

- No new endpoint was added. The new contract is an additive extension of the
  existing proposals API, preserving route paths and legacy calls.
- `editMode` is optional on the wire and derived from the operation. A mismatch
  is rejected, so it cannot be used to smuggle a different target model.
- Yjs commits use the existing `applySystemRestore` path plus a new short
  system-commit lock with queued client updates. This is an additive safety
  mechanism, not a replacement of the room architecture.

---

## 17. Production safety

- No production data was changed.
- No destructive migration was run.
- No deploy was performed.
- No production service was restarted.
- Production `.env` was not modified.
