# PHASE 4 FOUNDATION — IMPLEMENTATION REPORT
**Project:** Sampa Note (`https://sampanote.ir`)  
**Environment:** Production (`/opt/persian-notes`, `persian-notes.service`)  
**Date:** 2026-12-13  
**Mode:** Implementation — Foundation Only (No UI controls, no multi-column content flow)

---

## A. Executive Summary

Phase 4 Foundation has been implemented, tested, built, and deployed to production on `/opt/persian-notes`. The deliverable establishes a single, centralized, backward-compatible page-layout and geometry architecture across client and server:

- Added optional document-level `PageLayout` to `NoteDesign` while keeping `CURRENT_DOCUMENT_SCHEMA_VERSION = 1` and `designVersion = 2`.
- Created `client/src/utils/pageGeometry.ts` as the single geometry source of truth (`MM_TO_PX`, `PX_TO_MM`, `MM_TO_PT`, presets, orientation, margins, page-kind structural rules, header/footer band reservation, and column metadata).
- Implemented **Approved Margin Decision B**, **Approved Border Decision B**, and **Approved Floating Objects Decision B**.
- Added server-side `sanitizePageLayout()` in `server/src/services/ai/notes/layoutSanitizer.ts` and wired it into `sanitizeNoteDesign()`.
- Routed geometry consumers (`index.css`, `Page.tsx`, `EditorPage.tsx`, `pageCapacity.ts`, `printCss.ts`, `pageModelExport.ts`, `PrintPreviewModal.tsx`, `PageBorder.tsx`) through `pageGeometry.ts` and removed the duplicate `@media print` A4 size override in `printCss.ts`.
- Fixed the per-page `headerLabel` export defect across `ExportPage`, `EditorPage.tsx`, and `buildPagesHtml()`.
- Added dedicated unit, sanitization, and **Legacy A4 Regression Fixture** tests, verified all suites pass, rebuilt server and client bundles, and restarted `persian-notes.service`.

---

## B. Pre-Change Backup Verification

Before any source file was modified, a full archive backup of `/opt/persian-notes` was created and verified:

- **Path:** `/opt/persian-notes/backups/pre-phase4-foundation-20261213-131252.tar.gz`
- **Size:** `347,011,986` bytes (`330.9 MB`)
- **Integrity Checks:**
  - `gzip -t`: exit code `0`
  - `tar tzf`: exit code `0`

---

## C. PageLayout Data Model & Legacy Compatibility

Defined in `client/src/types/index.ts` (and mirrored for server sanitization in `server/src/services/ai/notes/layoutSanitizer.ts`):

- `PageSizePreset = 'A4' | 'A5' | 'Letter' | 'custom'`
- `PageOrientation = 'portrait' | 'landscape'`
- `PageNumberPosition = 'start' | 'center' | 'end'`
- `PageNumberFormat = 'latin' | 'persian'`
- `PageLayout`: `version: 1`, `size`, `orientation`, `margins`, `columns`, optional `header`, `footer`, `pageNumbers`.
- `NoteDesign.layout?: PageLayout` (strictly optional; no forced migration).

**Legacy Compatibility Rule:** When `design?.layout` is absent (`null` or `undefined`), `resolvePageGeometry(design, kind)` returns `isLegacy: true` with exact legacy A4 portrait dimensions (`210×297 mm`, `794×1123 CSS px` at 96 DPI) and exact legacy per-kind paddings.

---

## D. Centralized Page Geometry (`client/src/utils/pageGeometry.ts`)

Single source of truth exporting:
- Unit constants & helpers: `MM_TO_PX` (`96 / 25.4`), `PX_TO_MM` (`25.4 / 96`), `MM_TO_PT` (`72 / 25.4`), `mmToPx()`, `pxToMm()`, `mmToPt()`.
- Presets: `PAGE_SIZE_PRESETS_MM` (`A4`: `210×297`, `A5`: `148×210`, `Letter`: `215.9×279.4`).
- `resolvePageLayout(design)` and `resolvePageGeometry(design, kind)`:
  - Resolves physical dimensions with orientation swap (`landscape` swaps width/height).
  - Computes `paddingPx`, `headerBandPx`, `footerBandPx`, `writable: { x, y, width, height }`, and `columns: { count, gapPx, columnWidthPx }`.
  - Enforces a minimum writable box (`MIN_WRITABLE_PX = 80`) so invalid/large margins never produce zero or negative writable dimensions.
- `pageSizeCssVars(geom)`: emits `--pn-page-w` and `--pn-page-h` CSS custom properties for `.page-paper`.

---

## E. Margin Decision B & Legacy Per-Kind Padding Mapping

Under **Margin Decision B**, document-level `layout.margins` apply across all `PageKind`s, while specialized structural regions enforce `max(marginPx, structuralMinPx)` with no double-padding:

| PageKind | Role | Legacy / Structural Min Padding (top / right / bottom / left px) | Structural Region Preserved |
|---|---|---|---|
| `framed` | standard | `30 / 32 / 30 / 32` | Standard ornamental framed page |
| `blank` | standard | `38 / 38 / 38 / 38` | Unframed blank sheet |
| `notebook` | standard | `38 / 38 / 38 / 38` | Ruled notebook sheet |
| `cover` | standard | `38 / 38 / 38 / 38` | Document cover page |
| `toc` | standard | `38 / 38 / 38 / 38` | Table of contents page |
| `booklet` | specialized | `34 / 30 / 34 / 34` | Booklet double frame + right ornament slot |
| `cornell` | specialized | `70 / 286 / 108 / 30` | Cornell cue column (`right: 286`) + summary footer (`bottom: 108`) |
| `grid` | specialized | `52 / 52 / 52 / 42` | Grid sheet structural insets |
| `exam` | specialized | `118 / 64 / 60 / 34` | Exam top header region (`top: 118`) |
| `timeline` | specialized | `64 / 96 / 44 / 30` | Timeline rail (`right: 96`) |
| `planner` | specialized | `64 / 104 / 28 / 30` | Planner schedule rail (`right: 104`) |

> **Regression Catch:** During Legacy A4 Regression Fixture verification, `booklet` initially had `76/20/38/20` in `pageGeometry.ts` while `pageCapacity.ts` derived `34/30/34/34` from `BOOKLET_GEOMETRY`. `pageGeometry.ts` was corrected to `34/30/34/34` so legacy `booklet` geometry matches `pageCapacity.ts` 1:1.

---

## F. Server-Side Layout Sanitization

- Created `server/src/services/ai/notes/layoutSanitizer.ts` exporting `sanitizePageLayout(raw)`.
- Validates enums (`preset`, `orientation`, `columns.count`, `pageNumbers.position`, `pageNumbers.format`), clamps custom dimensions (`50..600 mm`), clamps `margins` (`0..60 mm`) and proportionally scales opposing margin pairs if needed so writable width/height never fall below `MIN_WRITABLE_MM = 30 mm`, and bounds `header`/`footer` `text` (200 chars) and `distanceMm` (`0..40 mm`).
- Wired into `sanitizeNoteDesign()` in `server/src/services/ai/notes/design.ts`.

---

## G. Geometry Consumers & Duplicate A4 Cleanup

- `client/src/editor/pageCapacity.ts`: `A4_W_PX`, `A4_H_PX`, `FRAMED_PADDING`, `PLAIN_PADDING`, `CORNELL_PADDING`, `GRID_PADDING`, `EXAM_PADDING`, `TIMELINE_PADDING`, `PLANNER_PADDING` now derive from `pageGeometry.ts`; `pageContentBounds(kind, design)` delegates to `resolvePageGeometry(design, kind)`.
- `client/src/utils/printCss.ts`: accepts `noteDesign?: NoteDesign | null`, resolves `@page { size: ... }` and `.pn-page` dimensions from `resolvePageGeometry()`, and removes the duplicate `width: 210mm; height: 297mm;` block inside `@media print`.
- `client/src/utils/pageModelExport.ts`: uses `resolvePageGeometry(options.noteDesign, kind)` for `mmpx()`, `floatingElementsHtml()`, `notebookLinesSvg()`, and `pageBorderSvgString()`.
- `client/src/components/export/PrintPreviewModal.tsx`: forwards `noteDesign` into `printCss` and `buildPagesHtml`.
- `client/src/index.css`: `.page-paper` uses `var(--pn-page-w, 794px)`, `min-width: var(--pn-page-w, 794px)`, `height: var(--pn-page-h, 1123px)`.
- `client/src/components/editor/Page.tsx`: resolves `pageGeometry = resolvePageGeometry(noteDesign, kind)`, sets CSS variables when `noteDesign?.layout` is present, and passes `geometry` to `<PageBorder />`.
- `client/src/pages/EditorPage.tsx`: passes `noteDesign={noteDesign}` to `<Page />`, uses `resolvePageGeometry(noteDesign).widthPx` in `fitZoom` `ResizeObserver`, and passes `headerLabel: p.headerLabel` in `openPrintPreview` and `copyActivePage`.

---

## H. Border Decision B (`client/src/components/border/PageBorder.tsx`)

Added `BORDER_COMPATIBILITY` classification and `borderViewBoxForGeometry(geometry)`:
- `classic`, `double`, `ornate`, `minimal`: `'9-slice-procedural'` — procedural SVG vectors use `VW = 1000` and `VH = 1414` for legacy A4 (byte-identical) or `VH = Math.round(1000 * (heightMm / widthMm))` with `preserveAspectRatio="xMidYMid meet"` for non-A4 sizes/orientations.
- `booklet`: `'edge-preserving-corner-anchored'`.
- `vml` (Word VML fallback): `'proportional-fallback'`.

---

## I. Floating Objects Decision B (`client/src/utils/floatingTransform.ts`)

Implemented `samePageGeometry()`, `transformFloatingObjectPosition()`, and `transformFloatingElements()`:
- Recalculates `(x, y)` proportionally relative to `oldGeom.writable` → `newGeom.writable`, then clamps within `[0, max(0, writable.width - width)]` and `[0, max(0, writable.height - height)]`.
- Preserves `width` and `height` (no scaling).
- Oversized objects (`width > newGeom.writable.width` or `height > newGeom.writable.height`) clamp to `0` without shrinking or deletion.
- Deterministic and idempotent (`samePageGeometry(oldGeom, newGeom)` returns the original object/array reference unchanged).

---

## J. Per-Page `headerLabel` Export Fix

- Added `headerLabel?: string` to `ExportPage` in `client/src/utils/pageModelExport.ts`.
- Populated `headerLabel: p.headerLabel` in `EditorPage.tsx` (`openPrintPreview` and `copyActivePage`).
- Updated `buildPagesHtml()` to pass `{ ...options.border, headerLabel: page.headerLabel ?? options.border.headerLabel }` per page to `pageBorderSvgString()`, ensuring per-page overrides and explicit empty clears (`''`) export accurately.

---

## K. Tests & Legacy A4 Regression Fixture Results

All checks below ran **after final edits** with zero skipped/relaxed assertions:

| Suite / Command | Result | Details |
|---|---|---|
| `npm run typecheck` | **PASS** | `server` (`tsc --noEmit`) + `client` (`tsc --noEmit`): 0 errors |
| `npm run test:design -w client` | **PASS** | `designElements`: 37/37, `designElements(+id)`: 43/43, `designPhase21`: 46/46, `pageLayoutPhase4.check.mts`: 8/8 (with `svgStubLoader.mjs`, includes Legacy A4 Regression Fixture) |
| `npm run test:design -w server` | **PASS** | 36/36 passed (includes `layoutSanitizer.test.mts`: 6/6) |
| `npm run test:insert -w client` | **PASS** | `smartNoteInsert`: all checks passed |
| `npm run test:review -w client` | **PASS** | `proposalBlocks`: all checks passed |
| `MONGOMS_SYSTEM_BINARY=/usr/bin/mongod npm run test:schema -w server` | **PASS** | 7/7 passed (`M3 schema versioning`, MongoDB 7.0.15) |
| `MONGOMS_SYSTEM_BINARY=/usr/bin/mongod npm run test:design:durable -w server` | **PASS** | 1/1 passed (`idempotency survives disconnect/reconnect`) |

---

## L. Production Build, Deployment & Live Verification

- `npm run build -w server`: **PASS** (`tsc` exited 0)
- `npm run build` (`client`): **PASS** (`vite build`, 4689 modules transformed)
- `systemctl restart persian-notes.service`: **PASS** (`active`)
- Local health (`http://127.0.0.1:4000/api/health`): `HTTP/1.1 200 OK` (`{"ok":true}`)
- Public HTTPS health (`https://sampanote.ir/api/health`): `HTTP/2 200` (`{"ok":true}`)
- Live `https://sampanote.ir/` bundle identifiers: `index-BqhWDDmc.js`, `index-CckS6kEh.css`
- **Limitation noted:** Interactive authenticated browser editing of a live user note was not executed in this headless CLI deployment verification.

---

## M. Out-of-Scope Boundaries Preserved

- No user-facing page size, orientation, margin, header/footer, or page-number UI controls were added.
- Multi-column content flow remains inactive (`columns` is metadata-only in `PageLayout` / `PageGeometry`).
- Phase 5 Theme Library and Phase 6 Luna AI L3/L4 writers remain untouched.

---

## N. Files Created & Modified

### Created
- `/opt/persian-notes/client/src/utils/pageGeometry.ts`
- `/opt/persian-notes/client/src/utils/floatingTransform.ts`
- `/opt/persian-notes/server/src/services/ai/notes/layoutSanitizer.ts`
- `/opt/persian-notes/client/src/test/pageLayoutPhase4.check.mts`
- `/opt/persian-notes/client/src/test/svgStubLoader.mjs`
- `/opt/persian-notes/server/src/test/layoutSanitizer.test.mts`

### Modified
- `/opt/persian-notes/client/src/types/index.ts`
- `/opt/persian-notes/server/src/services/ai/notes/design.ts`
- `/opt/persian-notes/client/src/editor/pageCapacity.ts`
- `/opt/persian-notes/client/src/components/border/PageBorder.tsx`
- `/opt/persian-notes/client/src/utils/printCss.ts`
- `/opt/persian-notes/client/src/utils/pageModelExport.ts`
- `/opt/persian-notes/client/src/components/export/PrintPreviewModal.tsx`
- `/opt/persian-notes/client/src/index.css`
- `/opt/persian-notes/client/src/components/editor/Page.tsx`
- `/opt/persian-notes/client/src/pages/EditorPage.tsx`
- `/opt/persian-notes/client/package.json`
- `/opt/persian-notes/server/package.json`
