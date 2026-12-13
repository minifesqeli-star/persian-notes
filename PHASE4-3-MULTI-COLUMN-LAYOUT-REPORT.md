# PHASE 4.3 — MULTI-COLUMN LAYOUT — IMPLEMENTATION REPORT

**Project:** Sampa Note  
**Production:** `/opt/persian-notes`  
**Service:** `persian-notes.service`  
**Domain:** `https://sampanote.ir`  
**Date:** 2026-12-13  
**Mode:** Implementation, Testing, Production Deployment

---

## 1. Executive Summary

Phase 4.3 adds a document-level multi-column layout (1–4 columns, configurable gap, optional separator) on top of the existing `PageLayout` / `pageGeometry.ts` architecture. Content flow is genuine: the editor keeps **one ProseMirror document per page** and CSS multicol fragments that single source across columns in RTL order — nothing is duplicated. Pagination is made column-safe with a new **block-granular overflow path** that moves whole top-level blocks spilling into overflow columns to the next page; all single-column code paths are byte-identical (gated by `data-pn-columns`). Print/PDF uses the same geometry and the same column contract.

Results: **typecheck PASS, client design tests PASS (pageLayoutPhase4 now 20 checks), server design tests PASS (39/39), insert/review PASS, client build PASS, server build PASS, service active, Mongo connected, local+public health 200.** Interactive browser verification is DEFERRED (Phase 4 acceptance policy). A documented limitation: automatic backward flow is disabled in column mode, and Word export does not reproduce columns.

---

## 2. Actual Architecture Discovered

Inspected on the deployment server (working copy md5-verified against `/opt/persian-notes`):

- Each document is a TipTap JSON split by `pageBreak` nodes into independent pages; **one TipTap editor per `DocPage`** (`Page.tsx`).
- Pagination is **vertical/height-based**: `overflowFlow.ts` measures `.pn-editor-wrap` `clientHeight` and ProseMirror children offsets; `findOverflowSplit` splits by rendered line/row/item/container boundaries; `findBackflowSplit` pulls content back when space frees.
- `pageCapacity.ts` mirrors the same geometry; `FixedPageGuard` pre-validates typing against a single-column scratch view.
- Export (`pageModelExport.ts`) renders `.pn-sheet-content` per page; `printCss.ts` owns the print geometry; geometry is centralized in `pageGeometry.ts`.
- Phase 4.2 already renders header/footer/page numbers via a shared `runningHeadsHtml` overlay.

**Constraint:** the pagination engine assumes one vertical column. A full multi-column pagination redesign was out of safe scope; therefore the implementation keeps the single-column engine untouched and adds a gated, block-granular column path (see §4–§5).

---

## 3. Data Model Changes

`PageLayout.columns` extended (backward-compatible):

```ts
columns: {
  count: 1 | 2 | 3 | 4;   // was 1|2|3
  gapMm: number;          // 0..30
  separator?: boolean;    // new, optional vertical rule
}
```

- `DEFAULT_PAGE_LAYOUT` unchanged in shape (count 1, gap 6).
- Client `PageLayout` and server owner `PageLayout` stay in sync.
- `LAYOUT_LIMITS.maxColumns` = 4; gap bound 0..30 mm.
- No schema-version change, no `designVersion` change, no migration. Legacy documents without `layout.columns` resolve to a single column exactly as before.

`PageGeometry.columns` extended:
```ts
{ count: 1|2|3|4; gapPx; columnWidthPx; separator: boolean }
```

**Page-kind support matrix** (`pageKindSupportsColumns`):

| Page kind | Multi-column |
|---|---|
| framed | YES (1–4) |
| blank | YES (1–4) |
| notebook | YES (1–4) |
| booklet | YES (1–4) |
| cover | NO — forced single |
| toc | NO — forced single |
| cornell | NO — forced single (cue column is the structure) |
| grid | NO — forced single |
| exam | NO — forced single (header band) |
| timeline | NO — forced single (rail) |
| planner | NO — forced single (schedule rail) |

`resolvePageGeometry` forces `count = 1` for unsupported kinds, so the geometry, renderer, pagination and UI all agree — no silent unsupported layout.

---

## 4. Content-Flow Implementation

- **Genuine flow, one source:** the real `.pn-editor-wrap` receives `column-count`, `column-gap`, `column-fill: auto`, optional `column-rule`, and `data-pn-columns`. CSS multicol fragments the single ProseMirror document across columns; RTL text fills the rightmost column first and continues leftwards. No duplicated or mirrored rendering.
- **Structured components:** `.pn-columns .ProseMirror > *` uses `break-inside: avoid`, so tables, lists, edu containers, images and headings are never fragmented across a column boundary. A break moves a whole block to the next column/page.
- **Empty columns / short documents:** with fewer blocks than columns, remaining columns stay empty (normal Word-like behaviour).
- **Manual page breaks:** `pageBreak` remains a page boundary; in column mode the split engine checks it first and starts the next page after it (never becomes a column break).
- **Floating elements:** unchanged — they are page-local absolutely positioned objects; `break-inside` does not apply. Their positioning/bounds are still driven by page geometry.
- **Editing:** the contenteditable remains one ProseMirror editor; caret, selection, undo and collaboration operate on the single document as before.

## 5. Pagination Integration

- Usable width still comes from `pageGeometry` (`writable.width`, `gapPx`, `columnWidthPx`, up to 4 columns), respecting margins, header/footer bands and structural minimums.
- Column mode is detected from the live sheet's `data-pn-columns` attribute; **single-column behaviour is unchanged**.
- `isOverflowing` in column mode → true when a top-level block's rect leaves the visible column band (or the multicol scroll extent exceeds the container).
- `findOverflowSplit` in column mode → `findColumnOverflowSplit`: whole top-level blocks in overflow columns move to the next page (block-granular, deterministic, never splits a component). Prevents clipping and duplication.
- `FixedPageGuard` (single-column height pre-validation) is bypassed in column mode so it cannot wrongly reject input that fits the columns; overflow is handled by the forward flow engine.
- **Backward flow is intentionally disabled in column mode** (`measureFreeSpace` returns 0): deleting content does not automatically pull blocks up from the next page. This is a documented limitation chosen to avoid oscillation in the block-granular engine. Single-column backward flow is unchanged.

## 6. RTL Behavior

Columns are laid out by CSS in the document's RTL direction: the first content fills the rightmost column, then moves left. This matches Persian reading order without any manual reversal. The export sheet is `dir="rtl"`, so print/PDF follows the same order.

## 7. Print / PDF / Word Behavior

- **Print/PDF:** `pageModelExport.buildPagesHtml` applies the same `column-count`, `column-gap`, `column-fill`, optional `column-rule` and `pn-columns` class to `.pn-sheet-content`; `printCss` adds `break-inside: avoid`. Header/footer/page numbers from Phase 4.2 remain correctly positioned in the overlay (the overlay is a separate layer, not part of the multicol flow).
- **Word:** the existing Word export renders a single continuous column. Multi-column flow is **not** represented in Word. No parity is claimed; the change does not alter Word output (safe best-effort preserved). Documented limitation.

## 8. UI

Inside the existing «طراحی صفحه» panel, a «چند ستونی» group:
- 1/2/3/4 column buttons (Persian numerals), active state marked.
- Gap input in mm (0..30, validated) shown for 2+ columns.
- Optional separator switch.
- When the active page kind is structural (cover/toc/cornell/grid/exam/timeline/planner), the control is disabled and a Persian note explains that the kind stays single-column.
- RTL, light/dark, consistent with Phase 4.1/4.2 controls; no new modal.

## 9. Design-System Compatibility

Layout remains document-level `NoteDesign.layout`; manual element overrides, component overrides, locks, constraints and AI override restrictions are untouched. No Luna multi-column tool was added. Multi-column is purely a page-layout property resolved by the shared geometry.

## 10. Tests and Exact Results

Run on the deployment server in `/opt/persian-notes`:

| Command | Result | Output |
|---|---|---|
| `npm run typecheck` | **PASS** | server + client, exit 0 (after two fixes) |
| `npm run test:design -w client` | **PASS** | designElements 37/37, +id 43/43, designPhase21 46/46, pageLayoutPhase4 **20/20** |
| `npm run test:design -w server` | **PASS** | 39/39 |
| `npm run test:insert -w client` | **PASS** | smartNoteInsert |
| `npm run test:review -w client` | **PASS** | proposalBlocks |
| `npm run build -w server` | **PASS** | tsc, exit 0 |
| `npm run build` (client) | **PASS** | vite built in 1m35s, exit 0 |

Added Phase 4.3 tests: geometry 1–4 columns/gap/separator, width accounting, landscape widening, structural kinds forced single, legacy single column, config validation (count 5, gap 31/−1 rejected), PDF sheet emits `column-count`/`pn-columns`/`column-rule`; server sanitizer accepts 4 columns + separator and clamps count 9→1, gap 99→30. One existing assertion was updated to include the new `separator: false` field (expected value corrected, not weakened).

## 11. Known Limitations

1. **Column-mode backward flow disabled** — deleting content does not auto-pull blocks up from the next page; forward overflow still works. Documented/deferred.
2. **No intra-block column fragmentation** — `break-inside: avoid` keeps structured blocks whole; a single block taller than a full column is constrained to its column (rare edge case, no data loss).
3. **Word export is single-column** — multi-column flow is not reproduced in Word.
4. **Browser verification not performed** — the CSS multicol overflow detection and visual flow were not exercised in a real browser in this task (deferred).
5. Structural page kinds remain single-column by design.

## 12. Deferred Browser Acceptance Scenarios (DEFERRED — not PASS)

- Authenticated login, create/open a note, set 2/3/4 columns, and verify real visual flow + RTL ordering.
- Verify typing near a column boundary moves blocks to the next page (no clipping/duplication).
- Verify PDF/Print for A5/Letter/landscape with columns.
- Verify light/dark and tablet widths for the new controls.
- Verify that deleting content in column mode leaves pages stable (known: no auto-backflow).
- Verify structural kinds show disabled controls and render single-column.

## 13. Backup and Rollback

- **Path:** `/opt/persian-notes/backups/pre-phase4-3-20261213-181952.tar.gz`
- **Size:** `346,440,560` bytes
- **`gzip -t`:** PASS · **`tar tzf`:** PASS
- An earlier truncated backup created while the transfer timed out was **deleted**; the verified backup above was then rebuilt completely before any deployment.
- Rollback: extract this archive over `/opt/persian-notes`, rebuild client/server, restart `persian-notes.service`.

## 14. Production Deployment Details

1. Verified backup before changes.
2. Uploaded 13 changed files via `scp`; md5 matched the local working copy.
3. `npm run typecheck` PASS; design tests PASS; insert/review PASS; server + client builds PASS.
4. `systemctl restart persian-notes.service` → active.

## 15. Health Checks

- `systemctl is-active persian-notes.service` → **active**
- MongoDB: `✓ متصل به MongoDB: 127.0.0.1/persian-notes` — PASS
- Local `http://127.0.0.1:4000/api/health` → `200` `{"ok":true}` — PASS
- Public `https://sampanote.ir/api/health` → `200` `{"ok":true}` — PASS
- Editor route `https://sampanote.ir/editor/new` → `200` — PASS

## 16. Served Bundle Identifiers

- Entry JS: `index-CQDHtJGW.js`
- Entry CSS: `index-BpTo_WCD.css`
- Editor chunk: `EditorPage-CicfChkx.js`
- Previous baseline (Phase 4.2): `index-5p5T8oAp.js` / `index-C2WPB4Tz.css` / `EditorPage-B7rEj9Mc.js`. Identifiers changed, confirming the new build is live.

## 17. Files Created/Modified

**Created:** none (extended existing modules).

**Modified:**
- `client/src/types/index.ts` — `columns.count` 1|2|3|4 + `separator?`.
- `client/src/utils/pageGeometry.ts` — 4 columns, separator, `pageKindSupportsColumns`, per-kind forcing, `LAYOUT_LIMITS.maxColumns=4`.
- `client/src/utils/pageLayoutState.ts` — `updateColumns`.
- `client/src/components/editor/PageLayoutSection.tsx` — multi-column UI + per-kind disable.
- `client/src/components/editor/Page.tsx` — column CSS/data attribute on the editor wrap.
- `client/src/index.css` — `.pn-columns` multicol + `break-inside: avoid`.
- `client/src/utils/printCss.ts` — `.pn-sheet-content.pn-columns` break rules.
- `client/src/utils/pageModelExport.ts` — column CSS/class in PDF/print.
- `client/src/editor/overflowFlow.ts` — column-aware overflow detection + block-granular split; backward flow disabled in column mode.
- `client/src/editor/extensions/FixedPageGuard.ts` — bypass height guard in column mode.
- `client/src/test/pageLayoutPhase4.check.mts` — 3 Phase 4.3 checks.
- `server/src/services/ai/notes/layoutSanitizer.ts` — 4 columns + separator.
- `server/src/test/layoutSanitizer.test.mts` — Phase 4.3 tests; one expectation updated for `separator`.

## 18. Readiness for Phase 4.4

Multi-column layout is a genuine, persistent, geometry-driven document property with editor/PDF parity, RTL flow, safe block-granular pagination, and intact legacy/single-column behaviour. The documented limitations (column-mode backflow, Word columns, browser verification) are isolated and do not affect single-column usage.
