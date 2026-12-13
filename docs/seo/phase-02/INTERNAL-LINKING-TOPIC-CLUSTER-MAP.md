# Sampa Note — Internal Linking Architecture, Topic Clusters & User Journey Mapping (Phase 02 / Prompt 03)

> **Status:** Research, Inspection & Planning Only — **Zero code, route, metadata, content, or database modifications made.**  
> **Target Domain:** `https://sampanote.ir/`  
> **Date:** 2026-12-11

---

## 1. Executive Summary

Source-code inspection of `server/src/seo/render.ts`, `content.ts`, `articles.ts`, `feeds.ts`, and `client/src/pages/landing-stage1/LandingPage.tsx` reveals a split internal-linking reality:

1. **Automated template links exist on static pages (`render.ts`), but contextual body links are largely missing:** `renderContentPage()` automatically renders breadcrumbs, a `related` list, `crossLinks` (derived from `ARTICLES[].relatedPages`), and a `/signup` CTA. However, inside actual article/page body copy, `/jozve-nevisi`, `/pdf`, `/ai`, `/notebook`, `/faq`, and three of the six blog posts (`/blog/kholase-nevisi-ba-hoosh-masnooi`, `/blog/tabdil-seda-be-jozve`, `/blog/jozve-nevisi-tablet-qalam`) contain **zero contextual `<a>` links**.
2. **Homepage (`LandingPage.tsx`) disconnects JS-rendered crawlers & users from product pillars:** The React homepage links to `/about`, `/faq`, `/help`, `/help/privacy`, `/help/security`, `/login`, `/signup`, but contains **no visible links** to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/features`, or `/blog` (those appear only in `<noscript>` / SSR fallback).
3. **Missing nav & broken `labelFor()` fallback for `/notebook` and `/help/*`:** `/notebook` is omitted from `NAV_ITEMS` and `footerHtml()` in `render.ts`, and `labelFor(target)` only checks `NAV_ITEMS` and `ARTICLES`, causing `related` links to `/notebook`, `/help/editor`, `/help/export`, `/help/ai`, and `/help/privacy` to render raw URL paths as anchor text.
4. **Action:** This blueprint establishes 8 validated topic clusters, a Master Internal Linking Matrix with natural Persian anchors, 6 organic-to-signup user journeys, strict cannibalization boundaries, technical linking rules, and a 4-wave Phase 03 implementation backlog.

---

## 2. Sources & Inspection Methodology

### Source Hierarchy Applied
1. **Actual current implementation (highest authority for what exists):** `server/src/seo/render.ts`, `content.ts`, `articles.ts`, `feeds.ts`, `site.ts`, `routes.ts`, `client/src/pages/landing-stage1/LandingPage.tsx`, `client/src/pages/LoginPage.tsx`, `client/src/wiki/articles.ts`, `client/src/App.tsx`.
2. **Phase 02 Architecture:** `docs/seo/phase-02/SEO-ARCHITECTURE.md`.
3. **Phase 02 Page-Level Blueprint:** `docs/seo/phase-02/PAGE-LEVEL-SEO-BLUEPRINT.md`.
4. **Phase 01 Research:** `KEYWORD-RESEARCH.md`, `COMPETITOR-SERP-ANALYSIS.md`, `KEYWORD-OPPORTUNITY-MAP.md`.

### Known Contradictions & Methodology Limitations
- **Limitation:** Full automated live site crawling of JS-hydrated DOM was not run in this step; link counts below are verified directly from TypeScript/TSX source inspection plus live HTTP status/meta verification (`2026-12-11`).
- **Contradiction 1:** `SEO-ARCHITECTURE.md` designates `/notebook` as an indexable product pillar, yet `render.ts` (`NAV_ITEMS`, `footerHtml()`, `labelFor()`) omits `/notebook` completely.
- **Contradiction 2:** Live `/login` currently returns `robots=index, follow`, contradicting `SEO-ARCHITECTURE.md` (`noindex, follow`).

---

## 3. Actual Internal Link Inventory

*Distinction: Global nav (`NAV_ITEMS` on static pages), Footer (`footerHtml()`), Related/CrossLinks (`renderContentPage`), Contextual body (`content.ts`/`articles.ts` HTML), and React Homepage (`LandingPage.tsx`).*

| URL | Page role | Primary intent | Primary keyword | Incoming links (non-global / notable) | Outgoing contextual body links | Related / CrossLinks out | Global nav / footer | Orphan status | Problems |
|---|---|---|---|---|---|---|---|---|---|
| `/` | Homepage | Brand & broad discovery | سمپا نوت | Global nav, footer, breadcrumbs on all static pages | N/A (React LP: `/about`, `/faq`, `/help`, `/help/privacy`, `/help/security`, `/login`, `/signup`) | — | Yes | Not orphan | **No visible React links to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/features`, `/blog`** |
| `/jozve-nevisi` | Product pillar | Commercial / Tool | جزوه نویسی آنلاین | `NAV_ITEMS`; `related` on `/about`, `/features`, `/pdf`, `/ai`, `/notebook`, `/blog`; body of 2 blog posts | **0** | `related`: `/pdf`, `/features`, `/help/editor` + 5 `crossLinks` | Nav only | Weak contextual inbound | 0 contextual body links; raw `/help/editor` label in `related` |
| `/ai` | Product pillar | Commercial / Tool | جزوه نویسی با هوش مصنوعی | `NAV_ITEMS`; body of `/features`; `related` on `/features` & 3 blog posts | **0** | `related`: `/features`, `/jozve-nevisi`, `/help/ai` + 2 `crossLinks` | Nav only | Weak contextual inbound | **0 contextual body links**; missing from `/` React LP; raw `/help/ai` label |
| `/pdf` | Product pillar | Commercial / Tool | ساخت جزوه PDF | `NAV_ITEMS`; `related` on `/features`, `/jozve-nevisi`, `/blog`; body of `neveshtan-rooy-pdf-farsi` | **0** | `related`: `/jozve-nevisi`, `/features`, `/help/export` + 3 `crossLinks` | Nav only | Weak contextual inbound | **0 contextual body links**; missing from `/` React LP; raw `/help/export` label |
| `/notebook` | Product pillar | Commercial / Info | دفتر دیجیتال دانشجویی | `related` on `behtarin-barname-jozve-nevisi`; `crossLinks` from 2 blog posts | **0** | `related`: `/jozve-nevisi`, `/features`, `/help/privacy` + 2 `crossLinks` | **Missing from Nav & Footer** | **Near-orphan** | Missing from `NAV_ITEMS`, `footerHtml()`, and `/`; raw `/notebook` & `/help/privacy` labels |
| `/features` | Feature directory | Commercial / Nav | امکانات سمپا نوت | `NAV_ITEMS`; `related` on 6 pages; body of `behtarin-barname-jozve-nevisi` | **1** (`/ai`) | `related`: `/jozve-nevisi`, `/pdf`, `/ai` + 6 `crossLinks` | Nav only | Not orphan | Missing contextual links to `/jozve-nevisi`, `/pdf`, `/notebook` inside feature groups |
| `/blog` | Editorial hub | Navigational / Info | وبلاگ سمپا نوت | `NAV_ITEMS`, `footerHtml()`, article breadcrumbs | **1** (`/about`) + 6 article cards | `related`: `/jozve-nevisi`, `/pdf`, `/faq`, `/features` | Nav & Footer | Not orphan | Missing from `/` React LP |
| `/blog/behtarin-barname-jozve-nevisi` | Blog article | Commercial comparison | بهترین برنامه جزوه نویسی فارسی | `/blog`, body of `neveshtan-rooy-pdf-farsi`, `related` on `jaygozin-goodnotes-windows` | **3** (`/signup`, `/jozve-nevisi`, `/features`) | `related`: 4 + `relatedPages`: 4 | — | Not orphan | Good; add link to `/blog/jaygozin-goodnotes-windows` |
| `/blog/neveshtan-rooy-pdf-farsi` | Blog article | Informational / How-to | نوشتن روی PDF فارسی | `/blog`, `related` on `jozve-nevisi-tablet-qalam`, `crossLinks` on `/pdf`, `/jozve-nevisi`, `/features` | **3** (`/pdf`, `/blog/behtarin-barname-jozve-nevisi`, `/signup`) | `related`: 4 + `relatedPages`: 3 | — | Not orphan | Add contextual link to `/ai` (summarizing extracted text) |
| `/blog/jaygozin-goodnotes-windows` | Blog article | Commercial comparison | جایگزین Goodnotes برای ویندوز | `/blog`, `related` on `jozve-nevisi-tablet-qalam`, `crossLinks` on 3 pages | **2** (`/jozve-nevisi`, `/signup`) | `related`: 4 + `relatedPages`: 3 | — | Not orphan | Add contextual link to `/blog/jozve-nevisi-tablet-qalam` & `/pdf` |
| `/blog/kholase-nevisi-ba-hoosh-masnooi` | Blog article | Informational / How-to | خلاصه نویسی با هوش مصنوعی | `/blog`, `related` on `tabdil-seda-be-jozve`, `crossLinks` on 3 pages | **0** | `related`: 4 + `relatedPages`: 3 | — | Weak contextual inbound | **0 contextual body links**; thin (~568 words) |
| `/blog/tabdil-seda-be-jozve` | Blog article | Informational / How-to | تبدیل ویس به جزوه | `/blog`, `related` on `kholase-nevisi-ba-hoosh-masnooi`, `crossLinks` on `/ai`, `/jozve-nevisi` | **0** | `related`: 4 + `relatedPages`: 2 | — | Weak contextual inbound | **0 contextual body links**; thin (~379 words) |
| `/blog/jozve-nevisi-tablet-qalam` | Blog article | Informational / How-to | جزوه نویسی با قلم | `/blog`, `crossLinks` on `/pdf`, `/features`, `/notebook` | **0** | `related`: 4 + `relatedPages`: 3 | — | Weak contextual inbound | **0 contextual body links**; thin (~379 words) |
| `/faq` | Trust / Q&A | Informational | سوالات متداول سمپا نوت | `NAV_ITEMS`, `footerHtml()`, `LandingPage.tsx`, `related` on `/about`, `/blog` | **0** | `related`: `/about`, `/features`, `/help` | Nav & Footer | Not orphan | **0 contextual links inside 13 FAQ answers** |
| `/about` | Trust / Brand | Navigational | درباره سمپا نوت | `NAV_ITEMS`, `footerHtml()`, `LandingPage.tsx`, body of `/blog`, `related` on `/faq` | **0 internal** (external `aghasalar.ir`, `sampanote.ir`) | `related`: `/features`, `/faq`, `/jozve-nevisi` | Nav & Footer | Not orphan | External `https://sampanote.ir/` self-link |
| `/signup` | Conversion | Transactional | ثبت نام سمپا نوت | `LandingPage.tsx` (3x), CTA button on every static page, body of 3 blog posts | N/A (SPA auth form) | — | — | Not orphan | Pure SPA shell |
| `/login` | Utility | Returning-user login | — | `LandingPage.tsx` (1x) | N/A (SPA auth form) | — | — | Utility | Currently `index, follow` — must be `noindex, follow` |
| `/help` | Help hub | Support | راهنمای سمپا نوت | `NAV_ITEMS`, `footerHtml()`, `LandingPage.tsx` (3x), `related` on `/faq` | Links to all 15 `/help/*` docs | — | Nav & Footer | Not orphan | Clear hub |
| `/help/*` (15 docs) | Help docs | Retention / Support | *(doc-specific)* | `/help` hub; `LandingPage.tsx` (`privacy`, `security`); `related` (`editor`, `export`, `ai`, `privacy`) | Internal help cross-links inside React wiki UI | — | — | 11 docs linked only from `/help` | Raw path labels in `render.ts` `related` blocks |

---

## 4. Topic Cluster Architecture

Validated against Phase 01 demand & verified product capabilities:

- **Cluster A — Online Persian Note-Taking** → Hub: `/jozve-nevisi` | Spokes: `/blog/behtarin-barname-jozve-nevisi`, `/blog/jozve-nevisi-tablet-qalam`, `/blog/jaygozin-goodnotes-windows`, `/help/editor`, `/help/pages`. *(Pen/tablet in browser sits as a practical spoke supporting `/jozve-nevisi` and `/pdf`, not as a standalone product pillar.)*
- **Cluster B — AI-Assisted Notes & Study Workflows** → Hub: `/ai` | Spokes: `/blog/kholase-nevisi-ba-hoosh-masnooi`, `/blog/tabdil-seda-be-jozve`, `/help/ai`. *(Covers drafting, revision proposals, flashcards, and tree diagrams.)*
- **Cluster C — Voice-to-Note (Subcluster under `/ai`, Blog-Led):** Keep `/blog/tabdil-seda-be-jozve` as the primary informational entry point feeding `/ai` (`VoiceToNoteStudio`). Do **not** spin up a standalone `/voice` product page yet until Search Console proves distinct tool-intent volume beyond `/ai`.
- **Cluster D — Persian PDF & Document Creation** → Hub: `/pdf` | Spokes: `/blog/neveshtan-rooy-pdf-farsi`, `/help/export`. *(Strictly separates A4 PDF/Word creation from imported-PDF annotation; preserves no-OCR disclosure.)*
- **Cluster E — Digital Notebook & Organization** → Hub: `/notebook` | Spokes: `/help/subjects`, `/help/notes`, `/help/collaboration`. *(Distinct from `/jozve-nevisi`: owns semester structure, subjects, tags, search, and version history.)*
- **Cluster F — Comparison & Alternative Research** → Spokes: `/blog/behtarin-barname-jozve-nevisi` (feeds `/jozve-nevisi`) and `/blog/jaygozin-goodnotes-windows` (feeds `/jozve-nevisi` + `/blog/jozve-nevisi-tablet-qalam`).
- **Cluster G — Group Collaboration (Conditional / Proposed)** → `/blog/jozve-nevisi-goroohi-online` (Phase 03 Wave 4), linking to `/notebook` and `/help/collaboration` (backed by `groups.ts` + `proposals.ts`).
- **Cluster H — Help & Product Education** → Hub: `/help` + 15 `/help/*` docs (`start`, `notes`, `editor`, `pages`, `ai`, `subjects`, `export`, `collaboration` may support pillars via outbound links; `account`, `security`, `privacy`, `appearance`, `notifications`, `shortcuts`, `navigation` remain pure retention docs).

```mermaid
flowchart TB
  HOME["/"] --> JN["/jozve-nevisi"]
  HOME --> AI["/ai"]
  HOME --> PDF["/pdf"]
  HOME --> NB["/notebook"]
  HOME --> FEAT["/features"]
  HOME --> BLOG["/blog"]

  JN --> B1["/blog/behtarin-barname-jozve-nevisi"]
  JN --> B3["/blog/jaygozin-goodnotes-windows"]
  JN --> B6["/blog/jozve-nevisi-tablet-qalam"]

  AI --> B4["/blog/kholase-nevisi-ba-hoosh-masnooi"]
  AI --> B5["/blog/tabdil-seda-be-jozve"]

  PDF --> B2["/blog/neveshtan-rooy-pdf-farsi"]
  NB --> B7["/blog/jozve-nevisi-goroohi-online (Proposed)"]

  JN & AI & PDF & NB --> SIGNUP["/signup"]
```

---

## 5. Master Internal Linking Matrix

| Source URL | Destination URL | Anchor Text (Persian) | Link Placement | User Intent | SEO Purpose | Priority | Status |
|---|---|---|---|---|---|---|---|
| `/` | `/jozve-nevisi` | جزوه‌نویسی فارسی آنلاین | Feature/pillar section & footer | Discover online editor | Establish primary pillar | P0 | Missing (React LP) |
| `/` | `/ai` | دستیار هوش مصنوعی جزوه | Feature/pillar section & footer | Explore AI study tools | Pass authority to `/ai` | P0 | Missing (React LP) |
| `/` | `/pdf` | ساخت و خروجی PDF فارسی | Feature/pillar section & footer | Check A4 & PDF output | Pass authority to `/pdf` | P0 | Missing (React LP) |
| `/` | `/notebook` | دفتر دیجیتال و دسته‌بندی | Feature/pillar section & footer | Organize semester notes | Fix near-orphan status | P0 | Missing (React LP) |
| `/` | `/blog` | وبلاگ و راهنماها | Footer navigation | Read practical guides | Improve blog crawl depth | P0 | Missing (React LP) |
| `render.ts` (`NAV_ITEMS`/Footer) | `/notebook` | دفتر دیجیتال | Global static nav & footer | Navigate between pillars | Remove raw `/notebook` fallback | P0 | Missing in `render.ts` |
| `/jozve-nevisi` | `/ai` | ابزارهای هوش مصنوعی سمپا نوت | Body (workflow section) | Speed up drafting | Lateral cluster reinforcement | P1 | Missing in body |
| `/jozve-nevisi` | `/pdf` | صفحه‌بندی A4 و خروجی PDF | Body (export step) | Verify print/PDF fidelity | Lateral cluster reinforcement | P1 | Missing in body |
| `/jozve-nevisi` | `/notebook` | سازماندهی جزوه‌ها بر اساس درس | Body (post-writing section) | Manage multi-lecture notes | Clarify `/notebook` boundary | P1 | Missing in body |
| `/ai` | `/blog/kholase-nevisi-ba-hoosh-masnooi` | راهنمای خلاصه‌برداری با هوش مصنوعی | Body (drafting section) | Learn prompting/review flow | Connect pillar to spoke | P1 | Missing in body |
| `/ai` | `/blog/tabdil-seda-be-jozve` | راهنمای تبدیل صدای استاد به جزوه | Body (Voice-to-Note block) | See audio workflow | Support Voice subcluster | P1 | Missing in body |
| `/ai` | `/jozve-nevisi` | ویرایشگر جزوه فارسی | Body (insertion workflow) | Understand where AI inserts | Lateral pillar reinforcement | P1 | Missing in body |
| `/pdf` | `/blog/neveshtan-rooy-pdf-farsi` | راهنمای نوشتن روی فایل PDF فارسی | Body (PDF import section) | Annotate existing PDFs | Route informational intent | P1 | Missing in body |
| `/pdf` | `/jozve-nevisi` | محیط نوشتن و صفحه‌بندی A4 | Body (creation section) | Create notes from scratch | Lateral pillar reinforcement | P1 | Missing in body |
| `/notebook` | `/jozve-nevisi` | نوشتن و قالب‌بندی جزوه در ویرایشگر | Body (creation vs organization) | Start writing a note | Keep boundary clear | P1 | Missing in body |
| `/notebook` | `/help/subjects` | راهنمای موضوعات و جست‌وجو | Body (search/tags section) | Learn exact steps | Support documentation | P2 | Missing in body |
| `/features` | `/jozve-nevisi`, `/pdf`, `/notebook` | مشاهده صفحه جزوه‌نویسی / PDF / دفتر دیجیتال | End of each feature group | Deep-dive specific pillar | Hub-to-pillar routing | P1 | Only `/ai` linked now |
| `/blog/kholase-nevisi-ba-hoosh-masnooi` | `/ai` | دستیار هوش مصنوعی سمپا نوت | Midway & pre-CTA | Try AI drafting/flashcards | Funnel reader to `/ai` | P0 | Missing (0 body links) |
| `/blog/kholase-nevisi-ba-hoosh-masnooi` | `/signup` | ساخت جزوه با هوش مصنوعی در مرورگر | End CTA | Start using tool | Conversion | P0 | Missing (0 body links) |
| `/blog/tabdil-seda-be-jozve` | `/ai` | استودیوی تبدیل صدا به جزوه در سمپا نوت | Midway (Step 2) | Inspect Voice-to-Note | Funnel reader to `/ai` | P0 | Missing (0 body links) |
| `/blog/tabdil-seda-be-jozve` | `/pdf` | خروجی PDF قابل چاپ | Near conclusion | Export transcribed notes | Secondary pillar link | P1 | Missing (0 body links) |
| `/blog/tabdil-seda-be-jozve` | `/signup` | امتحان تبدیل ویس به جزوه | End CTA | Test audio upload | Conversion | P0 | Missing (0 body links) |
| `/blog/jozve-nevisi-tablet-qalam` | `/jozve-nevisi` | محیط جزوه‌نویسی و قلم در مرورگر | Midway | Try pen + RTL typing | Funnel reader to pillar | P0 | Missing (0 body links) |
| `/blog/jozve-nevisi-tablet-qalam` | `/blog/jaygozin-goodnotes-windows` | مقایسه با Goodnotes در ویندوز | Near conclusion | Compare Windows options | Spoke-to-spoke link | P1 | Missing (0 body links) |
| `/blog/neveshtan-rooy-pdf-farsi` | `/ai` | خلاصه‌سازی متن استخراج‌شده با هوش مصنوعی | Midway (text-extraction step) | Convert extracted PDF text | Cross-cluster link | P2 | Missing |
| `/faq` | `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook` | جزئیات صفحه‌بندی / هوش مصنوعی / PDF / دفتر | Inside relevant FAQ `<p>` answers | Verify claims in depth | Fix 0-body-link FAQ | P1 | Missing (0 body links) |

### Per-Page Link Rules (Summary)
- **Breadcrumbs:** Appropriate on all static content pages, blog articles (`خانه › وبلاگ › مقاله`), and `/help/*` (`خانه › راهنما › موضوع`). Not needed on `/` or `/signup`.
- **Links to avoid:** Do not link prominently to `/login`, `/notes`, `/editor/*`, `/admin`, `/settings` from SEO body copy; do not add `/blog/tag/*` archive links; do not link `/jozve-nevisi` and `/notebook` with identical anchors.

```mermaid
flowchart LR
  B1["/blog/behtarin-barname-jozve-nevisi"] --> JN["/jozve-nevisi"]
  B3["/blog/jaygozin-goodnotes-windows"] --> JN
  B6["/blog/jozve-nevisi-tablet-qalam"] --> JN
  B4["/blog/kholase-nevisi-ba-hoosh-masnooi"] --> AI["/ai"]
  B5["/blog/tabdil-seda-be-jozve"] --> AI
  B2["/blog/neveshtan-rooy-pdf-farsi"] --> PDF["/pdf"]
  B7["/blog/jozve-nevisi-goroohi-online (Proposed)"] --> NB["/notebook"]
  JN & AI & PDF & NB --> SU["/signup"]
```

---

## 6. User Journey & Conversion Maps

| Journey | Query | Landing Page | Initial User Problem | Next Most Useful Page | Appropriate CTA | Conversion Destination | Potential Abandonment Point | Missing Info Preventing Conversion |
|---|---|---|---|---|---|---|---|---|
| **1. Online Note-Taking** | `جزوه نویسی آنلاین` | `/jozve-nevisi` | Tired of broken RTL in Word/Canva | `/pdf` or `/features` | ساخت اولین جزوه در مرورگر | `/signup` | Doubt about real A4 look | Real editor + A4 preview screenshots (`imgs=0` now) |
| **2. AI Note Creation** | `جزوه نویسی با هوش مصنوعی` | `/ai` | Wants structured notes without hallucination | `/blog/kholase-nevisi-ba-hoosh-masnooi` | امتحان پیش‌نویس هوش مصنوعی | `/signup` | Fear AI overwrites or costs unclear | Proposal diff screenshot + API/credit clarity |
| **3. Audio-to-Note** | `تبدیل ویس به جزوه` | `/blog/tabdil-seda-be-jozve` | Long class audio needs clean Persian notes | `/ai` (Voice-to-Note section) | امتحان تبدیل ویس به جزوه | `/signup` | Thin article lacks proof & link (`0` links now) | Voice Studio UI screenshot + link to `/ai` |
| **4. PDF Annotation** | `نوشتن روی PDF فارسی` | `/blog/neveshtan-rooy-pdf-farsi` | Wants to write/highlight on lecture PDFs | `/pdf` | ورود PDF در ویرایشگر | `/signup` | Confusion over scanned PDFs (no OCR) | Annotated PDF screenshot + clear no-OCR boundary |
| **5. Tool Comparison** | `بهترین برنامه جزوه نویسی` | `/blog/behtarin-barname-jozve-nevisi` | Comparing Notion/OneNote/Goodnotes/Sampa | `/jozve-nevisi` | مقایسه در عمل با حساب رایگان | `/signup` | Skepticism of self-promotion | Real UI screenshots + transparent limits |
| **6. Digital Notebook** | `دفتر دیجیتال دانشجویی` | `/notebook` | Notes scattered across files/Telegram | `/jozve-nevisi` or `/help/subjects` | ساخت دفتر دیجیتال ترمی | `/signup` | Unclear difference from `/jozve-nevisi` | Subjects/search/version screenshots |

```mermaid
flowchart LR
  Q1["جزوه نویسی آنلاین"] --> P1["/jozve-nevisi"] --> D1["Editor & A4 Proof"] --> S["/signup"]
  Q2["جزوه نویسی با هوش مصنوعی"] --> P2["/ai"] --> D2["Proposal & Studio Proof"] --> S
  Q3["تبدیل ویس به جزوه"] --> A3["/blog/tabdil-seda-be-jozve"] --> P2
  Q4["نوشتن روی PDF فارسی"] --> A4["/blog/neveshtan-rooy-pdf-farsi"] --> P4["/pdf"] --> S
  Q5["بهترین برنامه جزوه نویسی"] --> A5["/blog/behtarin-barname-jozve-nevisi"] --> P1
  Q6["دفتر دیجیتال دانشجویی"] --> P6["/notebook"] --> D6["Subjects & Search Proof"] --> S
```

---

## 7. Anchor Text Strategy

Use natural Persian phrasing in-sentence; avoid repeating identical exact-match anchors or generic «اینجا کلیک کنید».

- **`/jozve-nevisi`:** Primary: `جزوه‌نویسی آنلاین`, `ساخت جزوه فارسی` | Secondary: `محیط نوشتن و صفحه‌بندی جزوه`, `ویرایشگر جزوه A4` | Avoid: `بهترین ابزار یادداشت`, `دانلود برنامه جزوه`.
- **`/ai`:** Primary: `جزوه‌نویسی با هوش مصنوعی`, `ابزارهای هوش مصنوعی سمپا نوت` | Secondary: `تبدیل متن و صدا به جزوه`, `دستیار هوشمند مطالعه` | Avoid: `چت‌بات فارسی`, `ربات نویسنده`.
- **`/pdf`:** Primary: `ساخت جزوه PDF`, `خروجی PDF فارسی` | Secondary: `صفحه‌بندی A4 و خروجی چاپی`, `ساخت فایل Word و PDF` | Avoid: `ویرایشگر حرفه‌ای PDF`, `تبدیل عکس به متن OCR`.
- **`/notebook`:** Primary: `دفتر دیجیتال دانشجویی`, `سازماندهی جزوه‌ها` | Secondary: `دسته‌بندی یادداشت‌های درسی`, `جست‌وجو و تاریخچهٔ نسخه‌ها` | Avoid: `جزوه‌نویسی آنلاین` (reserved for `/jozve-nevisi`).

---

## 8. Blog-to-Product Relationship Map

| Article URL | Parent Product | Secondary Product | Related Blog Articles | Help Docs | Primary CTA Placement |
|---|---|---|---|---|---|
| `/blog/behtarin-barname-jozve-nevisi` | `/jozve-nevisi` | `/pdf`, `/notebook` | `/blog/jaygozin-goodnotes-windows`, `/blog/neveshtan-rooy-pdf-farsi` | `/help/editor` | Midway (comparison) + End |
| `/blog/neveshtan-rooy-pdf-farsi` | `/pdf` | `/jozve-nevisi`, `/ai` | `/blog/behtarin-barname-jozve-nevisi`, `/blog/jozve-nevisi-tablet-qalam` | `/help/export` | Midway (workflow) + End |
| `/blog/jaygozin-goodnotes-windows` | `/jozve-nevisi` | `/pdf` | `/blog/behtarin-barname-jozve-nevisi`, `/blog/jozve-nevisi-tablet-qalam` | `/help/pages` | Midway (Windows table) + End |
| `/blog/kholase-nevisi-ba-hoosh-masnooi` | `/ai` | `/jozve-nevisi` | `/blog/tabdil-seda-be-jozve` | `/help/ai` | Midway (safe draft) + End |
| `/blog/tabdil-seda-be-jozve` | `/ai` | `/pdf`, `/jozve-nevisi` | `/blog/kholase-nevisi-ba-hoosh-masnooi` | `/help/ai` | Midway (4-step guide) + End |
| `/blog/jozve-nevisi-tablet-qalam` | `/jozve-nevisi` | `/pdf` | `/blog/jaygozin-goodnotes-windows`, `/blog/neveshtan-rooy-pdf-farsi` | `/help/editor` | Midway (pen + RTL) + End |
| `/blog/jozve-nevisi-goroohi-online` *(Proposed)* | `/notebook` | `/jozve-nevisi` | `/blog/behtarin-barname-jozve-nevisi` | `/help/collaboration` | Midway (proposals) + End |

---

## 9. Orphan Pages, Weak Connections & Cannibalization Risks

1. **`/` vs `/jozve-nevisi`:** `/` owns brand discovery; `/jozve-nevisi` owns online Persian note-taking tool intent. Fix: `/` links to `/jozve-nevisi` with descriptive anchor, never duplicating its A4 tutorial.
2. **`/jozve-nevisi` vs `/notebook`:** `/jozve-nevisi` = single-document creation & A4 formatting; `/notebook` = multi-subject semester organization, search, version history, collaboration. Fix: Add `/notebook` to `NAV_ITEMS` and cross-link with distinct anchors.
3. **`/ai` vs `/blog/kholase-nevisi-ba-hoosh-masnooi` & `/blog/tabdil-seda-be-jozve`:** `/ai` owns tool/capability overview (5 features); articles own step-by-step educational how-tos and link back to `/ai`.
4. **`/pdf` vs `/blog/neveshtan-rooy-pdf-farsi` & `/blog/jozve-nevisi-tablet-qalam`:** `/pdf` owns creating & exporting Persian A4 PDFs/Word; the two articles own annotating existing PDFs and stylus/tablet usage.
5. **`/features` vs 4 Pillars:** `/features` is a scannable directory routing outward to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook` — keep summaries short.
6. **`/help/*` vs Product Pages:** Keep `/help/*` focused on authenticated task steps; do not optimize help articles for commercial head keywords.
7. **Utility/Private Routes (`/login`, `/notes`, `/editor/*`, `/admin`):** Never link prominently in SEO body copy; set `/login` to `noindex, follow`.

---

## 10. Technical Internal Linking Rules

- **Relative URLs (`/...`):** Keep root-relative internal paths (`/jozve-nevisi`, `/ai`) consistently across `render.ts`, `content.ts`, `articles.ts`, and `LandingPage.tsx`; replace the absolute self-link `https://sampanote.ir/` in `/about` with `/`.
- **Canonical & Trailing Slash Consistency:** Preserve `301` non-trailing-slash normalization in `routes.ts` and ensure every internal `href` omits trailing slashes (except `/`).
- **`render.ts` `labelFor()` Fix:** Add `/notebook` and `/help/*` titles to `labelFor()` lookup so `related` links never render raw URL paths (`/notebook`, `/help/editor`).
- **Crawlable HTML Links on `/`:** Add visible `<Link>` / `<a>` pillar & blog links in `LandingPage.tsx` (footer + capability section) so JS-rendered crawls see the same architecture as SSR fallback.
- **No `nofollow` sculpting:** Do not add `nofollow` to internal links; preserve `robots.txt` + `noindex` separation on private/utility routes.
- **Sitemap consistency:** Keep `sitemap.xml` aligned only with indexable public URLs (exclude `/login` once set to `noindex`).

---

## 11. Prioritized Implementation Plan (Phase 03 Backlog)

| Task | Affected Pages | Exact Change | Reason | Priority | Dependencies | Acceptance Criteria | Complexity |
|---|---|---|---|---|---|---|---|
| **Wave 1: Critical Structural Links** | | | | | | | |
| Add pillar & blog links to React Homepage | `/` (`LandingPage.tsx`) | Add links to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/features`, `/blog` | Eliminates JS-crawl disconnect | P0 | None | Links visible in rendered DOM | Low |
| Add `/notebook` to `NAV_ITEMS` & fix `labelFor()` | `render.ts` | Add `/notebook` to nav/footer + resolve `/help/*` labels | Fixes near-orphan `/notebook` & raw path anchors | P0 | None | Clean Persian labels in `related` | Low |
| Add body links & CTA to 3 thin blog posts | 3 `/blog/*` posts | Add contextual links to `/ai`, `/jozve-nevisi`, `/pdf`, `/signup` | Fixes `0` body links | P0 | Content rewrite (Wave 2) | ≥2 contextual links + CTA each | Low |
| Set `/login` to `noindex, follow` | `render.ts` / `routes.ts` | Output `noindex, follow` on `/login` | Stops utility page indexation | P0 | None | Verified via `curl` HTTP head | Low |
| **Wave 2: Pillar & Blog Cluster Connections** | | | | | | | |
| Add contextual body links to 4 pillars + `/features` | `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/features` | Link laterally between pillars & downward to spoke articles | Fixes `0` body links on 3 pillars | P1 | None | Each pillar has 2–4 natural body links | Low |
| Expand `/ai` & 3 thin blog posts with screenshots | `/ai`, `kholase...`, `tabdil-seda...`, `tablet-qalam` | Rewrite with approved Phase 02 P2 outlines + real UI screenshots | Turns thin posts into ranking assets | P1 | Real UI screenshots | Full outlines + visual proof live | Medium |
| **Wave 3: Help, Trust & Conversion Paths** | | | | | | | |
| Add contextual links inside `/faq` answers | `/faq` | Link answers to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/help` | Fixes `0` body links on `/faq` | P2 | None | Relevant answers link to pillars | Low |
| Replace absolute self-link in `/about` | `/about` (`content.ts`) | Use `/` instead of `https://sampanote.ir/` | URL consistency | P3 | None | Relative path used | Low |
| **Wave 4: New Content & Future Expansion** | | | | | | | |
| Publish group collaboration guide | `/blog/jozve-nevisi-goroohi-online` | Create article + link to `/notebook` & `/help/collaboration` | Captures Cluster G demand | P2 | Wave 1–2 complete | Published, in sitemap, linked | Medium |

---

## 12. Measurement & Validation Plan

Because the site was recently indexed, current Google Search Console (GSC) data is not yet statistically sufficient for ranking-lift claims. Validate in two stages:

1. **Immediate Technical Indicators (Day 1 post-Phase 03 deploy):**
   - Orphan page count among target indexable pages = `0`.
   - Crawl depth from `/` to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/blog` = `1` click.
   - Contextual internal links per core pillar & blog article ≥ `2–4`; broken/redirecting internal links = `0`.
   - Anchor text diversity check (no single exact-match anchor >50% of inbound anchors).
2. **Medium-Term Search & Conversion Outcomes (4–12 weeks):**
   - GSC page-level impressions, clicks, CTR, and average position per cluster hub (`/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`).
   - GA4 `cta_click` (`/signup`) conversion rate segmented by organic landing page and blog-to-product referral path.

---

## 13. Unresolved Decisions & Assumptions

1. **`/signup` Indexability:** Currently `index, follow` on an SPA auth shell (`LoginPage.tsx`). Decision needed before Phase 03: either add minimal static semantic intro + unique `<title>`/`<meta description>` or switch `/signup` to `noindex, follow` and convert via product pages.
2. **`/help/*` Selective Indexation:** All 15 help docs are currently in `sitemap.xml` and indexable. Confirm in Phase 03 whether to `noindex` account/UI chrome docs (`account`, `security`, `privacy`, `appearance`, `notifications`, `shortcuts`, `navigation`) to preserve crawl focus.
3. **Medical & Engineering Niche Articles:** Deferred to post-Wave 4 pending GSC impression evidence; must remain two separate articles if pursued later.
