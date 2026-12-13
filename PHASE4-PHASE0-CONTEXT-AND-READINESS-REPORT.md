# Sampa Note — Phase 4 / Phase 0 Context Recovery & Readiness Audit Report

**Audit Date:** 2026-12-13  
**Production Source of Truth:** `/opt/persian-notes` (`persian-notes.service`, `https://sampanote.ir`)  
**Mode:** Strict Read-Only Context Recovery, Documentation Review & Architecture Verification (Zero code, config, or service modifications)

---

## A. Executive Summary

- **What the project is:** Sampa Note (`sampanote.ir`) is a Persian-first online study-note editor built with React, TipTap/ProseMirror, Yjs collaboration, Express, and MongoDB/Mongoose.
- **What has already been implemented:** Document Design System **Phases 1, 2, 2.1, and 3** are implemented, deployed, and active in `/opt/persian-notes`:
  - **Phase 1:** `NoteDesign` v2 optional schema (`colors`, `typographyExtra`, `components`, `provenance`), 33-kind `designCatalog.ts`, bounded sanitizer, and CSS token projection.
  - **Phase 2 & 2.1:** Pure L0–L7 `designResolver.ts`, 3-domain `designConstraints.ts` (`document`, `component`, `component property`), `overridePolicy` (`locked` / `manual-only` / `open`), 4 `forbiddenStyles` rules, merge-based `presetMerge.ts`, WCAG 2.1 `designContrast.ts` (including Typography Studio note-level warnings), `DesignLocksCard.tsx`, 20-kind `componentSelectors.ts`, server `designGuard.ts` on `PATCH /notes/:id`, internal `designExecutor.ts`, and durable `appliedOperations` idempotency (`designStore.ts`).
  - **Phase 3:** Stable `elementId` (`ElementId.ts` + `data-pn-el`), `elementOverrides.ts` (`NoteDesign.overrides`), `ElementDesignCard.tsx` («استایل همین بلوک»), per-property/all reset, and unified editor/print CSS projection (`PrintPreviewModal` receives `noteDesign`).
- **What Phase 4 is intended to accomplish:** Replace fixed A4 geometry (`794×1123 px` / `210×297 mm`) with document-level `PageLayout` supporting A4, A5, Letter, Custom sizes, Portrait/Landscape orientation, independent margins, 1–3 columns, header/footer bands, Persian/Latin page numbering, dynamic pagination, and backward-compatible rendering of legacy A4 documents.
- **Readiness Decision:** **`READY AFTER SPECIFIC PREREQUISITES`** — All five Phase 4 prerequisites defined in `PHASE4-PAGE-LAYOUT-ARCHITECTURE-AUDIT.md` are currently **`NOT SATISFIED`** in the production codebase and must be completed before building Phase 4 UI/columns.

---

## B. Documentation Inventory

In `/opt/persian-notes`, **121** `.md` files were discovered across the repository (plus `C:\Users\Admin\Desktop\DESIGN-SYSTEM-SPEC.md` and `DESIGN-SYSTEM-AUDIT.md` locally). All 9 core Document Design System & Phase 1–4 documents under `/opt/persian-notes/docs/ai/document-design-system/` were read **100% in full**:

| Exact Filename | Location | Size (bytes) | SHA-256 Prefix (16 hex) | Fully Read | Main Subject | Status |
|---|---|---|---|---|---|---|
| `DESIGN-SYSTEM-SPEC.md` | `/opt/persian-notes/docs/ai/document-design-system/` (and `C:\Users\Admin\Desktop\`) | 103,945 | `d07c7bb0457b4ef2` | **Yes (1927 lines)** | Complete v3.0 architecture, 33-kind catalog, L0–L7 resolver, Luna tool contract, Phases 1–6 roadmap | Authoritative Spec (v3.1 amendments noted in Phase 1 report) |
| `CURRENT-STATE-REPORT.md` | `/opt/persian-notes/docs/ai/document-design-system/` (and root copy) | 1,494 | `74ad7223b9bb94a7` | **Yes (29 lines)** | Deployed design-system summary, test totals, open limits | Current snapshot (2026-12-13) |
| `PHASE1-IMPLEMENTATION-REPORT.md` | `/opt/persian-notes/docs/ai/document-design-system/` | 8,462 | `e7c1f6338d080208` | **Yes (98 lines)** | Phase 1 catalog, sanitizer, provenance, v3.0→v3.1 fixes | Historical / Implemented |
| `PHASE2-IMPLEMENTATION-REPORT.md` | `/opt/persian-notes/docs/ai/document-design-system/` | 15,346 | `c26709e5247d1be9` | **Yes (135 lines)** | Phase 2 resolver, constraints, merge, executor, locks, contrast, selectors | Historical (later ported to prod as Phase 2.1) |
| `PHASE2.1-CLOSURE-REPORT.md` | `/opt/persian-notes/docs/ai/document-design-system/` (and root copy) | 6,135 | `aeb9c709704bb488` | **Yes (90 lines)** | Closure of Phase 2.1 modules on production server + 48/48 browser checks | Implemented & Verified |
| `PHASE3-IMPLEMENTATION-REPORT.md` | `/opt/persian-notes/docs/ai/document-design-system/` | 10,934 | `5a38cee410088faf` | **Yes (138 lines)** | Phase 3 element IDs, overrides, CSS projection, `ElementDesignCard` | Historical / Implemented |
| `PHASE3-VERIFICATION-REPORT.md` | `/opt/persian-notes/docs/ai/document-design-system/` (and root copy) | 6,653 | `6dfc57244da7a47a` | **Yes (105 lines)** | Headless Chrome 48/48 UI/print verification + `PrintPreviewModal` fix | Verified / Deployed |
| `PHASE3-OPEN-ITEMS-CLOSURE-REPORT.md` | `/opt/persian-notes/docs/ai/document-design-system/` (and root copy) | 8,749 | `5a8682a554262872` | **Yes (183 lines)** | Final Phase 3 closure, Typography Studio contrast warning fix, Mongo test resolution | Current Closure Truth |
| `PHASE4-PAGE-LAYOUT-ARCHITECTURE-AUDIT.md` | `/opt/persian-notes/docs/ai/document-design-system/` (and root copy) | 10,257 | `562c0614a55287a5` | **Yes (150 lines)** | Fixed A4 dependencies, proposed `PageLayout` + `pageGeometry.ts`, 5 prerequisites | Primary Phase 4 Architecture Reference |

- **Missing / Renamed File Note:** `DESIGN-SYSTEM-SPEC(1).md` does **not** exist in `/opt/persian-notes` or local `Desktop`/`Downloads`. The authoritative spec file present in both `/opt/persian-notes/docs/ai/document-design-system/` and `C:\Users\Admin\Desktop\` is `DESIGN-SYSTEM-SPEC.md` (`103,945` bytes).

---

## C. Reconstructed Architecture

1. **Data Model (`Note.content.noteDesign`):**
   - Legacy v1 fields (`preset`, `border`, `eduBlocks`, `typography`) are preserved unchanged.
   - Optional v2 fields (`designVersion: 2`, `colors`, `components`, `typographyExtra`, `constraints`, `overrides`, `designMeta`) extend `NoteDesign` without changing `CURRENT_DOCUMENT_SCHEMA_VERSION` (`1`).
   - `PageLayout` (`layout`) is **not yet present** in `NoteDesign` or `sanitizeNoteDesign()`.
2. **Resolution Chain (L0–L7 in `designResolver.ts`):**
   - **L0:** User hard constraints (`document` → `component` → `component property`; document lock wins on conflict with `CONSTRAINT_SHADOWED`; `forbiddenStyles`: `neon-colors`, `tiny-text`, `heavy-decoration`, `low-opacity`).
   - **L1:** Manual element override (`overrides[elementId]`, `source: 'manual'`).
   - **L2:** Manual component override (`components[kind]`).
   - **L3 / L4:** AI element/component overrides with valid user-bound `DesignAuthorization` (read path live; **no AI writer yet**, reserved for Phase 6).
   - **L5:** Document tokens (`colors`, `typographyExtra` > `typography`, `border`, `eduBlocks`).
   - **L6:** Preset defaults (`notePresets.ts` 6 presets via safe `presetMerge.ts`).
   - **L7:** Editor defaults.
3. **Element-Level Customization & Print Parity:**
   - `ElementId.ts` assigns deterministic `elementId` (`data-pn-el`) on page mount (`onCreate`, excluded from undo) and repairs duplicate IDs on paste/split in `appendTransaction`.
   - `elementOverrides.ts` stores only changed properties in `NoteDesign.overrides` (capped at 1,000 elements / 12 properties; orphan overrides pruned on save by `sanitizeContentDesign`).
   - `noteDesignCss()` feeds editor, studio preview, `PrintPreviewModal` (`noteDesign={noteDesign}`), and PDF export.
4. **Constraints & Design Executor:**
   - `designGuard.ts` enforces hard locks on `PATCH /notes/:id` (HTTP 403 `DESIGN_LOCKED`, including blocking unlock+change in one request).
   - `designExecutor.ts` is internal-only (validates scope, revision, durable idempotency in `designMeta.appliedOperations`, constraints, forbidden styles, dry-run, atomic rollback).

---

## D. Historical Implementation Timeline

1. **Phase 1 (Implemented):** Added `designCatalog.ts` (33 kinds, 21 properties), `NoteDesign` v2 optional types, bounded `sanitizeNoteDesign()`, `designValueSource()`, and CSS token projection.
2. **Phase 2 (Designed & Built, initially in separate tree):** Added L0–L7 `designResolver.ts`, 3-domain `designConstraints.ts`, `presetMerge.ts`, `designExecutor.ts`, `designGuard.ts`, `designContrast.ts`, `DesignLocksCard`, and 17-kind `componentSelectors.ts`.
3. **Phase 3 (Implemented on base tree):** Added `ElementId.ts`, `elementOverrides.ts`, `ElementDesignCard.tsx`, and server `designElements.ts` + orphan pruning.
4. **Phase 2.1 Closure (Deployed 2026-12-13 10:26–10:49 UTC):** Ported missing Phase 2 modules into `/opt/persian-notes`, expanded `componentSelectors.ts` to 20 projected / 8 unprojected / 5 non-renderable kinds, added durable MongoDB idempotency (`designStore.ts`), fixed `PrintPreviewModal` missing `noteDesign`, and verified **48/48** headless Chrome checks.
5. **Phase 3 Open Items Closure & Phase 4 Audit (2026-12-13):** Added note-level contrast warnings to `AiNotesPage.tsx`, resolved `MongoMemoryServer` for design/AI/schema/hybrid suites via `MONGOMS_SYSTEM_BINARY=/usr/bin/mongod` + `EMAIL_VERIFICATION=false`, and produced `PHASE4-PAGE-LAYOUT-ARCHITECTURE-AUDIT.md`.

---

## E. Current Production Architecture

- **Service & Runtime:** `persian-notes.service` (`active`), Node 20 on port 4000 behind Nginx (`https://sampanote.ir`), `/api/health` returning `{"ok":true}`. No `.git` directory; rollback relies on verified tar backups (`/opt/persian-notes/backups/pre-phase4-audit-20261213-113023.tar.gz`, 324 MB).
- **Document & Page Engine:**
  - TipTap JSON split by top-level `pageBreak` nodes into `DocPage[]` (`pid`, `kind`, `auto`, optional `headerLabel`, cover attributes); each page mounts an independent TipTap instance in `Page.tsx`.
  - Pagination (`pageCapacity.ts`) and export (`pageModelExport.ts`, `printCss.ts`, `PageBorder.tsx`, `EditorPage.tsx`, `index.css`) all hard-code **A4 (`794×1123 px` / `210×297 mm`)**.

---

## F. Documentation-Versus-Code Comparison

| Claim | Documentation Status | Production Code Status | Evidence | Confidence |
|---|---|---|---|---|
| `NoteDesign` v2 fields (`colors`, `components`, `typographyExtra`, `constraints`, `overrides`, `designMeta`) | Implemented (Phase 1–3) | **Present** | `client/src/types/index.ts` | High |
| `NoteDesign.layout` (`PageLayout`) | Proposed (Phase 4) | **Absent** | `client/src/types/index.ts` (`Has PageLayout: False`) | High |
| `sanitizeNoteDesign()` bounds `layout` | Prerequisite 2 (not done) | **Absent** | `server/src/services/ai/notes/design.ts` (`layout` not mentioned) | High |
| L0–L7 `designResolver.ts` & `overridePolicy` | Implemented (Phase 2.1) | **Present** | `client/src/utils/designResolver.ts`, `designConstraints.ts` | High |
| `noteDesignCss()` & `PrintPreviewModal` parity | Fixed & deployed (Phase 2.1) | **Present** | `EditorPage.tsx:3617-3627` passes `noteDesign={noteDesign}` | High |
| `pageGeometry.ts` single geometry module | Prerequisite 1 (not done) | **Absent** | `pageGeometry.ts` does not exist in `client/` or `server/` | High |
| Hard-coded A4 constants duplicated across modules | Documented in Phase 4 Audit §2 | **Confirmed Present** | `index.css:1667-1669,3339`, `EditorPage.tsx:117-118`, `pageCapacity.ts:19-20`, `printCss.ts:96-105,717-718`, `pageModelExport.ts:29-40`, `PageBorder.tsx:25-33,556-557` | High |
| Per-page `headerLabel` lost in PDF/HTML export | Confirmed defect (Phase 4 Audit §3) | **Confirmed Present** | `ExportPage` (`pageModelExport.ts:74-88`) lacks `headerLabel`; `buildPagesHtml()` (`:359`) uses `options.border` only | High |
| `persian-notes.service` active & healthy | Deployed (2026-12-13) | **Active & Healthy** | `systemctl is-active` → `active`; `/api/health` → `{"ok":true}` | High |

---

## G. Phase 3 Closure Status

Preserving exact statuses from `PHASE3-OPEN-ITEMS-CLOSURE-REPORT.md`:

- **3.1 Element-level customization:** `VERIFIED — NO BUG` (48/48 browser checks; note: duplicate/copy-paste identity & reordering were covered by 43/43 client integration checks, not re-run in browser).
- **3.2 Unprojected component kinds:** `OPEN — REQUIRES FUTURE PHASE` (20 projected, 8 unprojected: `page`, `cover`, `chapter`, `pageHeader`, `pageFooter`, `pageNumber`, `emphasis`, `shape`; 5 not renderable: `display`, `caption`, `label`, `takeaway`, `icon`).
- **3.3 Contrast warning in Typography Studio:** `RESOLVED` (`AiNotesPage.tsx` updated; unit/bundle verified, not driven through AI-draft browser flow).
- **3.4 Constraint UI:** `VERIFIED — NO BUG` for locks & `overridePolicy` (12/12 browser, 5/5 Guard API); `OPEN — REQUIRES FUTURE PHASE` for `forbiddenStyles` UI.
- **3.5 AI resolver L3/L4 writers:** `OPEN — REQUIRES FUTURE PHASE` (Phase 6 Luna).
- **3.6 MongoMemoryServer test environment:** `RESOLVED` for `test:ainotes` (67/67), `test:treediagram` (24/24), `test:schema` (7/7), `test:hybrid` (12/12), `test:design:durable` (1/1) using `MONGOMS_SYSTEM_BINARY=/usr/bin/mongod` + `EMAIL_VERIFICATION=false`; `test:admin` (1 pass, 10 fail) and `test:billing` (14 cancelled) remain `BLOCKED — ENVIRONMENT` due to email-verification setup mismatch.
- **Additional Phase 4 Audit Finding:** Per-page `headerLabel` export defect + duplicated A4 geometry remain open.

---

## H. Phase 4 Prerequisite Checklist

| # | Prerequisite | Status | File-Level Evidence |
|---|---|---|---|
| **1** | Single geometry module & removal of duplicated A4 geometry | **`NOT SATISFIED`** | `pageGeometry.ts` does not exist; `794×1123 px` / `210×297 mm` / `595.3×841.9 pt` remain hard-coded across `index.css`, `EditorPage.tsx`, `pageCapacity.ts`, `printCss.ts` (including duplicate `@media print` at `:717`), `pageModelExport.ts`, and `PageBorder.tsx`. |
| **2** | Server-side `sanitizeNoteDesign()` support for bounded `layout` | **`NOT SATISFIED`** | `NoteDesign` (`client/src/types/index.ts`) has no `layout` field; `server/src/services/ai/notes/design.ts` does not reference or sanitize `layout`. |
| **3** | Documented mapping between existing per-kind padding and new default margins | **`NOT SATISFIED`** | `pageCapacity.ts:23-82` defines 8 separate per-kind paddings (`FRAMED_PADDING`, `PLAIN_PADDING`, `CORNELL_PADDING`, `GRID_PADDING`, `EXAM_PADDING`, `TIMELINE_PADDING`, `PLANNER_PADDING`, `BOOKLET_PADDING`) with no mapping to `PageLayout.margins`. |
| **4** | Correct per-page `headerLabel` export through `ExportPage` and `buildPagesHtml()` | **`NOT SATISFIED`** | `ExportPage` (`pageModelExport.ts:74-88`) omits `headerLabel`; `buildPagesHtml()` (`:359`) passes document-level `options.border` to `pageBorderSvgString()` without per-page `headerLabel`. |
| **5** | Regression fixture proving legacy A4 documents preserve their previous rendering | **`NOT SATISFIED`** | No Phase 4 legacy A4 layout/pagination/export regression fixture exists yet. |

---

## I. Phase 4 Risks & Dependencies

1. **Content Reflow & Pagination:** A5/Letter/Landscape changes line wrapping and capacity; manual `pageBreak` nodes must stay respected while auto-packed pages reflow cleanly.
2. **Border Art Aspect Ratios:** `PageBorder.tsx` SVG `viewBox` (`1000×1414`) and `booklet` (`794×1123`) assume A4 portrait; non-A4 / landscape sizes risk stretching or clipping without proportional geometry.
3. **Floating Object Coordinates:** Stored in `794×1123` content-box px; changing page size/orientation requires explicit mapping/clamping rules.
4. **Table & Edu-Block Overflow:** Fixed column pixel widths and minimum block heights can overflow narrower pages (A5 / 2–3 columns).
5. **Zoom Fit & Print CSS Duplication:** `EditorPage.tsx:371` divides available width by `A4_W_PX`; `printCss.ts` defines A4 twice (`:96-105` and `:714-718`).
6. **Header/Footer Collision:** Decorative borders currently paint headers/numbers; real header/footer bands must reserve vertical space in `pageCapacity.ts`.

---

## J. Recommended Implementation Sequence

1. **Prerequisite Wave (No UI):** Add `PageLayout` type + `resolvePageLayout()` + single `pageGeometry.ts` (mm ↔ 96dpi px, margins, writable box), document per-kind padding → default margin mapping, update `sanitizeNoteDesign()` with strict bounds, fix `ExportPage.headerLabel` + `buildPagesHtml()`, remove duplicate `printCss.ts` `@media print` box, and add the legacy A4 regression fixture.
2. **Geometry Routing:** Route `EditorPage.tsx` (CSS vars + zoom), `index.css` (CSS vars with A4 fallbacks), `Page.tsx`, `pageCapacity.ts`, `printCss.ts`, `pageModelExport.ts`, `PageBorder.tsx`, `wordExport.ts`, and `aiNoteLayout.ts` through `pageGeometry.ts`; verify legacy A4 fixture is pixel-identical.
3. **Size, Orientation & Margins UI + Header/Footer/Page Numbers:** Implement document-level controls, header/footer band reservation, and Persian/Latin numbering; test PDF page counts & `assertPageCount`.
4. **Columns (Last):** Add 1/2/3-column CSS, measurement, and break/fit rules after single-column multi-size pagination is stable.

---

## K. Final Readiness Decision

**`READY AFTER SPECIFIC PREREQUISITES`**

The Phase 1–3 design system (`NoteDesign`, `designResolver`, `designConstraints`, `elementOverrides`, `noteDesignCss`, `PrintPreviewModal`) is deployed, stable, and well-tested. However, all **5 Phase 4 prerequisites** in Section H are currently **`NOT SATISFIED`** in `/opt/persian-notes`, so Phase 4 feature implementation must begin with those 5 prerequisite tasks before adding layout UI or columns.

---

## L. Questions Requiring Human Decision

1. **Default Margin Interaction with Specialized Page Kinds:** For specialized page kinds with asymmetric paddings (`cornell` `right: 286`, `exam` `top: 118`, `booklet`, `planner`, `timeline`), should `PageLayout.margins` apply only to standard kinds (`framed`, `blank`, `notebook`) while specialized kinds keep their structural offsets, or should custom margins override/offset all kinds?
2. **Non-A4 Decorative Borders:** When a user selects Landscape, A5, or Custom aspect ratios, should `PageBorder` SVG frames scale proportionally, adapt via 9-slice/edge segments, or restrict decorative frames on incompatible aspect ratios?
3. **Floating Object Repositioning on Size Change:** When switching an existing A4 note with floating elements to A5 or Landscape, should float `(x, y)` coordinates be clamped to the new writable box or proportionally rescaled?
