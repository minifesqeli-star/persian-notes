# Sampa Note — Page-Level SEO Blueprint & Content Specification (Phase 02 / Prompt 02)

> **Status:** Planning & Specification Only (Zero code, metadata, route, or database modifications made)  
> **Target Domain:** `https://sampanote.ir/`  
> **Upstream Sources Verified:** `KEYWORD-RESEARCH.md`, `COMPETITOR-SERP-ANALYSIS.md`, `KEYWORD-OPPORTUNITY-MAP.md`, `SEO-ARCHITECTURE.md`, `server/src/seo/content.ts`, `server/src/seo/articles.ts`, `client/src/pages/landing-stage1/LandingPage.tsx`, `client/src/pages/LoginPage.tsx`, `client/src/wiki/articles.ts`, and live HTTP verification (`2026-12-11`).

---

## Executive Summary Table

| URL | Page role | Primary keyword | Intent | Priority | Main required action |
|---|---|---|---|---|---|
| `/` | Broad brand & product discovery | سمپا نوت / دفترچه یادداشت آنلاین فارسی | Navigational / Mixed discovery | A | Retain core structure; add clean footer/pillar links to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/blog` |
| `/jozve-nevisi` | Core online Persian note-taking & A4 creation pillar | جزوه نویسی آنلاین | Commercial / Tool | A | Optimize & add real editor screenshots + internal links to `/ai`, `/pdf`, `/notebook`, `/signup` |
| `/ai` | AI-assisted note & study workflow pillar | جزوه نویسی با هوش مصنوعی | Commercial / Tool | A | Restructure into 5 verified capability blocks (Draft, Refine, Voice, Tree, Flashcards) + add internal links & screenshots |
| `/pdf` | Persian A4 pagination, PDF & Word export pillar | ساخت جزوه PDF | Commercial / Tool | A | Optimize; clarify PDF-creation vs PDF-import-without-OCR boundary + add internal links & export samples |
| `/notebook` | Multi-subject digital notebook & versioned workspace | دفتر دیجیتال دانشجویی | Commercial / Informational | B | Narrow & differentiate clearly from `/jozve-nevisi` (focus on subjects, tags, search, versions, collaboration) + add internal links |
| `/features` | General product feature directory | امکانات سمپا نوت | Commercial / Navigational | B | Keep concise summary role; route users outward to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook` without competing |
| `/blog` | Editorial discovery hub | وبلاگ سمپا نوت | Navigational / Informational | B | Add topic grouping (بدون ساخت صفحات تگ ایندکس‌پذیر) and links to product pillars |
| `/blog/behtarin-barname-jozve-nevisi` | Flagship student tool comparison guide | بهترین برنامه جزوه نویسی فارسی | Commercial investigation | A | Retain strong 2,027-word base; add real UI screenshots & refresh verified competitor pricing/dates |
| `/blog/neveshtan-rooy-pdf-farsi` | Practical guide to annotating & working with Persian PDFs | نوشتن روی PDF فارسی | Informational / How-to | A | Retain 1,504-word base; add annotated PDF screenshot & `/ai` cross-link |
| `/blog/jaygozin-goodnotes-windows` | Windows Goodnotes alternative comparison | جایگزین Goodnotes برای ویندوز | Commercial comparison | B | Retain 1,385-word base; add Windows browser pen screenshot & link to `/blog/jozve-nevisi-tablet-qalam` |
| `/blog/kholase-nevisi-ba-hoosh-masnooi` | Educational guide to AI summarization & note structuring | خلاصه نویسی با هوش مصنوعی | Informational / How-to | A | **Rewrite / Expand** from ~568 words to 1,200+ words; add step-by-step workflow screenshots & internal links (currently 0 links) |
| `/blog/tabdil-seda-be-jozve` | Educational guide for converting class audio to notes | تبدیل ویس به جزوه | Informational / How-to | A | **Rewrite / Expand** from ~379 words to 1,200+ words; add Voice-to-Note Studio screenshots & internal links (currently 0 links) |
| `/blog/jozve-nevisi-tablet-qalam` | Browser-based stylus & tablet note-taking guide | جزوه نویسی با قلم | Informational / How-to | B | **Rewrite / Expand** from ~379 words to 1,000+ words; add pen toolbar/Palm Rejection screenshots & internal links (currently 0 links) |
| `/blog/jozve-nevisi-goroohi-online` *(Proposed)* | Group note-taking & review-proposal workflow guide | جزوه نویسی گروهی آنلاین | Informational / Commercial | B | **Create new** article in Phase 03 after core pillars & short blog posts are upgraded |
| `/faq` | Pre-signup objection handling & concise Q&A | سوالات متداول سمپا نوت | Informational / Trust | B | Add contextual internal links inside answers (currently 0 links) & align with `FAQPage` schema |
| `/about` | Brand trust, mission, and product boundaries | درباره سمپا نوت | Navigational / Trust | C | Retain; ensure consistent developer/company entity info (`aghasalar.ir`) |
| `/signup` | Account creation & onboarding conversion | ثبت نام سمپا نوت | Transactional | B | Keep `index` only if clean standalone title/meta + minimal semantic intro exist; otherwise `noindex` and convert via CTAs |
| `/login` | Returning user authentication | — | Utility | — | **Noindex** (currently `index` on live `/login` SPA shell — flag for Phase 03 fix) |
| `/help` & `/help/*` (15 docs) | Authenticated & public product documentation | راهنمای سمپا نوت | Support / Retention | C | Keep `/help` indexable as support hub; evaluate `/help/*` individually (`noindex` account/UI docs, keep high-utility workflow docs conditional) |

---

## 1. Phase 01 & Phase 02 Architecture Alignment & Discrepancies

Inspection of the live production codebase (`server/src/seo/content.ts`, `articles.ts`, `client/src/pages/landing-stage1/LandingPage.tsx`, `client/src/pages/LoginPage.tsx`, `client/src/wiki/articles.ts`) against `SEO-ARCHITECTURE.md` and Phase 01 reports confirms the following critical gaps:

1. **Zero Visual Evidence Across All Static SEO Pages:** Every page in `content.ts` (`/about`, `/features`, `/faq`, `/jozve-nevisi`, `/pdf`, `/ai`, `/notebook`) and all 6 articles in `articles.ts` currently have `imgs=0`. Only `LandingPage.tsx` has an `<img>` (the Enamad trust seal).
2. **Broken Internal Link Graph:**
   - `/pdf`, `/ai`, `/notebook`, and `/faq` in `content.ts` currently contain `hrefs: []` (zero internal links in their body sections).
   - Three blog posts (`/blog/kholase-nevisi-ba-hoosh-masnooi`, `/blog/tabdil-seda-be-jozve`, `/blog/jozve-nevisi-tablet-qalam`) also have `hrefs: []` and are dangerously thin (~379–568 words, 2–3 H2s, 1–2 FAQs).
   - `LandingPage.tsx` links to `/about`, `/faq`, `/help`, `/help/privacy`, `/help/security`, `/login`, `/signup`, but does **not** link to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/features`, or `/blog`.
3. **`/login` Indexability Leak:** Live verification (`2026-12-11`) showed `/login` returning `robots=index, follow` on an SPA shell. Per `SEO-ARCHITECTURE.md`, `/login` must be `noindex, follow` (Phase 03 fix).
4. **Medical vs. Engineering Niche Articles:** `SEO-ARCHITECTURE.md` noted niche use cases. Per strict non-amalgamation rules, medical (`جزوه نویسی پزشکی`) and engineering (`جزوه نویسی مهندسی با فرمول`) have distinct audiences, workflows, and terminology and must **never** be merged into one generic article (evaluated separately in Section 7).

---

## 2. Verified Product Capabilities Matrix

All SEO claims must strictly match verified implementation in the repository:

| Capability | Verification Status | Code Evidence | Honesty & Disclosure Boundary |
|---|---|---|---|
| Persian RTL block editor & A4 pagination | **Verified & available** | `client/src/utils/docPages.ts`, `eduBlocks.ts`, `formulaHtml.ts` | Browser-based A4 layout with RTL typography and educational callout blocks |
| PDF export (print-accurate A4) | **Verified & available** | `client/src/utils/print.ts`, `printCss.ts` | Browser print-to-PDF matching on-screen A4 pagination |
| Editable Word (`.docx`) export | **Verified & available** | `client/src/utils/wordExport.ts`, `mathmlToOmml.ts` | Converts document structure & MathML formulas to OMML `.docx` |
| AI-assisted drafting & revision proposals | **Verified & available** | `server/src/routes/ai.ts`, `aiNotes.ts`, `proposals.ts`, `SmartNoteModal.tsx` | Always shows preview/proposal before applying; supports user API keys or system credits |
| Voice-to-Note (audio transcription + structuring) | **Verified & available** | `server/src/routes/aiVoice.ts`, `VoiceToNoteStudio.tsx` | Requires clear audio; accuracy depends on recording quality and speaker clarity |
| Tree diagrams (نمودار درختی) | **Verified & available** | `server/src/routes/treeDiagram.ts` | Generates structured hierarchical diagrams inside notes |
| Flashcard generation (فلش‌کارت) | **Verified & available** | `RightPanel.tsx`, `SmartNoteModal.tsx`, `VoiceToNoteStudio.tsx`, `AiNotesPage.tsx` | Generates study Q&A cards from note content |
| Digital pen & stylus (pressure + Palm Rejection) | **Verified & available** | `client/src/components/pen/penStore.ts` | Works in modern browsers with touch/stylus; no native OS app |
| Multi-subject notebooks, tags & global search | **Verified & available** | `server/src/routes/subjects.ts`, `tags.ts`, `search.ts` | Typed text & metadata are searchable; handwritten ink strokes are not OCR-indexed |
| Version history & group collaboration | **Verified & available** | `server/src/routes/versions.ts`, `groups.ts`, `proposals.ts` | Supports group notebooks and review proposals |
| PDF import & annotation | **Partially available / limited** | `client/src/pnote/pdf/importPdf.ts`, `parsePdf.ts` (`pdfjs`) | Extracts text from text-based PDFs and allows pen/highlight annotation; **cannot edit embedded PDF vector text directly** |
| OCR / Scanned PDF or Image-to-Note | **Not implemented** | `grep 'ocr'` = 0 matches; explicit limitation notes in `importPdf.ts` | **Must explicitly disclose** that scanned image-only PDFs are not converted to editable text |
| Native Windows / iOS / Android installers | **Not implemented** | Web SPA + PWA-style browser delivery only | Position as "بدون نیاز به نصب، تحت مرورگر" — never promise `.exe` / `.apk` / `.ipa` |

---

## 3. Master Page Inventory

| URL | Status | Page type | Primary intent | Primary keyword | Secondary keywords | Audience | Funnel stage | Indexation | Priority | Current quality | Required action |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `/` | Existing | Homepage | Brand & broad product discovery | سمپا نوت | دفترچه یادداشت آنلاین، جزوه نویس آنلاین | All Persian students & educators | Awareness / Consideration | Index | A | Partial (missing pillar links) | Optimize |
| `/jozve-nevisi` | Existing | Product | Online Persian note creation | جزوه نویسی آنلاین | سایت جزوه نویسی، ساخت جزوه A4 آنلاین، ساخت جزوه آنلاین | Students, teachers, typists | Consideration / Conversion | Index | A | Partial (no images) | Optimize |
| `/ai` | Existing | Product | AI note generation & study tools | جزوه نویسی با هوش مصنوعی | ساخت جزوه با هوش مصنوعی، تبدیل متن به جزوه، فلش کارت با هوش مصنوعی | University students, researchers | Consideration / Conversion | Index | A | Partial (no links, no images, missing tree/flashcard detail) | Rewrite |
| `/pdf` | Existing | Product | Persian A4 PDF & Word creation | ساخت جزوه PDF | ساخت PDF فارسی، خروجی PDF قابل چاپ، ساخت فایل Word فارسی آنلاین | Students, lecturers, editors | Consideration / Conversion | Index | A | Partial (no links, no images) | Optimize |
| `/notebook` | Existing | Product | Multi-subject digital notebook | دفتر دیجیتال دانشجویی | یادداشت برداری ساختاریافته، سازماندهی جزوه | Semester-long students | Consideration | Index | B | Partial (overlaps slightly with `/jozve-nevisi`, no links) | Optimize |
| `/features` | Existing | Product Hub | Full capability directory | امکانات سمپا نوت | قابلیت های سمپا نوت | Evaluators comparing tools | Consideration | Index | B | Partial (needs hub routing links) | Optimize |
| `/blog` | Existing | Editorial Hub | Article discovery | وبلاگ سمپا نوت | راهنمای جزوه نویسی فارسی | Organic readers | Awareness | Index | B | Partial (thin, needs topic grouping) | Optimize |
| `/blog/behtarin-barname-jozve-nevisi` | Existing | Blog | Tool selection & comparison | بهترین برنامه جزوه نویسی فارسی | بهترین برنامه جزوه نویسی برای دانشجویان | University students | Consideration | Index | A | Strong (2,027 words, needs screenshots) | Optimize |
| `/blog/neveshtan-rooy-pdf-farsi` | Existing | Blog | PDF annotation & workflow guide | نوشتن روی PDF فارسی | ویرایش PDF فارسی، علامت گذاری PDF | Students with lecture PDFs | Awareness / Consideration | Index | A | Strong (1,504 words, needs screenshots) | Optimize |
| `/blog/jaygozin-goodnotes-windows` | Existing | Blog | Windows Goodnotes alternative | جایگزین Goodnotes برای ویندوز | جایگزین گودنوتس در ویندوز | Windows tablet/laptop users | Consideration | Index | B | Strong (1,385 words, needs screenshots) | Optimize |
| `/blog/kholase-nevisi-ba-hoosh-masnooi` | Existing | Blog | AI summarization workflow | خلاصه نویسی با هوش مصنوعی | تبدیل متن کتاب به جزوه با هوش مصنوعی | Students studying heavy texts | Awareness / Consideration | Index | A | Weak (~568 words, 0 links) | Rewrite |
| `/blog/tabdil-seda-be-jozve` | Existing | Blog | Lecture audio to notes guide | تبدیل ویس به جزوه | تبدیل صدای استاد به جزوه، تبدیل صدای کلاس به متن | Students recording lectures | Awareness / Consideration | Index | A | Weak (~379 words, 0 links) | Rewrite |
| `/blog/jozve-nevisi-tablet-qalam` | Existing | Blog | Stylus & tablet browser note-taking | جزوه نویسی با قلم | نوشتن با قلم در مرورگر، جزوه نویسی با تبلت | Tablet / 2-in-1 / graphic-pen users | Awareness / Consideration | B | Weak (~379 words, 0 links) | Rewrite |
| `/blog/jozve-nevisi-goroohi-online` | Proposed | Blog | Collaborative group note-taking | جزوه نویسی گروهی آنلاین | همکاری در نوشتن جزوه، اشتراک گذاری جزوه دانشجویی | Study groups, class note teams | Awareness / Consideration | Index | B | Not applicable | Create (Phase 03) |
| `/faq` | Existing | Trust | Pre-signup objection resolution | سوالات متداول سمپا نوت | راهنمای شروع سمپا نوت | Hesitant visitors | Consideration | Index | B | Partial (13 FAQs, 0 links) | Optimize |
| `/about` | Existing | Trust | Brand identity & principles | درباره سمپا نوت | تیم سمپا نوت | Brand & press visitors | Trust | Index | C | Strong (774 words) | Retain |
| `/signup` | Existing | Conversion | Account registration | ثبت نام سمپا نوت | ساخت حساب سمپا نوت | Ready-to-try users | Conversion | Conditional (`noindex` if pure SPA form) | B | Weak (SPA auth shell) | Validate |
| `/login` | Existing | Utility | User sign-in | — | — | Returning users | Retention | **Noindex** | — | Utility SPA | Fix robots tag |
| `/help` | Existing | Help Hub | Support navigation | راهنمای سمپا نوت | آموزش سمپا نوت | Existing & evaluating users | Retention / Consideration | Index | C | Strong | Retain |
| `/help/*` (15 docs) | Existing | Help Docs | Feature documentation | *(doc-specific)* | *(doc-specific)* | Existing users | Retention | Conditional (see Sec. 6) | C | Strong | Validate |

---

## 4. Detailed Blueprints — Core Product & Hub Pages

### A. Homepage `/`
- **Primary intent:** Broad brand discovery (`سمپا نوت`) and immediate routing into the 4 core workflows (writing, AI, export, organization).
- **Primary keyword strategy:** Brand + broad Persian digital notebook (`سمپا نوت`, `دفترچه یادداشت آنلاین فارسی`). Must NOT try to outrank `/jozve-nevisi` or `/ai` on narrow feature keywords.
- **Target audiences:** Iranian university students, teachers, and Persian content writers looking for an all-in-one browser workspace.
- **Main value proposition:** Clean RTL Persian A4 editor in the browser — write, structure with AI, annotate with pen, and export print-ready PDF or editable Word.
- **Recommended H1:** Keep existing `بنویس، مرتب کن، راحت پیدا کن.` (clear, memorable brand H1).
- **Required H2 sections:**
  1. Workspace overview (4 modes: تایپ و صفحه‌بندی، قلم، هوش مصنوعی، خروجی)
  2. WYSIWYG A4 print & export fidelity
  3. Three-step workflow (فکر تا جزوه)
  4. Core capability links (compact cards linking to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`)
  5. Trust & FAQ preview + final CTA
- **Trust & credibility evidence:** Enamad trust seal (verified live), transparent pricing/free-start terms, link to `/about` and `/help/privacy`. *(Do NOT add unverified user counts or fake testimonials.)*
- **Main CTA:** `شروع رایگان در مرورگر` → `/signup` | **Secondary CTA:** `مشاهده امکانات` → `/features` or `/jozve-nevisi`.
- **Internal links:** Footer + section links to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/features`, `/blog`, `/faq`, `/about`, `/help`.
- **Boundaries:** Leave step-by-step A4 tutorials to `/jozve-nevisi`, deep AI tool specs to `/ai`, and export mechanics to `/pdf`.

### B. `/jozve-nevisi`
- **Primary intent:** Commercial / Tool — users searching for an online Persian note-taking platform.
- **Primary keyword:** `جزوه نویسی آنلاین` | **Secondary:** `سایت جزوه نویسی`, `ساخت جزوه آنلاین`, `جزوه نویسی فارسی`, `نرم افزار جزوه نویسی`.
- **Target users & problems:** Students tired of fragmented tools (Word RTL breaking, Telegram voice notes lost, Canva bad for long text).
- **Product differentiators:** Native Persian RTL block editor + real A4 pagination + educational blocks (نکته، مثال، فرمول) + browser access without install.
- **Recommended H1:** `جزوه‌نویسی فارسی آنلاین`
- **Required H2/H3 outline:**
  1. `مشکل: جزوه‌ها بین چند ابزار پخش می‌شوند`
  2. `یک جزوهٔ استاندارد چه بخش‌هایی دارد؟` (تیتر، کادر نکته، فرمول، صفحه‌بندی A4)
  3. `گردش‌کار واقعی در سمپا نوت: از متن خام تا جزوهٔ چاپ‌شدنی`
  4. `تفاوت با تایپ در Word و طراحی در Canva` (خلاصهٔ کاربردی)
  5. `پرسش‌های رایج دربارهٔ جزوه‌نویسی آنلاین`
- **Visual proof needed:** Full editor workspace screenshot showing RTL A4 page, left page navigator, educational callout block, and top toolbar.
- **Conversion CTA:** `ساخت اولین جزوه در مرورگر` → `/signup`.
- **Internal links:** Link in-context to `/ai` (برای تبدیل متن خام و ویس), `/pdf` (برای خروجی چاپی و Word), `/notebook` (برای دسته‌بندی ترمی), and `/blog/behtarin-barname-jozve-nevisi`.
- **Reserved for other pages:** Deep AI prompt/voice mechanics (`/ai`), multi-subject semester management (`/notebook`), PDF import caveats (`/pdf`, `/blog/neveshtan-rooy-pdf-farsi`).

### C. `/ai`
- **Primary intent:** Commercial / Tool — users wanting AI to draft, summarize, transcribe, or build study aids in Persian.
- **Primary keyword:** `جزوه نویسی با هوش مصنوعی` | **Secondary:** `ساخت جزوه با هوش مصنوعی`, `تبدیل متن به جزوه`, `ساخت فلش کارت با هوش مصنوعی`, `ساخت نمودار درختی با هوش مصنوعی`.
- **5 Separate Verified Capability Areas:**
  1. **AI-Assisted Drafting (ساخت جزوه از متن خام):**
     - *Does:* Structures raw text/notes into headings, bullet points, examples, and definitions.
     - *Input/Output:* Raw Persian text → structured editor blocks.
     - *Limitation:* Does not invent verified facts; output must be reviewed by user.
     - *Proof:* Screenshot of `SmartNoteModal` preview before insertion.
  2. **AI Editing & Revision Proposals (پیشنهاد اصلاح و بازبینی روی متن):**
     - *Does:* Grammar/clarity polish, expansion, or summarization as a diff/proposal.
     - *Limitation:* Never overwrites silently (`پیشنهاد، نه تغییر خودکار`).
     - *Proof:* Screenshot of diff/proposal approval bar.
  3. **Voice-to-Note (تبدیل صدای استاد و ویس به جزوه):**
     - *Does:* Transcribes uploaded/recorded Persian audio and formats it into structured notes (`aiVoice.ts` / `VoiceToNoteStudio.tsx`).
     - *Limitation:* Audio clarity, background noise, and technical terms affect accuracy.
     - *Proof:* Screenshot of `VoiceToNoteStudio` + link to `/blog/tabdil-seda-be-jozve`.
  4. **Tree Diagrams (رسم نمودار درختی با هوش مصنوعی):**
     - *Does:* Generates hierarchical concept trees (`treeDiagram.ts`) from topic or text.
     - *Limitation:* Best for hierarchical concepts, not arbitrary freehand flowcharts.
     - *Proof:* Screenshot of generated Persian tree diagram inside A4 page.
  5. **Flashcards (ساخت فلش‌کارت مروری):**
     - *Does:* Extracts Q&A flashcards from note sections (`RightPanel.tsx`, `AiNotesPage.tsx`).
     - *Proof:* Screenshot of flashcard panel alongside note.
- **Privacy & Key Section:** Explain personal API key vs system credits honestly.
- **Internal links:** `/blog/kholase-nevisi-ba-hoosh-masnooi`, `/blog/tabdil-seda-be-jozve`, `/jozve-nevisi`, `/signup`.
- **Boundary:** Do NOT write a generic "how to prompt ChatGPT" tutorial here — keep that in `/blog/kholase-nevisi-ba-hoosh-masnooi`.

### D. `/pdf`
- **Primary intent:** Commercial / Tool — users wanting reliable Persian A4 PDF creation and print output (plus Word export).
- **Primary keyword:** `ساخت جزوه PDF` | **Secondary:** `ساخت PDF فارسی`, `صفحه بندی جزوه`, `خروجی PDF قابل چاپ`, `ساخت فایل Word فارسی آنلاین`.
- **Required sections:**
  1. `چرا PDF فارسی در ابزارهای عمومی به هم می‌ریزد؟` (مشکل جهت متن و شکست صفحه)
  2. `صفحه‌بندی واقعی A4 در سمپا نوت` (WYSIWYG pagination, cover/TOC options)
  3. `خروجی PDF قابل چاپ و خروجی Word (.docx) با فرمول` (`wordExport.ts` + `mathmlToOmml.ts`)
  4. `ورود PDF و علامت‌گذاری با قلم — با محدودیت‌های واقعی` (Text-based PDFs & pen overlay supported; **no OCR on scanned image PDFs, no direct vector text editing inside imported PDFs**)
  5. `نمونه خروجی و پرسش‌های متداول`
- **Visual proof needed:** Side-by-side editor A4 view vs exported PDF print preview + sample exported `.docx` with Persian + math formula.
- **Internal links:** `/jozve-nevisi`, `/blog/neveshtan-rooy-pdf-farsi`, `/help/export`, `/signup`.

### E. `/notebook`
- **Primary intent:** Commercial / Informational — users seeking an organized semester-long digital notebook rather than single-off documents.
- **Primary keyword:** `دفتر دیجیتال دانشجویی` | **Secondary:** `یادداشت برداری ساختاریافته`, `سازماندهی جزوه های درسی`.
- **Distinct role vs `/jozve-nevisi`:** `/jozve-nevisi` owns *how to create and format a single note*; `/notebook` owns *how to organize dozens of notes across a whole semester* (Subjects/موضوعات, Chapters/فصل‌ها, Tags/برچسب‌ها, Global Search/جست‌وجوی سراسری, Version History/تاریخچه نسخه‌ها, Group Sharing/همکاری).
- **Limitations to disclose:** Global search indexes typed text, headings, and tags — handwritten pen strokes are not OCR-searchable.
- **Visual proof needed:** Screenshot of `/notes` / `/subjects` dashboard + global search modal + version history drawer.
- **Internal links:** `/jozve-nevisi`, `/ai`, `/help/subjects`, `/help/collaboration`, `/signup`.

### F. `/features`
- **Primary intent:** Evaluative directory — visitors wanting a scannable checklist of everything Sampa Note does.
- **Primary keyword:** `امکانات سمپا نوت`
- **Structure:** Group into 5 concise cards matching `content.ts`: (1) نوشتن و ویرایش، (2) صفحه، قالب و خروجی، (3) سازمان‌دهی و جست‌وجو، (4) هوش مصنوعی، (5) همکاری و امنیت.
- **Routing rule:** Each group provides a 2–3 bullet summary + a direct link to the deep pillar (`/jozve-nevisi`, `/pdf`, `/notebook`, `/ai`) so `/features` never duplicates full landing-page copy.

### G. `/blog`
- **Primary intent:** Editorial discovery hub for all Persian note-taking guides.
- **Organization:** Group existing 6 (+1 proposed) articles into 3 visual topic sections on the single `/blog` page **without** creating indexable `/blog/tag/*` or `/blog/category/*` pages:
  1. انتخاب ابزار و مقایسه (`behtarin-barname-jozve-nevisi`, `jaygozin-goodnotes-windows`)
  2. هوش مصنوعی و صدا (`kholase-nevisi-ba-hoosh-masnooi`, `tabdil-seda-be-jozve`)
  3. PDF، قلم و همکاری (`neveshtan-rooy-pdf-farsi`, `jozve-nevisi-tablet-qalam`, proposed `jozve-nevisi-goroohi-online`)
- **Internal links:** Top banner linking to `/jozve-nevisi`, `/ai`, `/pdf`.

---

## 5. Detailed Blueprints — Existing Blog Articles (All 6)

1. **`/blog/behtarin-barname-jozve-nevisi`** (Current: ~2,027 words — Strong)
   - **Intent & Keyword:** Commercial investigation | `بهترین برنامه جزوه نویسی فارسی` (sec: `بهترین برنامه جزوه نویسی برای دانشجویان`).
   - **Target reader:** Iranian student comparing Notion, OneNote, Goodnotes, Word, and Sampa Note.
   - **Recommended H1:** `بهترین برنامه جزوه‌نویسی برای دانشجویان: راهنمای انتخاب`
   - **Outline:** Keep existing 7 H2s (Criteria → Pen/Toolbar → Comparison Table → Audience Fit → 15-minute test → Pricing & sources).
   - **Upgrades needed:** Add 2 real editor screenshots (A4 RTL page + Pen toolbar); verify external competitor pricing dates remain current.
   - **CTA & Links:** `/jozve-nevisi`, `/features`, `/signup`, `/blog/jaygozin-goodnotes-windows`.
   - **Boundary:** Do not turn into a Goodnotes-only Windows teardown (owned by `/blog/jaygozin-goodnotes-windows`).

2. **`/blog/neveshtan-rooy-pdf-farsi`** (Current: ~1,504 words — Strong)
   - **Intent & Keyword:** Informational how-to | `نوشتن روی PDF فارسی` (sec: `علامت گذاری PDF فارسی`, `تبدیل PDF به جزوه`).
   - **Target reader:** Student who received a professor's Persian PDF slide/booklet and wants to annotate or extract notes.
   - **Outline:** Keep existing 8 H2s (Text vs Scanned PDF → Annotating in Sampa Note → Word caveats → Comparison table → Why Persian PDF copy-paste breaks).
   - **Upgrades needed:** Add screenshot of PDF imported with pen highlight; add internal link to `/ai` (for summarizing extracted text) alongside existing `/pdf`, `/blog/behtarin-barname-jozve-nevisi`, `/signup`.
   - **Honesty disclosure:** Keep clear notice that scanned image PDFs have no OCR.

3. **`/blog/jaygozin-goodnotes-windows`** (Current: ~1,385 words — Strong)
   - **Intent & Keyword:** Commercial comparison | `جایگزین Goodnotes برای ویندوز`.
   - **Target reader:** Windows laptop/2-in-1 user frustrated by Goodnotes for Windows limitations or subscription/sanctions issues.
   - **Upgrades needed:** Add screenshot of Sampa Note pen toolbar in Windows browser; add internal link to `/blog/jozve-nevisi-tablet-qalam` and `/pdf` (currently links only to `/jozve-nevisi` and `/signup`).

4. **`/blog/kholase-nevisi-ba-hoosh-masnooi`** (Current: ~568 words, 0 links — **Weak, Rewrite Required**)
   - **Intent & Keyword:** Informational / How-to | `خلاصه نویسی با هوش مصنوعی` (sec: `ساخت جزوه با هوش مصنوعی فارسی`, `تبدیل متن کتاب به جزوه`).
   - **Target reader:** Student pasting long textbook chapters into general chatbots and losing structure or scientific accuracy.
   - **Recommended H1:** `ساخت جزوه و خلاصه‌برداری با هوش مصنوعی فارسی: راهنمای عملی`
   - **Required H2 outline:**
     1. `چرا خلاصه‌سازی در چت‌بات‌های عمومی برای جزوه کافی نیست؟`
     2. `روش مرحله‌به‌مرحله: تبدیل متن خام به جزوهٔ ساختاریافته`
     3. `تولید نکته، سؤال امتحانی، فلش‌کارت و نمودار درختی از متن`
     4. `کنترل تغییرات با پیش‌نویس و پیشنهاد (بدون حذف ناخواسته)`
     5. `مقایسهٔ خلاصه‌برداری در چت‌بات عمومی و سمپا نوت`
   - **Visual proof:** Screenshots of `SmartNoteModal` + Flashcard output + Tree diagram output.
   - **CTA & Links:** `/ai`, `/jozve-nevisi`, `/blog/tabdil-seda-be-jozve`, `/signup`.

5. **`/blog/tabdil-seda-be-jozve`** (Current: ~379 words, 0 links — **Weak, Rewrite Required**)
   - **Intent & Keyword:** Informational / How-to | `تبدیل ویس به جزوه` (sec: `تبدیل صدای استاد به جزوه`, `تبدیل صدای کلاس به متن`).
   - **Target reader:** Student recording 60–90 minute lectures and wanting readable Persian A4 notes.
   - **Recommended H1:** `تبدیل صدای استاد و ویس کلاس به جزوهٔ مرتب فارسی`
   - **Required H2 outline:**
     1. `چالش تبدیل ویس کلاس به جزوهٔ قابل خواندن` (محاوره، اصطلاحات تخصصی، نبود تیتر)
     2. `۴ گام از فایل صوتی تا جزوهٔ A4 چاپ‌شدنی در استودیوی صوتی سمپا نوت`
     3. `نکات ضبط و آپلود برای دقت بالاتر در فارسی`
     4. `ساخت خلاصه و فلش‌کارت از متن پیاده‌سازی‌شده`
     5. `محدودیت‌های واقعی تبدیل صدا به متن` (نویز محیط، هم‌پوشانی صدا)
   - **Visual proof:** Screenshot of `VoiceToNoteStudio` UI + resulting structured note.
   - **CTA & Links:** `/ai`, `/pdf`, `/blog/kholase-nevisi-ba-hoosh-masnooi`, `/signup`.

6. **`/blog/jozve-nevisi-tablet-qalam`** (Current: ~379 words, 0 links — **Weak, Rewrite Required**)
   - **Intent & Keyword:** Informational / How-to | `جزوه نویسی با قلم` (sec: `نوشتن با قلم در مرورگر`, `جزوه نویسی با تبلت`).
   - **Target reader:** Tablet (iPad/Android) or Windows graphic-pen user wanting pen + typed Persian text together.
   - **Recommended H1:** `جزوه‌نویسی با قلم روی تبلت و لپ‌تاپ در مرورگر بدون نصب`
   - **Required H2 outline:**
     1. `تفاوت نوشتن با قلم در مرورگر با اپلیکیشن‌های نصبی`
     2. `ترکیب تایپ فارسی راست‌به‌چپ و دست‌نوشتهٔ قلمی در یک صفحهٔ A4`
     3. `تنظیمات قلم: فشار، شفافیت، ضخامت و Palm Rejection`
     4. `علامت‌گذاری روی PDF با قلم`
     5. `محدودیت‌هایی که باید بدانید` (دست‌نوشته‌ها OCR نمی‌شوند و در جست‌وجو نمی‌آیند)
   - **Visual proof:** Screenshot of pen contextual toolbar + mixed typed/handwritten A4 page.
   - **CTA & Links:** `/jozve-nevisi`, `/blog/jaygozin-goodnotes-windows`, `/blog/neveshtan-rooy-pdf-farsi`, `/signup`.

---

## 6. Detailed Blueprints — Trust, Conversion & Help Pages

- **`/faq`:** Retain all 13 pre-signup FAQs (grouped into 5 H2s) and keep `FAQPage` JSON-LD aligned. **Required fix:** Add contextual internal links inside answers (`/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/help`, `/signup`) — currently 0 links.
- **`/about`:** Retain 774-word trust page explaining why a dedicated Persian tool exists, who it is for, what it is NOT (no offline desktop app, no OCR), and verified developer link (`aghasalar.ir`).
- **`/signup` & `/login`:**
  - `/login`: **Must be `noindex, follow`** (returning-user utility route).
  - `/signup`: Currently renders `LoginPage.tsx` SPA shell (`{cardTitle}`). If kept `index`, must have unique `<title>` + `<meta description>` + static semantic intro explaining free start; if kept pure auth form, switch to `noindex, follow` and let `/jozve-nevisi`, `/ai`, `/pdf` carry conversion rankings.
- **`/help` & `/help/*` (15 existing articles in `wiki/articles.ts`):**
  - `/help` (Hub): **Index** — clean entry point to product documentation.
  - **Keep `noindex, follow` (user account / UI chrome docs — 7 docs):** `account`, `security`, `privacy`, `appearance`, `notifications`, `shortcuts`, `navigation`.
  - **Conditional / Evaluate for `index` only if expanded with public context (8 docs):** `start`, `notes`, `editor`, `pages`, `ai`, `subjects`, `export`, `collaboration`. Default recommendation: keep all `/help/*` `noindex` unless a doc answers a distinct long-tail "how to use Sampa Note X" query without competing with `/jozve-nevisi`, `/ai`, `/pdf`, or `/notebook`.

---

## 7. Proposed New Pages & Niche Evaluation

1. **`/blog/jozve-nevisi-goroohi-online` (Proposed — Priority B)**
   - **Primary keyword:** `جزوه نویسی گروهی آنلاین` | **Secondary:** `همکاری در نوشتن جزوه`, `اشتراک گذاری جزوه دانشجویی`.
   - **Verified capability match:** `groups.ts` + `proposals.ts` + Yjs collaboration.
   - **Outline:** (1) مشکل جزوه‌های تیمی در فایل‌های Word/تلگرام، (2) ساخت گروه درسی و دسترسی اعضا، (3) پیشنهاد تغییر و بازبینی (Review Proposals) بدون خراب کردن متن اصلی، (4) تاریخچهٔ نسخه‌ها و خروجی یکپارچه PDF.
   - **Links:** `/notebook`, `/jozve-nevisi`, `/help/collaboration`, `/signup`.

2. **Medical vs. Engineering Niche Evaluation (Strict Non-Amalgamation)**
   - Medical students (`جزوه نویسی پزشکی`: anatomy diagrams, high-volume memorization, flashcards, slide-PDF annotation) and engineering students (`جزوه نویسی مهندسی با فرمول`: LaTeX/MathML equations, Word OMML export, tree/concept hierarchies) have **fundamentally different workflows and search intents**. They must **never** be combined into one generic article.
   - **Decision:** Defer both `/blog/jozve-nevisi-pezeshki` and `/blog/jozve-nevisi-mohandesi-formool` to **Wave 3 (Post-Phase 03)** until core pillars and the 3 thin existing blog posts are rewritten and Search Console confirms demand. When created, build them as two separate, deep, screenshot-backed guides.

---

## 8. Page-by-Page Proof & Screenshot Specification

*(Zero fabricated testimonials, user counts, or AI accuracy percentages allowed.)*

| Page / Group | Required Real Visual Assets |
|---|---|
| `/jozve-nevisi` | 1) Full editor desktop view (A4 RTL page + left page thumbnails + right rail); 2) Educational callout block + formula block closeup |
| `/ai` | 1) `SmartNoteModal` raw-text-to-draft preview; 2) Proposal diff bar; 3) `VoiceToNoteStudio` screen; 4) Tree diagram output; 5) Flashcards panel |
| `/pdf` | 1) On-screen A4 page vs exported PDF print preview; 2) Exported `.docx` opened in Word showing intact Persian RTL + math formula |
| `/notebook` | 1) Subjects & notes organization view; 2) Global search results; 3) Version history restore panel |
| `/blog/*` (6 posts) | At least 1–2 real workflow screenshots per article matching its exact topic (Goodnotes comparison UI, annotated PDF, Voice studio, Pen toolbar) |

---

## 9. GEO & Answer-Engine Optimization Spec

- **Extractable `keyFacts` blocks:** Add `keyFacts` (3–5 single-sentence factual claims) to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/features`, `/about` (currently `keyFacts=0` on all `content.ts` pages, whereas `articles.ts` already uses them).
- **Honest limitation statements:** Every product pillar and AI/PDF article must include a clear 2–3 bullet "محدودیت‌های فعلی" block (no OCR on scanned PDFs, no native `.exe`/`.apk`, no OCR search on pen ink) so answer engines cite Sampa Note accurately.
- **Schema & `llms.txt` alignment:** Keep `FAQPage` JSON-LD on `/`, `/faq`, `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`; keep `BlogPosting` on `/blog/*`; ensure `llms.txt` / `llms-full.txt` reflect updated capability wording in Phase 03.

---

## 10. Internal Linking & Conversion Flow Blueprint

- **Homepage (`/`):** Add structured footer + pillar-section links to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/features`, `/blog`.
- **Product Pillars (`/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`):** Every pillar must link laterally to at least 2 sibling pillars, upward to `/features`, downward to 1–2 relevant `/blog/*` guides, and end with a clear CTA to `/signup`.
- **Blog Articles (`/blog/*`):** Every article must link to its parent product pillar (`/jozve-nevisi`, `/ai`, or `/pdf`), 1–2 related blog posts, and `/signup`.
- **Trust Pages (`/faq`, `/about`):** Link answers directly to `/jozve-nevisi`, `/ai`, `/pdf`, `/notebook`, `/help`.

---

## 11. Implementation Priority & Execution Roadmap for Phase 03

- **Wave 1 — P0 Quick Wins & Technical Fixes:**
  1. Set `/login` to `noindex, follow` (and decide `/signup` indexability).
  2. Add internal links to `/pdf`, `/ai`, `/notebook`, `/faq`, `LandingPage.tsx`, and the 3 linkless blog posts.
  3. Add `keyFacts` to `content.ts` product pillars.
- **Wave 2 — P1 Content Rewrites & Visual Evidence:**
  1. Capture and optimize real product screenshots for all pillars and articles.
  2. Rewrite/expand `/ai`, `/blog/kholase-nevisi-ba-hoosh-masnooi`, `/blog/tabdil-seda-be-jozve`, `/blog/jozve-nevisi-tablet-qalam`.
- **Wave 3 — P2 New Content & Niche Validation:**
  1. Publish `/blog/jozve-nevisi-goroohi-online`.
  2. Re-evaluate `/help/*` indexation and separate medical/engineering guides based on Search Console impressions.
