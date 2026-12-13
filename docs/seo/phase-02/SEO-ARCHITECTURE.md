# Phase 02 — Prompt 01: Sampa Note SEO Architecture & URL Structure Design (`https://sampanote.ir/`)

**Date:** 2026-12-11
**Mode:** Architecture & Planning Only. **Zero** modifications were made to source code, routes, metadata, canonicals, `robots.txt`, `sitemap.xml`, content, or database.

---

## Decision Summary Table

| URL | Status | Page Role | Primary Intent | Indexation | Recommended Action |
|---|---|---|---|---|---|
| `/` | Existing (verified) | Brand & Studio Hub | Brand & broad product discovery | `Index` | Retain; keep broad multi-pillar scope |
| `/features` | Existing (verified) | Feature Directory | Product evaluation (`امکانات سمپا نوت`) | `Index` | Retain as directory hub; link to pillars |
| `/jozve-nevisi` | Existing (verified) | Core Product Pillar | Transactional (`جزوه نویسی آنلاین`) | `Index` | Retain & optimize as category owner |
| `/ai` | Existing (verified) | Core Product Pillar | Transactional (`ساخت جزوه با هوش مصنوعی`) | `Index` | Retain & surface Voice + Tree Diagram tools |
| `/pdf` | Existing (verified) | Core Product Pillar | Transactional (`ساخت جزوه PDF`) | `Index` | Retain for A4 creation/pagination/export |
| `/notebook` | Existing (verified) | Core Product Pillar | Commercial (`دفتر دیجیتال دانشجویی`) | `Index` | Narrow strictly to multi-subject organization |
| `/blog` | Existing (verified) | Editorial Hub | Informational discovery | `Index` | Retain |
| `/blog/behtarin-barname-jozve-nevisi` | Existing (verified) | Comparison Article | Commercial (`بهترین برنامه جزوه نویسی فارسی`) | `Index` | Update with `larastudy` / `nakhoondam` comparison |
| `/blog/neveshtan-rooy-pdf-farsi` | Existing (verified) | Workflow Tutorial | Informational (`نوشتن روی PDF فارسی`) | `Index` | Retain (no-OCR boundary) |
| `/blog/jaygozin-goodnotes-windows` | Existing (verified) | Comparison Article | Commercial (`جایگزین Goodnotes برای ویندوز`) | `Index` | Retain |
| `/blog/kholase-nevisi-ba-hoosh-masnooi` | Existing (verified) | Workflow Tutorial | Informational (`خلاصه نویسی با هوش مصنوعی`) | `Index` | Retain |
| `/blog/tabdil-seda-be-jozve` | Existing (verified) | Workflow Tutorial | Transactional/Info (`تبدیل ویس به جزوه`) | `Index` | Optimize CTA funnel to `/ai` & `/signup` |
| `/blog/jozve-nevisi-tablet-qalam` | Existing (verified) | Workflow Tutorial | Commercial/Info (`جزوه نویسی با قلم`) | `Index` | Retain |
| `/blog/jozve-nevisi-goroohi-online` | **Proposed new URL** | Niche Workflow Guide | Transactional/Info (`جزوه نویسی گروهی آنلاین`) | `Index` | Create (Essential) |
| `/blog/jozve-nevisi-pezeshki-va-mohandesi` | **Proposed new URL** | Niche Use-Case Guide | Informational/Commercial (`جزوه نویسی پزشکی`) | `Index` | Create (Valuable, non-urgent) |
| `/help` & `/help/:articleId` (15) | Existing (verified) | User Documentation | Product support | `Index` (Support) | Retain; keep out of main nav; link to pillars |
| `/faq` | Existing (verified) | Pre-Signup FAQ | Support / Pricing FAQ | `Index` | Retain |
| `/about` | Existing (verified) | Trust & Publisher | Brand trust (`aghasalar.ir`) | `Index` | Retain |
| `/signup` | Existing (verified) | Conversion | Registration | `Index` | Retain |
| `/login` | Existing (verified) | Utility Auth | Sign-in | **`Noindex` (Proposed)** | Switch to `noindex, follow`; exclude from sitemap |
| `/notes`, `/editor/:id`, `/ai-notes`, `/groups`, `/store`, `/settings`, `/admin`, etc. | Existing (verified) | Private App Routes | Authenticated workspace | `Noindex` + `Disallow` | Keep blocked (`robots.txt` + `X-Robots-Tag`) |

---

## 1. Executive Summary

Sampa Note already possesses a strong technical SEO foundation (`server/src/seo/routes.ts`, static Persian HTML pages, SSR `#root` fallback for `/` and `/help/*`, `sitemap.xml`, `rss.xml`, `llms.txt`, `llms-full.txt`, and `301` trailing-slash normalization).

The target architecture preserves **100% of existing valuable URLs** while establishing strict **single-intent ownership**:
- **Product Pillars (`/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/features`)** own transactional, tool, and product-evaluation intents.
- **Editorial Blog (`/blog/{slug}`)** owns informational, step-by-step workflow, and software-comparison intents, funneling readers into product pillars and `/signup`.
- **Help Center (`/help/{id}`)** serves product documentation without competing for commercial acquisition keywords.
- **Private App & Utility Routes (`/notes`, `/editor/*`, `/login`, `/admin`, etc.)** remain strictly excluded from search indexation.

---

## 2. Phase 01 Decision Audit

All decisions from `KEYWORD-RESEARCH.md`, `COMPETITOR-SERP-ANALYSIS.md`, and `KEYWORD-OPPORTUNITY-MAP.md` were audited against actual code (`client/src/App.tsx`, `server/src/seo/`):
- **Validated & Preserved:**
  - Single-intent separation between `/` (broad studio), `/jozve-nevisi` (online Persian A4 authoring), `/ai` (AI capabilities + approval workflow), `/pdf` (A4 PDF pagination & export), `/notebook` (semester organization), and `/features` (directory).
  - Retaining `/blog/tabdil-seda-be-jozve` as the workflow funnel for `تبدیل ویس به جزوه` into `/ai` and `/signup`.
  - Avoiding unsupported feature targets (`تبدیل عکس به جزوه`, `ویرایش PDF فارسی` with OCR, native `.exe`/`.apk` installers).
- **Discrepancy / Refinement Noted:**
  - `/login` is currently served with `robots: index, follow` (`render.ts:L72-79`), even though it is omitted from `sitemap.xml`. Recommendation: switch `/login` to `noindex, follow` (without blocking in `robots.txt`) in Phase 02 implementation.
  - `/recent` and `/favorites` and `/store/*` sub-routes exist in `client/src/App.tsx:L134-150` and are covered by `PRIVATE_PATHS` (`site.ts:L27-42`) + wildcard `noindex, follow` fallback (`render.ts:L146`).

---

## 3. Actual Route Inventory (Verified from `client/src/App.tsx` & `server/src/seo/`)

| Route Pattern | Source | Type | Public/Private | Current Canonical | Current Robots | Should Index? | In Sitemap? | Nav? | Action |
|---|---|---|---|---|---|---|---|---|---|
| `/` | `App.tsx:L130`, `render.ts:L50` | Studio Hub | Public (hybrid) | Self (`/`) | `index, follow` | Yes | Yes | Primary | Retain |
| `/features`, `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/faq`, `/about` | `content.ts`, `routes.ts:L74` | Static SEO Pages | Public | Self | `index, follow` | Yes | Yes | Primary/Footer | Retain & refine boundaries |
| `/blog` & 6 `/blog/{slug}` posts | `articles.ts`, `routes.ts:L74` | Static Editorial | Public | Self | `index, follow` | Yes | Yes | Primary/Footer | Retain + add 2 approved posts |
| `/help` & 15 `/help/{id}` | `App.tsx:L128-129`, `site.ts:L45` | Help Docs (SSR fallback) | Public | Self | `index, follow` | Yes (Support) | Yes | Footer | Retain as support docs |
| `/signup` | `App.tsx:L126` | Conversion SPA | Public | Self | `index, follow` | Yes | Yes | CTA | Retain |
| `/login` | `App.tsx:L125` | Auth SPA | Public | Self | `index, follow` | **No** | No | Header CTA | Change to `noindex, follow` |
| `/notes`, `/favorites`, `/trash`, `/recent`, `/subjects`, `/templates`, `/ai-notes`, `/settings`, `/subscription`, `/store/*`, `/search`, `/admin`, `/editor/:id`, `/groups/*` | `App.tsx:L131-159` | Private App SPA | Private (`RequireAuth`/`RequireAdmin`) | Self | `noindex, follow` + `X-Robots-Tag: noindex, nofollow` | **No** | No | No (In-app only) | Keep disallowed + `noindex` |
| `/robots.txt`, `/sitemap.xml`, `/rss.xml`, `/llms.txt`, `/llms-full.txt` | `routes.ts:L45-63` | Crawler Feeds | Public | N/A | N/A | N/A | N/A | Footer/Head | Retain |
| `/*/` (trailing slash) | `routes.ts:L66-72` | Redirect | Public | — | — | No | No | No | `301` -> non-trailing slash |
| Unknown `/*` | `App.tsx:L160`, `render.ts:L146` | Fallback | Public -> `/` | Self | `noindex, follow` + `X-Robots-Tag` | **No** | No | No | Retain |

---

## 4. Target Website Hierarchy

1. **Root Hub (`/`)**: Broad brand & studio overview, linking directly to all 4 product pillars and `/signup`.
2. **Core Product Pillars** (shallow depth `/slug`):
   - `/features` — Complete capability directory
   - `/jozve-nevisi` — Online Persian A4 note authoring
   - `/ai` — AI drafting, approval safety, Voice-to-Note & Tree Diagram
   - `/pdf` — A4 pagination, cover/TOC & PDF/Word export
   - `/notebook` — Multi-subject semester organization & search
3. **Editorial Blog (`/blog` + `/blog/{slug}`)**: Tutorials, workflows, and factual comparisons.
4. **Support & Trust (`/help`, `/help/{id}`, `/faq`, `/about`)**: Documentation, pre-signup answers, publisher trust.
5. **Conversion (`/signup`)** & **Utility/Private (`/login`, `/notes`, `/editor/:id`, ...)**: Non-editorial utility & authenticated workspace.

---

## 5. Mermaid Visual Sitemap

```mermaid
flowchart TD
    Home["/ (Existing - Index)"] --> Features["/features (Existing - Directory)"]
    Home --> Jozve["/jozve-nevisi (Existing - Pillar)"]
    Home --> AI["/ai (Existing - Pillar)"]
    Home --> PDF["/pdf (Existing - Pillar)"]
    Home --> Notebook["/notebook (Existing - Narrow Role)"]
    Home --> Blog["/blog (Existing - Hub)"]
    Home --> Help["/help (Existing - Support Hub)"]
    Home --> Trust["/faq & /about (Existing - Trust)"]
    Home --> Signup["/signup (Existing - Conversion)"]
    Home -.-> Login["/login (Non-Indexable Utility)"]
    Home -.-> App["/notes, /editor/:id, /groups, /ai-notes (Private App - Disallow/Noindex)"]

    Blog --> B1["/blog/behtarin-barname-jozve-nevisi (Existing)"]
    Blog --> B2["/blog/neveshtan-rooy-pdf-farsi (Existing)"]
    Blog --> B3["/blog/jaygozin-goodnotes-windows (Existing)"]
    Blog --> B4["/blog/kholase-nevisi-ba-hoosh-masnooi (Existing)"]
    Blog --> B5["/blog/tabdil-seda-be-jozve (Existing)"]
    Blog --> B6["/blog/jozve-nevisi-tablet-qalam (Existing)"]
    Blog --> B7["/blog/jozve-nevisi-goroohi-online (Proposed New - Essential)"]
    Blog --> B8["/blog/jozve-nevisi-pezeshki-va-mohandesi (Proposed New - Valuable)"]

    Help --> H1["/help/:id x15 (Existing Support Docs)"]
```

---

## 6. URL Naming and Structure Policy

- **Language & Slugs:** Keep Persian HTML content with clean, lowercase Latin/Finglish URL slugs (`-` word separator, no underscores, no uppercase).
- **Existing Slug Preservation:** **Preserve all existing slugs** (`/jozve-nevisi`, `/pdf`, `/ai`, `/notebook`, `/features`, `/blog/*`). Do not rename existing URLs.
- **Trailing Slash Policy:** Enforce non-trailing-slash canonical URLs via `301` redirect (`routes.ts:L66-72`), except root `/`.
- **Query Parameters:** Canonical tags always strip UTM/tracking parameters and point to the clean self-referencing path.
- **Blog Structure:** Keep flat `/blog/{slug}`. **Do not** create indexable tag, author, or paginated archive URLs (current volume of 6–8 articles does not justify taxonomy pages and avoids thin archive bloat).
- **Help Center Structure:** Keep `/help` and `/help/{id}` flat; do **not** add nested category folders unless help articles exceed ~30 docs.

---

## 7. Page Ownership & Keyword Boundaries

- **Homepage `/` vs `/jozve-nevisi`:** `/` owns brand queries (`سمپا نوت`, `Sampa Note`) and broad studio positioning; `/jozve-nevisi` owns the category/transactional query `جزوه نویسی آنلاین` (`سایت جزوه نویسی`, `ساخت جزوه آنلاین`).
- **`/ai` vs AI Blog Articles:** `/ai` owns product/tool intent (`ساخت جزوه با هوش مصنوعی`, `هوش مصنوعی جزوه نویس`, approval safety, Voice-to-Note & Tree Diagram product entry). Blog articles (`/blog/kholase-nevisi-ba-hoosh-masnooi`, `/blog/tabdil-seda-be-jozve`) own how-to workflows (`خلاصه نویسی با هوش مصنوعی فارسی`, `تبدیل ویس به جزوه`).
- **`/pdf` vs PDF Blog Articles:** `/pdf` owns creating/paginating/exporting A4 Persian PDFs (`ساخت جزوه PDF`, `صفحه بندی جزوه`); `/blog/neveshtan-rooy-pdf-farsi` owns importing text-based PDFs and pen annotation (no OCR).
- **`/notebook` vs `/jozve-nevisi`:** Distinct user needs justify keeping both **with strict narrowing**: `/jozve-nevisi` owns *authoring* an A4 study handout; `/notebook` owns *organizing* a full semester's digital notebook (`دفتر دیجیتال دانشجویی`: subjects, chapters, tags, search, version recovery).
- **`/features` vs Dedicated Feature Pages:** `/features` remains a general directory hub (`امکانات سمپا نوت`) summarizing all capabilities and linking to the 4 pillars; do **not** spin up thin standalone pages for individual editor blocks.

---

## 8. Topic Cluster Architecture & Mermaid Diagrams

### Core Product Clusters Diagram
```mermaid
flowchart LR
    P1["/jozve-nevisi (Hub: جزوه نویسی آنلاین)"] --> P1A["/blog/behtarin-barname-jozve-nevisi"]
    P1 --> P1B["/blog/jozve-nevisi-goroohi-online (Proposed)"]
    P1 --> P1C["/blog/jozve-nevisi-pezeshki-va-mohandesi (Proposed)"]

    P2["/pdf (Hub: ساخت جزوه PDF)"] --> P2A["/blog/neveshtan-rooy-pdf-farsi"]
    P2 --> P2B["/help/export & /help/pages"]

    P3["/notebook (Hub: دفتر دیجیتال دانشجویی)"] --> P3A["/blog/jozve-nevisi-tablet-qalam"]
    P3 --> P3B["/blog/jaygozin-goodnotes-windows"]
    P3 --> P3C["/help/subjects & /help/notes"]
```

### AI & Voice Workflows Cluster Diagram
```mermaid
flowchart LR
    AIHub["/ai (Hub: ساخت جزوه با هوش مصنوعی)"] --> A1["/blog/kholase-nevisi-ba-hoosh-masnooi"]
    AIHub --> A2["/blog/tabdil-seda-be-jozve"]
    AIHub --> A3["/help/ai"]
    A1 --> AIHub
    A2 --> AIHub
    AIHub --> Signup["/signup"]
```

---

## 9. Canonical, Redirect & Indexation Policy

- **Canonicals:** Every public page emits a strict self-referencing `<link rel="canonical" href="https://sampanote.ir{path}" />` over HTTPS without trailing slash.
- **Redirects:** Only `/path/` -> `/path` (`301`) and `www.sampanote.ir` -> `sampanote.ir` (`301`) are needed. Zero existing content URLs require renaming.
- **Indexation Matrix:**
  - **Index + Sitemap:** `/`, `/features`, `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/faq`, `/about`, `/blog`, `/blog/*`, `/help`, `/help/*`, `/signup`.
  - **Crawlable + `noindex, follow` (Excluded from Sitemap):** `/login` (recommended Phase 02 change).
  - **Disallowed in `robots.txt` + `X-Robots-Tag: noindex, nofollow` + Excluded from Sitemap:** All `PRIVATE_PATHS` (`/notes`, `/favorites`, `/trash`, `/recent`, `/subjects`, `/templates`, `/ai-notes`, `/settings`, `/subscription`, `/store/*`, `/search`, `/admin`, `/editor/*`, `/groups/*`).

---

## 10. Navigation & Internal Linking Architecture

- **Primary Navigation (Desktop/Static Header):** Keep lean (max 7–8 items): `خانه`, `امکانات` (`/features`), `جزوه‌نویسی` (`/jozve-nevisi`), `PDF فارسی` (`/pdf`), `هوش مصنوعی` (`/ai`), `وبلاگ` (`/blog`), `راهنما` (`/help`), plus CTA `ثبت‌نام رایگان` (`/signup`). *(Keep `/notebook`, `/faq`, `/about` in Footer + contextual links so the header stays uncluttered.)*
- **Footer Navigation Groups:**
  - **محصول:** خانه (`/`), امکانات (`/features`), دفتر دیجیتال (`/notebook`), ثبت‌نام (`/signup`)
  - **قابلیت‌ها:** جزوه‌نویسی آنلاین (`/jozve-nevisi`), هوش مصنوعی (`/ai`), ساخت PDF فارسی (`/pdf`)
  - **منابع:** وبلاگ (`/blog`), راهنمای استفاده (`/help`), سوالات متداول (`/faq`)
  - **سمپا:** درباره ما (`/about`), ناشر (`aghasalar.ir`), خوراک RSS (`/rss.xml`)
- **Contextual Linking Rules:** Every blog article links contextually to its parent product pillar (`/jozve-nevisi`, `/ai`, `/pdf`, or `/notebook`) with natural descriptive Persian anchor text (never repetitive exact-match keywords) and ends with a `/signup` CTA.

---

## 11. Architecture Decisions & Trade-offs

| Decision | Recommended Approach | Alternative | Trade-off & SEO/UX Consequence | Complexity |
|---|---|---|---|---|
| **Keep `/notebook` separate from `/jozve-nevisi`** | Keep both, narrow `/notebook` to semester organization | Merge `/notebook` into `/jozve-nevisi` via `301` | Preserves existing URL & captures `دفتر دیجیتال دانشجویی` cleanly if copy is clearly differentiated | Low |
| **Flat `/blog/{slug}` without category/tag archives** | Flat `/blog` index + `crossLinks` | `/blog/category/{cat}` + tag pages | Avoids thin taxonomy archives at current scale (6–8 posts); easy to revisit at 25+ posts | Low |
| **`/login` set to `noindex, follow`** | Keep crawlable with `noindex` | Leave `index, follow` or block in `robots.txt` | Drops thin login screen from search results while keeping `/signup` indexable | Trivial |

---

## 12. Consolidation & Proposed New URLs

- **Consolidations:** No URL deletions or `301` merges required today; instead, enforce **content consolidation** by narrowing `/notebook` (vs `/jozve-nevisi`) and keeping comparison alternatives (`Word`, `Notion`, `larastudy`, `nakhoondam`) inside `/blog/behtarin-barname-jozve-nevisi`.
- **Proposed New URLs (2 Only):**
  1. `/blog/jozve-nevisi-goroohi-online` (**Essential**) — Targets `جزوه نویسی گروهی آنلاین`.
  2. `/blog/jozve-nevisi-pezeshki-va-mohandesi` (**Valuable, non-urgent**) — Targets `جزوه نویسی پزشکی` & `جزوه نویسی مهندسی با فرمول`.

---

## 13. Decisions Requiring Approval Before Phase 02 Implementation

1. Approve setting `/login` to `noindex, follow` (while keeping `/signup` indexable).
2. Approve narrowing `/notebook` copy strictly to multi-subject digital notebook organization (`دفتر دیجیتال دانشجویی`).
3. Approve creating `/blog/jozve-nevisi-goroohi-online` (Essential) and `/blog/jozve-nevisi-pezeshki-va-mohandesi` (Valuable).
4. Approve updating `/ai` copy to prominently showcase Voice-to-Note Studio and Tree Diagram Builder alongside AI drafting.

---

## 14. Implementation Risks & Dependencies
- **No GSC Indexation Baseline:** Before pruning or adjusting `/help/*` or `/notebook`, verify actual Google Search Console indexation & impressions.
- **Strict Honesty Guardrail:** All Phase 02 copy updates must continue excluding OCR, image-to-note, and native app installers.
