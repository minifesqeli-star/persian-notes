# Phase 01 — Prompt 03: Final Keyword Opportunity Map & URL Mapping (`https://sampanote.ir/`)

**Date:** 2026-12-11
**Mode:** Research and architectural mapping only. **Zero** modifications were made to source code, routes, metadata, content, `sitemap.xml`, `robots.txt`, or database.

---

## Summary URL-to-Intent Map

| URL | Status | Primary Intent | Primary Keyword | Action |
|---|---|---|---|---|
| `/` | Existing and verified | Brand & Studio Discovery | `سمپا نوت` / `دفترچه جزوه فارسی آنلاین` | **Optimize** (keep broad multi-tool scope; route specific intents to child pages) |
| `/jozve-nevisi` | Existing and verified | Transactional / Tool | `جزوه نویسی آنلاین` | **Optimize** (primary owner of online Persian note-taking cluster) |
| `/ai` | Existing and verified | Transactional / Tool | `ساخت جزوه با هوش مصنوعی` | **Optimize** (tool capabilities, approval flow, API key privacy; add Voice-to-Note & Tree prominence) |
| `/pdf` | Existing and verified | Transactional / Export | `ساخت جزوه PDF` | **Optimize** (own creation/A4 pagination/print export; link out to annotation blog) |
| `/notebook` | Existing and verified | Commercial Investigation | `دفتر دیجیتال دانشجویی` | **Narrow / Differentiate** (own multi-subject semester organization, not A4 note-taking) |
| `/features` | Existing and verified | Commercial Evaluation | `امکانات سمپا نوت` | **Keep as Directory** (hub linking to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/help/*`) |
| `/faq` | Existing and verified | Support / Pre-signup | `قیمت سمپا نوت` / سوالات متداول | **No major change** (honest answers on free signup, no OCR, in-app plans) |
| `/about` | Existing and verified | Brand / Trust | `درباره سمپا نوت` | **No major change** |
| `/blog` | Existing and verified | Editorial Hub | `وبلاگ سمپا نوت` | **Maintain** |
| `/blog/behtarin-barname-jozve-nevisi` | Existing and verified | Commercial Comparison | `بهترین برنامه جزوه نویسی فارسی` | **Optimize** (add factual comparison vs `larastudy.com`, `nakhoondam.com`, Word, Notion) |
| `/blog/neveshtan-rooy-pdf-farsi` | Existing and verified | Informational / Workflow | `نوشتن روی PDF فارسی` | **Keep** (clarify text-layer import + pen scope; no OCR) |
| `/blog/jaygozin-goodnotes-windows` | Existing and verified | Commercial Comparison | `جایگزین Goodnotes برای ویندوز` | **Keep** (maintain honest browser-pen vs native-app comparison) |
| `/blog/kholase-nevisi-ba-hoosh-masnooi` | Existing and verified | Informational / Workflow | `خلاصه نویسی با هوش مصنوعی فارسی` | **Keep** (tutorial funnel into `/ai`) |
| `/blog/tabdil-seda-be-jozve` | Existing and verified | Transactional / Workflow | `تبدیل ویس به جزوه` | **Optimize** (strengthen funnel to Voice-to-Note Studio & `/signup`) |
| `/blog/jozve-nevisi-tablet-qalam` | Existing and verified | Commercial / Workflow | `جزوه نویسی با قلم` | **Keep** (stylus/tablet/browser-pen funnel) |
| `/help` & `/help/*` (15 pages) | Existing and verified | Product Documentation | راهنمای استفاده از سمپا نوت | **Keep Indexable Support** (not primary acquisition targets; link up to product pages) |
| `/signup` | Existing and verified | Conversion | `ثبت نام سمپا نوت` | **Keep** |
| `/login` | Existing and verified | Account Access | `ورود به سمپا نوت` | **Not recommended for indexation** (utility auth screen; consider `noindex` in Phase 02) |
| `/blog/jozve-nevisi-goroohi-online` | **Proposed new URL** | Commercial / Workflow | `جزوه نویسی گروهی آنلاین` | **Create (Essential)** |
| `/blog/jozve-nevisi-pezeshki-va-mohandesi` | **Proposed new URL** | Niche Use-Case | `جزوه نویسی پزشکی` | **Create (Valuable, not urgent)** |

---

## 1. Executive Summary

This document synthesizes and corrects `KEYWORD-RESEARCH.md` (Prompt 01) and `COMPETITOR-SERP-ANALYSIS.md` (Prompt 02) into a single, non-cannibalizing SEO architecture for **`https://sampanote.ir/`**.

Key strategic shifts from Prompt 01 after Prompt 02 validation:
1. **Separated Product Fit, Demand Evidence, and SERP Opportunity:** High product fit alone (e.g., `ساخت جزوه A4 آنلاین`) does not prove high search volume; unknown demand is explicitly labeled `Unknown — requires external validation`.
2. **Removed Inflated Scores & Absolute Claims:** Arbitrary `95–98/100` composite scores and claims like "zero competition" or "blue ocean" are replaced with separate `0–5` dimension scores grounded in observed SERP composition.
3. **Respected Real Competitive Pressure:** `larastudy.com` and `nakhoondam.com` actively compete on AI note generation and voice-to-note, so Sampa Note's differentiation must focus on **persistent A4 block editing, educational blocks, browser pen, live group collaboration, and editorial blog depth** (where `larastudy` and `nakhoondam` currently lack blogs).

---

## 2. Audit of Both Previous Reports

| Issue Identified | Source Report | Correction Applied in This Map |
|---|---|---|
| **Inflated `95–98/100` composite scores** | `KEYWORD-RESEARCH.md` | Replaced with separate `Product Fit`, `Demand Evidence`, `SERP Opportunity`, and `Conversion Relevance` (`0–5`) + `Confidence`. |
| **Orthographic & phrasing variants treated as separate top opportunities** (`جزوهنویسی آنلاین`, `دفترچه جزوه آنلاین`) | `KEYWORD-RESEARCH.md` | Consolidated as secondary variants under `جزوه نویسی آنلاین` and `دفتر دیجیتال دانشجویی`. |
| **"Zero competition" / "Blue ocean" phrasing** | `KEYWORD-RESEARCH.md` & `COMPETITOR-SERP-ANALYSIS.md` | Replaced with factual `Insufficient / Partial SERP evidence` or `Low observed SaaS presence`. |
| **Unverified brand-switch target (`جایگزین نخوندم`)** | `KEYWORD-RESEARCH.md` (scored 95/100) | Demoted to `Deprioritize` (no demonstrated demand; competitor offers OCR/YouTube/podcasts Sampa Note lacks). |
| **`برنامه یادداشت برداری فارسی بدون تحریم` scored 95/100** | `KEYWORD-RESEARCH.md` | Demoted to supporting value-prop copy (insufficient demand evidence as an exact search query). |
| **Slight overlap between `/`, `/jozve-nevisi`, and `/notebook`** | `KEYWORD-RESEARCH.md` & `COMPETITOR-SERP-ANALYSIS.md` | Resolved with strict single-intent boundaries in Section 7. |

---

## 3. Verified Product Capability Matrix

*(Verified via live URL inspection on `2026-12-11` and repository codebase inspection.)*

| Capability | Status | Evidence & Scope | Allowed SEO Promise |
|---|---|---|---|
| **Persian RTL Editing** | **Verified and available** | TipTap RTL block editor, Persian typography (`Sahel`, `Vazirmatn`) | Full RTL Persian editing without character reversal |
| **A4 Page Layout & Pagination** | **Verified and available** | Real A4 pages, cover/TOC (`CoverInsertModal`), headers/footers, page ranges | Print-aligned A4 layout & pagination |
| **Structured Educational Blocks** | **Verified and available** | Callouts, MCQ, short/long answer, true/false, matrix compare, KaTeX | Structured academic note blocks |
| **AI-Assisted Note Generation** | **Verified and available** | `/ai-notes` & editor AI assistant (draft/revise/refine/commit with preview & approval; user API key vault or app quota) | AI drafting with user preview & approval (no false "unlimited free" claim) |
| **Voice-to-Note** | **Verified and available** | `VoiceToNoteStudio` (`/api/ai/voice/*`: Whisper/ElevenLabs STT up to 18 MB + proofreading + note generation) | Audio upload to structured Persian note (within quota/plan) |
| **PDF Export** | **Verified and available** | Browser print-to-PDF preserving A4 layout & ink strokes | Print-identical A4 PDF export |
| **Word Export** | **Verified and available** | Word/HTML/`.pnote` export from editor File menu | Export to Word & `.pnote` backup |
| **Digital Pen in Browser** | **Verified and available** | 6 tools, pressure/tilt, palm rejection, ink-to-shape on page canvas | Browser-based pen & highlighter annotation without install |
| **Tree Diagrams** | **Verified and available** | `TreeDiagramBuilder` + `/api/ai/tree/generate` | Manual & AI-assisted Persian tree diagrams inside notes |
| **Flashcards** | **Verified and available** | `flashcards` generation mode + `keyTerm` blocks | AI-generated flashcard/key-term blocks (not full SRS Anki engine) |
| **Live Collaboration & Proposals** | **Verified and available** | Yjs real-time rooms, group roles, `ProposalPanel` review workflow | Real-time group editing & review proposals |
| **PDF Importing** | **Partially available or limited** | Client-side `parsePdf.ts` extracts text layer only (best-effort layout) | Import text-based PDFs for editing/pen markup |
| **OCR / Image-to-Note / Native Apps** | **Not implemented** | No OCR engine; web-only (PWA manifest exists, no `.exe`/`.apk` installer) | **Excluded** — never promise OCR or native installers |

---

## 4. Existing URL Inventory (`https://sampanote.ir/`, Verified `2026-12-11`)

*Note: HTTP `200` + `index, follow` + `sitemap.xml` presence confirms server crawlability, **not** Google Search Console indexation (GSC access unavailable).*

| URL | Status | HTTP / Robots | Format | Current Main Topic | Adequacy & Overlap Assessment |
|---|---|---|---|---|---|
| `/` | Existing and verified | `200` / `index, follow` (SSR `#root` fallback active) | Product Studio Landing | Full Sampa Note overview & FAQs | Adequate for brand/broad discovery; must avoid stealing `جزوه نویسی آنلاین` from `/jozve-nevisi` |
| `/features` | Existing and verified | `200` / `index, follow` (Static HTML) | Feature Directory | Complete capability overview | Adequate directory; acts as internal hub |
| `/jozve-nevisi` | Existing and verified | `200` / `index, follow` (Static HTML) | Product Landing | Online Persian note-taking & A4 structure | Needs stronger differentiation from `/` & `/notebook` |
| `/ai` | Existing and verified | `200` / `index, follow` (Static HTML) | Product Landing | AI assistant, approval flow, key privacy | Should highlight Voice-to-Note & Tree Diagram entry points more prominently |
| `/pdf` | Existing and verified | `200` / `index, follow` (Static HTML) | Product Landing | Creating/exporting Persian A4 PDFs | Adequate; keep import-annotation tutorials in blog |
| `/notebook` | Existing and verified | `200` / `index, follow` (Static HTML) | Product Landing | Digital notebook & subject/chapter organization | Overlaps slightly with `/jozve-nevisi`; narrow strictly to *organization/multi-subject digital notebook* |
| `/faq` | Existing and verified | `200` / `index, follow` (Static HTML) | FAQ | Product, privacy, export, pricing FAQ | Adequate |
| `/about` | Existing and verified | `200` / `index, follow` (Static HTML) | Brand | Mission & `aghasalar.ir` publisher | Adequate |
| `/blog` | Existing and verified | `200` / `index, follow` (Static HTML) | Editorial Index | Lists 6 published articles | Adequate |
| `/blog/behtarin-barname-jozve-nevisi` | Existing and verified | `200` / `index, follow` | Comparison | Best note-taking apps for students | Needs update to include Iranian AI rivals (`larastudy`, `nakhoondam`) |
| `/blog/neveshtan-rooy-pdf-farsi` | Existing and verified | `200` / `index, follow` | Tutorial | Writing/highlighting on Persian PDFs | Adequate (honest no-OCR framing) |
| `/blog/jaygozin-goodnotes-windows` | Existing and verified | `200` / `index, follow` | Comparison | Goodnotes alternatives for Windows | Adequate |
| `/blog/kholase-nevisi-ba-hoosh-masnooi` | Existing and verified | `200` / `index, follow` | Tutorial | AI note-taking & summarizing workflow | Adequate |
| `/blog/tabdil-seda-be-jozve` | Existing and verified | `200` / `index, follow` | Tutorial | Lecture audio to structured Persian notes | High priority; add stronger visual/step CTA to `/signup` |
| `/blog/jozve-nevisi-tablet-qalam` | Existing and verified | `200` / `index, follow` | Tutorial | Browser stylus note-taking on tablet/laptop | Adequate |
| `/help` & `/help/*` (15) | Existing and verified | `200` / `index, follow` (SSR `#root` fallback active) | Docs | In-product documentation | Support role; link up to commercial product pages |
| `/signup` | Existing and verified | `200` / `index, follow` (SPA) | Conversion | Free account registration | Adequate conversion endpoint |
| `/login` | Existing and verified | `200` / `index, follow` (SPA) | Utility Auth | Account sign-in | Recommend `noindex` in Phase 02 to keep thin auth page out of index |

---

## 5. Consolidated Master Keyword Database (Semantically Deduplicated)

*All numeric volumes are `Unknown — requires external validation` (no external Keyword Planner / GSC / Ahrefs data available).*

| # | Primary Keyword | Secondary Keywords (Variants) | Search Intent | User Need | Product Fit | Demand Evidence | SERP Evidence | Competition Assessment | Existing Target URL | Recommended Target URL | Cannibalization Risk | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `جزوه نویسی آنلاین` | `جزوهنویسی آنلاین`، `سایت جزوه نویسی`، `ساخت جزوه آنلاین`، `جزوه ساز آنلاین` | Transactional / Tool | Write structured Persian notes in browser without installing software | High | Indirect (SERP listicles & typing agencies) | Strong | Low–Medium (no dominant Persian A4 SaaS) | `/jozve-nevisi` | `/jozve-nevisi` | Medium (with `/`) | **Target** | High |
| 2 | `ساخت جزوه با هوش مصنوعی` | `جزوه نویسی با هوش مصنوعی`، `هوش مصنوعی جزوه نویس`، `جزوه ساز هوش مصنوعی`، `سایت ساخت جزوه با هوش مصنوعی` | Transactional / Commercial | Turn raw text/sources into structured study notes via AI | High | Indirect (`larastudy`, `nakhoondam`, `zoomit`) | Strong | Medium–High (`larastudy.com`, `nakhoondam.com`) | `/ai` | `/ai` | Low | **Target** | High |
| 3 | `تبدیل متن به جزوه` | `تبدیل متن به جزوه با هوش مصنوعی`، `هوش مصنوعی تبدیل جزوه` | Transactional / Tool | Paste textbook/transcript text and get formatted study blocks | High | Indirect (AI study SERPs) | Partial | Low–Medium | `/ai` | `/ai` | Medium (with `/blog/kholase...`) | **Target** | Medium |
| 4 | `تبدیل ویس به جزوه` | `تبدیل صدای استاد به جزوه`، `تبدیل فایل صوتی به جزوه با هوش مصنوعی`، `پیاده سازی صوت کلاس با هوش مصنوعی` | Transactional / Tool | Upload lecture recording and receive clean Persian notes | High | Indirect (`larastudy`, `nakhoondam`, `lobbe`, `myket`) | Strong | Medium–High (`larastudy`, `nakhoondam`, `lobbe`) | `/blog/tabdil-seda-be-jozve` | `/blog/tabdil-seda-be-jozve` -> `/ai` | Low | **Target** | High |
| 5 | `خلاصه کردن صدای کلاس` | `تبدیل صدای کلاس به متن`، `تبدیل پادکست یا جلسه به جزوه فارسی` | Informational / Tool | Summarize recorded lecture audio | High | Unknown | Partial | Low–Medium | `/blog/tabdil-seda-be-jozve` | `/blog/tabdil-seda-be-jozve` | Low | **Support** | Medium |
| 6 | `تبدیل صوت به متن فارسی` | `تبدیل ویس به متن فارسی آنلاین` | Transactional / Tool | Raw Persian speech-to-text transcription | Medium | Indirect (`eboo`, `iotype`, `amerandish`) | Strong | High (specialized STT tools) | None | `/blog/tabdil-seda-be-jozve` (secondary) | Low | **Deprioritize** | Medium |
| 7 | `ساخت جزوه PDF` | `ساخت PDF فارسی`، `ساخت جزوه A4 آنلاین`، `خروجی PDF قابل چاپ`، `ویرایشگر متن فارسی آنلاین با خروجی PDF` | Transactional / Tool | Author Persian notes with proper RTL & export print-ready A4 PDF | High | Indirect (`pdfmaker.ir`, `eboo.ir`) | Strong | Medium (`pdfmaker.ir` lacks study blocks) | `/pdf` | `/pdf` | Medium (with `/blog/neveshtan...`) | **Target** | High |
| 8 | `صفحه بندی جزوه` | `قالب جزوه درسی آماده`، `ساخت جلد جزوه آنلاین`، `اضافه کردن فهرست مطالب به جزوه` | Informational / Tool | Format A4 margins, headers, cover, and TOC | High | Indirect (`nebeshteh`, `parsiantez`) | Partial | Low (Word/InDesign tutorials only) | `/pdf` | `/pdf` | Low | **Target** | Medium |
| 9 | `تبدیل متن به PDF فارسی` | `ساخت فایل PDF آنلاین` | Transactional / Tool | Quick plain-text-to-PDF conversion | Medium | Indirect (`eboo`, `aspose`) | Strong | High (commodity converters) | `/pdf` | `/pdf` (secondary) | Low | **Deprioritize** | Medium |
| 10 | `ساخت فایل Word فارسی آنلاین` | — | Transactional / Tool | Export online notes to editable Word format | Medium | Unknown | Insufficient | Medium | `/pdf` | `/features` / `/help/export` | Low | **Support** | Low |
| 11 | `نوشتن روی PDF فارسی` | `نوشتن روی PDF در مرورگر`، `چگونه روی فایل PDF بنویسیم`، `حاشیه نویسی روی اسلاید و جزوه PDF` | Informational / Tool | Import text-based PDF and annotate with pen/highlighter | Medium (no OCR) | Indirect (`soft98`, `alocom`, `parsanme`) | Strong | Medium (Xodo, Drawboard, Notein) | `/blog/neveshtan-rooy-pdf-farsi` | `/blog/neveshtan-rooy-pdf-farsi` | Low | **Target** | Medium |
| 12 | `جزوه نویسی با قلم` | `جزوه نویسی با تبلت`، `برنامه جزوه نویسی با قلم`، `نوشتن با قلم در مرورگر`، `برنامه نوشتن با قلم نوری` | Commercial / Tool | Write with stylus on tablet/laptop/browser | High | Indirect (`farsroid`, `pocketnote`, `parsanme`) | Strong | Medium (Samsung Notes, Notein) | `/blog/jozve-nevisi-tablet-qalam` | `/blog/jozve-nevisi-tablet-qalam` | Low | **Target** | Medium |
| 13 | `جایگزین Goodnotes برای ویندوز` | `بهترین جایگزین Goodnotes` | Commercial Comparison | Windows/browser alternative to iPad Goodnotes | Medium (no OCR) | Indirect (`reddit`, `pocketnote`) | Partial | Low–Medium | `/blog/jaygozin-goodnotes-windows` | `/blog/jaygozin-goodnotes-windows` | Low | **Support** | Medium |
| 14 | `دفتر دیجیتال دانشجویی` | `دفتر دیجیتال`، `دفترچه جزوه آنلاین`، `داشبورد مدیریت جزوه های درسی`، `ذخیره خودکار جزوه آنلاین` | Commercial Investigation | Organize multi-subject semester notes in one digital notebook | High | Indirect | Partial | Low–Medium | `/notebook` | `/notebook` | Medium (with `/jozve-nevisi`) | **Target** | Medium |
| 15 | `یادداشت برداری آنلاین` | `نوت برداری آنلاین`، `یادداشت برداری دیجیتال` | Transactional / Tool | Lightweight cloud note-taking | Medium | Indirect (`Notion`, `Keep`) | Strong | High | `/notebook` | `/notebook` (secondary) | Low | **Deprioritize** | Medium |
| 16 | `بهترین برنامه جزوه نویسی فارسی` | `برنامه جزوه نویسی`، `نرم افزار جزوه نویسی`، `بهترین ابزار ساخت جزوه`، `مقایسه نرم افزارهای جزوه نویسی`، `نرم افزار جزوه نویسی برای لپ تاپ` | Commercial Investigation | Compare note-taking software for Persian students | High | Indirect (`myket`, `zoomit`, `soft98`) | Strong | Medium–High | `/blog/behtarin-barname-jozve-nevisi` | `/blog/behtarin-barname-jozve-nevisi` | Low | **Target** | High |
| 17 | `جایگزین Word برای جزوه نویسی` | `جایگزین Notion فارسی`، `جایگزین OneNote آنلاین`، `جایگزین Canva برای ساخت جزوه` | Commercial Comparison | Escape Word RTL/layout pain or Notion/OneNote limits | High | Unknown (indirect pain) | Insufficient | Low | `/blog/behtarin-barname-jozve-nevisi` | `/blog/behtarin-barname-jozve-nevisi` | Low | **Support** | Medium |
| 18 | `خلاصه نویسی با هوش مصنوعی` | `خلاصه نویسی جزوه با هوش مصنوعی`، `بهترین سایت خلاصه نویسی متن فارسی`، `تولید خلاصه درس برای شب امتحان` | Informational / Tool | Summarize long texts/lessons | High | Indirect (`zoomit`, `nabeghestudio`) | Strong | High (ChatGPT wrappers) | `/blog/kholase-nevisi-ba-hoosh-masnooi` | `/blog/kholase-nevisi-ba-hoosh-masnooi` | Low | **Support** | Medium |
| 19 | `ساخت فلش کارت با هوش مصنوعی` | `تولید نمونه سوال با هوش مصنوعی`، `ساخت سوال تستی از متن با هوش مصنوعی` | Transactional / Tool | Generate Q&A flashcards or exam questions from notes | High | Indirect (`gapgpt`, `mindomax`, `myket`) | Strong | Medium (NotebookLM, RemNote) | `/ai` | `/ai` + `/blog/kholase-nevisi-ba-hoosh-masnooi` | Low | **Support** | Medium |
| 20 | `ساخت نمودار درختی با هوش مصنوعی` | `رسم نمودار درختی آنلاین فارسی` | Transactional / Tool | Create editable Persian tree diagrams from text | High | Indirect (`sariasan`, `youtube`) | Partial | Low–Medium | `/features` | `/ai` (and optional guide) | Low | **Target** | Medium |
| 21 | `جزوه نویسی گروهی آنلاین` | `همکاری در نوشتن جزوه`، `اشتراک گذاری جزوه با دانشجویان`، `جزوه نویسی گروهی دانشجویان`، `چطور جزوه گروهی بنویسیم` | Transactional / Workflow | Co-author & review class notes with classmates | High | Indirect (`exums.ir`, `medofast.ir`) | Partial | Low (no dedicated Iranian SaaS observed) | `/help/collaboration` | **Proposed:** `/blog/jozve-nevisi-goroohi-online` | Low | **Target** | High |
| 22 | `جزوه نویسی پزشکی` | `بهترین برنامه جزوه نویسی برای دانشجویان پزشکی` | Niche Commercial | Medical lecture audio + callouts + compare tables + group notes | High | Indirect (`exums.ir`, `medofast.ir`) | Partial | Low–Medium | None | **Proposed:** `/blog/jozve-nevisi-pezeshki-va-mohandesi` | Low | **Support** | Medium |
| 23 | `جزوه نویسی مهندسی با فرمول` | `تایپ فرمول ریاضی آنلاین فارسی`، `نحوه تایپ جزوه با فرمول و شکل` | Niche Tool | Write KaTeX math formulas smoothly inside RTL Persian notes | High | Unknown | Insufficient | Low | `/features` | **Proposed:** `/blog/jozve-nevisi-pezeshki-va-mohandesi` | Low | **Support** | Low |
| 24 | `ساخت جزوه کلاسی برای معلمان` | `پلتفرم جزوه نویسی دانشگاهی`، `سایت ساخت جزوه درسی`، `جزوه نویسی حرفه ای`، `ساخت جزوه با کادر نکته و مثال` | Commercial / Niche | Teachers/educators creating structured handouts & quizzes | High | Unknown | Insufficient | Low | `/jozve-nevisi` | `/jozve-nevisi` | Low | **Support** | Low |
| 25 | `جزوه نویسی فارسی` | `چگونه جزوه خوب بنویسیم`، `چرا متن فارسی در PDF به هم میریزد` | Informational | Solve Persian RTL formatting & note structure | High | Indirect | Partial | Low–Medium | `/jozve-nevisi` | `/jozve-nevisi` & `/pdf` | Low | **Support** | Medium |
| 26 | `سمپا نوت` | `Sampa Note`، `ورود به سمپا نوت`، `امکانات سمپا نوت`، `قیمت سمپا نوت` | Navigational / Brand | Reach Sampa Note, sign in, or check features/FAQ | High | Verified (owned brand) | Strong | Low | `/` | `/` (brand), `/features`, `/faq` | Low | **Target (Defend)** | High |
| 27 | `ویرایش PDF فارسی` | `تبدیل عکس به جزوه با هوش مصنوعی`، `تبدیل جزوه دست نویس به تایپی` | Transactional | Full OCR / native vector PDF editing | **Low (Unsupported)** | Indirect | Strong | High | None | **None** | N/A | **Avoid** | High |
| 28 | `جایگزین نخوندم` | `برنامه یادداشت برداری فارسی بدون تحریم`، `سایت شبیه NotebookLM فارسی` | Commercial Alt | Brand-switch or sanctions-free query | Medium | Unknown | Insufficient | Low | None | Mention inside `/blog/behtarin-barname-jozve-nevisi` only | Low | **Deprioritize** | Low |

---

## 6. Final Keyword Clusters

1. **Online Persian Note-Taking (`/jozve-nevisi`):** `جزوه نویسی آنلاین`, `سایت جزوه نویسی`, `ساخت جزوه آنلاین`, `جزوه نویسی فارسی`, `جزوه ساز آنلاین`.
2. **AI Note Drafting & Study Tools (`/ai` + `/blog/kholase-nevisi-ba-hoosh-masnooi`):** `ساخت جزوه با هوش مصنوعی`, `تبدیل متن به جزوه`, `خلاصه نویسی با هوش مصنوعی`, `ساخت فلش کارت با هوش مصنوعی`, `ساخت نمودار درختی با هوش مصنوعی`.
3. **Audio-to-Note Studio (`/blog/tabdil-seda-be-jozve` -> `/ai`):** `تبدیل ویس به جزوه`, `تبدیل صدای استاد به جزوه`, `خلاصه کردن صدای کلاس`.
4. **Persian A4 PDF & Layout (`/pdf`):** `ساخت جزوه PDF`, `ساخت PDF فارسی`, `صفحه بندی جزوه`, `ساخت جزوه A4 آنلاین`, `خروجی PDF قابل چاپ`.
5. **Digital Notebook & Browser Pen (`/notebook` + `/blog/jozve-nevisi-tablet-qalam` + `/blog/neveshtan-rooy-pdf-farsi` + `/blog/jaygozin-goodnotes-windows`):** `دفتر دیجیتال دانشجویی`, `جزوه نویسی با قلم`, `نوشتن روی PDF فارسی`, `جایگزین Goodnotes برای ویندوز`.
6. **Group Collaboration & Academic Niches (Proposed `/blog/jozve-nevisi-goroohi-online` + `/blog/jozve-nevisi-pezeshki-va-mohandesi`):** `جزوه نویسی گروهی آنلاین`, `جزوه نویسی پزشکی`, `جزوه نویسی مهندسی با فرمول`.
7. **Software Comparison Hub (`/blog/behtarin-barname-jozve-nevisi`):** `بهترین برنامه جزوه نویسی فارسی`, `جایگزین Word برای جزوه نویسی`, `مقایسه نرم افزارهای جزوه نویسی`.

---

## 7. Architectural Decisions & URL-to-Keyword Mapping

### Explicit Architectural Resolutions
1. **Homepage `/` vs `/jozve-nevisi`:**
   - `/` owns **broad brand + multi-capability studio discovery** (`سمپا نوت — دفترچه و جزوه‌نویس فارسی با هوش مصنوعی`) and links clearly down to all 4 core product pillars (`/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`).
   - `/jozve-nevisi` owns the **specific transactional/category intent** (`جزوه نویسی آنلاین`, `سایت جزوه نویسی`, `ساخت جزوه آنلاین`).
2. **`/ai` vs AI Blog Articles:**
   - `/ai` owns **tool/product intent** (`ساخت جزوه با هوش مصنوعی`, `هوش مصنوعی جزوه نویس`, approval workflow, API key vault, Voice-to-Note & Tree Diagram capabilities).
   - `/blog/kholase-nevisi-ba-hoosh-masnooi` and `/blog/tabdil-seda-be-jozve` own **how-to workflow intent** (`خلاصه نویسی با هوش مصنوعی فارسی`, `تبدیل ویس به جزوه`) and funnel readers to `/ai` and `/signup`.
3. **`/pdf` vs PDF Blog Articles:**
   - `/pdf` owns **creating, paginating, and exporting A4 Persian PDFs** (`ساخت جزوه PDF`, `صفحه بندی جزوه`).
   - `/blog/neveshtan-rooy-pdf-farsi` owns **importing text-based PDFs and annotating with pen/highlighter** (explicitly stating no OCR).
4. **`/notebook` vs `/jozve-nevisi`:**
   - Distinct roles justify keeping both: `/jozve-nevisi` focuses on **authoring a structured A4 handout/note**, whereas `/notebook` is narrowed to **organizing an entire semester's digital notebook** (subjects, chapters, tags, global search, trash/version recovery).
5. **`/features` vs Dedicated Feature Pages:**
   - `/features` remains the **complete capability directory** (`امکانات سمپا نوت`). Do **not** spin up thin standalone product pages for every individual editor block; use focused blog guides only where distinct search intent exists (e.g., group collaboration).

---

## 8. New-Page Recommendations

| Proposed URL (NEW) | Classification | Primary Keyword | Secondary Keywords | Intent | Justification & Existing Links | Cannibalization Risk | Required Assets | Verifiable Capabilities? |
|---|---|---|---|---|---|---|---|---|
| `/blog/jozve-nevisi-goroohi-online` | **Essential** | `جزوه نویسی گروهی آنلاین` | `همکاری در نوشتن جزوه`، `اشتراک گذاری جزوه با دانشجویان` | Transactional / Workflow | SERP shows only manual Telegram/Google Docs workflows; Sampa has Yjs + Proposals. Link from `/features`, `/jozve-nevisi`, `/help/collaboration`. | Low (replaces no product page; complements `/help/collaboration` docs) | Screenshots of Group UI + Proposal review diff | **Yes** |
| `/blog/jozve-nevisi-pezeshki-va-mohandesi` | **Valuable but not urgent** | `جزوه نویسی پزشکی` | `جزوه نویسی مهندسی با فرمول`، `بهترین برنامه جزوه نویسی برای دانشجویان پزشکی` | Niche Informational / Commercial | Consolidates medical (audio + callouts + compare matrix) & engineering (KaTeX + tree diagrams) niches into one substantive academic guide instead of two thin posts. Link from `/jozve-nevisi`, `/ai`, `/blog/tabdil-seda-be-jozve`. | Low | Screenshots of Physiology booklet + KaTeX + Tree diagram | **Yes** |
| Separate `tree-diagram` landing page | **Optional** | `ساخت نمودار درختی با هوش مصنوعی` | `رسم نمودار درختی آنلاین فارسی` | Tool | Currently better served by enriching `/ai` & `/features` + linking to the new STEM/Medical article first before creating a dedicated page. | Medium (with `/ai`) | TreeDiagramBuilder screenshot | **Yes** |
| Standalone `جایگزین Word` / `جایگزین نخوندم` / `بدون تحریم` pages | **Not recommended** | — | — | Comparison | Would create thin, repetitive comparison pages; serve inside `/blog/behtarin-barname-jozve-nevisi` instead. | High | — | — |

---

## 9. Cannibalization Matrix

| Potentially Overlapping Pair | Shared Keywords | Intended Intent Difference | Primary Owner | Content Repositioning Needed | Connecting Internal Links |
|---|---|---|---|---|---|
| `/` ↔ `/jozve-nevisi` | `جزوه نویسی آنلاین`، `جزوه نویسی فارسی` | `/` = Brand & full studio overview; `/jozve-nevisi` = Category tool intent | `/jozve-nevisi` owns `جزوه نویسی آنلاین`; `/` owns `سمپا نوت` | Keep `/` focused on multi-pillar overview; avoid duplicating `/jozve-nevisi` H1/copy | `/` -> `/jozve-nevisi` («نوشتن جزوهٔ فارسی») |
| `/ai` ↔ `/blog/kholase-nevisi-ba-hoosh-masnooi` & `/blog/tabdil-seda-be-jozve` | `ساخت جزوه با هوش مصنوعی`، `تبدیل ویس به جزوه` | `/ai` = Product capability page; Blog = Step-by-step workflow tutorials | `/ai` owns `ساخت جزوه با هوش مصنوعی`; Blog owns `خلاصه نویسی` & `تبدیل ویس به جزوه` | Ensure `/ai` links to both tutorials; tutorials CTA back to `/ai` & `/signup` | Bidirectional contextual links |
| `/pdf` ↔ `/blog/neveshtan-rooy-pdf-farsi` | `PDF فارسی`، `جزوه PDF` | `/pdf` = Creating/exporting A4 PDFs; Blog = Importing & pen-annotating existing PDFs | `/pdf` owns `ساخت جزوه PDF`; Blog owns `نوشتن روی PDF فارسی` | Keep import/OCR-limitation nuance clear on both | `/pdf` <-> `/blog/neveshtan-rooy-pdf-farsi` |
| `/notebook` ↔ `/jozve-nevisi` | `جزوه`، `یادداشت برداری` | `/notebook` = Multi-subject organization & search; `/jozve-nevisi` = A4 authoring | `/notebook` owns `دفتر دیجیتال دانشجویی` | Narrow `/notebook` copy around subjects, chapters, tags, search, and version safety | `/notebook` <-> `/jozve-nevisi` |
| `/features` ↔ `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook` | Product capabilities | `/features` = Directory hub; Subpages = Deep intent owners | `/features` owns `امکانات سمپا نوت` | Keep `/features` concise per section and link out to each pillar page | `/features` -> all 4 pillar pages |
| `/blog/jozve-nevisi-tablet-qalam` ↔ `/blog/jaygozin-goodnotes-windows` | `قلم`، `تبلت` | Stylus workflow vs Windows Goodnotes comparison | `/blog/jozve-nevisi-tablet-qalam` owns `جزوه نویسی با قلم`; Goodnotes post owns `جایگزین Goodnotes برای ویندوز` | Cross-link without duplicating Goodnotes comparison table | Bidirectional links |

---

## 10. Prioritized Opportunity Lists

*(Dimensions scored `0–5` separately; no artificial 95–100 score inflation.)*

### Priority A — Strongest SEO Opportunities (Reasonable Demand Evidence + High Fit + Realistic SERP)
1. **`جزوه نویسی آنلاین` (`/jozve-nevisi`)** — Fit: 5 | Demand: 4 | SERP Opp: 4 | Conversion: 5 | Confidence: **High**
2. **`ساخت جزوه PDF` & `صفحه بندی جزوه` (`/pdf`)** — Fit: 5 | Demand: 4 | SERP Opp: 4 | Conversion: 5 | Confidence: **High**
3. **`تبدیل ویس به جزوه` (`/blog/tabdil-seda-be-jozve`)** — Fit: 5 | Demand: 4 | SERP Opp: 3 | Conversion: 5 | Confidence: **High**
4. **`بهترین برنامه جزوه نویسی فارسی` (`/blog/behtarin-barname-jozve-nevisi`)** — Fit: 5 | Demand: 4 | SERP Opp: 3 | Conversion: 5 | Confidence: **High**
5. **`جزوه نویسی گروهی آنلاین` (Proposed `/blog/jozve-nevisi-goroohi-online`)** — Fit: 5 | Demand: 3 | SERP Opp: 5 | Conversion: 5 | Confidence: **High**

### Priority B — Strategic Opportunities (Strong Differentiation, Insufficient/Indirect Demand Evidence)
1. **`ساخت نمودار درختی با هوش مصنوعی` (`/ai` + `/features`)** — Fit: 5 | Demand: 2 | SERP Opp: 4 | Conversion: 4 | Confidence: **Medium**
2. **`جزوه نویسی با قلم` / `نوشتن با قلم در مرورگر` (`/blog/jozve-nevisi-tablet-qalam`)** — Fit: 5 | Demand: 3 | SERP Opp: 4 | Conversion: 4 | Confidence: **Medium**
3. **`دفتر دیجیتال دانشجویی` (`/notebook`)** — Fit: 5 | Demand: 2 | SERP Opp: 4 | Conversion: 4 | Confidence: **Medium**
4. **`جزوه نویسی پزشکی` & `جزوه نویسی مهندسی با فرمول` (Proposed `/blog/jozve-nevisi-pezeshki-va-mohandesi`)** — Fit: 5 | Demand: 2 | SERP Opp: 4 | Conversion: 4 | Confidence: **Medium**

### Priority C — Long-Term Opportunities (High Competition or Requires Authority Growth)
1. **`ساخت جزوه با هوش مصنوعی` (`/ai`)** — High fit & demand, but fierce direct competition (`larastudy.com`, `nakhoondam.com`).
2. **`خلاصه نویسی با هوش مصنوعی` & `ساخت فلش کارت با هوش مصنوعی`** — Competes with ChatGPT, NotebookLM, RemNote.
3. **`تبدیل صوت به متن فارسی` & `ساخت فایل PDF آنلاین`** — Commodity/utility SERPs (`eboo`, `iotype`, `pdfmaker`).

### Do-Not-Target List
- `ویرایش PDF فارسی` (full vector editing), `تبدیل عکس به جزوه با هوش مصنوعی`, `تبدیل جزوه دست نویس به تایپی`, `دانلود اپلیکیشن اندروید/ویندوز سمپا نوت` (**unsupported**).
- `جایگزین نخوندم`, `برنامه یادداشت برداری فارسی بدون تحریم`, standalone spelling variants (`جزوهنویسی آنلاین`).

---

## 11. Internal Linking Architecture

| Source URL | Destination URL | Suggested Persian Anchor Text | Why Useful to User | Destination Status |
|---|---|---|---|---|
| `/` | `/jozve-nevisi` | `آشنایی با ویرایشگر جزوه‌نویسی A4` | Moves broad visitors to core authoring workflow | Existing |
| `/` | `/ai` | `ساخت جزوه و تبدیل صدا با هوش مصنوعی` | Highlights AI + Voice differentiators | Existing |
| `/` | `/pdf` | `خروجی PDF و Word با صفحه‌بندی دقیق` | Answers print/export reliability concerns | Existing |
| `/features` | `/blog/jozve-nevisi-goroohi-online` | `راهنمای جزوه‌نویسی گروهی و بررسی پیشنهادها` | Shows real academic team workflow | Proposed |
| `/ai` | `/blog/tabdil-seda-be-jozve` | `آموزش تبدیل صدای استاد به جزوهٔ مرتب` | Concrete audio-to-note tutorial | Existing |
| `/ai` | `/blog/kholase-nevisi-ba-hoosh-masnooi` | `راهنمای خلاصه‌برداری و ساخت فلش‌کارت درسی` | Shows safe preview/approval workflow | Existing |
| `/pdf` | `/blog/neveshtan-rooy-pdf-farsi` | `نحوهٔ ورود PDF و علامت‌گذاری با قلم` | Clarifies text-PDF import vs export | Existing |
| `/blog/*` (all) | `/signup` | `ساخت حساب رایگان و شروع جزوه‌نویسی` | Primary conversion action | Existing |
| `/help/collaboration` | `/blog/jozve-nevisi-goroohi-online` | `راهنمای کاربردی جزوه‌نویسی گروهی دانشگاهی` | Connects docs to editorial guide | Proposed |

---

## 12. Unsupported or Rejected Keywords
- **Unsupported Capabilities:** `تبدیل عکس به جزوه با هوش مصنوعی`, `تبدیل جزوه دست نویس به تایپی` (no OCR), `ویرایش PDF فارسی` (no full PDF vector editor), `دانلود برنامه ویندوز/اندروید سمپا نوت` (web-only/PWA).
- **Low-Evidence / Thin Variants Rejected as Separate Pages:** `جایگزین نخوندم`, `برنامه یادداشت برداری فارسی بدون تحریم`, `جزوهنویسی آنلاین`, `دفترچه جزوه آنلاین`, `قیمت سمپا نوت` (answered on `/faq`).

---

## 13. Remaining Research Limitations
1. **No Google Search Console (GSC) data:** Actual impressions, clicks, CTR, and indexation status of `sampanote.ir` URLs are unknown.
2. **No Keyword Planner / Ahrefs / Semrush volume data:** Monthly search volumes remain `Unknown — requires external validation`.
3. **Grounded SERP summaries vs. raw Iran 1–10 HTML:** Competition estimates are qualitative and should be cross-checked once GSC data accumulates.

---

## 14. Decisions Required Before Phase 02
1. **GSC Verification:** Connect `sampanote.ir` to Google Search Console so Phase 02 optimization prioritizes pages with real impressions.
2. **Approve Proposed New Articles:** Confirm creation of the **1 Essential** article (`/blog/jozve-nevisi-goroohi-online`) and **1 Valuable** academic article (`/blog/jozve-nevisi-pezeshki-va-mohandesi`).
3. **Approve `/login` Indexation Policy:** Confirm setting `/login` to `noindex, follow` (while keeping `/signup` indexable) to avoid indexing a thin auth form.
4. **Approve `/behtarin-barname-jozve-nevisi` Update:** Confirm adding factual comparison rows for `larastudy.com` and `nakhoondam.com`.
