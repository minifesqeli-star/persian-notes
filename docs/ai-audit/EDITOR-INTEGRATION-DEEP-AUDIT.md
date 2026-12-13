# Editor Integration Deep Audit — Sampa Note

## 1. Selection extraction

- Client file: `client/src/editor/aiInsert.ts`.
- `/api/ai/run` receives `text` (selection/document) and optional `noteId`.
- Selection text is sent by the caller; server does not extract DOM selection.

## 2. Position preservation

- Server returns text output only.
- Client inserts nodes into editor at current selection (implementation details in `aiInsert.ts` not fully audited here).

## 3. Concurrent document change

- No server-side locking for `/api/ai/run`.
- Client-side conflict handling not fully verified.

## 4. Output insertion

- `aiOutputToNodes` converts AI text to TipTap nodes (flashcards, QA, tables, headings, bullets).
- AI Note Generator inserts a full document via commit.

## 5. Scope of change

- AI Actions replace the selected text/paragraph.
- AI Note commit can create a new note or append/replace an existing note.

## 6. Formatting preservation

- AI Note IR uses only supported nodes.
- `validateGeneratedDoc` rejects unsupported nodes and attrs.
- `cloneGeneratedDoc` strips extra keys.

## 7. Undo/Redo

- Not explicitly handled by AI routes.
- Editor relies on TipTap history; not verified in this audit.

## 8. Live collaboration (Yjs)

- Commit to an existing note triggers `applySystemRestore` and `broadcastRestored` if a room exists.
- Prevents stale editor overwrite.
- Concurrency details depend on `collab/rooms.ts` (not fully audited).

## 9. Preview and Diff

- Generate returns `doc` and `draftText`.
- Client previews before commit.
- `validate-doc` checks body text equality.
- Commit supports optional browser-refined `doc`.

## 10. Pagination

- Server: `paginateDoc` in `server/src/services/ai/notes/pagination.ts`.
- Client: `aiNoteReflow.ts` and `aiNoteLayout.ts` refine packing with DOM measurements.
- Risk: server and client can produce different page counts.

## 11. Reflow timing

- Client reflow runs after render (details in `aiNoteReflow.ts`, not fully read).

## 12. Tables and large blocks

- Server pagination groups oversized blocks into one page with warning.
- Client reflow handles DOM heights.

## 13. Flow map

User Action → Frontend → API → AI Processing → Validation → Preview → Editor Update → Persistence.

Verified: `aiInsert.ts`, `aiNoteLayout.ts`, `aiNoteReflow.ts`, `AIDiffModal.tsx`, `SmartNoteModal.tsx`, `AiNotesPage.tsx`.
Partial: Undo/Redo, exact selection logic, client reflow details.
Unknown: `AIDiffModal` full implementation (not read).
