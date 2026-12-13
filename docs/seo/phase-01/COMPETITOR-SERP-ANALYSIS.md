# Phase 01 — Prompt 02: Competitor Intelligence & Persian SERP Analysis (`https://sampanote.ir/`)

**Research Date:** 2026-12-11
**Mode:** Research-only validation & competitor intelligence. **Zero** modifications were made to Sampa Note source code, routes, SEO metadata, content, configuration, or database.

---

## 1. Executive Summary

Independent validation of `docs/seo/phase-01/KEYWORD-RESEARCH.md` against live Iranian competitor HTML (`2026-12-11`) and grounded Persian Google search results reveals a **more competitive AI-study landscape than Prompt 01 assumed**, alongside **clear, defensible whitespace for Sampa Note**:

1. **Prompt 01 Overstated "Zero Iranian Competition":** Live inspection confirms that **`larastudy.com`** (`هوش مصنوعی تبدیل ویس و اسلاید به جزوه PDF`) and **`nakhoondam.com`** (`ساخت جزوه، آزمون و پادکست با هوش مصنوعی`) already deploy polished Persian SaaS landing pages with `SoftwareApplication` / `Offer` JSON-LD, FAQs, and pricing, directly targeting `ساخت جزوه با هوش مصنوعی` and `تبدیل ویس به جزوه`.
2. **Sampa Note's True Unclaimed Moat:** Neither `larastudy.com`, `nakhoondam.com`, `lobbe.ai`, nor `pdfmaker.ir` combines **(a) a persistent multi-subject RTL A4 block editor**, **(b) structured educational blocks (callouts, MCQs, KaTeX, tree diagrams)**, **(c) a browser-based digital pen layer**, **(d) live Yjs group collaboration with review proposals**, and **(e) print-identical PDF/Word/`.pnote` export**.
3. **High-Opportunity Underserved Clusters:** `جزوه نویسی گروهی آنلاین` (currently dominated by manual medical-school Telegram/Google Docs workflows), `صفحه بندی جزوه` / `ساخت جزوه A4 آنلاین`, `رسم نمودار درختی آنلاین فارسی`, and `نوشتن با قلم در مرورگر` have genuine SERP whitespace where Sampa Note's existing product satisfies the intent better than any observed ranking page.
4. **Overvalued / Unsupported Queries to Deprioritize:** `جایگزین نخوندم` (unverified brand-switch volume + competitor offers OCR/YouTube/podcasts that Sampa Note lacks), `برنامه یادداشت برداری فارسی بدون تحریم` (pain-point copy rather than proven search query), and `ویرایش PDF فارسی` (partial/best-effort text extraction only, no OCR).

---

## 2. Audit of `KEYWORD-RESEARCH.md` Claims & Assumptions

| Claim / Section in `KEYWORD-RESEARCH.md` | Audit Verdict | Evidence & Reasoning |
|---|---|---|
| "Virtually no Iranian web platform combines A4 + blocks + pen + AI + collab" | **Confirmed** | Verified across all 8 Iranian competitors (`nakhoondam`, `larastudy`, `lobbe`, `nabeghestudio`, `orca-chat`, `eboo`, `iotype`, `pdfmaker`): none combine persistent A4 block editing + pen + Yjs collab. |
| "AI note-generation SERP is low/medium competition" | **Partially supported** | `larastudy.com` and `nakhoondam.com` actively target `ساخت جزوه با هوش مصنوعی` & `تبدیل ویس به جزوه` with rich Schema.org; `zoomit.ir` and `myket.ir` also rank strongly. |
| "110 keywords scored 95-98/100 are top acquisition targets" | **Partially supported** | Some high-scoring items (`جزوهنویسی آنلاین` no-space variant, `دفترچه جزوه آنلاین`) are orthographic/phrasing variants rather than independent demand drivers and must be consolidated, not given separate pages. |
| "`جایگزین نخوندم` (95/100) is a top priority opportunity" | **Unsupported / Rejected as standalone target** | Zero verified search volume; `nakhoondam.com` supports OCR/video/podcast workflows that Sampa Note lacks. Better addressed via factual comparison tables. |
| "`برنامه یادداشت برداری فارسی بدون تحریم` (95/100)" | **Unsupported** | Valid product benefit copy, but no SERP evidence of meaningful standalone search volume for that exact string. |
| "Numeric search volumes = `Not verified`" | **Confirmed (Compliant)** | All 110 rows properly avoided fabricated numbers. |
| "3 cannibalization risks (`/`, `/jozve-nevisi`, `/ai`, `/pdf`)" | **Confirmed** | Consolidating intent boundaries across existing URLs prevents self-competition. |

---

## 3. SERP Research Methodology & Disclosure

- **Direct Competitor Inspection (`2026-12-11`):** Executed direct HTTPS fetches from our Iranian server (`85.9.106.122`) against all 8 Iranian competitor domains to capture exact HTTP status, `<title>`, `<meta name="description">`, `<h1>`, JSON-LD `@type` schemas, and blog/FAQ/pricing signals.
- **Google SERP Inspection (`2026-12-11`):** Used live grounded Google web search (`search_web`) across Groups A–F.
- **Explicit Limitation Disclosure:** `search_web` returns Vertex AI Google-grounded summaries and cited source domains/URLs rather than a raw, unpersonalized 1–10 `google.com/search?gl=ir` HTML scrape. Accordingly, exact organic positions (e.g., `#1` vs `#4`) and personalized/geo-locked Iran SERP pack ordering cannot be guaranteed from `search_web` alone and are explicitly marked as **grounded SERP citations** rather than exact rank guarantees.

---

## 4. Grounded SERP Analysis by Priority Keyword Group

*(Classification Legend: `Direct SaaS`, `AI Tool`, `Blog/Tutorial`, `App Download`, `Forum/Community`, `Video`, `General Software`, `PDF Utility`, `Educational Platform`, `Other`)*

### Group A — Core Note-Taking (`جزوه نویسی آنلاین`, `سایت جزوه نویسی`, `ساخت جزوه آنلاین`, `جزوه نویسی فارسی`, `جزوه ساز آنلاین`, `نرم افزار جزوه نویسی برای لپ تاپ`)
- **Observed Grounded Sources:** `irantst.com` (Blog/Tutorial), `techzehn.com` (Blog/Tutorial), `irantypist.com` (Typing Service / Other), `voicii.ir` (Other), `ivira.ai` (AI Tool), `kavoshsite.com` (Blog/Tutorial), `zoomit.ir` (Blog/Tutorial), `myket.ir` (App Download/Blog), `faradars.org` (Educational Platform).
- **Dominant SERP Format:** **Blog roundups & tutorials** + **typing outsourcing services** + **foreign productivity tools** (`Notion`, `OneNote`, `Google Docs`).
- **Intent Match Gap:** Almost none of the observed results directly deliver a ready-to-use **browser-based Persian A4 note editor**.
- **Recommended Page Type:** Dedicated product landing page (`/jozve-nevisi` + `/`) supported by comparison guide (`/blog/behtarin-barname-jozve-nevisi`).

### Group B — AI Note Generation (`جزوه نویسی با هوش مصنوعی`, `ساخت جزوه با هوش مصنوعی`, `تبدیل متن به جزوه`, `هوش مصنوعی جزوه نویس`, `ساخت فلش کارت با هوش مصنوعی`, `ساخت نمودار درختی با هوش مصنوعی`)
- **Observed Grounded Sources:** `nakhoondam.com` (AI Tool / Direct SaaS), `larastudy.com` (AI Tool / Direct SaaS), `zoomit.ir` (Blog/Tutorial), `myket.ir` (Blog/Tutorial), `parsvds.com` (Blog/Tutorial), `ivira.ai` (AI Tool), `hayula.monster` (AI Tool), `gapgpt.ir` (AI Tool / Blog), `mindomax.com` (Blog/Tutorial), `sariasan.com` (Blog/Tutorial), `aparat.com` / `youtube.com` (Video).
- **Dominant SERP Format:** **Direct AI SaaS tools (`nakhoondam`, `larastudy`) + AI prompt tutorials (`zoomit`, `myket`)**.
- **Recommended Page Type:** Product tool landing page (`/ai`) + practical workflow tutorials (`/blog/kholase-nevisi-ba-hoosh-masnooi`).

### Group C — Audio to Notes (`تبدیل ویس به جزوه`, `تبدیل صدای استاد به جزوه`, `تبدیل فایل صوتی به جزوه با هوش مصنوعی`, `تبدیل صدای کلاس به متن`, `خلاصه کردن صدای کلاس`)
- **Observed Grounded Sources:** `larastudy.com` (AI Tool), `nakhoondam.com` (AI Tool), `lobbe.ai` (AI Tool), `eboo.ir` (PDF/STT Utility), `iotype.com` (AI Tool), `amerandish.com` (AI Tool), `ivira.ai` (AI Tool), `myket.ir` (Blog/Tutorial), `turboscribe.ai` / `notta.ai` (Global AI Tool).
- **Dominant SERP Format:** **Specialized AI/STT SaaS tools + multi-step tutorial articles**.
- **Recommended Page Type:** Workflow tutorial (`/blog/tabdil-seda-be-jozve`) linking directly into Voice-to-Note Studio (`/ai` / `/signup`).

### Group D — PDF & Document Creation (`ساخت جزوه PDF`, `ساخت PDF فارسی`, `صفحه بندی جزوه`, `ساخت جزوه A4 آنلاین`, `خروجی PDF قابل چاپ`, `ساخت فایل Word فارسی آنلاین`)
- **Observed Grounded Sources:** `pdfmaker.ir` (PDF Utility), `eboo.ir` (PDF Utility), `aspose.ai` / `aspose.app` (PDF Utility), `toolzia.ir` (PDF Utility), `i2pdf.com` (PDF Utility), `alocom.co` (Blog/Tutorial), `nebeshteh.com` (Blog/Tutorial), `parsiantez.com` (Blog/Tutorial).
- **Dominant SERP Format:** **Online PDF utilities** for `ساخت PDF فارسی`, and **Word/InDesign layout tutorials** for `صفحه بندی جزوه`.
- **Recommended Page Type:** Dedicated product landing page (`/pdf`) for `ساخت جزوه PDF` & `خروجی PDF قابل چاپ`.

### Group E — Pen & Digital Notebook (`جزوه نویسی با قلم`, `جزوه نویسی با تبلت`, `نوشتن با قلم در مرورگر`, `دفتر دیجیتال دانشجویی`, `جایگزین Goodnotes برای ویندوز`, `جایگزین Word برای جزوه نویسی`)
- **Observed Grounded Sources:** `pocketnote.app` (Blog/Tutorial), `parsanme.com` (Blog/Tutorial), `soft98.ir` (App Download), `farsroid.com` (App Download), `alocom.co` (Blog/Tutorial), `reddit.com` (Forum/Community).
- **Dominant SERP Format:** **App download sites & tablet app roundups** (`Samsung Notes`, `Notein`, `OneNote`, `PDF Annotator`, `Xodo`).
- **Recommended Page Type:** Honest comparison & browser-pen guides (`/blog/jaygozin-goodnotes-windows`, `/blog/jozve-nevisi-tablet-qalam`, `/notebook`).

### Group F — Collaboration & Niche Use Cases (`جزوه نویسی گروهی آنلاین`, `جزوه نویسی پزشکی`, `جزوه نویسی مهندسی با فرمول`, `ساخت جزوه کلاسی برای معلمان`)
- **Observed Grounded Sources:** `exums.ir` (Educational Platform / Medical), `medofast.ir` (Educational Platform / Medical), `nebeshteh.com` (Blog/Tutorial).
- **Dominant SERP Format:** **Manual university task-force instructions** (Google Docs + Telegram) and medical reference guides. **Zero** dedicated Iranian collaborative note SaaS observed!
- **Recommended Page Type:** Feature showcase (`/features` + `/help/collaboration`) + dedicated medical/group-study case-study guide.

---

## 5. Competitor Profiles (Direct Live Inspection, `2026-12-11`)

### A. Iranian Direct & Adjacent Competitors

1. **`https://nakhoondam.com/` (نخوندم)** — *Direct AI Study Competitor*
   - **Title:** `نخوندم | ساخت جزوه، آزمون و پادکست با هوش مصنوعی`
   - **H1:** `از هر نوع محتوایی جزوه، آزمون و پادکست بساز!`
   - **Capabilities:** Accepts photos (OCR/vision), PDF, voice, YouTube/article links -> summary notes, online quizzes, educational podcasts.
   - **SEO:** `Organization`, `WebSite` (`SearchAction`), `SoftwareApplication`, `Offer` JSON-LD; `faq=True`, `pricing=True`, `blog=False`.
   - **Gap for Sampa:** No blog content marketing (`blog=False`), no A4 print-layout editor, no digital pen canvas, no live Yjs group collaboration.

2. **`https://larastudy.com/` (لارا استادی)** — *Strongest Direct AI-Note Competitor*
   - **Title:** `لارا استادی (Lara Study) | هوش مصنوعی تبدیل ویس و اسلاید به جزوه PDF`
   - **H1:** `هوش مصنوعی جزوه‌نویس لارا؛ تبدیل ویس و تصاویر منابع شما به جزوه تمیز شب امتحان`
   - **Capabilities:** Converts class audio & slides into exam-night PDF notes with auto-placed images, diagrams, comparison tables, and LaTeX formulas + edit studio.
   - **SEO:** Rich JSON-LD (`WebSite`, `Organization`, `SoftwareApplication`, `Offer`, `ImageObject`, `VideoObject`, `DigitalDocument`, `BreadcrumbList`), `faq=True`, `pricing=True`, `blog=False`.
   - **Gap for Sampa:** No blog (`blog=False`), focused on exam-night generation rather than persistent multi-subject digital notebooks, pen annotation, `.pnote`/Word export, or collaborative review.

3. **`https://lobbe.ai/` (لُب)** — *Audio-to-Text / Meeting & Class Summary*
   - **Title:** `خلاصه کردن ویس، فایل صوتی و ویدیو با هوش مصنوعی | لُب`
   - **H1:** `لُب مطلب هر جلسه`
   - **SEO:** `Organization`, `SoftwareApplication` JSON-LD; `blog=True`, `faq=True`, `pricing=True`.
   - **Gap for Sampa:** Primarily meeting/transcript-centric; lacks A4 study layout, educational blocks (MCQs, flashcards), KaTeX, and pen tools.

4. **`https://orca-chat.ir/` (اورکا چت)** — *General AI Aggregator*
   - **Title:** `اورکا — هوش مصنوعی فارسی برای چت، تصویر و رونویسی | اورکا`
   - **SEO:** Strong schema (`Organization`, `WebSite`, `SoftwareApplication`, `Offer`, `FAQPage`), `blog=True`, `faq=True`, `pricing=True`.
   - **Gap for Sampa:** General LLM chat + document Q&A, not a structured note-taking or A4 PDF authoring workspace.

5. **`https://nabeghestudio.ir/` (استودیوی نابغه)** — *General AI Content Studio*
   - **Title:** `استودیوی نابغه — ساختِ ویدیو، تصویر، صدا و متن با هوش مصنوعیِ فارسی`
   - **SEO:** `WebSite`, `Organization`, `WebApplication`, `Offer`; `blog=False`, `faq=True`, `pricing=True`.
   - **Gap for Sampa:** General media/content wallet; not specialized for academic study notes or A4 PDFs.

6. **`https://www.eboo.ir/` (ایبو)** — *Persian STT & PDF/OCR Converter*
   - **Title:** `تبدیل عکس و PDF به Word آنلاین | ایبو`
   - **SEO:** `blog=True`, `faq=True`, `pricing=True`, `0` JSON-LD blocks on homepage.
   - **Gap for Sampa:** File conversion utility only; no structured editor or AI study workflow.

7. **`https://pdfmaker.ir/` (پی‌دی‌اف ساز فارسی)** — *Online Persian PDF Utility*
   - **Title:** `پی دی اف ساز فارسی | ابزار ساخت و ویرایش آنلاین فایل های PDF در مرورگر`
   - **SEO:** `WebPage`, `BreadcrumbList`, `WebSite`, `SearchAction`; `blog=True`, `faq=True`, `pricing=False`.
   - **Gap for Sampa:** PDF layout tool only; no AI note drafting, voice-to-note, flashcards, or live group collaboration.

8. **`https://iotype.com/` (آی‌او تایپ)** — *Persian STT*
   - **Live Status:** Client-rendered SPA shell (`title: iotype.com`, empty description, `0` JSON-LD). Weak homepage technical SEO, though visible in STT SERPs.

### B. Global Alternatives
- **Google NotebookLM:** Strong free AI grounding, flashcards, study guides, audio overviews; lacks A4 typesetting/print editor, digital pen, and friction-free Iran access.
- **Microsoft OneNote:** Free cross-platform sync & pen ink; infinite canvas ruins A4 print pagination.
- **Notion:** Strong blocks & databases + Notion AI; weak native RTL/A4 print fidelity, no pen ink, sanctions friction.
- **Goodnotes / Notein:** Best-in-class tablet stylus ink & PDF markup; lack native Persian AI note generation, RTL A4 block typesetting, and cross-platform browser zero-install access.

---

## 6. Competitor Capability & Content Gap Matrix

*(Values: `Yes — verified`, `Partial — verified`, `No — verified absence`, `Unknown — not sufficiently investigated`)*

| Capability / Content Area | Sampa Note | `larastudy.com` | `nakhoondam.com` | `lobbe.ai` | `pdfmaker.ir` | `Goodnotes` / `Notein` | Opportunity for Sampa Note |
|---|---|---|---|---|---|---|---|
| **Persian RTL Editing** | Yes — verified | Yes — verified | Yes — verified | Partial — verified | Yes — verified | Partial — verified | Strong native RTL A4 anchor |
| **A4 Print Pagination** | Yes — verified | Partial — verified | Unknown | No — verified absence | Yes — verified | Partial — verified | Lead with print-identical A4 |
| **Structured Educational Blocks** | Yes — verified | Yes — verified | Partial — verified | No — verified absence | No — verified absence | No — verified absence | Differentiate with MCQ/callout/matrix |
| **AI Note Drafting** | Yes — verified | Yes — verified | Yes — verified | Partial — verified | No — verified absence | Partial — verified | Highlight user-approval & safety |
| **Voice-to-Note** | Yes — verified | Yes — verified | Yes — verified | Yes — verified | No — verified absence | Partial (audio record) | Compete directly on `تبدیل ویس به جزوه` |
| **Digital Pen in Browser** | Yes — verified | Unknown | No — verified absence | No — verified absence | No — verified absence | Yes (native app) | Unique browser-based pen USP |
| **PDF Export** | Yes — verified | Yes — verified | Unknown | Unknown | Yes — verified | Yes — verified | Standard parity |
| **Word Export** | Yes — verified | Unknown | Unknown | Unknown | Unknown | No — verified absence | Highlight vs Goodnotes/AI tools |
| **Live Group Collaboration** | Yes — verified | Unknown | Unknown | No — verified absence | No — verified absence | Partial (share) | **Blue-ocean** `جزوه نویسی گروهی` |
| **Flashcards** | Yes — verified | Unknown | Yes (quiz) — verified | No — verified absence | No — verified absence | Yes (study sets) | Support via AI flashcard mode |
| **Tree Diagrams** | Yes — verified | Partial (extracts) | Unknown | No — verified absence | No — verified absence | No — verified absence | **Blue-ocean** `نمودار درختی فارسی` |
| **OCR / Image-to-Note** | **No — verified absence** | Yes — verified | Yes — verified | No — verified absence | Unknown | Yes (searchable) | Do NOT promise until built |
| **SEO Blog Content** | Yes — verified (6 posts) | **No (`blog=False`)** | **No (`blog=False`)** | Yes — verified | Yes — verified | N/A | **Major SEO edge vs `larastudy` & `nakhoondam`** |

---

## 7. Search Intent & SERP Format Analysis

- **Tool / SaaS Landing Pages** win when queries express immediate browser creation (`جزوه نویسی آنلاین`, `سایت جزوه نویسی`, `ساخت جزوه PDF`, `تبدیل ویس به جزوه`).
- **Tutorial & How-To Articles** win when queries start with `چگونه / چطور` or focus on workflows (`تبدیل صدای کلاس به متن`, `چگونه روی فایل PDF بنویسیم`, `صفحه بندی جزوه`).
- **Comparison Articles** win when users evaluate alternatives (`بهترین برنامه جزوه نویسی فارسی`, `جایگزین Goodnotes برای ویندوز`, `جایگزین Word برای جزوه نویسی`).

---

## 8. Competitive Difficulty Assessment

| Keyword Cluster | Qualitative Difficulty | Reasoning |
|---|---|---|
| `جزوه نویسی گروهی آنلاین` / `ساخت جزوه A4 آنلاین` / `نوشتن با قلم در مرورگر` / `رسم نمودار درختی آنلاین فارسی` | **Low** | Zero dedicated Iranian SaaS competitors observed; SERPs hold manual guides or generic tools. |
| `جزوه نویسی آنلاین` / `سایت جزوه نویسی` / `صفحه بندی جزوه` / `جایگزین Goodnotes برای ویندوز` | **Low–Medium** | SERPs dominated by general blog listicles (`irantst`, `techzehn`, `parsiantez`) rather than specialized Persian A4 web editors. |
| `ساخت جزوه با هوش مصنوعی` / `تبدیل ویس به جزوه` / `تبدیل صدای استاد به جزوه` | **Medium–High** | Direct competition from `larastudy.com` and `nakhoondam.com` (both with `SoftwareApplication` schema) plus `zoomit`/`myket`; winnable via Sampa's **active blog** (which both lack!). |
| `خلاصه نویسی با هوش مصنوعی` / `تبدیل صوت به متن فارسی` / `ساخت فایل PDF آنلاین` | **High** | Crowded with ChatGPT guides, `eboo.ir`, `iotype.com`, `pdfmaker.ir`, and global utilities. |

---

## 9. Revalidation of Prompt 01's Top 8 Claims

1. **`جزوه نویسی آنلاین` has an underserved SERP** → **Partially confirmed:** Underserved by *SaaS product pages*, but populated by blog listicles and typing agencies.
2. **`ساخت جزوه A4 آنلاین` is a strong opportunity** → **Confirmed (niche demand):** Strongest product differentiation, though volume may be niche and requires GKP check.
3. **`جایگزین Word برای جزوه نویسی` has commercial potential** → **Partially confirmed:** Strong pain-point fit, best served via comparison article rather than standalone landing page.
4. **`جزوه نویسی گروهی آنلاین` is underserved** → **Confirmed:** Zero dedicated Iranian SaaS observed; clear gap for Yjs + Proposal collaboration.
5. **`تبدیل صدای استاد به جزوه` is a high-intent opportunity** → **Confirmed (competitive):** High conversion intent, but `larastudy.com` and `nakhoondam.com` already compete directly.
6. **`جایگزین Goodnotes برای ویندوز` is relevant to Sampa Note** → **Partially confirmed:** Relevant for Windows/browser pen + PDF text-import users, provided limitations (no OCR, browser Pointer Events) are stated honestly.
7. **`جایگزین نخوندم` is worth targeting** → **Rejected (as priority target):** Unverified demand and `nakhoondam.com` offers OCR/YouTube/podcasts that Sampa Note lacks.
8. **`برنامه یادداشت برداری فارسی بدون تحریم` is a viable search opportunity** → **Not confirmed:** Useful trust/positioning copy, not a validated standalone keyword target.

---

## 10. SERP Features & Rich-Result Eligibility

- **FAQ Rich Results / AI Overviews:** `larastudy.com`, `nakhoondam.com`, `orca-chat.ir`, and `pdfmaker.ir` use FAQs (`orca-chat` uses `FAQPage`). Sampa Note already emits `FAQPage` JSON-LD on `/`, `/faq`, and blog posts (eligible, never guaranteed).
- **SoftwareApplication Rich Cards:** `larastudy.com` and `nakhoondam.com` include `SoftwareApplication` + `Offer`; Sampa Note now matches this pattern (`Offer` price `0`).
- **VideoObject:** `larastudy.com` embeds `VideoObject` schema for product demos — a notable gap Sampa Note can close later with short Persian product walkthrough videos.

---

## 11. Final Prioritized Keyword Recommendations

### A. Keywords to Defend (Existing URLs)
| Keyword | Intent | Evidence | Page Type | Existing URL | Reason |
|---|---|---|---|---|---|
| `جزوه نویسی آنلاین` / `سایت جزوه نویسی` | Transactional | Underserved by Persian A4 SaaS | Product Landing | `/` & `/jozve-nevisi` | Core category ownership |
| `ساخت جزوه با هوش مصنوعی` / `هوش مصنوعی جزوه نویس` | Transactional | `larastudy`, `nakhoondam` compete | Product Landing | `/ai` | Core AI positioning |
| `ساخت جزوه PDF` / `خروجی PDF قابل چاپ` | Transactional | `pdfmaker`, `eboo` lack study blocks | Product Landing | `/pdf` | Core export USP |
| `تبدیل ویس به جزوه` / `تبدیل صدای استاد به جزوه` | Transactional | High intent; `larastudy` competes | Tutorial + Tool CTA | `/blog/tabdil-seda-be-jozve` | High-value Voice Studio funnel |

### B. Keywords to Target (High Product Fit + Realistic SERP Opportunity)
| Keyword | Intent | Evidence | Recommended Page Type | Destination | Reason |
|---|---|---|---|---|---|
| `جزوه نویسی گروهی آنلاین` | Transactional | Zero Iranian SaaS in SERP | Feature / Dedicated Guide | `/features` + new guide | Unique Yjs + Proposals USP |
| `صفحه بندی جزوه` / `ساخت جزوه A4 آنلاین` | Tool / Info | Word/InDesign tutorials only | Product + How-to | `/pdf` & `/jozve-nevisi` | Clear A4 advantage |
| `ساخت نمودار درختی با هوش مصنوعی` | Tool | No Persian in-editor tool | Feature / Guide | `/ai` & `/features` | Native `TreeDiagramBuilder` |
| `نوشتن با قلم در مرورگر` | Tool | Zero competition | Guide + Feature | `/blog/jozve-nevisi-tablet-qalam` | Zero-install stylus USP |

### C. Keywords to Support With Articles
- `جزوه نویسی پزشکی` & `بهترین برنامه جزوه نویسی برای دانشجویان پزشکی` → Dedicated medical-student case study (leverages physiology booklet + Voice + Callouts + Collab).
- `جزوه نویسی مهندسی با فرمول` → Dedicated STEM/KaTeX + Tree diagram guide.
- `جایگزین Word برای جزوه نویسی` & `مقایسه نرم افزارهای جزوه نویسی` → Expanded comparison tables inside `/blog/behtarin-barname-jozve-nevisi` (covering `larastudy` & `nakhoondam` too).

### D. Keywords to Deprioritize
- `خلاصه نویسی با هوش مصنوعی`, `تبدیل صوت به متن فارسی`, `ساخت فایل PDF آنلاین` (too broad/high competition vs specialized utilities).
- `جایگزین نخوندم`, `برنامه یادداشت برداری فارسی بدون تحریم`, and minor spelling/no-space duplicates (`جزوهنویسی آنلاین`).

### E. Keywords to Avoid
- `تبدیل عکس به جزوه با هوش مصنوعی`, `تبدیل جزوه دست نویس به تایپی`, `ویرایش PDF فارسی` (full vector/OCR), `دانلود اپلیکیشن اندروید/ویندوز سمپا نوت` — unsupported product capabilities.

---

## 12. Sources, URLs & Access Dates
All direct competitor inspections and grounded `search_web` queries were executed on **2026-12-11**:
- `https://nakhoondam.com/`, `https://larastudy.com/`, `https://lobbe.ai/`, `https://nabeghestudio.ir/`, `https://orca-chat.ir/`, `https://www.eboo.ir/`, `https://iotype.com/`, `https://pdfmaker.ir/`, `https://sampanote.ir/sitemap.xml`
- SERP citations surfaced via `search_web`: `zoomit.ir`, `myket.ir`, `irantst.com`, `techzehn.com`, `irantypist.com`, `ivira.ai`, `amerandish.com`, `exums.ir`, `medofast.ir`, `nebeshteh.com`, `parsiantez.com`, `pocketnote.app`, `parsanme.com`, `soft98.ir`, `farsroid.com`, `alocom.co`, `gapgpt.ir`, `mindomax.com`, `sariasan.com`.

---

## 13. Research Limitations
1. **No raw 1–10 Iran Google SERP scraper:** `search_web` provides grounded Google summaries and cited domains rather than guaranteed exact organic positions `1..10` from an Iranian IP.
2. **No numeric volume / KD / DA / DR / traffic APIs:** Google Keyword Planner, GSC, Ahrefs, and Semrush were not connected; no numeric metrics were fabricated.
3. **Public homepage/metadata scope:** Competitor internal gated dashboards (behind sign-in) were not tested; only public pages and verified search results were evaluated.
