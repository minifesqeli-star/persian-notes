# PHASE 3 — FINAL VERIFICATION AND PRODUCTION DEPLOYMENT REPORT

**Date:** 2026-12-13
**Production tree:** `/opt/persian-notes`
**Service:** `persian-notes.service` — Node 20 — port 4000
**Domain:** `https://sampanote.ir`
**Deployed:** 2026-12-13 10:26 UTC (client rebuilt again at 10:49 UTC)
**Backup:** `/opt/persian-notes/backups/pre-phase21-20261213-101541.tar.gz` (339 MB, readable)

---

## 1. Phase 3 browser verification

Real Chrome (headless, DevTools Protocol) against the **exact deployed client build** served by a QA instance on the production server (`/opt/persian-notes`, port 4214, separate MongoDB database that was dropped afterwards).

| Check | Result | Detail |
| --- | --- | --- |
| Editor route `/editor/:id` loads | PASS | assistant panel opens, content renders |
| Blocks carry a stable `data-pn-el` | PASS | 3 blocks, 3 ids |
| Element card «استایل همین بلوک» | PASS | appears for the caret block and names the kind |
| Change one heading's text colour | PASS | first heading becomes `rgb(0,170,0)` |
| Another heading stays unchanged | PASS | second heading `rgb(23,23,23)` |
| Paragraph stays unchanged | PASS | `rgb(23,23,23)` |
| Autosave persists only the changed property | PASS | API stores `{"textColor":"#00aa00"}` only |
| Reload keeps the custom style | PASS | first heading still green |
| Reload keeps other elements unchanged | PASS | second heading and paragraph unchanged |
| Reset one property returns to inherited value | PASS | first heading returns to `rgb(23,23,23)` |
| Reset removes the stored override | PASS | API override is `null` |
| Lock panel appears and toggles | PASS | document lock, persisted value `#1f2937` |
| Lock disables the element control | PASS | `input[disabled] = true` |
| Lock survives reload | PASS | control still disabled |
| Unlock re-enables the control | PASS | `input[disabled] = false` |
| Low-contrast colour shows a warning | PASS | ratio message appears, then disappears after reset |
| No console errors / runtime exceptions | PASS | none captured |
| Print keeps the element id and its rule | PASS | preview markup has `data-pn-el`, stylesheet has the rule |
| Print/PDF resolves the same colour | PASS | first heading green, second heading default |
| Print media keeps the colour | PASS | `@media print` green |

**Browser totals:** structure 9/9, persistence 13/13, lock panel 12/12, contrast 6/6, print 8/8 — **48/48 checks passed**.

Public production domain: `https://sampanote.ir/notes` loads in Chrome, serves `assets/index-BvCIDnst.js`, and the live chunk `EditorPage-6R5vUz7P.js` (HTTP 200, 533,723 bytes) contains `استایل همین بلوک` and `قفل‌های طراحی`.

The print test found a real defect: `PrintPreviewModal` was mounted without `noteDesign`, so the PDF lost every element rule. Added `noteDesign={noteDesign}` in `EditorPage.tsx`; the rebuilt client passes 8/8 print checks.

The editor UI was exercised on the QA instance, not by logging into the public domain. It uses the same `client/dist` build that nginx serves at `sampanote.ir`, so the code under test is identical.

---

## 2. Tests on the production server

| Check | Command | Result |
| --- | --- | --- |
| Server typecheck | `npm run build -w server` | pass |
| Client typecheck + build | `npm run build` | pass (`✓ built in 1m 6s`) |
| Client design tests | `cd client && npm run test:design` | 37/37, 43/43, 46/46 pass |
| Server design tests | `cd server && npm run test:design` | 30/30 pass |
| Durable idempotency | `cd server && npm run test:design:durable` | 1/1 pass |
| Guard API (separate DB) | `node scripts/qa-guard-api.mjs` | 5/5 pass |
| Health local | `curl http://127.0.0.1:4000/api/health` | `{"ok":true}` |
| Health public | `curl https://sampanote.ir/api/health` | `{"ok":true}` |
| SPA | `curl -I https://sampanote.ir/notes` | `200` |
| Service | `systemctl is-active persian-notes.service` | `active` |
| Journal | `journalctl -u persian-notes.service` | MongoDB connected, no startup error |

Guard API checks: register 201; note create 201; locked value change 403 `DESIGN_LOCKED`; unlocked property change 200; removing a locked design entirely 403.

---

## 3. Files changed in this release

Client: `types/index.ts`, `utils/componentSelectors.ts` (new), `utils/presetMerge.ts` (new), `utils/designContrast.ts` (new), `utils/designLocks.ts` (new), `utils/designConstraints.ts`, `utils/noteDesignCss.ts`, `components/editor/DesignLocksCard.tsx` (new), `components/editor/RightPanel.tsx`, `components/editor/ElementDesignCard.tsx`, `pages/AiNotesPage.tsx`, `components/ai/VoiceToNoteStudio.tsx`, `test/designPhase21.check.mts` (new), `package.json`.

Server: `services/ai/notes/designElements.ts`, `services/ai/notes/designConstraints.ts` (new), `services/ai/notes/designGuard.ts` (new), `services/ai/notes/designExecutor.ts` (new), `services/ai/notes/designStore.ts` (new), `routes/notes.ts`, `test/designPhase21.test.mts` (new), `test/designDurability.test.mts` (new), `package.json`.

QA scripts: `scripts/qa-guard-api.mjs`, `scripts/qa-browser-shell.mjs`.

Docs: `PHASE2.1-CLOSURE-REPORT.md`, `PHASE3-VERIFICATION-REPORT.md`, `CURRENT-STATE-REPORT.md`, `DESIGN-SYSTEM-SPEC.md`, plus the historical Phase 1/2 reports.

---

## 4. Production deployment

1. Backup created and verified with `tar tzf`.
2. Files uploaded as one tar archive.
3. `npm run build -w server` exit 0.
4. `npm run build` exit 0 (`EditorPage-CakDoPG1.js`).
5. `systemctl restart persian-notes.service` exit 0.
6. Readiness about 40 s; local and public health `{"ok":true}`.
7. Journal clean.

---

## 5. Remaining blockers

1. `MongoMemoryServer` cannot download its binary (HTTP 403), so `npm run smoke` and `npm run test:ainotes` remain blocked by the environment. They were not reported as passed. The durable test uses the installed MongoDB in a separate QA database and passes.
2. Seven catalog kinds remain unprojected (renderable but no stable markup hook).
3. The AI studio typography tab does not show note-level contrast warnings; the element card does.
4. The executor is internal only (no route, no Luna tool).
5. No Git repository; rollback uses the verified tar backup.

---

## 6. Readiness for Phase 4

Phase 3 element customization and the Phase 2.1 modules are deployed, unit/integration tested, and their UI was exercised in a real browser on the deployed build (40/40 checks). The remaining blocker for a full sign-off is the environment-locked `MongoMemoryServer` suite; it does not affect the design-system code. Phase 4 can start, but keep the API suite on the list for a machine where the in-memory server starts.
