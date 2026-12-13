# Sampa Note — Phase 03 / Prompt 02 Implementation Report

**Scope Executed:** Part A (Prompt 01 Remediation: Robots Header Consistency, MongoDB Test Execution, Deployment Readiness) + Subphase 3.4 (`/ai`) + Subphase 3.5 (`/pdf`) + Subphase 3.6 (`/notebook`)  
**Authoritative Codebase:** `/opt/persian-notes` (`85.9.106.122`)  
**Date:** 2026-12-11

---

## 1. Executive Summary

All four workstreams of Phase 03 / Prompt 02 were completed and verified in `/opt/persian-notes`:
1. **Prompt 01 Remediation:** Aligned HTTP `X-Robots-Tag` with HTML `<meta name="robots">` across `/login`, `/signup` (`noindex, follow`), and private routes (`noindex, nofollow`); resolved `npm run test:schema -w server` by using the installed system binary (`MONGOMS_SYSTEM_BINARY=/usr/bin/mongod`, `7/7` tests passing); and audited `persian-notes.service` (`systemd`) without restarting production.
2. **Subphase 3.4 (`/ai`):** Rewrote `/ai` around verified AI capabilities (drafting/summarization, Voice-to-Note via `VoiceToNoteStudio.tsx`, selection/block revision proposals, structured hierarchical `treeDiagram`, flashcards, personal encrypted API keys, and internal structural engine) with honest limitations and 6 contextual/related links.
3. **Subphase 3.5 (`/pdf`):** Optimized `/pdf` around Persian RTL A4 layout, browser `Save as PDF`, editable `.docx` export (`wordExport.ts` + `mathmlToOmml.ts`), `.pnote` backup, and text-based PDF import (`importPdf.ts`) with an explicit no-OCR boundary for scanned PDFs.
4. **Subphase 3.6 (`/notebook`):** Differentiated `/notebook` (`دفتر دیجیتال دانشجویی`) from `/jozve-nevisi` (single-note authoring) by focusing on subjects, nested chapters, tags, favorites, global typed-text search, version history, and group collaboration.

---

## 2. Previous Prompt 01 Remediation

### A1. Robots Meta & HTTP `X-Robots-Tag` Consistency
- **Root Cause Found:** `server/src/seo/routes.ts` (line 102) hardcoded `res.setHeader('X-Robots-Tag', 'noindex, nofollow')` for all `noindex` routes, while `render.ts` emitted `noindex, follow, max-image-preview:large` on `/login` and `/signup`, and `RouteMeta.tsx` (line 137) overwrote non-indexable routes to `noindex, nofollow` on client hydration.
- **Fix Applied:**
  - `server/src/seo/render.ts`: Split `NOINDEX` into `NOINDEX_FOLLOW` (`noindex, follow, max-image-preview:large`) for `/login` and `/signup`, and `NOINDEX_PRIVATE` (`noindex, nofollow`) for private/unknown routes.
  - `server/src/seo/routes.ts`: Updated `X-Robots-Tag` to emit `noindex, follow` when `meta.robots` allows following, and `noindex, nofollow` for private routes.
  - `client/src/components/seo/RouteMeta.tsx`: Added `follow?: boolean` on `PageMeta` so `/login` and `/signup` preserve `noindex, follow, max-image-preview:large` after React hydration while private routes stay `noindex, nofollow`.

### A2. MongoDB-Dependent Test Execution
- **Root Cause Found:** `/usr/bin/mongod` (`db version v7.0.15`, `mongod.service` active) is already installed on the server, but `mongodb-memory-server` attempted an online binary download into `/root/.cache/mongodb-binaries` because `MONGOMS_SYSTEM_BINARY` was unset.
- **Resolution:** Executed `MONGOMS_SYSTEM_BINARY=/usr/bin/mongod npm run test:schema -w server` with zero test deletions or weakened assertions — **7 / 7 tests passed** in `30.4s`.

### A3. Production Deployment Architecture & Readiness
- **Running Production Service:** `persian-notes.service` (`systemd`, PID `550519`, `/usr/bin/node server/dist/index.js`, started `14:34 UTC`), behind `nginx.service` (`/etc/nginx/sites-available/sampanote.ir`).
- **Deployment Rule Respected:** Per explicit instruction, the live `persian-notes.service` daemon was **not** restarted without explicit deployment authorization. New `server/dist` and `client/dist` artifacts are built and verified on disk.

---

## 3. Subphase 3.4 — `/ai`

- **Verified Capabilities:** AI note generation (`SmartNoteModal.tsx` — full, exam, summary, flashcards), `VoiceToNoteStudio.tsx` (audio upload + microphone recording, waveform trim/cut, transcription + manual edit before structuring), `proposals.ts` (selection/block diff proposals with version backup), `treeDiagram.ts` (hierarchical topic tree from source text), encrypted user API keys, and fallback internal structural engine.
- **Metadata:**
  - *Title:* `ساخت جزوه با هوش مصنوعی فارسی | دستیار هوشمند مطالعه — سمپا نوت`
  - *H1:* `ساخت جزوه با هوش مصنوعی در سمپا نوت`
- **Structure & Links:** Added 4 `keyFacts`, 5 focused H2 sections, 4 visible FAQs, and contextual links to `/jozve-nevisi`, `/pdf`, `/notebook`, `/blog/kholase-nevisi-ba-hoosh-masnooi`, `/blog/tabdil-seda-be-jozve`, `/help/ai`.
- **File Changed:** `server/src/seo/content.ts`.

---

## 4. Subphase 3.5 — `/pdf`

- **Verified Capabilities:** RTL A4 pagination, browser print-to-PDF (`print.ts`), `.docx` export (`wordExport.ts` + `mathmlToOmml.ts`), `.pnote` backup, and text-only PDF extraction (`importPdf.ts`).
- **Strict OCR Boundary:** Explicitly states that scanned/image-only PDFs without an extractable text layer are not converted via OCR.
- **Metadata:**
  - *Title:* `ساخت جزوه PDF فارسی | صفحه‌بندی A4، چاپ و خروجی Word — سمپا نوت`
  - *H1:* `ساخت جزوه PDF فارسی و خروجی چاپی A4`
- **Structure & Links:** Added 4 `keyFacts`, 5 H2 sections, 5 visible FAQs (including explicit OCR boundary FAQ), and contextual links to `/jozve-nevisi`, `/ai`, `/notebook`, `/blog/neveshtan-rooy-pdf-farsi`, `/help/export`.
- **File Changed:** `server/src/seo/content.ts`.

---

## 5. Subphase 3.6 — `/notebook`

- **Verified Capabilities:** Subjects (`subjects.ts`), nested chapters, tags (`tags.ts`), favorites, global search on typed text & metadata (`search.ts`), autosave/version history (`versions.ts`), and groups/proposals (`groups.ts`, `proposals.ts`). Discloses that handwritten ink strokes are not OCR-indexed in global search.
- **Differentiation from `/jozve-nevisi`:** Explicitly opens with the boundary between authoring/formatting a single A4 note (`/jozve-nevisi`) and organizing an entire semester of subjects/chapters/notes (`/notebook`).
- **Metadata:**
  - *Title:* `دفتر دیجیتال دانشجویی | سازماندهی درس‌ها، فصل‌ها و جزوه‌ها — سمپا نوت`
  - *H1:* `دفتر دیجیتال دانشجویی و سازماندهی جزوه‌های درسی`
- **Contextual Links:** `/jozve-nevisi`, `/ai`, `/pdf`, `/help/subjects`, `/help/collaboration`, `/help/privacy`.
- **File Changed:** `server/src/seo/content.ts`.

---

## 6. File-Level Change Log

| File Path | Purpose | Summary of Changes |
|---|---|---|
| `/opt/persian-notes/server/src/seo/render.ts` | Server SEO HTML & meta | Split `NOINDEX_FOLLOW` (`/login`, `/signup`) and `NOINDEX_PRIVATE` (private routes) |
| `/opt/persian-notes/server/src/seo/routes.ts` | Express SEO middleware | Aligned `X-Robots-Tag` (`noindex, follow` vs `noindex, nofollow`) with `meta.robots` |
| `/opt/persian-notes/client/src/components/seo/RouteMeta.tsx` | Client hydration meta | Added `follow?: boolean` so `/login` and `/signup` keep `noindex, follow` |
| `/opt/persian-notes/server/src/seo/content.ts` | Static SEO landing pages | Optimized `/ai`, `/pdf`, and `/notebook` (`title`, `description`, `h1`, `keyFacts`, sections, `faqs`, `related`) |

---

## 7. Before / After Comparison

| URL | Before Title | After Title | Robots Before → After |
|---|---|---|---|
| `/login` | ورود به سمپا نوت... | ورود به سمپا نوت \| دفترچهٔ یادداشت و جزوهٔ دیجیتال فارسی | HTML `noindex, follow` + Header `noindex, nofollow` → Both `noindex, follow` |
| `/signup` | ثبت‌نام در سمپا نوت... | ثبت‌نام در سمپا نوت \| ساخت حساب رایگان | HTML `noindex, follow` + Header `noindex, nofollow` → Both `noindex, follow` |
| `/notes`, `/editor/*`, etc. | سمپا نوت | سمپا نوت | HTML `noindex, follow` + Header `noindex, nofollow` → Both `noindex, nofollow` |
| `/ai` | هوش مصنوعی در جزوه‌نویسی \| دستیار سمپا نوت | ساخت جزوه با هوش مصنوعی فارسی \| دستیار هوشمند مطالعه — سمپا نوت | `index, follow` (0 `keyFacts`, 0 body links → 4 `keyFacts`, 6 links) |
| `/pdf` | ساخت PDF فارسی حرفه‌ای \| خروجی A4 از جزوه با سمپا نوت | ساخت جزوه PDF فارسی \| صفحه‌بندی A4، چاپ و خروجی Word — سمپا نوت | `index, follow` (0 `keyFacts`, 0 body links → 4 `keyFacts`, 5 links) |
| `/notebook` | دفتر دیجیتال و یادداشت‌برداری ساختاریافته \| سمپا نوت | دفتر دیجیتال دانشجویی \| سازماندهی درس‌ها، فصل‌ها و جزوه‌ها — سمپا نوت | `index, follow` (0 `keyFacts`, 0 body links → 4 `keyFacts`, 5 links) |

---

## 8. Test Results

| Check | Exact Command | Result |
|---|---|---|
| **TypeScript Check** | `npm run typecheck` (`server` + `client`) | **PASSED** (`0` errors) |
| **Server Build** | `npm run build -w server` | **PASSED** (`0` errors) |
| **Client Build** | `npm run build` (`tsc --noEmit && vite build`) | **PASSED** (`4670` modules, built in `57.47s`) |
| **Client Unit Checks** | `npm run test:insert -w client` & `npm run test:review -w client` | **PASSED** (`smartNoteInsert` & `proposalBlocks` passed) |
| **Server Schema Tests** | `MONGOMS_SYSTEM_BINARY=/usr/bin/mongod npm run test:schema -w server` | **PASSED** (`7` executed, `7` passed, `0` failed, `0` skipped, `0` cancelled) |
| **18-Route Ephemeral Express Check** | Node HTTP server mounting `registerSeoRoutes(app, 'client/dist')` | **PASSED** (`status=200` on all 18 URLs; `ldOk=true`; `rawLabel=false`; consistent `noindex, follow` on `/login`, `/signup`; `noindex, nofollow` on `/notes`, `/editor/test-id`, `/settings`, `/admin`, `/store`, `/groups`; `hasSignup=false` & `hasLogin=false` in `sitemap.xml`) |

---

## 9. Visual QA

- **Method & Environment Check:** Checked server for headless browsers (`which chromium chromium-browser google-chrome` → none; `playwright` → `no-playwright`).
- **Status:** Automated headless browser rendering / screenshot QA across desktop, tablet, and mobile viewports could **not** be executed on the server, and `persian-notes.service` was not restarted. Visual QA of the live hydrated UI for `/`, `/jozve-nevisi`, `/ai`, `/pdf`, and `/notebook` remains pending live deployment authorization.

---

## 10. Production Status & Deployment Runbook

- **Source changes completed:** Yes (`/opt/persian-notes`)
- **Builds completed:** Yes (`server/dist` and `client/dist` updated)
- **Production deployment authorized:** No (live `persian-notes.service` left untouched)
- **Production deployed & live-verified:** No (pending service restart)
- **Rollback / Deployment Procedure (when authorized):**
  1. Snapshot current `server/dist` & `client/dist` (e.g., `tar -czf /root/persian-notes-dist-backup-$(date +%F-%H%M).tgz -C /opt/persian-notes server/dist client/dist`).
  2. Restart service: `systemctl restart persian-notes.service`.
  3. Verify health & headers: `systemctl status persian-notes.service --no-pager` and `curl -sI https://sampanote.ir/login | grep -i x-robots-tag`.
  4. Rollback if needed: extract backup tarball into `/opt/persian-notes` and run `systemctl restart persian-notes.service`.

---

## 11. Remaining Risks

1. **Live Daemon Lag:** Until `systemctl restart persian-notes.service` is authorized, `https://sampanote.ir` continues serving the prior in-memory process.
2. **Real-Browser Visual & PDF Print QA:** Needs desktop/mobile browser inspection and sample PDF print-to-PDF visual check once live/staging preview is opened in a browser.

---

## 12. Next-Step Handoff

Next is **Phase 03 — Prompt 03**, covering:
- **Subphase 3.7:** `/features`, `/faq`, and `/about`
- **Subphase 3.8:** Existing blog articles (including expanding the 3 thin articles and adding internal links)
- **Subphase 3.9:** Final SEO crawl, regression, and comprehensive Phase 03 verification

*(None of Subphases 3.7–3.9 were started in this execution.)*
