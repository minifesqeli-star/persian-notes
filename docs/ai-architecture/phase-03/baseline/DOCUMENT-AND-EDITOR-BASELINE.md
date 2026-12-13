# Document Schema and Editor Contract Baseline

## 1. Canonical Document Storage (`CONFIRMED`)
- **MongoDB Model (`server/src/models/Note.ts:L12-63`):**
  - `content`: `Schema.Types.Mixed` (TipTap JSON `{ type: 'doc', content: [...] }`, plus optional `floatingElements` array).
  - `html`: `String` (rendered HTML for export/preview).
  - `plainText`: `String` (text-indexed for search).
  - `revision`: `Number` (`default: 0`), monotonic write counter for optimistic concurrency (`Note.ts:L25,L61`).
  - `roomGeneration`: `Number` (`default: 0`), server-authoritative Yjs flush generation (`Note.ts:L32,L62`).
  - `metadata`: `Schema.Types.Mixed` (`pageEstimate`, `templateId`, custom keys).
- **Schema Versioning:** **ABSENT (`CONFIRMED`).** Neither `NoteSchema` nor the TipTap JSON `content` carries an explicit `schemaVersion` field today.

## 2. AI Generation IR & TipTap Conversion (`CONFIRMED`)
- **Zod IR (`server/src/services/ai/notes/schema.ts:L34-122`):**
  - `aiBlockSchema` discriminated union on `kind`: `paragraph`, `heading`, `bullets`, `numbered`, `callout`, `question`, `longAnswer`, `trueFalse`, `mcq`, `matrix`, `keyTerm`, `formula`, `quote`.
  - `aiSectionSchema` (`id`, `title`, `blocks[]`) and `aiSectionsSchema` (`sections[]`).
  - `parseAiSections()` validates raw LLM JSON against `aiSectionsSchema` and extracts valid sections/blocks.
- **IR -> TipTap (`server/src/services/ai/notes/tipTap.ts:L61-147`):**
  - `blockToNode(block)` maps each IR `Block` into TipTap nodes (`paragraph`, `heading`, `bulletList`, `orderedList`, `calloutBlock`, `questionBlock`, `longAnswerBlock`, `trueFalseBlock`, `mcqBlock`, `matrixCompareBlock`, `mathEquation`, `blockquote`).
  - `sectionsToNoteContent()` wraps sections into `{ type: 'doc', content: [...] }` with `pageBreak` nodes (`paginateDocument()`).
- **Generated Doc Validator (`server/src/services/ai/notes/validateDoc.ts:L41-304`):**
  - `validateGeneratedDoc(input)` checks node whitelist, nesting, and `GENERATED_DOC_LIMITS` before `/api/ai/notes/validate-doc` or `/commit`.

## 3. Revisions, History & Yjs Collaboration (`CONFIRMED`)
- **Optimistic Concurrency (`server/src/routes/notes.ts:L93-104`):**
  - `assertBaseRevision(note, baseRevision)` compares `note.revision` to client-supplied `baseRevision` and throws `409` (`code: 'revision_conflict'`, `meta.revision`).
  - **Backward-compatibility gap (`notes.ts:L94`):** If `baseRevision === undefined`, the check is skipped!
- **Version History (`server/src/models/Version.ts`, `notes.ts:L108-127`):**
  - `maybeCreateVersion()` snapshots `{ title, content, html, wordCount, reason }` into `Version` (throttled to `10 min` unless `force = true`, capped at `MAX_VERSIONS_PER_NOTE = 50`).
  - `/api/ai/run` triggers `maybeCreateVersion(..., force=true)` before running (`ai.ts:L119-128`).
- **Yjs Collaboration (`server/src/collab/roomDoc.ts:L47-90`):**
  - Y.Doc stores `page:<pageId>` `Y.XmlFragment`s, `pageOrder` `Y.Array`, `pageMeta` `Y.Map`, and `floatObj:<pageId>` `Y.Map`s.
  - `docJsonFromYRoom()` projects Yjs state to TipTap JSON and guards against stale client submissions via `pendingDocGeneration >= room.roomGeneration`.

## 4. Hybrid Editing Contract Readiness (`CONFIRMED`)
- **Whole-note creation/validation:** `/api/ai/notes/generate` + `/validate-doc` + `/commit` operate on whole generated drafts.
- **Selection/Block operations:** `proposals.ops.test.mts` & `server/src/services/review/operations.ts` already implement deterministic path-based + text-quote-anchored operations, occurrence disambiguation, and stale-anchor refusal (`CONFIRMED` in test run).
- **Gap for Phase 03:** `/api/ai/run` currently accepts plain `text` (`max 20,000`) and returns plain `output` without `baseRevision` precondition, block/selection anchor validation, or structured TipTap/IR diff application (`CONFIRMED`, `ai.ts:L38-44,L155`).
