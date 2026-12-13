# Sampa Note — Phase 03 / Prompt 01 Implementation Report

**Scope Executed:** Subphase 3.1 (Technical On-Page SEO Foundation), Subphase 3.2 (Homepage SEO Optimization), Subphase 3.3 (`/jozve-nevisi` SEO Optimization)  
**Date:** 2026-12-11  
**Target Domain:** `https://sampanote.ir/`

---

## A. Executive Summary

All three subphases of Phase 03 / Prompt 01 were implemented and verified in the authoritative codebase (`/opt/persian-notes`):

1. **Subphase 3.1 (Technical On-Page Foundation):**
   - Fixed `labelFor()` in `server/src/seo/render.ts` so `related` links to `/notebook`, `/blog`, and `/help/*` resolve to natural Persian labels instead of raw URL paths.
   - Added `/notebook` (`دفتر دیجیتال`) to `NAV_ITEMS` and `footerHtml()` in `render.ts`.
   - Updated `/login` and `/signup` to `noindex, follow` in both `render.ts` and `client/src/components/seo/RouteMeta.tsx`, and removed `/signup` from `sitemap.xml` (`server/src/seo/feeds.ts`).
   - Synchronized Homepage metadata across `client/index.html`, `server/src/seo/render.ts`, and `client/src/components/seo/RouteMeta.tsx`.
2. **Subphase 3.2 (Homepage SEO):**
   - Differentiated Homepage `/` title and description around brand & broad digital-notebook discovery (`سمپا نوت | دفترچهٔ یادداشت و جزوهٔ دیجیتال فارسی`) so `/` no longer competes with `/jozve-nevisi` for `"جزوه‌نویسی آنلاین"`.
   - Added visible, crawlable contextual pillar links inside the hydrated React `#features` section in `LandingPage.tsx` (`/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/features`, `/blog`) and added `/blog` to the React homepage footer.
3. **Subphase 3.3 (`/jozve-nevisi` SEO):**
   - Optimized `title`, `description`, `h1`, `lead`, `keyFacts` (4 extractable bullets), contextual body links (`/help/editor`, `/notebook`, `/ai`, `/pdf`), and `related` links (`/pdf`, `/ai`, `/notebook`, `/blog/behtarin-barname-jozve-nevisi`, `/help/editor`) in `server/src/seo/content.ts`.

---

## B. Repository and Environment

- **Authoritative Working Directory:** `/opt/persian-notes` (on server `85.9.106.122`).
- **Git Status & Branch:** `/opt/persian-notes` is not initialized as a Git repository (`git rev-parse` returned `fatal: not a git repository`).
- **Local Desktop Copy (`C:\Users\Admin\Desktop\SALAAAR\persian-notes`):** Checked via `Test-Path` — does not exist on the local machine; `/opt/persian-notes` was treated as the sole authoritative source.
- **Build & Deployment Status:** `npm run typecheck`, `npm run build -w server`, and `npm run build` (`vite build`) were executed and passed cleanly, updating `server/dist` and `client/dist`. The running live production daemon was **not** restarted during this task.

---

## C. Changes by Subphase

### 3.1 Technical On-Page Foundation
- **`server/src/seo/render.ts`:**
  - Imported `CONTENT_PAGES` and `BLOG_INDEX` so `labelFor(target)` resolves `NAV_ITEMS` → `CONTENT_PAGES.label` → `BLOG_INDEX.h1` → `ARTICLES.h1` → `HELP_ARTICLES.title`.
  - Added `{ path: '/notebook', label: 'دفتر دیجیتال' }` to `NAV_ITEMS` and added `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook` to `footerHtml()`.
  - Changed `/login` and `/signup` in `metaForPath()` to `NOINDEX` (`noindex, follow, max-image-preview:large`).
- **`server/src/seo/feeds.ts`:**
  - Removed `/signup` from `renderSitemap()` so `sitemap.xml` contains only canonical, indexable URLs.
- **`client/src/components/seo/RouteMeta.tsx` & `client/index.html`:**
  - Set `indexable: false` for `/login` and `/signup` in `RouteMeta.tsx` so client hydration stays consistent with server HTML.
  - Synchronized `BRAND_TITLE` and `BRAND_DESCRIPTION` across `client/index.html`, `RouteMeta.tsx`, and `render.ts`.

### 3.2 Homepage SEO Optimization
- **`client/index.html`, `render.ts`, `RouteMeta.tsx`:** Removed `"جزوه‌نویسی آنلاین"` from the Homepage title to eliminate head-keyword cannibalization with `/jozve-nevisi`.
- **`client/src/pages/landing-stage1/LandingPage.tsx`:**
  - Added a visible `<nav aria-label="بخش‌های تخصصی سمپا نوت">` bar in the `#features` section with crawlable `<a href="...">` links to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/features`, and `/blog`.
  - Added `<a href="/blog">` to the `pn-footer-help` footer column.

### 3.3 `/jozve-nevisi` SEO Optimization
- **`server/src/seo/content.ts`:**
  - Updated `label`, `title`, `description`, `h1`, `lead`, and `updated` (`2026-12-11`).
  - Added 4 factual `keyFacts` bullets (rendering the extractable `answer-card`).
  - Added 4 contextual in-body internal links (`/help/editor`, `/notebook`, `/ai`, `/pdf`) inside the 4-stage workflow section.
  - Expanded `related` array to `['/pdf', '/ai', '/notebook', '/blog/behtarin-barname-jozve-nevisi', '/help/editor']`.

---

## D. File-Level Change Log

| File Path | Purpose | Summary of Changes |
|---|---|---|
| `/opt/persian-notes/server/src/seo/render.ts` | Server-side SEO HTML & metadata | Fixed `labelFor()`, added `/notebook` to nav/footer, set `/login` & `/signup` to `NOINDEX`, updated `/` metadata & SSR H1 |
| `/opt/persian-notes/server/src/seo/feeds.ts` | Sitemap & AI discovery feeds | Removed `/signup` from `renderSitemap()` |
| `/opt/persian-notes/client/index.html` | Base SPA HTML shell | Synced Homepage `<title>`, `<meta description>`, `og:*`, and `twitter:title` |
| `/opt/persian-notes/client/src/components/seo/RouteMeta.tsx` | Client hydration metadata sync | Synced `BRAND_TITLE`/`BRAND_DESCRIPTION` and set `/login` & `/signup` `indexable: false` |
| `/opt/persian-notes/client/src/pages/landing-stage1/LandingPage.tsx` | React Homepage UI | Added visible contextual pillar navigation bar in `#features` and `/blog` link in footer |
| `/opt/persian-notes/server/src/seo/content.ts` | Static Persian SEO pages | Optimized `/jozve-nevisi` title, description, H1, lead, `keyFacts`, contextual links, and `related` |

---

## E. Before / After Comparison

| Surface | Before | After |
|---|---|---|
| **Homepage `/` Title** | `سمپا نوت \| دفترچهٔ جزوهٔ فارسی — جزوه‌نویسی آنلاین با هوش مصنوعی` | `سمپا نوت \| دفترچهٔ یادداشت و جزوهٔ دیجیتال فارسی` |
| **Homepage `/` SSR H1** | `سمپا نوت — دفترچه و جزوه‌نویس فارسی آنلاین با هوش مصنوعی` | `سمپا نوت — دفترچهٔ یادداشت و جزوهٔ دیجیتال فارسی` |
| **Homepage `/` Hydrated Body Links** | Pillar links only in footer / `<noscript>` | Visible `<nav>` in `#features` linking to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/features`, `/blog` + `/blog` in footer |
| **`/jozve-nevisi` Title** | `جزوه‌نویسی فارسی آنلاین \| نوشتن جزوهٔ منظم با سمپا نوت` | `جزوه‌نویسی آنلاین فارسی \| ساخت جزوهٔ منظم A4 در مرورگر — سمپا نوت` |
| **`/jozve-nevisi` `keyFacts` & Body Links** | `0` keyFacts, `0` contextual body links | `4` keyFacts bullets, `4` contextual body links (`/help/editor`, `/notebook`, `/ai`, `/pdf`) |
| **`render.ts` `labelFor('/notebook')` / `'/help/editor'`** | Rendered raw paths `"/notebook"`, `"/help/editor"` | Renders `"دفتر دیجیتال"`, `"ویرایشگر: نوشتن، بلوک‌ها و قالب‌بندی"` |
| **`/login` & `/signup` Robots** | `index, follow` (`INDEXABLE`), `/signup` in `sitemap.xml` | `noindex, follow` (`NOINDEX` + `X-Robots-Tag: noindex, nofollow`), excluded from `sitemap.xml` |

---

## F. Indexability Decisions

| Route(s) | Decision | Evidence & Rationale |
|---|---|---|
| **`/login`** | `noindex, follow` + `X-Robots-Tag: noindex, nofollow` | Pure returning-user authentication SPA shell (`LoginPage.tsx`); no independent search value. |
| **`/signup`** | `noindex, follow` + `X-Robots-Tag: noindex, nofollow`, removed from `sitemap.xml` | Pure registration SPA shell (`LoginPage.tsx`) with no unique public content beyond the auth form; conversion links from product pages remain intact. |
| **`/help` & `/help/*`** | Unchanged in this prompt (`index`) | Per Prompt 01 rules, help articles were neither rewritten nor bulk-noindexed; selective evaluation remains in later backlog. |
| **`/notes`, `/editor/:id`, private routes** | `noindex, follow` + `X-Robots-Tag: noindex, nofollow` | Verified intact via `metaForPath()` fallback and `routes.ts`. |

---

## G. Validation Results

| Check | Command / Method | Result |
|---|---|---|
| **TypeScript Check** | `npm run typecheck` (`server` + `client`) | **Passed** (`0` errors) |
| **Server Build** | `npm run build -w server` (`tsc`) | **Passed** (`0` errors) |
| **Client Build** | `npm run build` (`tsc --noEmit && vite build`) | **Passed** (`4668 modules transformed`, built in `1m 27s`) |
| **Client Unit Checks** | `npm run test:insert -w client` & `npm run test:review -w client` | **Passed** (`all checks passed` on both) |
| **Server Schema Test** | `npm run test:schema -w server` | **Blocked/Cancelled by environment** (`mongodb-memory-server` attempted binary download in `MongoBinaryDownload.ts`; 7 tests cancelled, 0 failed) |
| **Ephemeral Express Route Check** | Node HTTP server mounting `registerSeoRoutes(app, 'client/dist')` across 13 routes | **Passed** (`200` on all routes; `ldOk=true` on all; `rawLabelLeak=false` on all; `noindex` + `X-Robots-Tag` verified on `/login`, `/signup`, `/notes`, `/editor/test-id`; `hasSignup=false` and `hasLogin=false` in `sitemap.xml` & `robots.txt`) |

---

## H. Known Limitations

1. **Live Production Daemon Not Restarted:** `server/dist` and `client/dist` were built and verified on disk, but the live production service process was not restarted (pending explicit deployment authorization).
2. **`mongodb-memory-server` Tests:** Server DB-dependent tests (`test:schema`) could not execute in this environment because `mongodb-memory-server` requires downloading a MongoDB binary.
3. **Visual Browser Inspection:** Layout/responsive styling on `LandingPage.tsx` and `/jozve-nevisi` was verified structurally and via `vite build`, but live browser screenshot capture of the updated React UI was not performed since the live daemon was not restarted.
4. **Pending Later SEO Phases:** `/ai`, `/pdf`, `/notebook`, `/faq`, and the 3 thin blog articles remain unedited per Prompt 01 scope boundaries.

---

## I. Next-Step Handoff (Prompt 02)

Ready for **Phase 03 — Prompt 02**, which covers:
- **Subphase 3.4:** `/ai` content restructure (5 verified capability blocks + contextual links + `keyFacts`)
- **Subphase 3.5:** `/pdf` optimization (A4 PDF + Word `.docx` + no-OCR boundary + contextual links + `keyFacts`)
- **Subphase 3.6:** `/notebook` optimization (multi-subject organization differentiation + contextual links + `keyFacts`)

*(None of Subphases 3.4–3.6 were started in this execution.)*
