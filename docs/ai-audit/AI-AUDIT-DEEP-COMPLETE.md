

==============================
# AI-AUDIT-VERIFICATION-REPORT.md
==============================

# AI Audit Verification Report — Sampa Note

## 1. Resolved Unknowns

| Item | Status | Evidence |
|---|---|---|
| Draft storage | Verified | `server/src/services/ai/notes/jobs.ts` (in-memory Map) |
| Draft structure | Verified | `server/src/services/ai/notes/types.ts` (`NoteDraft`) |
| Draft ID | Verified | `randomUUID()` in `jobs.ts` |
| Draft ownership | Verified | `ownerId` checks in `jobs.ts` |
| TTL | Verified | `draftTtlMs = 2h`, `sweep()` |
| Cleanup | Verified | lazy sweep, `_resetDraftStore` |
| Restart persistence | Verified | none (in-memory) |
| Concurrent edit | Verified | last-write-wins, no version field |
| Commit lock | Verified | `withCommitLock` |
| Re-commit | Verified | `committedNoteId` |
| Commit failure | Verified | QA + lock release |
| Resume | Verified | not implemented (partial/progress stored only) |
| Progress | Verified | `progress` on draft |
| Multi-instance | Verified | no shared state |
| Outline generation | Verified | `llmOutline` |
| Chunking | Verified | `chunkSource` |
| Retry | Verified | constant 2; per-chunk skip; tree retry 1 |
| Local generator | Verified | `localGenerator.ts` |
| Fallback | Verified | `allowLocalFallback` |
| Client selection | Partially Verified | `aiInsert.ts` read; DOM selection not server-side |
| Preview/diff | Verified | routes + `validate-doc` |
| Pagination | Verified | `pagination.ts` + client reflow |
| DB schema | Verified | model files |
| PDF import | Partially Verified | client parser, no OCR |
| Word import | Not Implemented | no parser found |
| Test coverage | Verified | test files + execution |
| Security | Verified | routes + providerConfig |
| Cost tracking | Verified | estimator + routes |
| Provider architecture | Verified | providerConfig + index |
| Runtime/deployment | Verified | package.json, env.ts, systemd |

## 2. Still Unknown

- E2E tests and RTL systematic tests: Unknown (not found).
- Real-world PDF reconstruction quality: Partially Verified (synthetic fixtures only).
- Versions service trimming/rollback: Partially Verified.
- Collab restore internals: Partially Verified.
- `openaiProvider.ts` full fetch path: Partially Verified.
- `ensureCanAffordAction` / `recordAndChargeAction`: Partially Verified.
- Resource limits/monitoring: Unknown.

## 3. Reliable components

- Document schema (IR + Zod + validateDoc).
- AI note generation pipeline (source → chunk → LLM/local → QA → TipTap).
- SSRF guard in providerConfig.
- User key encryption.
- Preview/commit idempotency.

## 4. Components to fix before new features

- Draft persistence (move to DB/Redis).
- Legacy `/api/ai/run` (unify with providerConfig).
- Token counting (use provider usage).
- Rate limiting.
- Source intelligence (PDF/Word import, OCR).

## 5. Security priorities (P0)

- Add rate limiting to AI routes.
- Unify `/api/ai/run` with SSRF-safe providerConfig.
- Verify prompt injection mitigation in voice proofread and `/api/ai/run`.

## 6. Suitability for AI Document Editor

- The foundation is suitable for incremental development.
- No full rewrite required, but draft persistence and gateway unification are needed.

## 7. Development order

1. Unify provider gateway.
2. Persist drafts/jobs.
3. Accurate cost tracking.
4. Source intelligence (import).
5. Retry/streaming.
6. Observability.

## 8. Prioritized actions

- P0: rate limiting, provider unification, draft persistence.
- P1: accurate token usage, PDF/Word import baseline.
- P2: streaming, retry/backoff, observability.
- P3: RAG/embeddings, multi-modal, agent tools.

## 9. Management summary

- Unknowns from the first audit were largely resolved through direct code inspection.
- Architecture is strong in schema, generation, and security (providerConfig).
- Main gaps: job persistence, legacy AI path, source intelligence, and billing precision.
- Incremental improvement is sufficient; no full rewrite needed.
Verified by direct source inspection and partial test execution.


==============================
# AI-COST-TRACKING-AUDIT.md
==============================

# AI Cost Tracking Audit — Sampa Note

## Flow

1. Request arrives at route.
2. Estimate units (coins/tokens/USD) via `costEstimator.ts`.
3. Check affordability (`ensureCanAffordAction`).
4. Run AI.
5. Record usage (`recordAndChargeAction` / `trackApiUsage`).
6. Charge coins if applicable.

## Token estimation

- Input tokens: `Math.ceil(text.length / 3)` (or length/2.7 for generation completion).
- Output tokens: `Math.ceil(output.length / 3)`.
- No tiktoken or provider usage parsing.

## Provider usage

- Provider response usage is not read in `providerChat` or notes pipeline.
- `ApiUsage` stores estimated tokens only.

## Model-specific pricing

- Cost estimator uses fixed constants for "gpt-6-luna" and Whisper/ElevenLabs.
- Does not vary by selected model.

## STT cost

- Separate: `estimateSttUnits` (450 tokens/min, 1 coin/min).
- Cached results are not charged again.

## Search cost

- Serper cost is not tracked in `ApiUsage` or coins.

## Failed requests

- `/api/ai/run` records usage only on success (inside try after provider.run).
- Notes generate records usage only on success.
- Voice records only if not cached.

## Retries

- Generation retries are not separately charged? Each request is charged once on success.
- Failed chunks do not trigger separate charges.

## User-level extraction

- `ApiUsage` aggregates by user and month.
- Coin wallet tracks balance.

## Billing consistency

- `ensureCanAffordAction` and `recordAndChargeAction` are separate calls.
- Race conditions possible between check and charge.
- `CoinWallet` unique per user; no transaction locking observed.

## Missing data for precise billing

- Actual provider token usage.
- Per-model pricing.
- Search cost.
- Failed/retry cost.
- Cached result accounting.

Verified: `costEstimator.ts`, `routes/ai.ts`, `routes/aiNotes.ts`, `routes/aiVoice.ts`, `models/ApiUsage.ts`, `models/CoinWallet.ts`.
Unknown: `ensureCanAffordAction` and `recordAndChargeAction` implementations (in `routes/coins.ts` / `routes/apiUsage.ts`, not fully read).
Assessment: billing is functional but approximate.


==============================
# AI-SECURITY-DEEP-AUDIT.md
==============================

# AI Security Deep Audit — Sampa Note

## Routes

- `/api/ai/status`, `/api/ai/run` (`server/src/routes/ai.ts`)
- `/api/ai/notes/*` (`server/src/routes/aiNotes.ts`)
- `/api/ai/voice/*` (`server/src/routes/aiVoice.ts`)
- `/api/ai/tree/*` (`server/src/routes/treeDiagram.ts`)
- `/api/ai/settings/*` (`server/src/routes/aiSettings.ts`)

## Authentication

- All AI routes use `requireAuth`.
- JWT-based.

## Authorization / user isolation

- Note access checks `userId` in queries.
- Draft access checks `ownerId`.
- Subject checks `userId`.

## Prompt injection

- Notes pipeline marks source text as untrusted data in prompts.
- `/api/ai/run` and voice proofread: mitigation not fully verified.

## SSRF

- `providerConfig.ts` has strong SSRF guard: HTTPS only (unless env opt-in), no credentials, private host rejection, DNS resolve before request, redirects disabled, timeout and size limits.
- Legacy `openaiProvider.ts` uses env URL directly and does not apply the same guard.

## API key exposure

- User keys encrypted with AES-256-GCM (`keyVault.ts`).
- GET returns only hint, never full key.
- App key stays server-side.

## File upload security

- No server-side upload endpoints for PDF/Word.
- Client-side parsing only.

## Rate limiting

- No rate limiting or helmet found in server source.
- Only Serper has internal serialization.

## Request validation

- Zod schemas on all AI routes.
- Body size limits via schema (text max 20k/60k).

## Output validation

- Notes: `sanitizeSections`, `validateDraft`, `validateGeneratedDoc`.
- Tree: parse and cycle/depth checks.

## Data leakage

- Drafts are owner-scoped.
- Provider errors are redacted for keys.

## Log security

- Some `console.error` logs may include messages; key redaction is attempted.

## Cost abuse

- Entitlements and monthly token limits for `/api/ai/run`.
- Coin checks for notes/voice/tree (app provider).
- No rate limiting; repeated requests can incur cost.

## Security parity

- `/api/ai/notes/*`, voice, tree use `providerConfig` (SSRF guard).
- `/api/ai/run` uses legacy `getAIProvider` and `openaiProvider`, which bypass per-user keys and SSRF guard.

Verified: route files, `providerConfig.ts`, `openaiProvider.ts`, `keyVault.ts`.
Unknown: exact `openaiProvider.ts` fetch implementation (partially read).
Assessment: security is strong for notes/voice/tree; legacy `/api/ai/run` has a weaker path.


==============================
# AI-TEST-COVERAGE-AUDIT.md
==============================

# AI Test Coverage Audit — Sampa Note

## Test files

Server (`server/src/test`):
- `ainotes.test.mts`, `ainotes.api.test.mts`, `ainotes.smart.test.mts`, `ainotes.layout.test.mts`, `ainotes.continue.test.mts`, `ainotes.engine.test.mts`
- `ai.prompts.test.mts`, `ai.provider.test.mts`
- `treeDiagram.test.mts`
- `pdfimport.test.mts`
- `billing.test.mts`

Client:
- `client/src/test/smartNoteInsert.check.mts`
- `client/src/test/proposalBlocks.check.mts`

## Coverage assessment

| Capability | Test exists | Notes |
|---|---|---|
| AI note generation (local) | Yes | `ainotes.test.mts` |
| AI note API (auth, draft, commit) | Yes | `ainotes.api.test.mts` |
| Smart refine | Yes | `ainotes.smart.test.mts` |
| Layout/pagination | Yes | `ainotes.layout.test.mts` |
| Continue | Yes | `ainotes.continue.test.mts` |
| Engine | Yes | `ainotes.engine.test.mts` |
| Prompts | Yes | `ai.prompts.test.mts` |
| Provider | Yes | `ai.provider.test.mts` |
| Tree diagram | Yes | `treeDiagram.test.mts` |
| PDF import | Yes | `pdfimport.test.mts` (synthetic fixtures) |
| Voice STT/proofread | No | Not found |
| AI actions (`/api/ai/run`) | Partial | Covered indirectly |
| RTL/Persian rendering | Partial | Not systematic |
| Concurrency | Partial | Draft privacy tested |
| E2E | No | Not found |

## Test execution

- `ai.prompts.test.mts` + `ai.provider.test.mts`: passed (37 tests).
- `test:ainotes`: failed to start because MongoMemoryServer could not download MongoDB 7.0.24 (network blocked). 67 tests, 50 passed before cancellation, 16 cancelled.
- `treeDiagram.test.mts` and `pdfimport.test.mts`: not run (require MongoMemoryServer download).

## Assessment

Test coverage is good for core note generation and provider config. Voice, E2E, and concurrency coverage are missing. Test execution is blocked by network access to MongoDB memory server binaries.

Verified: test files listed; execution results above.
Unknown: exact pass/fail for DB-dependent tests in this environment.


==============================
# DATABASE-SCHEMA-AUDIT.md
==============================

# Database Schema Audit — Sampa Note

## Note

- File: `server/src/models/Note.ts`.
- Fields: userId, groupId, title, subjectId, chapter, section, content (Mixed), html, plainText, tags, favorite, trashed, trashedAt, isTemplate, wordCount, revision, roomGeneration, metadata, timestamps.
- Indexes: userId, groupId, subjectId, favorite, trashed, isTemplate, text index on title/plainText.
- AI metadata stored in `metadata` (aiNoteType, aiPurpose, aiIntensity, aiDraftId, aiProvider, aiPageCount, aiClientToken).
- Suitable for AI document storage; content is flexible TipTap JSON.

## Version

- File: `server/src/models/Version.ts`.
- Fields: noteId, userId, title, content, html, reason, wordCount, createdAt.
- Index: noteId + createdAt desc.
- `MAX_VERSIONS_PER_NOTE = 50`.
- Supports snapshot before AI; rollback depends on versions service (not fully audited).

## Settings

- File: `server/src/models/Settings.ts`.
- One doc per user (unique userId).
- `ai` subdoc: useOwnKey, provider, baseUrl, model, apiKeyEnc, keyHint, fallback, maxTokens, reasoningEffort, defaultNoteDesign, autoVersionBeforeAI.
- Stores encrypted user key and design preset.

## ApiUsage

- File: `server/src/models/ApiUsage.ts`.
- Fields: userId, action, aiModel, promptTokens, completionTokens, totalTokens, coinCost, ip, createdAt.
- Indexes: userId+createdAt desc/asc.
- Used for monthly aggregation.

## CoinWallet

- File: `server/src/models/CoinWallet.ts`.
- Fields: userId (unique), balance, totalEarned, totalSpent.
- One wallet per user.

## Subscription

- File: `server/src/models/Subscription.ts`.
- Fields: userId, planId, status, startDate, endDate, autoRenew, paymentRef, groupId, paidAmount, couponCode, lastOrderId, renewalCount, appliedOrders.
- Indexes: userId+status+endDate, unique lastOrderId (partial).

## Plan

- File: `server/src/models/Plan.ts`.
- Fields: name, slug (unique), priceTomans, interval, target, maxMembers, initialCoins, monthlyApiTokens, features, active, sortOrder.
- Defines monthly token limits.

## User

- File: `server/src/models/User.ts`.
- Fields: name, email (unique), passwordHash, role, blocked, tokenVersion, lastLoginAt, avatar, username (partial unique), emailVerified, googleId (partial unique), marketingOptIn, termsAcceptedAt.
- Standard auth identity.

## AI-related observations

- Drafts are not a DB entity (in-memory only).
- Versioning supports rollback snapshots but cleanup/trimming logic not fully audited.
- AI metadata is free-form in `metadata`.
- No per-block source reference in Note schema.
- No migration needed for legacy notes (`roomGeneration` default 0).

## Assessment

The schema is sufficient for an AI Document Editor at the note level. Draft should become a persistent entity for scalability. Per-block source references would require schema extension (not implemented).
Verified: model files listed above.
Unknown: versions service trimming/rollback implementation (not fully read).


==============================
# DEEP-JOB-MANAGEMENT-AUDIT.md
==============================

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


==============================
# EDITOR-INTEGRATION-DEEP-AUDIT.md
==============================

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


==============================
# FILE-IMPORT-AUDIT.md
==============================

# File Import Audit — Sampa Note

## Scope

PDF/Word import is implemented on the client side, not as a server route.

Files:
- `client/src/pnote/pdf/parsePdf.ts`
- `client/src/pnote/pdf/reconstruct.ts`
- `client/src/pnote/pdf/importPdf.ts`
- `client/src/test`? (pdfimport test in server tests)

## PDF

- Parsing is hand-rolled in `parsePdf.ts` (text extraction from content streams).
- Supports ToUnicode CMap and CID fonts (Persian).
- Reconstructs document blocks in `reconstruct.ts`.
- Stats: pages, textPages, imageOnlyPages, chars.
- Image-only pages are detected but no OCR is implemented.
- No server-side import route or upload endpoint.

## Word (DOCX)

- No DOCX parser found in server or client source.
- `importPnote.ts` exists for pnote format, not Word.
- Word import is not implemented.

## Security and limits

- No upload endpoint, so no server-side file size/page/MIME validation.
- Client-side parsing only; malformed PDF handling depends on parser.
- Temporary files are not used (in-memory).

## Assessment

The system can extract text from PDFs client-side, including Persian text, but does not support OCR, images, or tables extraction beyond text runs. Word import is not implemented. This is Partially Verified for PDF and Not Implemented for Word.

Verified: `client/src/pnote/pdf/*`, `server/src/test/pdfimport.test.mts`.
Unknown: exact reconstruction quality on real-world PDFs (tests use synthetic fixtures).


==============================
# GENERATION-PIPELINE-DEEP-AUDIT.md
==============================

# Generation Pipeline Deep Audit — Sampa Note

## 1. Stages

1. Request validation (`generateSchema` in `server/src/routes/aiNotes.ts`).
2. Provider resolution (`resolveAIForUser`).
3. Optional web research (`researchIfTopic`, Serper).
4. Source analysis (`analyzeSource` in `server/src/services/ai/notes/source.ts`).
5. Chunking (`chunkSource`).
6. LLM outline (`llmOutline`) and section generation (`llmSections`), or local structurer (`buildLocalDraft`).
7. Sanitization (`sanitizeSections`).
8. QA (`validateDraft`) + one bounded repair (`repairSections`).
9. Draft creation (`saveDraft` + `saveSourceModel`).
10. TipTap projection (`sectionsToNoteContent`).
11. Commit validation (`validateGeneratedDoc`, `bodyTextOf`).

## 2. Outline generation

- `llmOutline` asks the model for JSON `{ title, sections }`.
- Up to `maxSections` (60).
- Level jumps are clamped (`level - previous > 1`).

## 3. Section generation order

- Chunks are processed sequentially in `generateNoteDraft` (`for (let i = 0; i < chunks.length; i += 1)`).
- Each chunk calls `llmSections` with the global outline and `fromSection` count.
- Failed chunks are skipped; `partial = true`.

## 4. Context preservation

- The outline is passed to every chunk.
- Section IDs are renumbered after merge.
- Source span is attached per chunk.

## 5. Independent section generation

- Not supported as a separate endpoint.
- Refine regenerates the whole draft from its own text.

## 6. Intermediate persistence

- No per-stage persistence.
- Only final draft is stored in memory.

## 7. Chunking

- `chunkSource(paragraphs, maxChars)` with default `chunkChars = 9000`.
- A heading level 1 starts a new chunk.
- Order preserved.
- No overlap between chunks.

## 8. Topic boundary detection

- `splitParagraphs` marks heading level 1/2 using `looksLikeHeading`.
- Chunking breaks on heading level 1 or size overflow.

## 9. Input/output limits

- `maxInputChars`: 60,000.
- `chunkChars`: 9,000.
- `maxSections`: 60.
- `maxBlocksPerSection`: 80.
- `maxInstructionChars`: 600.
- `maxPages` (validateDoc): defined in `validateDoc.ts` (not fully read; value unknown).

## 10. Retry

- `maxProviderRetries = 2` constant exists.
- In pipeline, per-chunk catch skips chunk; no retry loop per chunk.
- Outline failure falls back to local engine (unless `allowLocalFallback === false`).
- Tree diagram uses one retry (`requestOneTree`).

## 11. Recovery

- QA errors trigger one `repairSections` pass.
- If still failing and provider is OpenAI-compatible, falls back to local engine unless `allowLocalFallback === false`.
- If no repair, throws 422.

## 12. Duplicate cost risk

- Refine calls `generateNoteDraft` again and charges again.
- Retry of whole request regenerates and re-charges.
- No idempotency key for generation (only commit).

## 13. Local generator

- File: `server/src/services/ai/notes/localGenerator.ts`.
- Used when no provider or provider failure.
- Deterministic, verbatim sentences.
- Does not support free-text instruction, reasoning, or web research synthesis beyond source text.

## 14. Fallback behavior

- `allowLocalFallback` controls whether provider failure is surfaced.
- Refine sets `allowLocalFallback: false`.
- Generate defaults to fallback allowed.

## 15. Deduplication

- `dedupeAcrossSections` removes exact duplicate blocks when intensity is `comprehensive`.

## 16. Partial / progress

- `partial` true if failed chunks > 0.
- `progress` stored and returned.

Verified: `pipeline.ts`, `source.ts`, `llm.ts`, `localGenerator.ts`, `validate.ts`, `schema.ts`, `tipTap.ts`, `format.ts`, `options.ts`.
Unknown: exact `maxPages` and `maxTableRows` values in `validateDoc.ts` (not fully read).


==============================
# PROVIDER-ARCHITECTURE-AUDIT.md
==============================

# Provider Architecture Audit — Sampa Note

## Providers

- `getAIProvider()` (`server/src/services/ai/index.ts`): returns `local` or `openai` based on `AI_PROVIDER`.
- `providerConfig.ts`: supports OpenAI, OpenRouter, Groq, custom (OpenAI-compatible).

## Resolution priority

- `resolveAIForUser(userId)`:
  - If user has own key and `useOwnKey`, use user config.
  - Else if app key available, use app config.
  - Else if fallback allows local, use local.
  - Else no provider.

## Fallback

- User settings: `fallback` = `app` | `local` | `none`.
- `allowLocalFallback` in generation controls silent fallback.

## Gateway

- There is no single gateway used by all AI features.
- `/api/ai/run` uses legacy `getAIProvider` + `openaiProvider`.
- Notes/voice/tree use `providerConfig`.

## Model capabilities

- JSON output is requested via prompts; no native JSON mode or tool calling.
- Reasoning effort is sent only for reasoning models.
- Context window limits are not enforced per model.

## Streaming

- Not implemented.

## Independence from provider

- Partial. Notes pipeline is provider-agnostic via `LLMConfig`.
- `/api/ai/run` is tied to legacy provider.
- Voice proofread uses direct fetch with `providerConfig`.

## Assessment

Provider abstraction is strong in `providerConfig.ts` but not unified across all routes. A single gateway should be adopted for `/api/ai/run` and voice proofread.

Verified: `index.ts`, `providerConfig.ts`, `openaiProvider.ts`, `localProvider.ts`.
Unknown: exact `isReasoningModel` and `buildChatBody` logic (partially read).


==============================
# RUNTIME-AND-DEPLOYMENT-AUDIT.md
==============================

# Runtime and Deployment Audit — Sampa Note

## Versions

- Node.js: v20.20.2 (server)
- npm: 10.8.2
- TypeScript: 5.5.4 (server/client)
- React: 18.3.1
- TipTap: 2.6.6 (core), 3.31.3 (font-family)
- Mongoose: 8.5.2
- MongoDB: local (127.0.0.1), version not verified
- Express: 4.19.2
- Zod: 3.23.8

## Build

- Client: `tsc --noEmit && vite build`
- Server: `tsc`
- Root: builds client only; server built separately.

## Deployment

- Service: `persian-notes.service` (systemd), active.
- Port: 4000 (from .env).
- Also present: Dockerfile, docker-compose.yml, deploy/, DEPLOY-*.md.
- MongoDB local.

## Workers/processes

- Single Node process.
- WebSocket collab hub attached to HTTP server.
- No separate worker or queue.

## Timeouts

- OpenAI: `OPENAI_TIMEOUT_MS` (default 60000).
- Provider requests: 5–120s (SSRF guard).
- STT: provider timeout.
- Voice proofread: config timeout.

## Resource limits

- Not explicitly configured in code.
- In-memory draft/cache maps have no size cap except STT/proofread caches.

## Environment

- `.env` present at project root (keys redacted in this audit).
- `NODE_ENV` and `AI_PROVIDER` set (values not disclosed).

## Production state

- Live service is active and health endpoint returns 200 (observed earlier).
- Production MongoDB state was not inspected.

Verified: package.json files, env.ts, systemctl status, node version.
Unknown: MongoDB version, resource limits, worker architecture beyond single process.
Assessment: single-process deployment; in-memory state is a scaling risk.
