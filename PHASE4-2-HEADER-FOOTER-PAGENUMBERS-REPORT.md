# PHASE 4.2 — HEADER, FOOTER & PAGE NUMBERS — IMPLEMENTATION REPORT

**Project:** Sampa Note  
**Production:** `/opt/persian-notes`  
**Service:** `persian-notes.service`  
**Domain:** `https://sampanote.ir`  
**Date:** 2026-12-13  
**Mode:** Implementation, Testing, Production Deployment

---

## 1. Executive Summary

Phase 4.2 adds genuine, persistent, geometry-aware document-level **running header**, **running footer** and **page numbering**, configured in the existing «طراحی صفحه» panel and stored in `NoteDesign.layout` (`header`, `footer`, `pageNumbers`). All positions and reserved bands come from the centralized `pageGeometry.ts`; one shared renderer (`runningHeads.ts`) feeds BOTH the editor sheet and the print/PDF export, so editor and PDF match.

Key outcomes: **typecheck PASS, client design tests PASS (pageLayoutPhase4 now 17 checks), server design tests PASS (38/38), insert/review suites PASS, client build PASS, server build PASS, service active, Mongo connected, local and public health 200.** Existing per-page `headerLabel` behavior is untouched. Interactive authenticated browser and Word-render checks are DEFERRED/limitation and not claimed as PASS.

---

## 2. Initial Production State

- Production `/opt/persian-notes` is not a git repo; the deployed tree is the source of truth.
- Phase 4 Foundation + 4.1 were live (`pageGeometry.ts`, `resolvePageGeometry`, `PageLayout`, sanitizer, `PageLayoutSection`, floating transform).
- Before this task: `PageLayout` already declared optional `header`, `footer`, `pageNumbers`; the sanitizer already validated them; `resolvePageGeometry` already reserved `headerBandPx`/`footerBandPx` from `layout.header/footer.enabled` — but **nothing rendered** header/footer text or positioned page numbers; there was no UI for them; and the decorative border/booklet/store **page-number domes** always painted numbers (no document-level control).
- Working copy used for edits was re-pulled from `/opt/persian-notes` and md5-verified identical to the server files.

---

## 3. Header Model and UI

Model (reused, not duplicated): `PageLayout.header = { enabled, text?, distanceMm }`.

Behavior:
- Document-level; optional.
- A header band is reserved **only** when `enabled` AND `text.trim()` is non-empty (`resolvePageGeometry`), so empty/disabled never consumes space.
- Text sanitized server-side (trim, max 120 chars) and escaped in rendering; distance validated `0..40 mm`.
- UI (in «ابعاد و حاشیه صفحه»): enable switch, text input (maxLength 120), distance-from-top input (mm), and an inline hint when the text is empty.

## 4. Footer Model and UI

Model (reused): `PageLayout.footer = { enabled, text?, distanceMm }`.

- Same validation/persistence principles as header; band reserved only when enabled + non-empty.
- Footer text is rendered **separately** from the page number and never shares its zone (see §8).
- UI: enable switch, text input, distance-from-bottom input (mm), empty-text hint.

## 5. Page-Number Model and UI

Model (reused): `PageLayout.pageNumbers = { enabled, position: 'start'|'center'|'end', format: 'latin'|'persian' }`.

- UI: enable switch, position selector (ابتدا / وسط / انتها), format selector (فارسی / لاتین).
- **Numbering semantics (documented):** the page number is the **1-based index of the page in the actual `DocPage` sequence** — the same order used by the editor and the export array (`i + 1`). It is not derived from DOM position or CSS counters, so inserting, deleting or reordering pages renumbers correctly. Decorative non-page elements are not numbered. Page `0` is never numbered.
- **Default when `pageNumbers` is absent on an explicit layout:** enabled, center, Persian. This preserves the numbering a Phase 4.1 document already showed after a size change. Legacy documents (no `layout`) keep their existing decorative border/booklet/store numbering unchanged.

## 6. Geometry Integration

`PageGeometry` gained a deterministic `running` block resolved in `resolvePageGeometry()`:

- `headerEnabled`, `footerEnabled`, `headerText`, `footerText`
- `headerTopPx` (distance from top edge), `footerBottomPx` (distance from bottom edge)
- `pageNumber: { enabled, position, format } | null`

Reserved bands (existing `headerBandPx`/`footerBandPx`) now derive from the same flags:
- Header band reserved only when header text is enabled+non-empty: `max(28, mmToPx(distanceMm))`.
- Footer band reserved when footer text enabled+non-empty OR page numbers enabled: `max(28, mmToPx(distanceMm))`.
- These bands feed the existing Margin Decision B writable computation (`max(marginPx, structuralMinPx)`, plus band), so header/footer never overlap content and specialized page-kind structural regions are preserved.
- Page size, orientation and margins are unchanged and still drive the same resolver. No second layout engine.

Legacy geometry (`isLegacy: true`) exposes `running` with everything disabled/null and bands `0`, so legacy A4 output is byte-identical to before.

## 7. Rendering Behavior

- **Editor** (`Page.tsx`): when an explicit layout exists, a `page-running-layer` overlay is rendered with `dangerouslySetInnerHTML` from `runningHeadsHtml(pageGeometry, pageNumber)` — `aria-hidden`, `pointer-events:none`, geometry-only positioning. It updates on every settings change and on page insert/remove/reorder because geometry and the page index re-resolve.
- **Print / PDF** (`pageModelExport.buildPagesHtml`): the same `runningHeadsHtml` string is emitted inside each `.pn-sheet`, so editor and PDF share one renderer. Orientation/page size come from the same `PageGeometry`.
- Header text is a single centered, ellipsized line; footer uses a three-zone RTL row (start=right, center, end=left).

## 8. Collision and Overflow Handling

- **Header vs content:** header sits inside the reserved top band above the writable region.
- **Footer vs content:** footer sits inside the reserved bottom band below the writable region.
- **Footer text vs page number:** they occupy different zones of the three-zone row; when numbering is centered, footer text moves to the start zone. No overlap.
- **Long text / small pages / large margins:** `white-space:nowrap; overflow:hidden; text-overflow:ellipsis` truncates within the zone (controlled truncation, never spills over content). The sanitizer caps text at 120 chars and distances at 40 mm.
- **Impossible geometry:** existing `MIN_WRITABLE` clamping still guarantees a non-negative writable box for all sizes/kinds.
- **Duplicate numbering prevented:** for explicit layouts the overlay is the sole number renderer; the decorative border dome (`PageBorder`), booklet chrome, and store-chrome page numbers are suppressed (`pageNumber=undefined` / `showPageNumbers=false`). Legacy docs keep them.
- Not A4-portrait-specific: all values are derived from resolved geometry (A5/Letter/custom/landscape all work).

## 9. Export Integration

- **Print Preview + PDF:** identical geometry and renderer as the editor (`printCss` page size + `buildPagesHtml` overlay).
- **Word:** `buildWordHeaderFooter(border, meta, layout?)` now also receives `NoteDesign.layout`. It adds document-level header text and footer text as page-anchored spans in the Word header/footer, honors start/center/end for the PAGE field, and keeps the existing VML frame. **Limitation:** Word renders its own `PAGE` field, so the Persian-vs-Latin numeral glyph is controlled by Word, not guaranteed to match our `format` choice. Word output was not rendered/verified in a Word engine (DEFERRED) and parity is not claimed.

## 10. Existing `headerLabel` Compatibility

Untouched. Per-page `headerLabel` (page-specific border notch label) and the document-level running header remain separate properties; `ExportPage.headerLabel` and `buildPagesHtml`'s per-page override path are unchanged. The existing headerLabel export regression test still passes.

## 11. Persistence and Sanitizer

- Settings persist via the existing autosave path in `content.noteDesign.layout` (no new mechanism, no schema migration, `layout` optional).
- Server `sanitizePageLayout()` already validated header/footer/pageNumbers; this phase confirmed and tested: enabled flags, text trim + 120-char cap, distance clamp `0..40 mm`, position/format enum fallback.
- Client and server types remain consistent (`PageLayout` mirrored).
- Partial/invalid data is clamped, never fatal; legacy documents without `layout` are unchanged.

## 12. Files Created and Modified

**Created**
- `/opt/persian-notes/client/src/utils/runningHeads.ts` — pure shared header/footer/page-number renderer + `formatPageNumber`.

**Modified**
- `/opt/persian-notes/client/src/utils/pageGeometry.ts` — added `running` to `PageGeometry`; band reservation now requires non-empty text; pageNumbers reserves footer band; added `running` resolution for legacy and explicit layouts.
- `/opt/persian-notes/client/src/utils/pageLayoutState.ts` — added `updateHeaderConfig`, `updateFooterConfig`, `updatePageNumbers`.
- `/opt/persian-notes/client/src/components/editor/PageLayoutSection.tsx` — header/footer/page-number UI (switches, text, distance, position, format).
- `/opt/persian-notes/client/src/components/editor/Page.tsx` — running overlay; suppressed duplicate decorative numbering on explicit layouts.
- `/opt/persian-notes/client/src/utils/pageModelExport.ts` — running overlay in PDF; suppressed duplicate domes on explicit layouts.
- `/opt/persian-notes/client/src/utils/wordExport.ts` — `buildWordHeaderFooter` accepts layout; header/footer text + number position.
- `/opt/persian-notes/client/src/utils/print.ts` — `PageSettings.noteDesign` typed.
- `/opt/persian-notes/client/src/pages/EditorPage.tsx` — pass `noteDesign?.layout` to Word export.
- `/opt/persian-notes/client/src/components/export/PreviewBody.tsx` — pass layout to Word export.
- `/opt/persian-notes/client/src/test/pageLayoutPhase4.check.mts` — 4 Phase 4.2 checks.
- `/opt/persian-notes/server/src/test/layoutSanitizer.test.mts` — 2 Phase 4.2 checks.

## 13. Exact Test Commands and Results

All run in `/opt/persian-notes` on the deployment server:

| Command | Result | Output |
|---|---|---|
| `npm run typecheck` | **PASS** | server + client `tsc --noEmit`, exit 0 |
| `npm run test:design -w client` | **PASS** | designElements 37/37, +id 43/43, designPhase21 46/46, pageLayoutPhase4 **17/17** |
| `npm run test:design -w server` | **PASS** | 38/38 (includes layoutSanitizer + 2 new Phase 4.2 tests) |
| `npm run test:insert -w client` | **PASS** | smartNoteInsert all checks |
| `npm run test:review -w client` | **PASS** | proposalBlocks all checks |
| `npm run build -w server` | **PASS** | `tsc`, exit 0 |
| `npm run build` (client) | **PASS** | `vite build` built in 1m 9s |

Test coverage added: running band reservation (empty/disabled = 0), page-number default/legacy semantics, `runningHeadsHtml` (header/footer text, escaping, RTL footer, Persian & Latin digits, start/center/end, empty overlay), config validation (distance bounds, enum rejection, 120-char cap), sanitizer (empty text omitted, distance clamp, page-number persistence, long-text cap).

## 14. Known Limitations

- When a document has an **explicit layout**, the decorative bottom-center **page-number dome** is intentionally suppressed; the running overlay is the single number renderer. Existing framed documents that opt into a layout will show a plain positioned number instead of the dome. Documented deliberate change to prevent duplicate numbering.
- Header/footer text is single-line with ellipsis truncation (no multi-line wrapping) to guarantee it never enters the writable region.
- Word: page-number **numeral style** follows Word's own `PAGE` field; Persian/Latin `format` is not guaranteed in Word. Header/footer text and position are best-effort.
- No per-page header/footer override UI (out of scope for this phase).

## 15. Deferred Acceptance Checks (DEFERRED — not PASS)

- Authenticated browser editing with a real document (header/footer/page-number visual confirmation, RTL, light/dark, tablet widths).
- Live save→reload round-trip through the UI (logic sanitized/tested; UI not driven).
- PDF/Print visual comparison for A5/Letter/Landscape and specialized page kinds.
- Word document opened in an actual Word engine.
- Insert/delete/reorder page-number visual verification in the browser.

## 16. Backup Details

- **Path:** `/opt/persian-notes/backups/pre-phase4-2-20261213-174546.tar.gz`
- **Size:** `346,445,335` bytes
- **`gzip -t`:** PASS · **`tar tzf`:** PASS
- Created before any Phase 4.2 source change; rollback feasible by extracting it.

## 17. Production Deployment Details

1. Backup created + verified.
2. 11 changed files + `print.ts` uploaded via `scp`; typecheck and tests executed on the server.
3. `npm run build -w server` PASS; `npm run build` (client) PASS.
4. `systemctl restart persian-notes.service` → active.

## 18. Health Checks

- `systemctl is-active persian-notes.service` → **active**
- MongoDB: `✓ متصل به MongoDB: 127.0.0.1/persian-notes` — PASS
- Local `http://127.0.0.1:4000/api/health` → `200` `{"ok":true,...}` — PASS
- Public `https://sampanote.ir/api/health` → `200` `{"ok":true,...}` — PASS
- Editor route `https://sampanote.ir/editor/new` → `200` — PASS

## 19. Served Bundle Identifiers

- Entry JS: `index-5p5T8oAp.js`
- Entry CSS: `index-C2WPB4Tz.css`
- Editor chunk: `EditorPage-B7rEj9Mc.js` (+ `EditorPage-K8c0hQ4P.css`)
- Previous baseline (Phase 4.1): `index-6Q5qkbKU.js` / `index--tfXU8G8.css` / `EditorPage-D8sIKTUs.js`. Identifiers changed, confirming the new build is live.

**Label summary:** Tests/Builds/Health = PASS. Word render & browser acceptance = DEFERRED. Word numeral format = documented limitation (NOT TESTED).

## 20. Readiness for Phase 4.3

Header, footer and page numbering are genuine, persistent, geometry-aware document features with editor/PDF parity through a single renderer, no duplicated numbering, preserved `headerLabel`, and intact legacy compatibility. Phase 4.3 (e.g., multi-column content flow) can build on this without touching the header/footer/page-number engine.
