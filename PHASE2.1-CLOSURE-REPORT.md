# PHASE 2.1 — CLOSURE REPORT

**Date:** 2026-12-13
**Production tree:** `/opt/persian-notes` (no `.git`; file-based backup used)
**Service:** `persian-notes.service` — Node 20 — port 4000
**Domain:** `https://sampanote.ir`
**Deployed:** 2026-12-13 10:26 UTC (client rebuilt at 10:49 UTC)
**Backup before deploy:** `/opt/persian-notes/backups/pre-phase21-20261213-101541.tar.gz` (339 MB, `tar tzf` readable)

---

## 1. Audit result (production code)

The production tree had **no** Phase 2.1 modules. The Phase 3 modules existed; these files did not: `componentSelectors.ts`, `presetMerge.ts`, `designContrast.ts`, `designExecutor.ts`, `designGuard.ts`, server `designConstraints.ts`. Phase 2.1 was therefore built now, reusing the existing catalog, resolver, constraints, override store and sanitizer.

---

## 2. Task-by-task status

| ID | Task | Status | Evidence |
| --- | --- | --- | --- |
| P2.1-01 | Component selector coverage | **COMPLETE — unit tested, browser tested, deployed** | 33 kinds each have one explicit state; 20 projected, 7 unprojected, 6 not-renderable; selectors drive real markup (`.edu-*`, `h1`–`h4`, `p`, `table`, `img`, `hr`, `blockquote`) |
| P2.1-02 | Preset merge | **COMPLETE — unit tested, deployed** | manual and locked values kept; equal values skipped; element overrides untouched; wired into the AI design studio and the voice studio |
| P2.1-03 | Design executor | **COMPLETE — 19 unit tests, deployed** | scope, revision, idempotency, dry-run, constraints, forbidden styles, manual protection, authorization |
| P2.1-04 | Durable idempotency | **COMPLETE — restart-shape integration test, deployed** | `appliedOperations` lives in the note's `designMeta`; reconnect test passed against the real local MongoDB (separate QA database, dropped) |
| P2.1-05 | Design guard | **COMPLETE — unit + API tested, deployed** | guard wired into `PATCH /notes/:id`; API test: locked change 403 `DESIGN_LOCKED`, unlocked change 200, design removal 403 |
| P2.1-06 | Design contrast | **COMPLETE — unit + browser tested, deployed** | WCAG 2.1, 4.5:1 / 3:1; low-contrast colour shows a warning in the element card and clears after reset (6/6 browser checks) |
| P2.1-07 | Lock panel UI | **COMPLETE — browser tested, deployed** | document and component locks, policy selector, disabled controls, persisted lock after reload, unlock re-enables (12/12 browser checks) |
| P2.1-08 | `overridePolicy` | **COMPLETE — unit tested, deployed** | `locked` / `manual-only` / `open` in type, sanitizer, client/server helpers, merge and executor; a hard lock always wins |

---

Print fix: `client/src/pages/EditorPage.tsx` now passes `noteDesign` to `PrintPreviewModal`, so element overrides and note typography reach the PDF (8/8 browser print checks after rebuild).

## 3. `overridePolicy` semantics

- `locked` — only the user may write a non-locked value; AI, theme and preset are refused.
- `manual-only` (default) — a manual value is protected from AI unless an exact user authorization is present; a theme/preset may not replace it.
- `open` — a theme/preset may replace a manual value; AI still needs an authorization.
- A hard lock always wins in all three modes. Client and server implement the same rule.

---

## 4. Selector coverage

- **Projected (20):** heading, h1, h2, h3, h4, paragraph, quote, table, image, divider, callout, definition, important, warning, example, summary, exercise, formula, highlight, tree.
- **Unprojected (7, renderable but no stable hook):** page, cover, chapter, pageHeader, pageFooter, pageNumber, emphasis.
- **Not renderable (6):** display, caption, label, takeaway, icon, shape.
- `divider` is projected to `hr` although the catalog still marks it `Missing`; recorded here, not hidden.
- All declarations come from the catalog through `styleDeclarations()`; unknown kinds, unsupported properties and invalid values are dropped.

---

## 5. Security and integrity tests

The 19 executor/guard tests cover: scope violation, stale revision, idempotent replay, idempotency conflict, lock as `blockedChanges`, manual override protection, model-supplied authorization rejection, forbidden style rejection, invalid id/kind/property/value, dry-run, unlock-and-change rejection, legacy note pass-through.

API test (separate DB): register, create note, locked change rejected 403, unlocked change accepted 200, removing a locked design rejected 403 — **5/5 pass**.

---

## 6. Tests run on the production server

| Check | Command | Result |
| --- | --- | --- |
| Server typecheck | `npm run build -w server` | pass |
| Client typecheck + build | `npm run build` | pass (`✓ built in 1m 6s`) |
| Client design tests | `cd client && npm run test:design` | 37/37, 43/43, 46/46 pass |
| Server design tests | `cd server && npm run test:design` | 30/30 pass |
| Durable idempotency | `cd server && npm run test:design:durable` | 1/1 pass |
| Guard API | `node scripts/qa-guard-api.mjs` | 5/5 pass |
| Browser UI (deployed build, QA DB) | Chrome DevTools Protocol | 48/48 pass |
| Public health | `curl https://sampanote.ir/api/health` | `{"ok":true}` |
| SPA | `curl -I https://sampanote.ir/notes` | `200` |
| Service | `systemctl is-active persian-notes.service` | `active` |
| Journal | `journalctl -u persian-notes.service` | clean |

### Blocked by environment

`npm run smoke` and `npm run test:ainotes -w server` need `MongoMemoryServer`, which cannot download its binary (`Status: 403`). They were not reported as passed. The durable test avoids the download by using the installed MongoDB in a separate QA database.

---

## 7. Remaining work

1. **Unprojected kinds (7).** They store styles but have no stable markup hook yet.
2. **Note-level contrast UI.** The engine exists and the element card uses it; the AI studio typography tab does not show the note-level report.
3. **Preset merge browser test.** It is unit tested; the design-studio preset flow was not exercised in the browser.
4. **Executor exposure.** Internal only; no route and no Luna tool (Phase 6 out of scope).
5. **Git.** No repository; rollback uses the verified tar backup.
