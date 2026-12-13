# Phase 3 — Open Items Closure Report

**Date:** 2026-12-13
**Production:** `/opt/persian-notes` — `persian-notes.service` — `https://sampanote.ir`
**Deployed build:** `index-BngfKNld.js`, `EditorPage-DklQ2UIe.js`, `AiNotesPage-C9ArCe3D.js`
**Backup:** `/opt/persian-notes/backups/pre-phase4-audit-20261213-113023.tar.gz` (324 MB)
**Backup check:** `gzip -t` passed; `tar tzf` listed the project root and files.

---

## 1. Initial open items and final status

| # | Item | Status |
| --- | --- | --- |
| 3.1 | Element-level customization | `VERIFIED — NO BUG` |
| 3.2 | Unprojected component kinds | `OPEN — REQUIRES FUTURE PHASE` |
| 3.3 | Contrast warning in Typography Studio | `RESOLVED` |
| 3.4 | Constraint UI | `VERIFIED — NO BUG` for locks/policy; `OPEN` for forbidden styles |
| 3.5 | AI resolver L3/L4 writers | `OPEN — REQUIRES FUTURE PHASE` (Phase 6) |
| 3.6 | MongoMemoryServer environment block | `RESOLVED` for design/API suites; unrelated admin/billing suites `BLOCKED — ENVIRONMENT` |

---

## 2. Element-level customization — VERIFIED — NO BUG

Re-ran the real-browser suite against the newly deployed build (QA instance on the production server, separate DB, dropped afterwards):

| Suite | Result |
| --- | --- |
| Structure, selection, lock panel visible, badges, no console errors | 9/9 |
| Same-type independence, autosave, reload persistence, reset, stored override removal | 13/13 |
| Lock panel create/persist/reload/unlock, disabled control | 12/12 |
| Contrast warning appears and clears | 6/6 |
| Print/PDF: element id, element rule, resolved colour, print media, no leak | 8/8 |
| **Total** | **48/48** |

Evidence:

- Only the changed property is stored: `{"textColor":"#00aa00"}`.
- A second heading of the same type keeps its own colour after save and reload.
- Reset removes the override entry (`null`), and the heading returns to the inherited colour.
- `data-pn-el` stays stable after reload.
- Duplicate/copy-paste identity and reordering were not re-executed in the browser in this pass; the Phase 3 integration tests for identity round-trip pass (43/43 client checks).

---

## 3. Unprojected kinds — OPEN — REQUIRES FUTURE PHASE

The previous report said 7 unprojected and 6 not-renderable. The live code reports a different split. Catalogue size is 33:

- **Projected: 20**
- **Unprojected: 8** — `page`, `cover`, `chapter`, `pageHeader`, `pageFooter`, `pageNumber`, `emphasis`, `shape`
- **Not renderable: 5** — `display`, `caption`, `label`, `takeaway`, `icon`

Why they have no selector:

- `page`, `cover`: page **kinds**, not top-level TipTap blocks. Element overrides target top-level blocks with `data-pn-el`.
- `pageHeader`, `pageFooter`, `pageNumber`: painted by the decorative `PageBorder` SVG, not DOM text blocks.
- `chapter`: document metadata, not a rendered block with a stable hook.
- `emphasis`: an inline mark (`em`), not a top-level block, so it cannot carry an `elementId`.
- `shape`: a floating object in `FloatingLayer`, outside the document flow and outside `data-pn-el`.

Adding selectors now would either style unrelated markup or claim support that element overrides cannot deliver. These belong to later work: page layout/header/footer (Phase 4), floats, or inline marks. No code was changed.

---

## 4. Contrast warning — RESOLVED

- `designContrast.ts` implements WCAG 2.1: 4.5:1 normal text, 3:1 large text (≥24 px, or ≥18.66 px bold), and returns `available: false` for invalid or translucent colours.
- The element card showed the warning and cleared it after reset (6/6 browser checks).
- The Typography Studio had no note-level warning. Fixed: `AiNotesPage.tsx` now computes `noteContrastWarnings(design)` and shows a «هشدار خوانایی» block under the colour fields.
- Deployed chunk `AiNotesPage-C9ArCe3D.js` contains the new warning text.
- Unit checks: 46/46 client design checks include contrast calculations and note-level warnings.
- Limitation: the Typography Studio warning was verified by typecheck, build, deployed bundle and unit tests, but not driven through the AI-draft browser flow. The element-card warning was browser-verified.

---

## 5. Constraint UI — VERIFIED, with one documented gap

Present and working:

- `DesignLocksCard` creates and removes hard locks at document and component level.
- It sets `overridePolicy` (`locked`, `manual-only`, `open`).
- Locked controls are disabled in the element card.
- Server guard rejects a locked change with 403 `DESIGN_LOCKED` (5/5 API test in the prior release).
- Browser: lock created, persisted in `noteDesign.constraints`, survived reload, disabled the control, unlock re-enabled it (12/12).

Gap:

- `forbiddenStyles` exists in the model and executor, but has no UI. It is not needed for the current editor flow. Status: `OPEN — REQUIRES FUTURE PHASE`, no code change.

---

## 6. AI resolver L3/L4 — OPEN — REQUIRES FUTURE PHASE

- The resolver read path for AI element/component overrides exists and is tested with a synthetic authorization.
- No route or writer produces L3/L4 operations. The executor is internal.
- This does not affect the editor: manual overrides, presets, locks and print work without AI.
- Correct phase: Phase 6, when Luna design tools are connected. No Luna work was done.

---

## 7. MongoMemoryServer and test environment — RESOLVED for design/API suites

The server has `/usr/bin/mongod` 7.0.15. Setting `MONGOMS_SYSTEM_BINARY=/usr/bin/mongod` removes the download. Tests also need `EMAIL_VERIFICATION=false` because the production `.env` requires verified email, while test registration expects 201.

Results on the production server:

| Suite | Result |
| --- | --- |
| `test:ainotes` (5 files) | **67/67 pass** |
| `test:design:durable` (restart-shape, real MongoDB) | **1/1 pass** |
| `test:treediagram` | **24/24 pass** |
| `test:schema` | **7/7 pass** |
| `test:hybrid` | **12/12 pass** |
| `test:admin` | 1 pass, 10 fail — registration blocked by email verification; `BLOCKED — ENVIRONMENT` |
| `test:billing` | 14 cancelled at setup hook (same email-verification mismatch); `BLOCKED — ENVIRONMENT` |

The admin/billing failures come from the test harness config, not from the design change. They are not reported as passing.

---

## 8. Tests run after the changes

| Check | Result |
| --- | --- |
| Client typecheck | pass |
| Server typecheck | pass |
| Client design checks | 37/37 + 43/43 + 46/46 pass |
| Server design checks | 19/19 + 11/11 pass |
| Client production build | pass (`✓ built in 1m 5s`) |
| Browser regression (deployed build) | 48/48 pass |
| Public health / `/notes` | `{"ok":true}` / 200 |

Print/PDF was re-tested: element colour reaches the preview and `@media print`; no leak to a same-type element.

---

## 9. Files changed in this mission

- `client/src/pages/AiNotesPage.tsx` — note-level contrast warning in the Typography tab.

No server, schema, resolver, executor, print or page-layout code was changed. No Phase 4 feature was implemented.

Deployed chunks:

- `index-BngfKNld.js`
- `EditorPage-DklQ2UIe.js`
- `AiNotesPage-C9ArCe3D.js`

---

## 10. Production deployment

1. Backup created and verified before any change.
2. `AiNotesPage.tsx` uploaded to the production tree.
3. `npm run build` passed.
4. `persian-notes.service` restarted; it became active after the normal MongoDB startup delay.
5. Local and public health returned `{"ok":true}`.
6. `/notes` returned 200 and served `assets/index-BngfKNld.js`.
7. Live chunk `EditorPage-DklQ2UIe.js` returned 200 (531,703 bytes).
8. `AiNotesPage-C9ArCe3D.js` contains the new warning text.
9. Journal showed MongoDB connected and no startup error.

A short 502 appeared during the restart because the old process had stopped and the new one was still connecting to MongoDB. It cleared once startup finished; it was not a persistent failure.

---

## 11. Remaining risks

1. Eight kinds stay unprojected; per-element styling for them is not available.
2. `forbiddenStyles` has no UI.
3. L3/L4 AI writers do not exist.
4. Per-page `headerLabel` is not exported to PDF (found during the Phase 4 audit).
5. Page geometry is duplicated across editor, print, export, border and Word; this is the main Phase 4 prerequisite.
6. Admin/billing test suites still fail on the email-verification mismatch.
7. No Git repository; rollback is the verified tar backup.

---

## 12. Conclusion

All Phase 3 items that can be closed in this scope are closed. The one code fix (Typography contrast warning) is deployed and health-checked. The remaining items are either future-phase features or a documented test-environment mismatch. Phase 4 can start after the five prerequisites in `PHASE4-PAGE-LAYOUT-ARCHITECTURE-AUDIT.md`.
