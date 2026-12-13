# Phase 01 — Persian SEO Keyword Research & Market Intelligence: Sampa Note (`https://sampanote.ir/`)

**Research Date:** 2026-12-11
**Target Market:** Iran (Persian-speaking students, educators, academic researchers, and educational content creators)
**Mode:** Research-only baseline intelligence (zero modifications to production code, routes, metadata, or database).

---

## Section 1 — Executive Summary

### Market Overview
Search demand in Iran for digital note-taking, AI-assisted studying, lecture audio transcription, and Persian PDF creation is strong and growing, yet the current Persian SERP is **fragmented across three mismatched categories**:
1. **Generic foreign productivity/note apps** (Notion, OneNote, Google Docs, Goodnotes, NotebookLM) that suffer from weak RTL/Persian pagination, sanctions/connectivity friction, or lack of A4 print fidelity.
2. **Single-purpose AI/STT utilities** (`nakhoondam.com`, `larastudy.com`, `eboo.ir`, `iotype.com`, `lobbe.ai`) that focus on extraction or chat output without a real block-based A4 editor, collaborative review workflow, or integrated digital pen layer.
3. **Basic web PDF converters** (`pdfmaker.ir`, `eboo.ir`, `i2pdf.com`) that handle file conversion but offer no structured educational authoring experience.

### Main Opportunities
- **Unclaimed Blue-Ocean Position:** Live SERP inspection shows virtually no Iranian web platform combining **RTL A4 pagination + structured educational blocks (callouts, MCQs, KaTeX, tree diagrams) + digital pen annotation + AI draft/voice-to-note pipeline + PDF/Word export** in one browser-based workspace.
- **High-Intent Tool & Workflow Queries:** Queries like `جزوه نویسی آنلاین`, `تبدیل صدای استاد به جزوه`, `تبدیل متن به جزوه با هوش مصنوعی`, `ساخت جزوه PDF`, `صفحه بندی جزوه`, `جزوه نویسی گروهی آنلاین`, and `جایگزین Goodnotes برای ویندوز` have strong acquisition potential and lower SERP saturation than broad generic terms like `خلاصه نویسی با هوش مصنوعی`.

### Biggest Competitive Threats
- **AI Study Wrappers (`nakhoondam.com`, `larastudy.com`):** Competing directly for student mindshare on `ساخت جزوه با هوش مصنوعی` and `تبدیل ویس به جزوه` (including OCR/image-to-note claims that Sampa Note does not currently offer).
- **Google NotebookLM & ChatGPT:** Dominating informational & general AI-study searches, though weak on Persian A4 layout and print-ready formatting.
- **General Persian STT Platforms (`eboo.ir`, `iotype.com`, `amerandish.com`):** Strong authority on `تبدیل صوت به متن فارسی`.

### Recommended Positioning
Position **سمپا نوت (`sampanote.ir`)** as **«استودیوی یکپارچهٔ جزوه‌نویسی فارسی»** — not a generic chat wrapper and not a bare PDF converter, but the only browser-based Persian A4 notebook where typing, structured educational blocks, digital pen, voice-to-note, AI drafting (with user approval), and live group collaboration produce print-identical PDF/Word documents.

---

## Section 2 — Product Capability Matrix

*Grounded directly in live site inspection (`https://sampanote.ir/sitemap.xml`) and codebase verification (`client/src/pages/`, `server/src/seo/`, `server/src/services/ai/`).*

| Capability Area | Status | Actual Implementation | Honest Limitations | Target Keyword Opportunities |
|---|---|---|---|---|
| **RTL A4 Block Editor** | **Fully Implemented** | TipTap editor, real A4 pages, cover/TOC, headers/footers, page numbers, callouts, MCQs/short/long/TF questions, matrix compare, KaTeX formulas | Web-only; no offline native Windows/Android installer | `جزوه نویسی آنلاین`، `ساخت جزوه A4 آنلاین`، `صفحه بندی جزوه`، `جزوه نویسی مهندسی با فرمول` |
| **AI Note Drafting & Refinement** | **Fully Implemented** | `/ai-notes` & editor AI panel: proofread, tone, simplify, summarize, key points, questions, flashcards, tables, tree diagrams, draft from raw text + preview/approval | Requires configured LLM provider or user API key for generative actions; local fallback is structural/extractive only | `ساخت جزوه با هوش مصنوعی`، `تبدیل متن به جزوه`، `ساخت فلش کارت با هوش مصنوعی`، `ساخت نمودار درختی با هوش مصنوعی` |
| **Voice-to-Note Studio** | **Fully Implemented** | `VoiceToNoteStudio` + `/api/ai/voice/*` (Whisper / ElevenLabs STT up to 18 MB + Persian proofreading + structured note generation) | Subject to plan quota/coin cost; no live streaming mic-to-note in 1 click without step review | `تبدیل ویس به جزوه`، `تبدیل صدای استاد به جزوه`، `خلاصه کردن صدای کلاس` |
| **Digital Pen & Shapes** | **Fully Implemented** | 6 tools (pen, pencil, highlighter, marker, eraser, laser), pressure/tilt, palm rejection, ink-to-shape, saved inside page & exported to PDF | Designed around browser Pointer Events on page canvas | `جزوه نویسی با قلم`، `نوشتن با قلم در مرورگر`، `جایگزین Goodnotes برای ویندوز` |
| **PDF / Word / `.pnote` Export** | **Fully Implemented** | Browser print-to-PDF preserving A4 layout, Word export, HTML, full `.pnote` backup | PDF export relies on browser print/PDF pipeline | `ساخت جزوه PDF`، `خروجی PDF قابل چاپ`، `ساخت فایل Word فارسی آنلاین` |
| **PDF Import & Annotation** | **Partially Implemented** | Client-side `parsePdf.ts` extracts text layer & reconstructs A4 pages; user can annotate with pen | **No OCR**; scanned/image-only PDFs cannot be converted to editable text; complex layouts are best-effort | `نوشتن روی PDF فارسی`، `نوشتن روی PDF در مرورگر` *(Avoid `ویرایش PDF فارسی` / `تبدیل عکس به جزوه`)* |
| **Live Group Collaboration** | **Fully Implemented** | Yjs real-time rooms, role permissions, proposal/review workflow | Requires account sign-in | `جزوه نویسی گروهی آنلاین`، `اشتراک گذاری جزوه با دانشجویان` |
| **OCR / Image-to-Note / Native Apps** | **Unsupported** | Not implemented in product | Must **not** be promised in SEO copy or targeted as primary keywords | Exclude `تبدیل عکس جزوه به تایپی` and `دانلود اپلیکیشن اندروید سمپا نوت` |

---

## Section 3 — Master Keyword Database

**Total Discovered & Deduplicated Keywords:** 110
**Verified Numeric Search-Volume Records:** 0 (`Not verified — requires external keyword data.` — Google Keyword Planner, Ahrefs, Semrush, and Google Search Console APIs were not accessible in this environment; no numbers were fabricated.)
**Scoring Formula:** `(Product Relevance × 0.30 + Intent Alignment × 0.25 + Commercial Potential × 0.20 + SERP Opportunity × 0.15 + Competitive Accessibility × 0.10) / 5 × 100`

| # | Keyword | Cluster | Intent | Volume | Competition | Product Relevance | Opportunity Score | Evidence |
|---|---|---|---|---|---|---:|---:|---|
| 1 | جزوه نویسی آنلاین | جزوه‌نویسی آنلاین | Transactional / Tool | Not verified — requires external keyword data. | Low-Medium (SERP dominated by generic blogs/apps) | 5/5 | **98/100** | Live SERP: generic listicles (zoomit, myket); no A4 Persian web editor |
| 2 | سایت جزوه نویسی | جزوه‌نویسی آنلاین | Transactional / Tool | Not verified — requires external keyword data. | Low-Medium | 5/5 | **98/100** | Live SERP: tool roundups, no dedicated Persian A4 web studio |
| 3 | ساخت جزوه آنلاین | جزوه‌نویسی آنلاین | Transactional / Tool | Not verified — requires external keyword data. | Low-Medium | 5/5 | **95/100** | SERP gap for Persian A4 print-ready note builder |
| 4 | جزوه نویسی فارسی | جزوه‌نویسی آنلاین | Informational / Commercial | Not verified — requires external keyword data. | Low | 5/5 | **96/100** | Live SERP lacks RTL-first A4 note tools |
| 5 | نرم افزار جزوه نویسی | جزوه‌نویسی آنلاین | Commercial Investigation | Not verified — requires external keyword data. | Medium-High (app stores/Word/OneNote) | 4/5 | **75/100** | SERP: soft98, myket, Notion/OneNote articles |
| 6 | برنامه جزوه نویسی | جزوه‌نویسی آنلاین | Commercial Investigation | Not verified — requires external keyword data. | Medium-High | 4/5 | **75/100** | SERP: myket, farsroid, listicles |
| 7 | بهترین برنامه جزوه نویسی فارسی | مقایسه و جایگزین | Commercial Investigation | Not verified — requires external keyword data. | Medium | 5/5 | **95/100** | SERP: listicles; strong conversion fit |
| 8 | جزوه نویسی حرفه ای | جزوه‌نویسی آنلاین | Informational / Commercial | Not verified — requires external keyword data. | Low | 5/5 | **89/100** | Weak SERP competition; mainly Word tips |
| 9 | ساخت جزوه حرفه ای | جزوه‌نویسی آنلاین | Transactional / Commercial | Not verified — requires external keyword data. | Low | 5/5 | **94/100** | SERP: Word/Canva tutorials |
| 10 | دفتر دیجیتال | دفتر دیجیتال | Commercial / Informational | Not verified — requires external keyword data. | Medium | 4/5 | **78/100** | SERP: Goodnotes/OneNote/Notion comparisons |
| 11 | یادداشت برداری آنلاین | دفتر دیجیتال | Transactional / Tool | Not verified — requires external keyword data. | Medium | 4/5 | **75/100** | SERP: Google Keep, Notion, Simplenote |
| 12 | نوت برداری آنلاین | دفتر دیجیتال | Transactional / Tool | Not verified — requires external keyword data. | Low-Medium (spelling variant) | 4/5 | **80/100** | Persian loanword variant of یادداشت برداری آنلاین |
| 13 | جزوهنویسی آنلاین | جزوه‌نویسی آنلاین | Transactional / Tool | Not verified — requires external keyword data. | Low (no-space variant) | 5/5 | **100/100** | No-space Persian orthography variant |
| 14 | دفترچه جزوه آنلاین | دفتر دیجیتال | Transactional | Not verified — requires external keyword data. | Low | 5/5 | **96/100** | Exact category match for Sampa Note positioning |
| 15 | سایت ساخت جزوه درسی | جزوه‌نویسی آنلاین | Transactional | Not verified — requires external keyword data. | Low | 5/5 | **98/100** | High student intent, low dedicated SERP results |
| 16 | جزوه نویسی با هوش مصنوعی | جزوه‌نویس هوش مصنوعی | Transactional / Commercial | Not verified — requires external keyword data. | Medium (nakhoondam, larastudy, blogs) | 5/5 | **93/100** | Live SERP: nakhoondam.com, larastudy.com, zoomit |
| 17 | ساخت جزوه با هوش مصنوعی | جزوه‌نویس هوش مصنوعی | Transactional / Commercial | Not verified — requires external keyword data. | Medium (nakhoondam, larastudy) | 5/5 | **93/100** | Live SERP: nakhoondam, larastudy, myket |
| 18 | هوش مصنوعی جزوه نویس | جزوه‌نویس هوش مصنوعی | Commercial Investigation | Not verified — requires external keyword data. | Medium | 5/5 | **93/100** | High-intent direct product query |
| 19 | تبدیل متن به جزوه | جزوه‌نویس هوش مصنوعی | Transactional / Tool | Not verified — requires external keyword data. | Low-Medium | 5/5 | **98/100** | Directly solved by /ai-notes pipeline |
| 20 | تبدیل متن به جزوه با هوش مصنوعی | جزوه‌نویس هوش مصنوعی | Transactional | Not verified — requires external keyword data. | Low-Medium | 5/5 | **98/100** | High-intent long-tail variant |
| 21 | خلاصه نویسی با هوش مصنوعی | جزوه‌نویس هوش مصنوعی | Transactional / Tool | Not verified — requires external keyword data. | High (ChatGPT, general AI tools) | 4/5 | **73/100** | Live SERP: general AI sites, nabeghestudio |
| 22 | خلاصه نویسی جزوه با هوش مصنوعی | جزوه‌نویس هوش مصنوعی | Transactional | Not verified — requires external keyword data. | Low-Medium | 5/5 | **95/100** | More specific study intent than generic summarization |
| 23 | ساخت فلش کارت با هوش مصنوعی | جزوه‌نویس هوش مصنوعی | Transactional / Tool | Not verified — requires external keyword data. | Medium (NotebookLM, RemNote, gapgpt) | 5/5 | **89/100** | Live SERP: gapgpt.ir, mindomax, myket |
| 24 | ساخت نمودار درختی با هوش مصنوعی | جزوه‌نویس هوش مصنوعی | Transactional / Tool | Not verified — requires external keyword data. | Low-Medium (Napkin AI, Mermaid) | 5/5 | **94/100** | Live SERP: sariasan, youtube; no Persian in-editor tool |
| 25 | رسم نمودار درختی آنلاین فارسی | جزوه‌نویس هوش مصنوعی | Transactional | Not verified — requires external keyword data. | Low | 5/5 | **96/100** | SERP gap for RTL Persian tree diagram inside notes |
| 26 | تولید نمونه سوال با هوش مصنوعی | جزوه‌نویس هوش مصنوعی | Transactional / Commercial | Not verified — requires external keyword data. | Medium | 5/5 | **91/100** | High teacher & student demand |
| 27 | ساخت سوال تستی از متن با هوش مصنوعی | جزوه‌نویس هوش مصنوعی | Transactional | Not verified — requires external keyword data. | Low-Medium | 5/5 | **91/100** | Specific block type supported natively (`mcqBlock`) |
| 28 | ویراستاری متن فارسی با هوش مصنوعی | جزوه‌نویس هوش مصنوعی | Transactional / Tool | Not verified — requires external keyword data. | Medium | 4/5 | **74/100** | Matches proofread/normalizePersianText feature |
| 29 | هوش مصنوعی تبدیل جزوه | جزوه‌نویس هوش مصنوعی | Commercial Investigation | Not verified — requires external keyword data. | Low-Medium | 5/5 | **86/100** | Query variant around AI study tools |
| 30 | سایت ساخت جزوه با هوش مصنوعی | جزوه‌نویس هوش مصنوعی | Transactional | Not verified — requires external keyword data. | Medium | 5/5 | **93/100** | Commercial SaaS signup intent |
| 31 | تبدیل ویس به جزوه | تبدیل صدا به جزوه | Transactional / Tool | Not verified — requires external keyword data. | Medium (nakhoondam, larastudy, myket) | 5/5 | **95/100** | Live SERP: nakhoondam, larastudy, myket guides |
| 32 | تبدیل صدای استاد به جزوه | تبدیل صدا به جزوه | Transactional / Tool | Not verified — requires external keyword data. | Low-Medium | 5/5 | **98/100** | Exact student pain point; high conversion intent |
| 33 | تبدیل صدای کلاس به متن | تبدیل صدا به جزوه | Transactional / Tool | Not verified — requires external keyword data. | Medium (eboo, iotype, amerandish) | 5/5 | **84/100** | Live SERP: eboo.ir, iotype.com, amerandish.com |
| 34 | تبدیل صوت به متن فارسی | تبدیل صدا به جزوه | Transactional / Tool | Not verified — requires external keyword data. | High (eboo, iotype, turboscribe) | 4/5 | **73/100** | Competitive STT SERP; Sampa differentiates with full note output |
| 35 | تبدیل فایل صوتی به جزوه با هوش مصنوعی | تبدیل صدا به جزوه | Transactional | Not verified — requires external keyword data. | Low-Medium | 5/5 | **98/100** | Exact match for VoiceToNoteStudio pipeline |
| 36 | خلاصه کردن صدای کلاس | تبدیل صدا به جزوه | Transactional / Informational | Not verified — requires external keyword data. | Low | 5/5 | **94/100** | Low competition long-tail with clear tool fit |
| 37 | تبدیل ویس به متن فارسی آنلاین | تبدیل صدا به جزوه | Transactional / Tool | Not verified — requires external keyword data. | Medium-High (eboo, iotype) | 4/5 | **75/100** | Live SERP: eboo.ir, iotype.com |
| 38 | تبدیل صدا به جزوه رایگان | تبدیل صدا به جزوه | Transactional / Price-sensitive | Not verified — requires external keyword data. | Medium | 3/5 | **61/100** | Note: cloud STT uses quota/coins — position honestly as free signup + trial/plan |
| 39 | پیاده سازی صوت کلاس با هوش مصنوعی | تبدیل صدا به جزوه | Transactional | Not verified — requires external keyword data. | Low | 5/5 | **96/100** | Formal Persian phrasing for lecture transcription |
| 40 | تبدیل پادکست یا جلسه به جزوه فارسی | تبدیل صدا به جزوه | Transactional | Not verified — requires external keyword data. | Low (lobbe.ai competes on meetings) | 4/5 | **80/100** | Live SERP: lobbe.ai |
| 41 | ساخت PDF فارسی | PDF و خروجی سند | Transactional / Tool | Not verified — requires external keyword data. | Medium-High (pdfmaker.ir, eboo.ir) | 5/5 | **89/100** | Live SERP: pdfmaker.ir, eboo.ir, aspose |
| 42 | ساخت جزوه PDF | PDF و خروجی سند | Transactional / Tool | Not verified — requires external keyword data. | Low-Medium | 5/5 | **98/100** | High relevance; few tools focus on structured study booklets |
| 43 | تبدیل متن به PDF فارسی | PDF و خروجی سند | Transactional / Tool | Not verified — requires external keyword data. | Medium-High (eboo.ir, smallpdf) | 5/5 | **77/100** | Live SERP: eboo.ir |
| 44 | ساخت فایل PDF آنلاین | PDF و خروجی سند | Transactional / Tool | Not verified — requires external keyword data. | High | 4/5 | **69/100** | Broad PDF tool SERP |
| 45 | نوشتن روی PDF فارسی | PDF و خروجی سند | Transactional / Tool | Not verified — requires external keyword data. | Medium (Xodo, Drawboard, Notein) | 4/5 | **78/100** | Supported via PDF text import + pen layer (best-effort, no OCR) |
| 46 | نوشتن روی PDF در مرورگر | PDF و خروجی سند | Transactional / Tool | Not verified — requires external keyword data. | Low-Medium | 4/5 | **83/100** | Supported without installing Xodo/Acrobat |
| 47 | ویرایش PDF فارسی | PDF و خروجی سند | Transactional / Tool | Not verified — requires external keyword data. | High | 2/5 | **44/100** | Partial/best-effort only (text-layer PDFs, no native PDF vector/OCR edit) — avoid overpromising |
| 48 | صفحه بندی جزوه | PDF و خروجی سند | Informational / Tool | Not verified — requires external keyword data. | Low | 5/5 | **96/100** | Exact match for A4 pagination, cover, TOC, headers |
| 49 | ساخت فایل Word فارسی آنلاین | PDF و خروجی سند | Transactional / Tool | Not verified — requires external keyword data. | Medium | 4/5 | **74/100** | Export to Word (.doc/.docx HTML) exists |
| 50 | خروجی PDF قابل چاپ | PDF و خروجی سند | Transactional / Informational | Not verified — requires external keyword data. | Low | 5/5 | **96/100** | Zero-drift print preview & A4 margins |
| 51 | قالب جزوه درسی آماده | PDF و خروجی سند | Transactional / Informational | Not verified — requires external keyword data. | Low-Medium | 5/5 | **86/100** | Matches TemplatesPage & PageDesignModal |
| 52 | ساخت جزوه A4 آنلاین | PDF و خروجی سند | Transactional | Not verified — requires external keyword data. | Low | 5/5 | **100/100** | Unique A4 differentiator vs infinite-canvas tools |
| 53 | جزوه نویسی با قلم | قلم و تبلت | Commercial / Transactional | Not verified — requires external keyword data. | Medium | 5/5 | **91/100** | Live SERP: tablet apps (Samsung Notes, Notein, Goodnotes) |
| 54 | جزوه نویسی با تبلت | قلم و تبلت | Informational / Commercial | Not verified — requires external keyword data. | Medium | 5/5 | **84/100** | High student tablet audience |
| 55 | برنامه جزوه نویسی با قلم | قلم و تبلت | Commercial Investigation | Not verified — requires external keyword data. | Medium | 5/5 | **89/100** | Live SERP: Android/iPad app roundups |
| 56 | دفتر دیجیتال دانشجویی | دفتر دیجیتال | Commercial Investigation | Not verified — requires external keyword data. | Low-Medium | 5/5 | **98/100** | Exact persona + product positioning |
| 57 | یادداشت برداری دیجیتال | دفتر دیجیتال | Informational / Commercial | Not verified — requires external keyword data. | Low-Medium | 4/5 | **76/100** | Informational top-of-funnel |
| 58 | نوشتن با قلم در مرورگر | قلم و تبلت | Transactional / Informational | Not verified — requires external keyword data. | Low | 5/5 | **96/100** | Zero competition; strong browser-based USP |
| 59 | برنامه نوشتن با قلم نوری | قلم و تبلت | Commercial Investigation | Not verified — requires external keyword data. | Low-Medium | 4/5 | **80/100** | Popular among Iranian teachers/students with Wacom/XP-Pen |
| 60 | نرم افزار جزوه نویسی برای لپ تاپ | قلم و تبلت | Commercial Investigation | Not verified — requires external keyword data. | Medium | 5/5 | **95/100** | High demand from Windows laptop users |
| 61 | جایگزین Goodnotes برای ویندوز | مقایسه و جایگزین | Commercial Investigation | Not verified — requires external keyword data. | Low-Medium (reddit, pocketnote) | 5/5 | **98/100** | Live SERP: English/Persian threads; existing article on site |
| 62 | بهترین جایگزین Goodnotes | مقایسه و جایگزین | Commercial Investigation | Not verified — requires external keyword data. | Medium | 5/5 | **89/100** | Live SERP: Notein, OneNote, Samsung Notes |
| 63 | جایگزین Word برای جزوه نویسی | مقایسه و جایگزین | Commercial Investigation | Not verified — requires external keyword data. | Low | 5/5 | **100/100** | Directly targets Word's layout/RTL/callout pain points |
| 64 | جایگزین Notion فارسی | مقایسه و جایگزین | Commercial Investigation | Not verified — requires external keyword data. | Low-Medium | 4/5 | **80/100** | Notion lacks native RTL A4 pagination & local Persian UX |
| 65 | جایگزین OneNote آنلاین | مقایسه و جایگزین | Commercial Investigation | Not verified — requires external keyword data. | Low | 4/5 | **83/100** | OneNote infinite canvas fails A4 print pagination |
| 66 | مقایسه نرم افزارهای جزوه نویسی | مقایسه و جایگزین | Commercial Investigation | Not verified — requires external keyword data. | Low-Medium | 5/5 | **86/100** | Comparison content cluster |
| 67 | بهترین ابزار ساخت جزوه | مقایسه و جایگزین | Commercial Investigation | Not verified — requires external keyword data. | Medium | 5/5 | **93/100** | Broad commercial intent |
| 68 | جایگزین Canva برای ساخت جزوه | مقایسه و جایگزین | Commercial Investigation | Not verified — requires external keyword data. | Low | 4/5 | **83/100** | Canva has Persian font/multi-page text workflow friction |
| 69 | سایت شبیه NotebookLM فارسی | مقایسه و جایگزین | Commercial Investigation | Not verified — requires external keyword data. | Low-Medium | 4/5 | **80/100** | NotebookLM appears prominently in Persian AI note SERPs |
| 70 | جایگزین نخوندم | مقایسه و جایگزین | Commercial / Brand Alt | Not verified — requires external keyword data. | Low | 5/5 | **100/100** | Direct competitor alternative search |
| 71 | جزوه نویسی پزشکی | کاربردهای تخصصی و درسی | Informational / Commercial | Not verified — requires external keyword data. | Low-Medium | 5/5 | **89/100** | Strong PMF: seeded physiology booklet exists in product |
| 72 | بهترین برنامه جزوه نویسی برای دانشجویان پزشکی | کاربردهای تخصصی و درسی | Commercial Investigation | Not verified — requires external keyword data. | Low | 5/5 | **98/100** | High-LTV niche segment in Iran |
| 73 | جزوه نویسی مهندسی با فرمول | کاربردهای تخصصی و درسی | Informational / Tool | Not verified — requires external keyword data. | Low | 5/5 | **96/100** | KaTeX mathEquation + RTL text support |
| 74 | تایپ فرمول ریاضی آنلاین فارسی | کاربردهای تخصصی و درسی | Transactional / Tool | Not verified — requires external keyword data. | Low-Medium | 4/5 | **76/100** | Supported via KaTeX `mathEquation` block |
| 75 | جزوه نویسی گروهی آنلاین | همکاری و آموزش | Transactional / Commercial | Not verified — requires external keyword data. | Low | 5/5 | **100/100** | Unique USP: Yjs live collab + Proposal review workflow |
| 76 | اشتراک گذاری جزوه با دانشجویان | همکاری و آموزش | Transactional / Informational | Not verified — requires external keyword data. | Low | 4/5 | **83/100** | Supported via Groups + Classroom plans + PDF/pnote export |
| 77 | ساخت جزوه کلاسی برای معلمان | همکاری و آموزش | Commercial / Transactional | Not verified — requires external keyword data. | Low | 5/5 | **94/100** | Matches classroom plans & callout/question blocks |
| 78 | پلتفرم جزوه نویسی دانشگاهی | کاربردهای تخصصی و درسی | Commercial Investigation | Not verified — requires external keyword data. | Low | 5/5 | **98/100** | B2C/Classroom positioning |
| 79 | جزوه نویسی کنکور آنلاین | کاربردهای تخصصی و درسی | Informational / Commercial | Not verified — requires external keyword data. | Low-Medium | 4/5 | **80/100** | Matches flashcard, exam callout, and summary modes |
| 80 | مقایسه دو مبحث در جزوه جدول | کاربردهای تخصصی و درسی | Informational / Tool | Not verified — requires external keyword data. | Low | 4/5 | **78/100** | Natively supported via `matrixCompareBlock` |
| 81 | چگونه جزوه خوب بنویسیم | سوالات و راهنما (AEO) | Informational | Not verified — requires external keyword data. | Medium-High (study blogs) | 3/5 | **65/100** | Broad informational top-of-funnel |
| 82 | چگونه روی فایل PDF بنویسیم | سوالات و راهنما (AEO) | Informational / Tool | Not verified — requires external keyword data. | Medium | 4/5 | **83/100** | Existing article `/blog/neveshtan-rooy-pdf-farsi` |
| 83 | چرا متن فارسی در PDF به هم میریزد | سوالات و راهنما (AEO) | Informational / Problem | Not verified — requires external keyword data. | Low-Medium | 4/5 | **76/100** | Problem-solving search leading to Sampa PDF export |
| 84 | چطور فایل صوتی کلاس را به متن تبدیل کنیم | سوالات و راهنما (AEO) | Informational / Tool | Not verified — requires external keyword data. | Low-Medium | 5/5 | **91/100** | New article `/blog/tabdil-seda-be-jozve` |
| 85 | چگونه از جزوه خروجی PDF بگیریم | سوالات و راهنما (AEO) | Informational | Not verified — requires external keyword data. | Low | 4/5 | **76/100** | Matches `/pdf` + `/help/export` |
| 86 | بهترین سایت خلاصه نویسی متن فارسی | سوالات و راهنما (AEO) | Commercial Investigation | Not verified — requires external keyword data. | Medium | 4/5 | **75/100** | Competes with general AI tools |
| 87 | آیا هوش مصنوعی میتواند جزوه بسازد | سوالات و راهنما (AEO) | Informational | Not verified — requires external keyword data. | Low | 5/5 | **91/100** | Direct AEO/GEO citation query |
| 88 | بهترین روش خلاصه برداری از کتاب درسی | سوالات و راهنما (AEO) | Informational | Not verified — requires external keyword data. | Medium | 4/5 | **74/100** | Top-of-funnel study method query |
| 89 | نحوه تایپ جزوه با فرمول و شکل | سوالات و راهنما (AEO) | Informational | Not verified — requires external keyword data. | Low | 5/5 | **91/100** | Strong product fit (KaTeX + shapes + pen) |
| 90 | چطور جزوه گروهی بنویسیم | سوالات و راهنما (AEO) | Informational | Not verified — requires external keyword data. | Low | 5/5 | **96/100** | Zero competition; highlights Yjs + Proposals |
| 91 | سمپا نوت | برند | Navigational | Not verified — requires external keyword data. | Low (brand) | 5/5 | **100/100** | Owned domain sampanote.ir |
| 92 | ورود به سمپا نوت | برند | Navigational | Not verified — requires external keyword data. | Low (brand) | 5/5 | **100/100** | Matches `/login` metadata |
| 93 | Sampa Note | برند | Navigational | Not verified — requires external keyword data. | Low (brand) | 5/5 | **100/100** | Matches `alternateName` in schema |
| 94 | امکانات سمپا نوت | برند | Commercial / Informational | Not verified — requires external keyword data. | Low | 5/5 | **96/100** | Matches `/features` |
| 95 | قیمت سمپا نوت | برند | Commercial / Transactional | Not verified — requires external keyword data. | Low | 4/5 | **89/100** | Mapped to `/faq` (plans live in-app) |
| 96 | جزوه ساز آنلاین | جزوه‌نویسی آنلاین | Transactional | Not verified — requires external keyword data. | Low | 5/5 | **100/100** | Common Persian tool suffix (-ساز) |
| 97 | جزوه ساز هوش مصنوعی | جزوه‌نویس هوش مصنوعی | Transactional | Not verified — requires external keyword data. | Low | 5/5 | **98/100** | Short transactional variant |
| 98 | تبدیل جزوه دست نویس به تایپی | PDF و خروجی سند | Informational / Unsupported | Not verified — requires external keyword data. | Medium | 1/5 | **34/100** | UNSUPPORTED: No OCR for handwritten photos — do NOT target |
| 99 | تبدیل عکس به جزوه با هوش مصنوعی | جزوه‌نویس هوش مصنوعی | Transactional / Unsupported | Not verified — requires external keyword data. | Medium (nakhoondam targets this) | 1/5 | **29/100** | UNSUPPORTED: No OCR/vision ingestion yet — avoid until OCR ships |
| 100 | برنامه نوشتن جزوه با گوشی | قلم و تبلت | Commercial Investigation | Not verified — requires external keyword data. | Medium | 4/5 | **74/100** | Mobile web/PWA works; native app does not exist |
| 101 | ساخت جلد جزوه آنلاین | PDF و خروجی سند | Transactional | Not verified — requires external keyword data. | Low | 5/5 | **96/100** | Directly supported via CoverInsertModal |
| 102 | اضافه کردن فهرست مطالب به جزوه | PDF و خروجی سند | Informational / Tool | Not verified — requires external keyword data. | Low | 5/5 | **87/100** | Auto TOC page supported in editor |
| 103 | برنامه یادداشت برداری فارسی بدون تحریم | مقایسه و جایگزین | Commercial Investigation | Not verified — requires external keyword data. | Low | 5/5 | **100/100** | Key Iranian market pain point vs Notion/Google |
| 104 | ذخیره خودکار جزوه آنلاین | دفتر دیجیتال | Informational / Commercial | Not verified — requires external keyword data. | Low | 4/5 | **81/100** | Autosave + Version history + Trash recovery |
| 105 | ویرایشگر متن فارسی آنلاین با خروجی PDF | PDF و خروجی سند | Transactional | Not verified — requires external keyword data. | Low-Medium | 5/5 | **91/100** | Combines editor + PDF output intent |
| 106 | ساخت جزوه با کادر نکته و مثال | جزوه‌نویسی آنلاین | Transactional | Not verified — requires external keyword data. | Low | 5/5 | **96/100** | Unique edu-blocks differentiator |
| 107 | تبدیل متن انگلیسی به جزوه فارسی | جزوه‌نویس هوش مصنوعی | Transactional | Not verified — requires external keyword data. | Low-Medium | 4/5 | **80/100** | Possible with LLM provider on /ai-notes |
| 108 | داشبورد مدیریت جزوه های درسی | دفتر دیجیتال | Commercial / Informational | Not verified — requires external keyword data. | Low | 5/5 | **91/100** | Subjects + Chapters + Tags + Global Search |
| 109 | حاشیه نویسی روی اسلاید و جزوه PDF | قلم و تبلت | Transactional | Not verified — requires external keyword data. | Low-Medium | 4/5 | **80/100** | Best-effort PDF text import + pen annotation |
| 110 | تولید خلاصه درس برای شب امتحان | جزوه‌نویس هوش مصنوعی | Transactional / Informational | Not verified — requires external keyword data. | Low-Medium | 5/5 | **95/100** | High seasonal conversion intent (midterms/finals) |

---

## Section 4 — Top 50 Priority Keywords

### 1. جزوهنویسی آنلاین (Score: 100/100)
- **Why it matters:** No-space Persian orthography variant.
- **Who searches for it:** کاربران موبایل.
- **What the user expects:** ساخت جزوه در مرورگر.
- **Satisfying Sampa Note feature:** سمپا نوت.

### 2. ساخت جزوه A4 آنلاین (Score: 100/100)
- **Why it matters:** Unique A4 differentiator vs infinite-canvas tools.
- **Who searches for it:** دانشجویان و اساتید.
- **What the user expects:** تایپ جزوه با ابعاد دقیق کاغذ A4.
- **Satisfying Sampa Note feature:** بوم A4 سمپا نوت.

### 3. جایگزین Word برای جزوه نویسی (Score: 100/100)
- **Why it matters:** Directly targets Word's layout/RTL/callout pain points.
- **Who searches for it:** دانشجویان خسته از Word.
- **What the user expects:** ابزار سریع‌تر با کادر نکته و فرمول.
- **Satisfying Sampa Note feature:** /blog/behtarin-barname-jozve-nevisi.

### 4. جایگزین نخوندم (Score: 100/100)
- **Why it matters:** Direct competitor alternative search.
- **Who searches for it:** کاربران ناراضی یا مقایسه‌گر.
- **What the user expects:** جایگزینی با ویرایشگر کامل A4 و کنترل کاربر.
- **Satisfying Sampa Note feature:** /ai + مقایسه.

### 5. جزوه نویسی گروهی آنلاین (Score: 100/100)
- **Why it matters:** Unique USP: Yjs live collab + Proposal review workflow.
- **Who searches for it:** گروه‌های درسی دانشگاه.
- **What the user expects:** نوشتن مشترک جزوه بین چند دانشجو با تایید پیشنهاد.
- **Satisfying Sampa Note feature:** /features + /help/collaboration.

### 6. سمپا نوت (Score: 100/100)
- **Why it matters:** Owned domain sampanote.ir.
- **Who searches for it:** کاربران آشنا با برند.
- **What the user expects:** ورود به سایت یا ثبت‌نام.
- **Satisfying Sampa Note feature:** /.

### 7. ورود به سمپا نوت (Score: 100/100)
- **Why it matters:** Matches `/login` metadata.
- **Who searches for it:** کاربران فعلی.
- **What the user expects:** ورود سریع به حساب.
- **Satisfying Sampa Note feature:** /login.

### 8. Sampa Note (Score: 100/100)
- **Why it matters:** Matches `alternateName` in schema.
- **Who searches for it:** کاربران دوزبانه.
- **What the user expects:** پیدا کردن سایت سمپا نوت.
- **Satisfying Sampa Note feature:** /.

### 9. جزوه ساز آنلاین (Score: 100/100)
- **Why it matters:** Common Persian tool suffix (-ساز).
- **Who searches for it:** دانشجویان و معلمان.
- **What the user expects:** ساخت سریع جزوه بدون نرم‌افزار.
- **Satisfying Sampa Note feature:** /jozve-nevisi.

### 10. برنامه یادداشت برداری فارسی بدون تحریم (Score: 100/100)
- **Why it matters:** Key Iranian market pain point vs Notion/Google.
- **Who searches for it:** کاربران ایرانی.
- **What the user expects:** ابزار بومی پایدار با سرور ایران.
- **Satisfying Sampa Note feature:** /about + /features.

### 11. جزوه نویسی آنلاین (Score: 98/100)
- **Why it matters:** Live SERP: generic listicles (zoomit, myket); no A4 Persian web editor.
- **Who searches for it:** دانشجویان و دانش‌آموزان.
- **What the user expects:** ورود سریع به محیط نوشتن جزوه فارسی بدون نصب.
- **Satisfying Sampa Note feature:** ویرایشگر بلوکی A4 + حساب رایگان.

### 12. سایت جزوه نویسی (Score: 98/100)
- **Why it matters:** Live SERP: tool roundups, no dedicated Persian A4 web studio.
- **Who searches for it:** دانشجویان.
- **What the user expects:** پیدا کردن وب‌سایت آماده برای تایپ و ساخت جزوه.
- **Satisfying Sampa Note feature:** برنامه وب سمپا نوت در مرورگر.

### 13. سایت ساخت جزوه درسی (Score: 98/100)
- **Why it matters:** High student intent, low dedicated SERP results.
- **Who searches for it:** دانشجویان و دانش‌آموزان.
- **What the user expects:** ساخت جزوه درسی مرتب و قابل چاپ.
- **Satisfying Sampa Note feature:** بلوک‌های درسی + خروجی PDF.

### 14. تبدیل متن به جزوه (Score: 98/100)
- **Why it matters:** Directly solved by /ai-notes pipeline.
- **Who searches for it:** دانشجویان و اساتید.
- **What the user expects:** ورود متن خام کتاب/مقاله و دریافت جزوه ساختاریافته.
- **Satisfying Sampa Note feature:** ساخت جزوه از متن خام در سمپا نوت.

### 15. تبدیل متن به جزوه با هوش مصنوعی (Score: 98/100)
- **Why it matters:** High-intent long-tail variant.
- **Who searches for it:** دانشجویان.
- **What the user expects:** ساختاردهی خودکار متن با تیتر و نکته.
- **Satisfying Sampa Note feature:** pipeline.ts + بلوک‌های تعریف/نکته/مثال.

### 16. تبدیل صدای استاد به جزوه (Score: 98/100)
- **Why it matters:** Exact student pain point; high conversion intent.
- **Who searches for it:** دانشجویان دانشگاه و پزشکی.
- **What the user expects:** آپلود صدای استاد و دریافت جزوه منظم A4.
- **Satisfying Sampa Note feature:** VoiceToNoteStudio ۵ مرحله‌ای.

### 17. تبدیل فایل صوتی به جزوه با هوش مصنوعی (Score: 98/100)
- **Why it matters:** Exact match for VoiceToNoteStudio pipeline.
- **Who searches for it:** دانشجویان.
- **What the user expects:** آپلود فایل صوتی تا ۱۸ مگابایت و ساخت جزوه.
- **Satisfying Sampa Note feature:** VoiceToNoteStudio.

### 18. ساخت جزوه PDF (Score: 98/100)
- **Why it matters:** High relevance; few tools focus on structured study booklets.
- **Who searches for it:** دانشجویان و دبیران.
- **What the user expects:** تایپ و خروجی گرفتن جزوه در قالب PDF A4.
- **Satisfying Sampa Note feature:** ویرایشگر A4 + صفحه جلد + فهرست + PDF.

### 19. دفتر دیجیتال دانشجویی (Score: 98/100)
- **Why it matters:** Exact persona + product positioning.
- **Who searches for it:** دانشجویان.
- **What the user expects:** دفتر یکپارچه برای کل ترم و درس‌ها.
- **Satisfying Sampa Note feature:** موضوع‌بندی + برچسب + جزوه‌های A4.

### 20. جایگزین Goodnotes برای ویندوز (Score: 98/100)
- **Why it matters:** Live SERP: English/Persian threads; existing article on site.
- **Who searches for it:** کاربران ویندوز و اندروید.
- **What the user expects:** ابزاری شبیه Goodnotes با پشتیبانی فارسی.
- **Satisfying Sampa Note feature:** /blog/jaygozin-goodnotes-windows.

### 21. بهترین برنامه جزوه نویسی برای دانشجویان پزشکی (Score: 98/100)
- **Why it matters:** High-LTV niche segment in Iran.
- **Who searches for it:** دانشجویان علوم پزشکی.
- **What the user expects:** ترکیب تبدیل ویس استاد + PDF + فلش‌کارت + قلم.
- **Satisfying Sampa Note feature:** /blog/tabdil-seda-be-jozve.

### 22. پلتفرم جزوه نویسی دانشگاهی (Score: 98/100)
- **Why it matters:** B2C/Classroom positioning.
- **Who searches for it:** دانشجویان و اساتید.
- **What the user expects:** فضای منظم برای همه درس‌های ترم.
- **Satisfying Sampa Note feature:** /notebook.

### 23. جزوه ساز هوش مصنوعی (Score: 98/100)
- **Why it matters:** Short transactional variant.
- **Who searches for it:** دانشجویان.
- **What the user expects:** تولید خودکار جزوه.
- **Satisfying Sampa Note feature:** /ai.

### 24. جزوه نویسی فارسی (Score: 96/100)
- **Why it matters:** Live SERP lacks RTL-first A4 note tools.
- **Who searches for it:** دانشجویان ایرانی.
- **What the user expects:** ابزاری که راست‌به‌چپ، فونت فارسی و فرمول را خراب نکند.
- **Satisfying Sampa Note feature:** تایپ راست‌چپ Sahel/Vazirmatn + KaTeX.

### 25. دفترچه جزوه آنلاین (Score: 96/100)
- **Why it matters:** Exact category match for Sampa Note positioning.
- **Who searches for it:** دانشجویان.
- **What the user expects:** دفترچه اختصاصی جزوه‌های درسی.
- **Satisfying Sampa Note feature:** موضوع‌بندی + صفحه‌های A4.

### 26. رسم نمودار درختی آنلاین فارسی (Score: 96/100)
- **Why it matters:** SERP gap for RTL Persian tree diagram inside notes.
- **Who searches for it:** دانشجویان و پژوهشگران.
- **What the user expects:** ساخت نمودار درختی فارسی کنار متن جزوه.
- **Satisfying Sampa Note feature:** بلوک نمودار درختی در ویرایشگر.

### 27. پیاده سازی صوت کلاس با هوش مصنوعی (Score: 96/100)
- **Why it matters:** Formal Persian phrasing for lecture transcription.
- **Who searches for it:** دانشجویان ارشد/دکتری و پزشکی.
- **What the user expects:** تبدیل سخنرانی درسی به متن ویراستاری‌شده.
- **Satisfying Sampa Note feature:** VoiceToNoteStudio.

### 28. صفحه بندی جزوه (Score: 96/100)
- **Why it matters:** Exact match for A4 pagination, cover, TOC, headers.
- **Who searches for it:** دانشجویان و تایپیست‌ها.
- **What the user expects:** تنظیم قطع A4، حاشیه، جلد و شماره صفحه.
- **Satisfying Sampa Note feature:** طراحی صفحه + PageRange + CoverInsertModal.

### 29. خروجی PDF قابل چاپ (Score: 96/100)
- **Why it matters:** Zero-drift print preview & A4 margins.
- **Who searches for it:** دانشجویان.
- **What the user expects:** اطمینان از یکی بودن نمای صفحه با خروجی چاپ.
- **Satisfying Sampa Note feature:** پیش‌نمایش چاپ A4.

### 30. نوشتن با قلم در مرورگر (Score: 96/100)
- **Why it matters:** Zero competition; strong browser-based USP.
- **Who searches for it:** کاربران سرفیس و تبلت.
- **What the user expects:** استفاده از قلم بدون نصب برنامه.
- **Satisfying Sampa Note feature:** لایه قلم و Ink-to-Shape در مرورگر.

### 31. جزوه نویسی مهندسی با فرمول (Score: 96/100)
- **Why it matters:** KaTeX mathEquation + RTL text support.
- **Who searches for it:** دانشجویان فنی و مهندسی.
- **What the user expects:** نوشتن فرمول ریاضی کنار متن فارسی بدون به‌هم‌ریختگی.
- **Satisfying Sampa Note feature:** /features.

### 32. چطور جزوه گروهی بنویسیم (Score: 96/100)
- **Why it matters:** Zero competition; highlights Yjs + Proposals.
- **Who searches for it:** دانشجویان.
- **What the user expects:** همکاری هم‌زمان و بررسی پیشنهاد هم‌گروهی‌ها.
- **Satisfying Sampa Note feature:** /help/collaboration.

### 33. امکانات سمپا نوت (Score: 96/100)
- **Why it matters:** Matches `/features`.
- **Who searches for it:** کاربران در حال ارزیابی.
- **What the user expects:** بررسی کامل امکانات پیش از ثبت‌نام.
- **Satisfying Sampa Note feature:** /features.

### 34. ساخت جلد جزوه آنلاین (Score: 96/100)
- **Why it matters:** Directly supported via CoverInsertModal.
- **Who searches for it:** دانشجویان و دبیران.
- **What the user expects:** طراحی جلد اول و آخر جزوه.
- **Satisfying Sampa Note feature:** /pdf + /help/pages.

### 35. ساخت جزوه با کادر نکته و مثال (Score: 96/100)
- **Why it matters:** Unique edu-blocks differentiator.
- **Who searches for it:** معلمان و دانشجویان.
- **What the user expects:** کادرهای آماده تعریف، نکته و تست.
- **Satisfying Sampa Note feature:** /features.

### 36. ساخت جزوه آنلاین (Score: 95/100)
- **Why it matters:** SERP gap for Persian A4 print-ready note builder.
- **Who searches for it:** دانشجویان و اساتید.
- **What the user expects:** تولید جزوه ساختاریافته با خروجی PDF.
- **Satisfying Sampa Note feature:** ویرایشگر A4 + بلوک‌های آموزشی + خروجی PDF.

### 37. بهترین برنامه جزوه نویسی فارسی (Score: 95/100)
- **Why it matters:** SERP: listicles; strong conversion fit.
- **Who searches for it:** دانشجویان جستجوگر ابزار.
- **What the user expects:** مقایسه دقیق برنامه‌های فارسی‌زبان جزوه‌نویسی.
- **Satisfying Sampa Note feature:** پکیج کامل A4 + قلم + AI + خروجی PDF.

### 38. خلاصه نویسی جزوه با هوش مصنوعی (Score: 95/100)
- **Why it matters:** More specific study intent than generic summarization.
- **Who searches for it:** دانشجویان شب امتحان.
- **What the user expects:** خلاصهٔ امتحانی با حفظ نکات کلیدی.
- **Satisfying Sampa Note feature:** حالت خلاصه + نکات امتحانی.

### 39. تبدیل ویس به جزوه (Score: 95/100)
- **Why it matters:** Live SERP: nakhoondam, larastudy, myket guides.
- **Who searches for it:** دانشجویان دانشگاه.
- **What the user expects:** تبدیل ویس ضبط‌شده کلاس به جزوه تایپی و ساختاریافته.
- **Satisfying Sampa Note feature:** VoiceToNoteStudio (/api/ai/voice/* + /api/ai/notes).

### 40. نرم افزار جزوه نویسی برای لپ تاپ (Score: 95/100)
- **Why it matters:** High demand from Windows laptop users.
- **Who searches for it:** دانشجویان دارای لپ‌تاپ.
- **What the user expects:** جایگزین سبک برای Word روی لپ‌تاپ.
- **Satisfying Sampa Note feature:** وب‌اپ سمپا نوت.

### 41. تولید خلاصه درس برای شب امتحان (Score: 95/100)
- **Why it matters:** High seasonal conversion intent (midterms/finals).
- **Who searches for it:** دانشجویان.
- **What the user expects:** تبدیل سریع جزوه طولانی به خلاصه و نکته امتحانی.
- **Satisfying Sampa Note feature:** /blog/kholase-nevisi-ba-hoosh-masnooi.

### 42. ساخت جزوه حرفه ای (Score: 94/100)
- **Why it matters:** SERP: Word/Canva tutorials.
- **Who searches for it:** مدرسان، دبیران و دانشجویان.
- **What the user expects:** ساخت جزوه شکیل با حاشیه، سربرگ و شماره صفحه.
- **Satisfying Sampa Note feature:** قالب حاشیه‌دار/کلاسیک + کادر آموزشی.

### 43. ساخت نمودار درختی با هوش مصنوعی (Score: 94/100)
- **Why it matters:** Live SERP: sariasan, youtube; no Persian in-editor tool.
- **Who searches for it:** دانشجویان و مدرسان.
- **What the user expects:** تبدیل متن درس به نمودار درختی قابل ویرایش.
- **Satisfying Sampa Note feature:** TreeDiagramBuilder + /api/ai/tree/generate.

### 44. خلاصه کردن صدای کلاس (Score: 94/100)
- **Why it matters:** Low competition long-tail with clear tool fit.
- **Who searches for it:** دانشجویان.
- **What the user expects:** خلاصه‌سازی فایل صوتی جلسه درس.
- **Satisfying Sampa Note feature:** STT + ویراستاری + خلاصه هوشمند.

### 45. ساخت جزوه کلاسی برای معلمان (Score: 94/100)
- **Why it matters:** Matches classroom plans & callout/question blocks.
- **Who searches for it:** دبیران و اساتید.
- **What the user expects:** ساخت جزوه آموزشی با جلد، فهرست و سوال امتحانی.
- **Satisfying Sampa Note feature:** /jozve-nevisi.

### 46. جزوه نویسی با هوش مصنوعی (Score: 93/100)
- **Why it matters:** Live SERP: nakhoondam.com, larastudy.com, zoomit.
- **Who searches for it:** دانشجویان.
- **What the user expects:** تبدیل سریع درس/متن به جزوه مرتب.
- **Satisfying Sampa Note feature:** ساخت جزوه هوشمند (/ai-notes).

### 47. ساخت جزوه با هوش مصنوعی (Score: 93/100)
- **Why it matters:** Live SERP: nakhoondam, larastudy, myket.
- **Who searches for it:** دانشجویان.
- **What the user expects:** تولید جزوه از متن، فایل یا صدا.
- **Satisfying Sampa Note feature:** خط تولید پیش‌نویس هوشمند با پیش‌نمایش.

### 48. هوش مصنوعی جزوه نویس (Score: 93/100)
- **Why it matters:** High-intent direct product query.
- **Who searches for it:** دانشجویان.
- **What the user expects:** پیدا کردن هوش مصنوعی تخصصی جزوه‌نویسی فارسی.
- **Satisfying Sampa Note feature:** سمپا نوت AI + کنترل تایید کاربر.

### 49. سایت ساخت جزوه با هوش مصنوعی (Score: 93/100)
- **Why it matters:** Commercial SaaS signup intent.
- **Who searches for it:** دانشجویان.
- **What the user expects:** سایت آماده بدون نیاز به پرامپت‌نویسی در ChatGPT.
- **Satisfying Sampa Note feature:** استودیوی ساخت جزوه سمپا نوت.

### 50. بهترین ابزار ساخت جزوه (Score: 93/100)
- **Why it matters:** Broad commercial intent.
- **Who searches for it:** دانشجویان و دبیران.
- **What the user expects:** انتخاب سریع بهترین ابزار آنلاین.
- **Satisfying Sampa Note feature:** /features + /blog/behtarin-barname-jozve-nevisi.

---

## Section 5 — Keyword Clusters

| Cluster | Primary Keyword | Secondary Keywords | Supporting Questions | Search Intent | Target Landing Page |
|---|---|---|---|---|---|
| **1. جزوه‌نویسی آنلاین** | `جزوه نویسی آنلاین` | `سایت جزوه نویسی`، `ساخت جزوه آنلاین`، `جزوه ساز آنلاین`، `جزوه نویسی فارسی`، `جزوه نویسی حرفه ای` | چگونه جزوه خوب بنویسیم؟ | Transactional / Commercial | `/jozve-nevisi` & `/` |
| **2. جزوه‌نویس هوش مصنوعی** | `ساخت جزوه با هوش مصنوعی` | `جزوه نویسی با هوش مصنوعی`، `هوش مصنوعی جزوه نویس`، `تبدیل متن به جزوه`، `ساخت فلش کارت با هوش مصنوعی`، `ساخت نمودار درختی با هوش مصنوعی` | آیا هوش مصنوعی می‌تواند جزوه بسازد؟ | Transactional / Tool | `/ai` & `/blog/kholase-nevisi-ba-hoosh-masnooi` |
| **3. تبدیل صدا به جزوه** | `تبدیل ویس به جزوه` | `تبدیل صدای استاد به جزوه`، `تبدیل فایل صوتی به جزوه با هوش مصنوعی`، `خلاصه کردن صدای کلاس`، `پیاده سازی صوت کلاس` | چطور فایل صوتی کلاس را به متن تبدیل کنیم؟ | Transactional / Tool | `/blog/tabdil-seda-be-jozve` & `/ai` |
| **4. PDF و صفحه‌بندی فارسی** | `ساخت جزوه PDF` | `ساخت PDF فارسی`، `صفحه بندی جزوه`، `خروجی PDF قابل چاپ`، `ساخت جزوه A4 آنلاین`، `ساخت فایل Word فارسی آنلاین` | چرا متن فارسی در PDF به هم می‌ریزد؟ | Transactional / Informational | `/pdf` |
| **5. قلم و تبلت** | `جزوه نویسی با قلم` | `برنامه جزوه نویسی با قلم`، `نوشتن با قلم در مرورگر`، `نوشتن روی PDF فارسی`، `برنامه نوشتن با قلم نوری` | چگونه روی فایل PDF بنویسیم؟ | Commercial / Transactional | `/blog/jozve-nevisi-tablet-qalam` & `/blog/neveshtan-rooy-pdf-farsi` |
| **6. دفتر دیجیتال** | `دفتر دیجیتال دانشجویی` | `دفتر دیجیتال`، `دفترچه جزوه آنلاین`، `یادداشت برداری دیجیتال`، `ذخیره خودکار جزوه آنلاین` | چطور جزوه‌های دانشگاهی را دسته‌بندی کنیم؟ | Commercial Investigation | `/notebook` |
| **7. مقایسه و جایگزین‌ها** | `بهترین برنامه جزوه نویسی فارسی` | `جایگزین Goodnotes برای ویندوز`، `جایگزین Word برای جزوه نویسی`، `جایگزین Notion فارسی`، `برنامه یادداشت برداری فارسی بدون تحریم` | بهترین برنامه جزوه‌نویسی چیست؟ | Commercial Investigation | `/blog/behtarin-barname-jozve-nevisi` & `/blog/jaygozin-goodnotes-windows` |
| **8. کاربردهای تخصصی و همکاری** | `جزوه نویسی گروهی آنلاین` | `جزوه نویسی پزشکی`، `بهترین برنامه جزوه نویسی برای دانشجویان پزشکی`، `جزوه نویسی مهندسی با فرمول`، `ساخت جزوه کلاسی برای معلمان` | چطور جزوه گروهی بنویسیم؟ | Niche Commercial / Transactional | `/features` & `/help/collaboration` |

---

## Section 6 — Competitor Intelligence (12 Competitors & Alternatives)

| # | Competitor | Category | Positioning & Target Audience | Observed Capabilities & USP | Exploitable Content & Product Gaps for Sampa Note | Evidence URLs |
|---|---|---|---|---|---|---|
| 1 | **نخوندم (`nakhoondam.com`)** | Direct / AI Note-Gen | AI study assistant for Iranian students | PDF, handwritten photos, class voice, and video links -> summary notes, online quiz, educational podcast | No block-based A4 document editor, no digital pen canvas, no Word/LaTeX `.pnote` publishing workflow, no live Yjs group editing | `https://nakhoondam.com` |
| 2 | **لارا استادی (`larastudy.com`)** | Direct / AI Note-Gen | AI exam-night note generator for students | Audio + slides -> exam notes, LaTeX math/physics formulas, diagram extraction, edit studio | Focused on AI extraction rather than persistent multi-subject digital notebooks, A4 print chrome, or pen annotation | `https://larastudy.com` |
| 3 | **لُب (`lobbe.ai`)** | Audio-to-Text / Meeting | Persian meeting transcription & summary | Audio/video upload & browser extension -> summary, decisions, action items | Built for corporate meetings, not academic A4 notes, flashcards, KaTeX, or student study blocks | `https://lobbe.ai` |
| 4 | **استودیوی نابغه (`nabeghestudio.ir`)** | General AI Platform | All-in-one Iranian AI credit wallet | Text, image, video, audio, PowerPoint tools | Generic multi-tool suite; zero dedicated A4 notebook editor or academic block workflow | `https://nabeghestudio.ir` |
| 5 | **اورکا چت (`orca-chat.ir`)** | General AI Platform | Iranian Rial gateway to GPT/Claude/Gemini | Chat, PDF Q&A, image, STT, developer API | Chat interface only; users must copy-paste into Word/Docs and manually fix RTL/layout | `https://orca-chat.ir` |
| 6 | **ایبو (`eboo.ir`)** | Audio-to-Text & PDF | Online Persian STT + PDF/OCR converters | Voice-to-text, text-to-PDF, image-to-PDF | Utility converters only; cannot turn transcripts into structured educational A4 booklets | `https://eboo.ir` |
| 7 | **آی‌او تایپ (`iotype.com`)** | Audio-to-Text | Persian speech-to-text with AI summary | Audio transcription + basic summary | No A4 notebook editor, pen tools, flashcards, or collaborative classroom editing | `https://iotype.com` |
| 8 | **پی‌دی‌اف ساز (`pdfmaker.ir`)** | PDF/Document Editor | Online Persian PDF builder | Browser-based Persian text/table/image PDF creation | Lacks AI note generation, voice-to-note, educational blocks, and digital pen study tools | `https://pdfmaker.ir` |
| 9 | **Google NotebookLM** | AI Study / Global | Free AI research & study notebook | Multi-PDF/audio grounding, study guides, flashcards | Not an A4 typesetting/print editor, no digital pen, requires Google access/workarounds in Iran | `search_web` SERP (`myket.ir`, `mindomax.com`) |
| 10 | **Goodnotes / Notein** | Digital Pen / Tablet | Handwriting & PDF annotation apps | Smooth stylus ink on iPad (`Goodnotes`) / Android (`Notein`) | Goodnotes lacks full Windows/web parity; neither has native Persian AI note generation or RTL A4 block typesetting | `search_web` SERP (`pocketnote.app`, `reddit.com`) |
| 11 | **Microsoft OneNote** | General Alternative | Free cross-platform infinite-canvas notes | Free sync, PDF printout annotation | Infinite canvas breaks A4 print pagination; weak RTL Persian academic templates | `search_web` SERP (`parsanme.com`, `irantst.com`) |
| 12 | **Notion** | General Alternative | Workspace & docs with Notion AI | Databases, blocks, AI summary | Poor native RTL/A4 print pagination, sanctions/connectivity friction, no pen ink layer | `search_web` SERP (`smartprint.work`) |

---

## Section 7 — Search Intent Analysis

1. **Product Discovery (Top/Mid Funnel):** `بهترین برنامه جزوه نویسی فارسی`, `دفتر دیجیتال دانشجویی`, `جایگزین Goodnotes برای ویندوز`, `جایگزین Word برای جزوه نویسی`. Users compare options; comparison tables & honest feature matrices convert best.
2. **Immediate Tool Usage (Highest Conversion):** `جزوه نویسی آنلاین`, `سایت جزوه نویسی`, `تبدیل متن به جزوه`, `تبدیل ویس به جزوه`, `ساخت جزوه PDF`, `ساخت نمودار درختی با هوش مصنوعی`. Users want to start writing/uploading within seconds via `/signup`.
3. **Educational Research (Informational / AEO):** `چگونه جزوه خوب بنویسیم`, `چگونه روی فایل PDF بنویسیم`, `چرا متن فارسی در PDF به هم میریزد`. Builds topical authority and AI engine citations.
4. **Comparison & Evaluation:** `مقایسه نرم افزارهای جزوه نویسی`, `سایت شبیه NotebookLM فارسی`, `جایگزین نخوندم`. Captures high-awareness switchers.
5. **Purchase / Subscription Intent:** `قیمت سمپا نوت`, `امکانات سمپا نوت`, `ورود به سمپا نوت`. Handled cleanly via `/faq` and `/features` without fabricating off-app pricing tables.

---

## Section 8 — Cannibalization and Content Gaps

### Live Indexed Pages Audited (`https://sampanote.ir/sitemap.xml`)
- Core SPA / Static Pages: `/`, `/features`, `/jozve-nevisi`, `/pdf`, `/ai`, `/notebook`, `/faq`, `/about`, `/blog`, `/help` (+ 15 `/help/*` pages), `/signup`.
- Blog Articles (6 live):
  - `/blog/behtarin-barname-jozve-nevisi`
  - `/blog/neveshtan-rooy-pdf-farsi`
  - `/blog/jaygozin-goodnotes-windows`
  - `/blog/kholase-nevisi-ba-hoosh-masnooi`
  - `/blog/tabdil-seda-be-jozve`
  - `/blog/jozve-nevisi-tablet-qalam`

### Cannibalization Risks & Consolidation Rules
1. **Overlap between `/` and `/jozve-nevisi`:** Both target `جزوه نویسی آنلاین` / `جزوه‌نویسی فارسی`. **Rule:** Keep `/` focused on broad brand + multi-feature studio intent (`سمپا نوت | دفترچهٔ جزوهٔ فارسی — جزوه‌نویسی آنلاین با هوش مصنوعی`), and keep `/jozve-nevisi` focused on structured academic note-taking & A4 pagination (`جزوه‌نویسی فارسی آنلاین`).
2. **Overlap between `/ai` and `/blog/kholase-nevisi-ba-hoosh-masnooi`:** **Rule:** `/ai` must target product-level AI capabilities (`دستیار هوش مصنوعی سمپا نوت`, approval workflow, API key privacy), while `/blog/kholase-nevisi-ba-hoosh-masnooi` targets informational/how-to workflow (`چطور متن را خلاصه و جزوه کنیم`).
3. **Overlap between `/pdf` and `/blog/neveshtan-rooy-pdf-farsi`:** **Rule:** `/pdf` owns *creating/exporting* Persian A4 PDFs (`ساخت جزوه PDF`, `خروجی PDF قابل چاپ`), while the blog owns *importing & annotating* existing PDFs (`نوشتن روی PDF فارسی`).

### Remaining Content Gaps (Do NOT duplicate existing pages — optimize or fill selectively)
- **Gap 1 — Dedicated Collaboration / Group Study Guide:** `جزوه نویسی گروهی آنلاین` and `اشتراک گذاری جزوه با دانشجویان` currently only live in `/help/collaboration` (SPA shell); adding a dedicated `/blog` or enriching `/features` would capture group-study queries.
- **Gap 2 — Niche Medical & Engineering Student Guides:** High-PMF verticals (`جزوه نویسی پزشکی`, `جزوه نویسی مهندسی با فرمول`) have no dedicated blog case-study page yet.
- **Gap 3 — Comparison vs Local Iranian AI Competitors:** `جایگزین نخوندم` / `مقایسه ابزارهای جزوه‌نویسی ایرانی` can be added as a factual comparison section inside `/blog/behtarin-barname-jozve-nevisi` rather than creating thin duplicate pages.

---

## Section 9 — Opportunity Roadmap

### Quick Wins (0–30 Days — Optimize Existing Pages)
- Enrich `/blog/behtarin-barname-jozve-nevisi` with explicit factual comparison rows covering Iranian AI competitors (`نخوندم`, `لارا استادی`) alongside foreign tools (`Word`, `Notion`, `Goodnotes`).
- Strengthen internal anchor text from `/features` and `/help/*` toward `/jozve-nevisi`, `/pdf`, `/ai`, and the 3 newest `/blog/*` posts.
- Monitor Google Search Console once verified to capture actual impressions/CTR on `جزوه نویسی آنلاین`, `تبدیل ویس به جزوه`, and `ساخت جزوه PDF`.

### Medium-Term Opportunities (30–90 Days — Targeted High-PMF Content)
- Publish **1** focused guide for **Medical & Engineering students** (`جزوه نویسی پزشکی و مهندسی: فرمول KaTeX، نمودار درختی و تبدیل صدای استاد`).
- Publish **1** focused guide for **Group Note-Taking & Peer Review** (`جزوه‌نویسی گروهی آنلاین برای کلاس‌های دانشگاهی`).
- Build domain authority backlinks from `aghasalar.ir`, Persian student communities, and YouTube/Aparat walkthroughs.

### Long-Term Competitive Opportunities (90+ Days)
- Compete for high-volume head terms (`برنامه جزوه نویسی`, `خلاصه نویسی با هوش مصنوعی`, `تبدیل صوت به متن فارسی`) as domain authority and returning user signals grow.
- If OCR/image-to-note is ever implemented in future product phases, unlock `تبدیل عکس جزوه به تایپی` and `OCR فارسی` as a major new cluster.

---

## Section 10 — Research Limitations

- **Verified Data (`CONFIRMED`):**
  - Live `https://sampanote.ir/sitemap.xml` URLs, product routes (`client/src/pages/`), AI/Voice/PDF/Collab implementation details, and live Google/Persian SERP competitor presence via `search_web` (accessed **2026-12-11**).
- **Qualitative Observations (`INFERRED` from live SERPs):**
  - Competition levels (`Low`, `Medium`, `High`) and `SERP Opportunity` scores reflect observed SERP composition (e.g., whether results are dominated by generic listicles, app stores, or dedicated Persian SaaS tools).
- **Unavailable Metrics (`Not verified — requires external keyword data.`):**
  - Exact monthly search volumes, Keyword Difficulty (KD) scores, CPC, and current `sampanote.ir` GSC impressions/positions were unavailable because Google Keyword Planner, Google Search Console, Ahrefs, and Semrush were not connected in this environment.
