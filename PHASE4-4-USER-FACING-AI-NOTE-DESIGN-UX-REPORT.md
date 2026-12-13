# Phase 4.4 | Sampa Note

## Pre-implementation audit • 2026-12-13

GitHub main c6c0891. Production parity unverified. SSH to the supplied host on 22 refused the connection before authentication. /opt/persian-notes is absent here. Chromium at 1440×880 and 390×880 captured the public /ai-notes redirect to /login. No authenticated production DOM was available.

App.tsx protects /ai-notes with RequireAuth. AiNotesPage owns the mode picker and text input, import, subject, title, type and character limit. goDesign already opens NoteDesignStage before generate, then the user reviews, revises or commits. VoiceToNoteStudio owns five steps, local audio decoding, recording, range selection, direct uploads, transcription, proofreading, cost estimates and output choices. Its design controls currently follow generation. Switching modes unmounts voice state.

Both call aiNotesApi.generate → POST /api/ai/notes/generate with lesson text or transcript. The route researches topics, checks usage, runs generateNoteDraft and builds a temporary TipTap doc. Neither sends design until /commit. Both paginateAiDoc calls use the client design. Commit checks the draft and page content, sanitizes noteDesign, stores content.noteDesign and returns the note for /editor/:id. EditorPage loads that field and mergeContent includes noteDesignRef in saves. Continuing a note with append preserves its existing design.

Plan: keep both workflows mounted, add a voice design step before generation, reuse NoteDesignStage with independent per-source NoteDesign instances. Resolve defaults explicitly for new notes. Validate numeric edits before advancing. Pass noteDesign separately from model instructions, sanitize it on draft creation and commit. Preserve subsequent manual edits. Use pageLayoutState, mergePreset, pageGeometry and existing running bands/column rules shared with editor and print. No change to legacy schema, export or billing.

## Implemented behavior

The authenticated baseline was captured locally before edits with API fixtures in Chromium at 1440×880 and 390×880, for both modes. Sampa navigation, header and the input forms stay in place. The mode picker hides inactive workflows to retain the File/Blob, audio buffer, range, undo history, transcript, subject, title, source and options. Switching is unavailable during voice processing and text generation. The voice waveform redraws on return. Late estimates and cancelled text generations cannot replace newer results.

Voice now follows upload/record and trim → transcript/proofread → type and instructions → design and approval → paginated preview → save and open. The estimate retains five billing operations and labels generation as step 4. Voice uses /api/ai/voice/estimate, /transcribe and /proofread under that prefix. Text follows input and type → design and approval → draft review/edit → save and open. Both use the same component and contract. The text path seeds saved defaults, audio seeds the catalog default. Each source retains its own design.

NoteDesignStage uses the six notePresets entries, mergePreset, resolveNoteTypography and resolvePageGeometry. A4, A5, Letter and custom sizes and orientation precede expandable margins, running heads and RTL columns. The approximate first page and review show the selected style, dimensions, writable region, four margins, running text, numbers and column geometry. Desktop keeps the preview alongside the controls. Mobile stacks it below. Native buttons, labels, disclosure controls, focus rings, aria-pressed/current and alerts expose state. Numeric edits use pageLayoutState limits. Invalid transient input stays local, blocks confirmation and leaves the last valid layout intact. Returning from a previous step restores committed valid choices. Empty enabled bands require text.

POST /api/ai/notes/generate accepts optional noteDesign. sanitizeNoteDesign and sanitizePageLayout filter the object independently of the AI prompt, before generation. sectionsToNoteContent includes the result on the draft document. The wizard keeps its own current design during retries and revisions. Browser pagination measures the reviewed draft with that design. Both previews reuse runningHeadsHtml for the real pages. POST /api/ai/notes/commit receives doc and the current noteDesign separately and sanitizes again. Confirming creates an ordinary editable note. EditorPage and PATCH /api/notes/:id use the normal persistence path. Existing headerLabel, version semantics and legacy documents are preserved.

## Checks in the GitHub checkout

Commands run from the project root. npm ci initially failed creating the default cache. npm ci --cache /tmp/pn-cache --no-audit --no-fund succeeded. For MongoMemoryServer commands the prefix was MONGOMS_SYSTEM_BINARY=$PWD/node_modules/.cache/mongodb-memory-server/mongod-x64-debian-7.0.24.

| Command | Result |
| --- | --- |
| npm run test:design -w client | 37/37, 43/43 including ID checks, 46/46, 20/20 Phase 4 including geometry, running heads, structural pages and print/PDF CSS |
| npm run test:design -w server | 39/39 |
| npm run test:ainotes -w server | 68/68 including malformed layout rejection, sanitized draft, commit, GET, PATCH with manual content and margin change, and reload |
| npm run test:billing -w server | 14/14 |
| npm run test:design:durable -w server | Initial localhost:27017 unavailable. Started node_modules/.cache/mongodb-memory-server/mongod-x64-debian-7.0.24 --dbpath /tmp/sampa-qa --port 27898 --bind_ip 127.0.0.1. DESIGN_TEST_MONGODB_BASE=mongodb://127.0.0.1:27898 npm run test:design:durable -w server passed 1/1 |
| npm run typecheck -w server, npm run build -w server | Both passed |
| npm run typecheck -w client, npm run build -w client | Both passed. Vite leaves the Sahel vendor CSS URL for runtime resolution |
| npm run smoke | Local production build with temporary MongoDB passed health, registration, note creation and SPA fallback |
| npm run dev -w client then python scripts/check-ai-note-design.py | Passed Chromium with Python Playwright, synthetic microphone, WAV trim, fixture estimates, subject/title/type, all six styles, paper choices, margin error, running text, three columns, separator, 390/1440 widths, mode switching, identical design payloads and forced generation failure/retry |
| node_modules/.bin/tsx --test server/src/test/ainotes.engine.test.mts | FAILED 9 of 10, reproduced 9 failures on clean c6c0891. This standalone mock suite is outside test:ainotes. The provider.invalid fetch fixture encounters provider URL resolution before fetch. AI_ALLOW_PRIVATE_BASE_URL=true node_modules/.bin/tsx --test server/src/test/ainotes.engine.test.mts in the isolated mock process still failed 7 of 10, including provider fallback and repair expectations. No engine behavior or assertions changed. |

Local assets are index-BvvXyLS5.js, AiNotesPage-COKvz2vM.js and index-BweapXgt.css.

## Limits and deferred Phase 4 acceptance

- Independent header/footer alignment and starting page number are absent from the model. Running heads follow the existing renderer. Number placement supports RTL start, center and end with Persian or Latin digits from 1.
- Cover, toc, cornell, grid, exam, timeline and planner pages have structural single-column rules. The exam visual preset is distinct from the exam page kind. Multicolumn flow keeps structured blocks intact and disables automatic backward flow. Word remains single-column.
- Verify with real accounts, microphone permissions, real transcription and Luna provider, quota charging, retry and cancellation. Run both complete paths through generation, preview, approval, /editor/:id, manual edits, autosave, reload and Print/PDF at phone and desktop sizes. Check long RTL text, custom paper, mixed structural pages, all column counts and physical page breaks. Browser fixtures and local API tests cover separate parts of these flows.

## Production and rollback • BLOCKED

The authoritative production checkout could not be read or compared. SSH port 22 returned Connection refused on repeated attempts. No production writes occurred. Backup path, size, gzip -t, tar tzf and rollback availability are unverified. No deployment, service restart or rollback occurred. Deployment requires a verified timestamped full backup and source comparison before any production change. If a deployment fails, restore the verified archive, rebuild and restart persian-notes.service, then verify both health endpoints, database, authenticated generation and editor routes.

Public baseline only: GET / returned 200, /api/health returned ok=true, /ai-notes served the SPA and redirected to login. index-C8OKW_nH.js and index-BIxgUKKw.css returned 200. Both /api/ai/voice/capabilities and /api/ai/notes/capabilities returned 401 unauthenticated. Production service, MongoDB, loopback health, generation, editor and new assets remain unverified.

Report saved in the GitHub project root following the existing Phase 4 convention. Production documentation copy BLOCKED. Actual Desktop documentation copy BLOCKED, no Desktop mount. Cross-copy checksum comparison unavailable.

## Changed files

- client/src/api/endpoints.ts
- client/src/components/ai/NoteDesignStage.tsx
- client/src/components/ai/VoiceToNoteStudio.tsx
- client/src/pages/AiNotesPage.tsx
- server/src/routes/aiNotes.ts
- server/src/test/ainotes.api.test.mts
- scripts/check-ai-note-design.py
- PHASE4-4-USER-FACING-AI-NOTE-DESIGN-UX-REPORT.md
