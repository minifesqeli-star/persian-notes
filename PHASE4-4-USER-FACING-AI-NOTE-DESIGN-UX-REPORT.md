# PHASE 4.4 — USER-FACING AI NOTE DESIGN EXPERIENCE

Integration of document design configuration into the existing AI note creation wizard.

- **Project:** Sampa Note
- **Production path:** `/opt/persian-notes`
- **Production domain:** `https://sampanote.ir`
- **Primary route:** `https://sampanote.ir/ai-notes`
- **Deployed commit:** `412513e` (`main`)
- **Date:** 2026-12-13
- **Status:** Implemented, tested (except one environment-blocked suite), built, deployed, health-verified.

---

## 1. Actual Existing Workflow Architecture (discovered in code)

- Route `/ai-notes` → `client/src/pages/AiNotesPage.tsx`, auth-guarded.
- One page, two source modes: `studioMode: 'voice' | 'text'`.
- **Voice:** `client/src/components/ai/VoiceToNoteStudio.tsx` with steps `source → transcript → design → preview`.
  - Audio upload, microphone recording, waveform, trimming, history/undo.
  - Transcript raw/edited view, proofreading, AI estimate.
  - Graphical booklet generation (`runGenerateBooklet`).
  - Design step, then a page preview, then commit.
- **Text/topic:** `AiNotesPage` with phases `input → design → generating → preview → editing → done`.
  - Form: lesson text (or topic), title, subject, output type (5 types), char limit, file import.
  - Generation via `aiNotesApi.generate`, draft review/editing, commit via `aiNotesApi.commit`.
- Convergence: both modes produce an `AINoteDraft`, both open the same shared design stage, and both persist through the same `noteDesign` field of the existing commit contract.

## 2. Actual Routes, Components and Contracts

- `POST /api/ai/notes/generate` → draft only, never a note. Accepts `noteDesign` (validated).
- `POST /api/ai/notes/commit` → creates/updates the note and stores sanitized `content.noteDesign`.
- Client contracts in `client/src/api/endpoints.ts` (`aiNotesApi.generate`, `.commit`, `.capabilities`, `.estimate`).
- Server validation: `server/src/routes/aiNotes.ts` (`sanitizeNoteDesign`, `sanitizePageLayout`).
- Shared design model: `NoteDesign` + optional `PageLayout` in `client/src/types/index.ts`.
- Geometry: `client/src/utils/pageGeometry.ts` (`resolvePageLayout`, `resolvePageGeometry`, `pageKindSupportsColumns`, `LAYOUT_LIMITS`).
- Validation helpers: `client/src/utils/pageLayoutState.ts`.
- Pagination: `client/src/utils/aiNoteLayout.ts` (`paginateAiDoc`, now geometry/column aware).
- Presets: `client/src/theme/notePresets.ts` (`NOTE_PRESETS`, `designFromPreset`, `notePresetById`), merged with `mergePreset` so page layout survives preset changes.

## 3. Shared Design Stage

`client/src/components/ai/NoteDesignStage.tsx` is the **single** design component used by both modes. It edits the real `NoteDesign.layout` through the Phase 4 helpers. No parallel model, no separate renderer.

UI (progressive disclosure):
1. **سبک جزوه** — the six real presets with Persian name, description, colour dots, a small typographic sample and a clear selected state (`aria-pressed`).
2. **اندازه و ساختار صفحه** — A4 / A5 / Letter / سفارشی, orientation, four margins inside an expandable section, custom width/height only when «سفارشی» is selected.
3. **سربرگ، پابرگ و شمارهٔ صفحه** (expandable) — enable/disable, text (max 120), page-number enable, position (راست/وسط/چپ) and format (فارسی/لاتین).
4. **ستون‌ها** (expandable) — 1–4 columns, gap in mm, separator, RTL note, and the real limitations text. Disabled with a Persian explanation when the page kind is structural.
5. **مرور تنظیمات** — the exported `DesignSummary` shows the real preset, page, orientation, all four margins, header/footer status, page-number status and column count in both modes before generation.
6. **Live preview** — a scaled sheet from `resolvePageGeometry` showing proportions, writable area, header/footer positions, page number, column grid, separator and RTL order, with placeholder content.

Validation: custom size and margins use `LAYOUT_LIMITS`; header/footer enabled with empty text, invalid numbers and column gap overflow produce Persian errors and block the CTA. Server sanitization stays authoritative.

## 4. Audio Mode Integration

- New step `design` in `VoiceToNoteStudio` with title «طراحی و ظاهر جزوه» and the shared component.
- Navigation: transcript → design → preview; back buttons keep audio, trim boundaries, transcript and all design values.
- Step-4 preview uses `resolvePageGeometry` (real `widthPx/heightPx`, padding, CSS multicol and separator), so changes are visible.
- The review step still has the preset grid and embeds the same stage (presets hidden, preview hidden) for page structure.
- Commit sends `noteDesign` (with `layout`) through the existing contract.

## 5. Text/Topic Integration

- New `design` phase. Input CTA is «ادامه: طراحی و ظاهر».
- Design screen renders the shared stage plus a summary (preset, size, orientation, column count, note type, word count) and two actions: «بازگشت به متن» and «تأیید و تولید پیش‌نویس».
- Progress header: «منبع و خروجی → طراحی جزوه → تأیید و ذخیره».
- `generate()` sends `noteDesign` with the request; the design is not overwritten by generated content.
- `layoutKey` includes `layout`, so any structural change triggers a real re-measure instead of a CSS-only fake preview.
- Backward navigation keeps text, title, subject, output type and design. The existing post-generation studio panel still edits the same `design` object.

## 6. Luna Generation and Persistence

- Generation remains content-only; design is metadata.
- Server checks `noteDesign` and rejects an invalid `layout` (400) before generation/commit.
- Commit writes sanitized `content.noteDesign`; legacy documents without `layout` remain unchanged.
- Retry preserves design because state is not cleared on failure.
- The traditional editor resolves the same `content.noteDesign.layout`, so page size, orientation, margins, header/footer, page numbers and columns are restored; manual edits save normally.

## 7. Exact Test Commands and Results (on production source)

| Command | Result |
|---|---|
| `npm run typecheck` | **PASS** (`TC=0`) |
| `npm run test:design -w client` | **PASS** — designElements 37/37, +id 43/43, designPhase21 46/46, pageLayoutPhase4 **20/20** |
| `npm run test:design -w server` | **PASS** — 39/39 |
| `npm run test:design:durable -w server` | **PASS** — 1/1 |
| `npm run test:insert -w client` | **PASS** |
| `npm run test:review -w client` | **PASS** |
| `npm run build -w server` | **PASS** |
| `npm run build` (client) | **PASS** — built in 1m 3s |
| `npm run test:ainotes -w server` | **BLOCKED (environment)** — MongoMemoryServer could not download `mongodb-linux-x86_64-ubuntu2204-7.0.24.tgz` (`fastdl.mongodb.org` unreachable from the server). 51 tests passed, 0 failed, 17 cancelled by the missing DB. Not a code failure. |

No existing test was weakened. Browser acceptance was not run.

## 8. Known Limitations

1. Multi-column pagination is block-granular: blocks are not split between columns and automatic backward flow is off. The editor re-measures on display.
2. Word export stays single-column.
3. Structural page kinds (`cover`, `toc`, `cornell`, `grid`, `exam`, `timeline`, `planner`) stay single-column; the UI disables columns with an explanation.
4. Header/footer **alignment** and page-number **starting number** are not exposed because the real `PageLayout` model has no such fields; exposing them would be decorative.
5. Legacy A4 documents without `layout` are unchanged.
6. Full AI API integration tests need the MongoDB test binary; this environment cannot download it.

## 9. Deferred Browser Acceptance Scenarios

- Audio → output type → design → preview → generation → editor.
- Text/topic → output type → design → preview → generation → editor.
- Persistence and save/reload of every design property.
- Responsive desktop and mobile layouts of the new stage.
- Print/PDF output.
- Keyboard-only navigation and focus order.

## 10. Backup and Rollback

- **Backup:** `/opt/persian-notes/backups/pre-phase4-4-final-20261213-212254.tar.gz`
- **Size:** `347,016,462` bytes
- **`gzip -t`:** PASS
- **`tar tzf`:** PASS — 18,429 entries
- **Rollback:** extract the archive over `/opt/persian-notes` (excluding current `node_modules`/`.git`), rebuild server and client, restart `persian-notes.service`.

## 11. Production Deployment Verification

- `systemctl is-active persian-notes.service` → **active**
- MongoDB → `✓ متصل به MongoDB: 127.0.0.1/persian-notes`
- `http://127.0.0.1:4000/api/health` → **200**
- `https://sampanote.ir/api/health` → **200**
- `https://sampanote.ir` → **200**
- `https://sampanote.ir/ai-notes` → **200**

## 12. Deployed Bundle Identifiers

- Entry JS: `index-C7nfe9O2.js`
- Entry CSS: `index-rGxogWNN.css`
- AI notes chunk: `AiNotesPage-2Z8uaexu.js` / `AiNotesPage-CQtKNNH8.css`
- Editor chunk: `EditorPage-vgp6-5tr.js` / `EditorPage-K8c0hQ4P.css`

## 13. Changed Files

- `client/src/components/ai/NoteDesignStage.tsx` (shared stage; preview, validation, presets, layout controls)
- `client/src/components/ai/Studio.tsx` (shared wizard chrome: tabs, steps, header, output picker, source workspace)
- `client/src/components/ai/studio.css` (wizard styling)
- `client/src/components/ai/VoiceToNoteStudio.tsx` (design step, geometry-aware preview, shared commit)
- `client/src/pages/AiNotesPage.tsx` (design phase, summary, generation/commit with `noteDesign`, layout-aware pagination)
- `client/src/api/endpoints.ts` (`noteDesign` in generate contract)
- `server/src/routes/aiNotes.ts` (validate/sanitize `noteDesign` on generate and commit)
- `server/src/test/ainotes.api.test.mts` (design-through-draft/approval/reload coverage)
- `client/src/test/pageLayoutPhase4.check.mts` (Phase 4.4 layout-preservation checks)
- `scripts/check-ai-note-design.py` (Playwright acceptance helper; not run — Playwright not installed)
