# Phase 4 — Page Layout Architecture Audit

**Date:** 2026-12-13
**Source of truth:** deployed code in `/opt/persian-notes` (checked against the local mirror)
**Scope:** audit only. No Phase 4 feature was implemented.
**Related report:** `PHASE3-OPEN-ITEMS-CLOSURE-REPORT.md`

---

## 1. Current architecture

- One note is a TipTap JSON document. Top-level `pageBreak` nodes split it into independent pages.
- Each page carries `pid`, `kind`, `auto`, optional `headerLabel` and cover attributes.
- `EditorPage.tsx` builds `DocPage[]`; each page is its own TipTap editor instance in `Page.tsx`.
- Pagination measures real rendered height (`pageCapacity.ts`) against a fixed **794×1123 px** box.
- Print/PDF renders the same page array 1:1: `pageModelExport.buildPagesHtml()` emits one `.pn-page` per editor page.
- Design data lives in `content.noteDesign` (`NoteDesign`): typography, colors, components, border, eduBlocks, overrides, constraints, designMeta.
- `noteDesignCss()` is the shared projection for editor, studio preview and print. `PrintPreviewModal` now receives `noteDesign` (fixed in the previous release).
- There is **no `layout` field** in `NoteDesign`. Page size, orientation and margins are not stored per document.

## 2. Fixed A4 dependencies

A4 is not only a default. It is hard-coded in geometry, measurement and export.

| Area | File | Hard-coded value | Effect if size changes |
| --- | --- | --- | --- |
| Editor sheet CSS | `client/src/index.css` (~1606–1690) | `.page-paper` 794×1123 px, fixed padding 30/32 | sheet does not resize; content clips |
| Editor constants | `pages/EditorPage.tsx` (117–118) | `A4_W_PX=794`, `A4_H_PX=1123` | zoom fit, page model, export assumptions |
| Page component | `components/editor/Page.tsx` | 794×1123 sheet wrapper | per-page editor canvas fixed |
| Capacity engine | `editor/pageCapacity.ts` | `A4_W_PX/A4_H_PX`, per-kind paddings | “what fits” measured on A4 only |
| Print CSS | `utils/printCss.ts` (96–105) | `.pn-page` 210×297 mm, `@page size: A4` | PDF page box fixed to A4 |
| Print CSS duplicate | `utils/printCss.ts` (~717) | `@media print` 210×297 mm | second hard-coded source |
| PDF builder | `utils/pageModelExport.ts` (24–55) | `A4_W_MM/A4_H_MM`, 794×1123, `mmpx` ratio | all mm conversion and float coordinates A4-based |
| Page border | `components/border/PageBorder.tsx` | A4 px/pt, viewBox 1000×1414, Word A4 pt | border art and Word export assume A4 ratio |
| AI studio | `utils/aiNoteLayout.ts` / `AiNotesPage.tsx` | A4 bounds and pack pass | preview and AI drafts A4-only |
| Export page count | `pageModelExport.assertPageCount` | one sheet = one A4 page | overflow check tied to A4 |

Consequences:

- Changing width or height breaks line breaking, table widths, image bounds, edu-box fit and pagination, because every measurement uses A4 constants.
- Landscape and A5 need new geometry everywhere, not just a CSS width.
- `PageBorder` SVG art (viewBox ratio 210:297) will stretch or crop on non-A4 sizes.
- Float coordinates are content-box local in 794×1123 space; the export maps them with the A4 ratio.
- Page numbers and header text are painted by the border SVG, not by reserved page-margin boxes.

## 3. Single source of truth

**Good:**

- `noteDesignCss()` is one projection for typography, colors, components and element overrides.
- Print and editor consume the same resolved design values.
- Element overrides are scoped (`.ProseMirror` / `.pn-sheet-content`) and reach print.

**Gaps:**

1. Page geometry has many independent constant copies (table above). There is no `pageGeometry` module.
2. Per-page `headerLabel` exists in the editor model but **is not exported**: `ExportPage` has no `headerLabel`, and `buildPagesHtml()` calls `pageBorderSvgString()` with document-level meta only. This is a real defect for header/footer work.
3. Print CSS defines A4 twice (`@page` and the `@media print` block).
4. Word export uses its own A4 points (`595.3×841.9`) and border geometry.

## 4. Proposed architecture

### 4.1 Model (document-level, not per page)

Add one optional field to `NoteDesign`:

```ts
interface PageLayout {
  version: 1;
  size: { preset: 'A4' | 'A5' | 'Letter' | 'custom'; widthMm: number; heightMm: number };
  orientation: 'portrait' | 'landscape';
  margins: { top: number; right: number; bottom: number; left: number }; // mm
  columns: { count: 1 | 2 | 3; gapMm: number };
  header?: { enabled: boolean; text?: string; distanceMm: number };
  footer?: { enabled: boolean; text?: string; distanceMm: number };
  pageNumbers?: { enabled: boolean; position: 'start' | 'center' | 'end'; format: 'latin' | 'persian' };
}
```

Why document-level:

- The pagination engine assumes one continuous flow with one geometry.
- Per-page sizes would make page N+1 depend on page N's size and break deterministic repacking.
- Page **kind** stays per page (framed, blank, notebook, cover, toc, booklet, …). Size/orientation/margins/columns are document properties.

### 4.2 Resolver and geometry

- `resolvePageLayout(design)` returns the resolved layout; when absent it returns **A4 portrait with the existing per-kind paddings**, so old notes render byte-identically.
- New `pageGeometry.ts` is the one place that converts mm → CSS px (96 dpi), computes writable box, header/footer bands, column width and px→mm scale.
- Editor sets CSS variables on the sheet (`--pn-page-w`, `--pn-page-h`, `--pn-margin-*`); `index.css` uses them with A4 fallbacks.
- Pagination reads the resolved geometry instead of `A4_W_PX/A4_H_PX`.
- `pageModelExport` uses the same geometry; `@page { size: var? }` cannot take variables, so print CSS is generated from the resolved numbers.
- `PageBorder` receives the geometry and draws with the same aspect ratio; Word export derives points from the same mm values.

### 4.3 Feature placement

| Feature | Scope | Storage | Editor consumers | Print/PDF | Migration | Backward compatible |
| --- | --- | --- | --- | --- | --- | --- |
| Page size A4/A5/Letter/Custom | Document | `noteDesign.layout.size` | sheet CSS, zoom, capacity | `@page`, `.pn-page`, border ratio | none (optional) | yes |
| Orientation | Document | `layout.orientation` | same | same | none | yes |
| Margins | Document | `layout.margins` | sheet padding, capacity | `.pn-sheet-content` padding | none | yes |
| Columns | Document | `layout.columns` | column CSS + measurement | print CSS columns | none, but needs new fit logic | yes (default 1) |
| Page breaks | Document flow | existing `pageBreak` | already implemented | already implemented | none | yes |
| Pagination | Document | derived, not stored | capacity/flow engine | page count | none | yes |
| Header/Footer | Document (+ per-page override) | `layout.header/footer`, existing `headerLabel` | border/content band | reserved band + existing border | none | yes |
| Page numbers | Document | `layout.pageNumbers` + border flags | border SVG | border SVG | none | yes |
| Large images/tables at page edge | Document | no new data | fit checks use geometry | split/avoid rules | none | yes |

### 4.4 Backward compatibility and versioning

- `layout` is optional. Missing field = current A4 behavior.
- `CURRENT_DOCUMENT_SCHEMA_VERSION` stays **1**; it versions the document envelope, not the design payload.
- `designVersion` stays **2** for existing v3 fields. Adding `layout` is additive; do not require a migration. Bump to 3 only if a later change alters stored semantics.
- Server `sanitizeNoteDesign()` currently drops unknown keys. It must learn `layout` with bounds (mm ranges, enum values, max columns) before clients can save it.
- Legacy notes, presets, element overrides, locks, provenance and constraints stay valid.
- Default margins must be derived from the current per-kind paddings so an old note is pixel-identical.

## 5. Main risks

1. **Content reflow.** A5/Letter changes line breaks and page count. Existing manual page breaks remain, but auto-packed pages move.
2. **Border art.** SVG viewBox and Word points assume A4 ratio; custom sizes need proportional geometry or a redesigned frame.
3. **Floats.** Coordinates are stored in A4 content-box space. A new geometry needs a defined mapping and clamping rule.
4. **PDF page-count assertion.** Any mismatch must be fixed in geometry, never by deleting blank pages.
5. **Tables and edu boxes.** Fixed pixel col widths and min-heights can overflow a narrower page; fit checks must use resolved bounds.
6. **Zoom.** Editor zoom uses A4 width; it must use resolved width or the sheet will not fit.
7. **Header/footer overlap.** Current headers are painted by the border; a real header band must reserve space in pagination.
8. **Per-page header label loss in export** (confirmed defect).
9. **Two A4 definitions in print CSS** can drift.

## 6. Implementation order (proposal)

1. Add `PageLayout` type + `resolvePageLayout()` + `pageGeometry.ts` with A4 defaults; no UI.
2. Update sanitizer and client types; verify old notes are unchanged.
3. Route all A4 constants through geometry (editor CSS vars, capacity, zoom, print, export, border, Word).
4. Add size + orientation + margins UI; verify pagination and PDF page count.
5. Add header/footer bands and per-page header export (fix the defect).
6. Add columns last, after measurement and break rules are stable.
7. Add regression fixtures: legacy A4 note, A5 note, landscape note, custom size, table-heavy note, image-heavy note.

## 7. Must be fixed before Phase 4

1. Create the single geometry module and remove duplicate A4 constants (print CSS, export, border, capacity).
2. Extend `sanitizeNoteDesign()` for `layout` with strict bounds.
3. Decide and document the default-margin mapping from current per-kind paddings.
4. Fix per-page `headerLabel` export (`ExportPage` + `buildPagesHtml`).
5. Add a legacy-note fixture that proves A4 output is unchanged after the refactor.

## 8. Readiness

The design engine is a suitable base: one resolver, one CSS projection, element overrides and print already share values. Page Layout is **not** a drop-in CSS change. It needs the geometry refactor and sanitizer work above. Start Phase 4 only after those five prerequisites, then implement size/orientation/margins before columns.
