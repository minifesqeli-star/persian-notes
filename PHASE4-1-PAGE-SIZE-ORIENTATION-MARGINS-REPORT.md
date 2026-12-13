# PHASE 4.1 — PAGE SIZE, ORIENTATION & MARGINS — IMPLEMENTATION REPORT

**Project:** Sampa Note  
**Production:** `/opt/persian-notes`  
**Service:** `persian-notes.service`  
**Domain:** `https://sampanote.ir`  
**Date:** 2026-12-13  
**Mode:** Implementation, Testing, Production Deployment

---

## 1. Executive Summary

Phase 4.1 adds real, persistent, geometry-driven document page layout controls: **page size (A4/A5/Letter/Custom)**, **orientation (Portrait/Landscape)** and **four independent margins**. All values are stored in `NoteDesign.layout` and resolved only through the existing `pageGeometry.ts` engine. No second layout engine was created.

At the start of this task the deployed production tree was in a **broken, half-finished** state from a previous attempt:

- `client/src/utils/pageLayoutState.ts` imported a non-existent `DocPage` export and referenced non-existent `LAYOUT_LIMITS.minSizeMm/maxSizeMm/minWritableMm` keys → **`npm run typecheck` failed on production**.
- `PageLayoutSection.tsx` existed but was not reachable, because `EditorPage.tsx` never passed `onLayoutChange`, so `PageDesignPanel` skipped it.
- The live layout-change path (`applyNoteDesignLayout`) existed but was **not wired** into the editor.

This task fixed the compile break, completed the wiring into `EditorPage.tsx`, aligned the custom-dimension bounds to the documented `50..600 mm` contract (client and server), added focused tests, built client and server, deployed, and verified production health.

Result summary: **typecheck PASS, client design tests PASS (pageLayoutPhase4 now 13 checks), server design tests PASS (36/36), client build PASS, server build PASS, service active, local and public health 200.** Interactive authenticated browser editing was **not** executed (DEFERRED, per the Phase 4 acceptance policy).

---

## 2. Initial Production State

- Production is **not** a git repository. Source of truth is the deployed tree in `/opt/persian-notes`.
- A previous attempt had already added: `pageGeometry.ts`, `floatingTransform.ts`, `pageLayoutState.ts`, `PageLayoutSection.tsx`, server `layoutSanitizer.ts`, and the `PageLayout` type.
- `npm run typecheck -w client` on production **FAILED** with 10 TypeScript errors, all inside `pageLayoutState.ts`:
  - `Module '"@/types"' has no exported member 'DocPage'`
  - `Property 'minWritableMm' does not exist ...`
  - `Property 'minSizeMm' does not exist ...`
  - `Property 'maxSizeMm' does not exist ...`
- `EditorPage.tsx` rendered `<PageDesignPanel … />` with **no `noteDesign` and no `onLayoutChange`**, so the layout UI never rendered.
- The server sanitizer clamped custom dimensions to `80..600 mm` (drifted from the documented `50..600`).

---

## 3. UI Location and Implementation

The layout UI lives inside the existing **«طراحی صفحه»** side panel (`PageDesignPanel.tsx`), as a collapsible group titled **«ابعاد و حاشیه صفحه»** (`PageLayoutSection.tsx`). No new navigation was introduced.

- `PageDesignPanel` already declared optional `noteDesign` / `onLayoutChange` props and conditionally rendered `<PageLayoutSection />` when `onLayoutChange` is provided.
- This task wired `EditorPage.tsx` to pass both props (see §9).
- The section is placed after the template gallery and follows the panel's existing `pn-pd-acc` accordion + Tailwind conventions (blue active state, neutral borders, RTL `dir="rtl"`, Persian labels, `faDigits` numerals). It uses the existing light/dark `dark:` classes. No new component styling system was added.

---

## 4. Page-Size Selector Behavior

Presets rendered as a 2×2 tile grid: **A4 (۲۱۰×۲۹۷)**, **A5 (۱۴۸×۲۱۰)**, **Letter (۲۱۵.۹×۲۷۹.۴)**, **سفارشی (Custom)**.

- Selecting a preset calls `selectPageSizePreset()` → updates `layout.size` via `PAGE_SIZE_PRESETS_MM`.
- **Orientation and margins are preserved** across preset switches (`{ ...current, size }`).
- Switching **Custom → preset** replaces the custom physical dimensions with the preset's dimensions.
- Switching **preset → Custom** seeds the custom inputs with the current physical dimensions (does not silently convert).
- The selected preset is indicated with `aria-pressed` + the active tile style, and the resolved `W × H mm` is displayed live.

## 5. Custom Dimensions and Validation

- Two number inputs (عرض / ارتفاع, mm, `step=0.1`).
- `validateAndApplyCustomSize()` enforces the **`50..600 mm`** bounds (`LAYOUT_LIMITS.minDimMm` / `maxDimMm`) on both client and server.
- Rejects: non-numeric, zero, negative, `<50`, `>600` → Persian message, and the **current geometry is not changed**.
- Values are rounded to 2 decimals, `preset` is set to `custom`, and no silent preset conversion occurs.
- Writable-area check runs after applying.

## 6. Orientation Behavior

- Two buttons: **عمودی (Portrait)** / **افقی (Landscape)**.
- Orientation only sets `layout.orientation`; **physical `size.widthMm/heightMm` are never swapped in the UI**.
- Swapped dimensions are produced solely by `resolvePageGeometry()` (`orientedW/orientedH`). There is no second orientation calculation.
- Margins are preserved. Repeated switching cannot accumulate drift (it only flips an enum).
- The displayed `W × H` uses the resolved (oriented) values.

## 7. Margin Behavior

- Four independent inputs: **بالا / راست / پایین / چپ** in **mm**.
- `validateAndApplyMargins()` validates each edited value (`0..60 mm`), preserves the other three margins, and rejects impossible writable areas (`< 30 mm` remaining) with a Persian message.
- Persisted in `NoteDesign.layout.margins`. Asymmetric margins are supported.
- **Margin Decision B is preserved**: `resolvePageGeometry()` applies `max(marginPx, structuralMinPx)` per page kind. The UI never re-implements page-kind rules; it only shows a short note when the active kind is specialized.

## 8. Specialized Page-Kind Compatibility

All 11 kinds remain supported via the existing `PAGE_KIND_STRUCTURAL_RULES`: `framed, blank, notebook, cover, toc, booklet, cornell, grid, exam, timeline, planner`. No UI code overrides or re-implements their structural regions. The Legacy A4 regression fixture (all 11 kinds) still passes.

## 9. Floating-Object Integration

`applyNoteDesignLayout()` (existing Decision B helper) is now wired into the real editor path via a new `handleLayoutChange` callback in `EditorPage.tsx`:

1. Reads the live design (`noteDesignRef`), pages (`pagesRef`) and floats (`floatsByPageRef`).
2. Sets `NoteDesign.layout` while **spreading the previous design** — border, eduBlocks, overrides, constraints, locks, designMeta are preserved.
3. For each page whose **resolved geometry actually changed**, transforms floats proportionally old→new writable, clamps to bounds, and **preserves width/height/identity** (no scaling, no deletion).
4. Writes transformed floats back through `setFloatingElementsByPage` (only when a page changed).
5. Marks the note dirty and schedules autosave.

Guarantees:
- **No transform on ordinary render** and **no transform when reopening an unchanged document** (the helper only runs on an explicit layout change).
- **No double transform**: applying the same layout again yields `samePageGeometry(...)===true` → no change (verified by test).
- **No cumulative drift** (rounding + clamp are deterministic).
- Content, page editors/id and manual styles are never rebuilt — only `noteDesign.layout` and float coordinates change.

## 10. Save / Reload Behavior

- Persistence rides the existing autosave scheduler: `noteDesignRef.current` feeds `buildPayload` → `content.noteDesign.layout`, and floats are merged from `floatsByPageRef` at flush time.
- `layout` stays **optional**. Absent layout → `resolvePageGeometry` returns `isLegacy: true` with exact legacy A4 (794×1123 px, per-kind paddings), so legacy notes are unchanged.
- Server `sanitizeNoteDesign()` calls `sanitizePageLayout()`; partial/invalid data is clamped, never fatal.
- No schema-version bump, no forced migration (`CURRENT_DOCUMENT_SCHEMA_VERSION` unchanged).

## 11. Export Consistency

Editor, Print Preview, PDF and Word paths already route through the shared geometry (`printCss.ts`, `pageModelExport.ts`, `PageBorder.tsx`, `Page.tsx`, `pageCapacity.ts`). With explicit layouts now reachable, the same `resolvePageGeometry()` values drive sheet size, orientation, margins, border aspect ratio and page count. No new export format was added and no independent A4 fallback runs when an explicit layout exists.

## 12. Files Created and Modified

**Modified (this task):**
- `/opt/persian-notes/client/src/utils/pageGeometry.ts` — `LAYOUT_LIMITS`: `minDimMm` 80→**50**, added `minWritableMm: 30`.
- `/opt/persian-notes/client/src/utils/pageLayoutState.ts` — removed invalid `DocPage` import (local `LayoutPageRef`), fixed limit names (`minDimMm/maxDimMm/minWritableMm`).
- `/opt/persian-notes/client/src/pages/EditorPage.tsx` — imported `applyNoteDesignLayout`, added `handleLayoutChange`, passed `noteDesign` + `onLayoutChange` to `PageDesignPanel`.
- `/opt/persian-notes/client/src/test/pageLayoutPhase4.check.mts` — added 5 checks (presets, custom validation, orientation, margins, float integration).
- `/opt/persian-notes/server/src/services/ai/notes/layoutSanitizer.ts` — `MIN_DIM_MM` 80→**50** (align to documented contract).

**Pre-existing from prior attempt, verified/reused (not recreated):** `PageLayoutSection.tsx`, `pageGeometry.ts` (geometry), `floatingTransform.ts`, `PageLayout` type, `sanitizePageLayout`, all geometry consumers.

## 13. Exact Test Commands and Results

| Command (run in `/opt/persian-notes`) | Result | Output |
|---|---|---|
| `npm run typecheck` | **PASS** | server + client `tsc --noEmit`, exit 0 |
| `npm run test:design -w client` | **PASS** | designElements 37/37, designElements(+id) 43/43, designPhase21 46/46, **pageLayoutPhase4 13/13** |
| `npm run test:design -w server` | **PASS** | 36/36 tests (includes layoutSanitizer 6/6) |
| `npm run build -w server` | **PASS** | `tsc`, exit 0 |
| `npm run build` (client) | **PASS** | `vite build`, built in 1m 8s, exit 0 |

New Phase 4.1 tests cover: preset switch preserves orientation/margins; custom→preset replaces dims; `50..600` validation (rejects 0/49/601/NaN, accepts exactly 50); orientation swaps resolved dims without mutating size/margins and no drift; asymmetric margins persist with other values preserved and impossible writable area rejected; `applyNoteDesignLayout` transforms floats only on real geometry change, preserves design fields/object identity/dimensions, and is idempotent.

## 14. Known Limitations

- Margin inputs use `step=1` in the UI even though the model supports decimals (values are still valid; only manual typing of decimals is needed).
- Custom dimensions are shown from `layout.size` — when a preset is active the custom inputs are hidden (by design).
- Floating-object transformation during a live collaboration session updates local floats and autosaves them; it does not emit a separate dedicated collab float op for the layout transition.

## 15. Deferred Comprehensive Acceptance Tests

Per the Phase 4 policy, the following are **DEFERRED** (not marked PASS):
- Interactive authenticated browser editing of a real user document after a layout change.
- Visual confirmation of RTL rendering and responsive widths on real desktop/tablet devices.
- End-to-end save→reload round-trip against a live authenticated note (logic is unit-tested; live UI not driven).
- Visual pagination/PDF output comparison for A5/Letter/Landscape.

## 16. Production Backup Details

- **Path:** `/opt/persian-notes/backups/pre-phase4-1-20261213-171900.tar.gz`
- **Size:** `346,440,921` bytes (~330.4 MiB)
- **`gzip -t`:** PASS (exit 0)
- **`tar tzf`:** PASS (exit 0)
- Created **before** any production source file was modified. Rollback feasible by extracting this archive.

## 17. Production Deployment Details

1. Backup created and verified (above).
2. Five changed files uploaded via `scp` to `/opt/persian-notes` (md5 confirmed on server).
3. `npm run typecheck`, `npm run test:design` (client/server), `npm run build -w server`, `npm run build` — all PASS.
4. `systemctl restart persian-notes.service` — active (running), PID 604724, `node server/dist/index.js`.

## 18. Service and Health Results

- `systemctl is-active persian-notes.service` → **active**
- MongoDB: log `✓ متصل به MongoDB: 127.0.0.1/persian-notes` — **PASS**
- Local `http://127.0.0.1:4000/api/health` → `200` `{"ok":true,...}` — **PASS**
- Public `https://sampanote.ir/api/health` → `200` `{"ok":true,...}` — **PASS**
- Editor route `https://sampanote.ir/editor/new` → `200` — **PASS**

## 19. Served Bundle Identifiers (after deploy)

- Entry JS: `index-6Q5qkbKU.js`
- Entry CSS: `index--tfXU8G8.css`
- Editor chunk: `EditorPage-D8sIKTUs.js` (+ `EditorPage-K8c0hQ4P.css`)
- Previous baseline was `index-BqhWDDmc.js` / `index-CckS6kEh.css`; served identifiers changed, confirming the new build is live.

## 20. Readiness for Phase 4.2

Phase 4.1 is functional and deployed: size/orientation/margins are genuine, persistent, geometry-driven document properties, with legacy A4 compatibility intact, floating objects transformed on real geometry changes, and no second geometry engine. Deferred items above are UI/browser acceptance checks to be covered by the comprehensive Phase 4 acceptance stage. Phase 4.2 (header/footer or page-number UI) can proceed on this foundation.
