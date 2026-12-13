# AI Capabilities Inventory — Sampa Note

## ۱. قابلیت‌های AI ویرایشی (`/api/ai/run`)

<|channel|> قابلیت | محل | API | مدل | Prompt | ورودی | خروجی | TipTap | محدودیت | تست |
|---|---|---|---|---|---|---|---|---|---|
| اصلاح نگارشی (proofread) | `localActions.ts` + `localProvider.ts` | `/api/ai/run` | local-rules یا LLM | `buildSystemPrompt` | متن انتخاب‌شده | متن اصلاح‌شده | خروجی متن جایگزین می‌شود | ۲۰k نویسه | `ai.prompts`, `ai.provider` |
| حرفه‌ای‌سازی (professionalize) | `localActions.ts` | `/api/ai/run` | local/LLM | prompts | متن | متن | جایگزینی | ۲۰k | بخشی |
| خلاصه (summarize) | `localActions.ts` | `/api/ai/run` | local/LLM | prompts | متن | متن | جایگزینی | ۲۰k | بخشی |
| ساده‌سازی (simplify) | `localActions.ts` | `/api/ai/run` | local/LLM | prompts | متن | متن | جایگزینی | ۲۰k | بخشی |
| نکات مهم (key_points) | `localActions.ts` | `/api/ai/run` | local/LLM | prompts | متن | لیست | جایگزینی | ۲۰k | بخشی |
| نکات امتحانی (exam_points) | `localActions.ts` | `/api/ai/run` | local/LLM | prompts | متن | لیست | جایگزینی | ۲۰k | بخشی |
| سؤال (questions) | `localActions.ts` | `/api/ai/run` | local/LLM | prompts | متن | لیست | جایگزینی | ۲۰k | بخشی |
| فلش‌کارت (flashcards) | `localActions.ts` | `/api/ai/run` | local/LLM | prompts | متن | لیست | جایگزینی | ۲۰k | بخشی |
| جدول (table) | `localActions.ts` | `/api/ai/run` | local/LLM | prompts | متن | جدول Markdown | جایگزینی | ۲۰k | بخشی |
| ادامه (continue) | فقط LLM | `/api/ai/run` | LLM | prompts | متن | متن | جایگزینی | ۲۰k | بخشی |
| مرتب‌سازی (structure) | `localActions.ts` | `/api/ai/run` | local/LLM | prompts | متن | متن | جایگزینی | ۲۰k | بخشی |

نکته: `OpenAIProvider` فقط `env.ai.openai` را می‌خواند و `resolveAIForUser` را نادیده می‌گیرد؛ بنابراین کلید کاربر در `/api/ai/run` پشتیبانی نمی‌شود.

## ۲. ساخت جزوه با AI (`/api/ai/notes/*`)

| قابلیت | محل | API | مدل | Prompt | ورودی | خروجی | TipTap | محدودیت | تست |
|---|---|---|---|---|---|---|---|---|---|
| جزوه کامل (full) | `pipeline.ts` + `localGenerator.ts`/LLM | `/api/ai/notes/generate` | local/LLM | `llm.ts` rules | متن تا ۶۰k | Draft + Doc | TipTap paginated doc | ۶۰k نویسه، ۶۰ بخش | `ainotes.*` |
| جزوه امتحانی (exam) | همان | همان | همان | همان | متن | Draft | همان | همان | همان |
| خلاصه (summary) | همان | همان | همان | همان | متن | Draft | همان | همان | همان |
| فلش‌کارت (flashcards) | همان | همان | همان | همان | متن | Draft | همان | همان | همان |
| درخت موضوعی (tree) | همان | همان | همان | همان | متن | Draft | همان | همان | همان |
| ویرایش پیش‌نویس (revise) | `/revise` | `/api/ai/notes/revise` | deterministic | — | متن ویرایش‌شده | Draft | همان | ۲۰۰k | `ainotes.api` |
| تغییر هدفمند (refine) | `/refine` | `/api/ai/notes/refine` | LLM | همان | instruction | Draft | همان | ۶۰۰ نویسه instruction | `ainotes.smart` |
| تأیید (commit) | `/commit` | `/api/ai/notes/commit` | — | — | Draft + Doc | Note | TipTap | اعتبارسنجی | `ainotes.api` |
| اعتبارسنجی doc | `/validate-doc` | `/api/ai/notes/validate-doc` | — | — | Doc | ok | — | ۶۰۰k JSON | بخشی |
| دور انداختن | `/discard` | `/api/ai/notes/discard` | — | — | draftId | ok | — | — | بخشی |
| قابلیت‌ها | `/capabilities` | `/api/ai/notes/capabilities` | — | — | — | provider+types | — | — | بخشی |

## ۳. Voice Pipeline (`/api/ai/voice/*`)

| قابلیت | محل | API | مدل | ورودی | خروجی | محدودیت | تست |
|---|---|---|---|---|---|---|---|
| تبدیل صدا به متن (STT) | `stt/index.ts` | `/api/ai/voice/transcribe` | Whisper/ElevenLabs | صوت تا ۱۸MB | متن + segments | ۱۸MB، ۷۲۰۰s | Unknown |
| ویراستاری صوتی | `voiceProofread.ts` | `/api/ai/voice/proofread` | LLM/local | متن | متن ویراسته | ۶۰k | Unknown |
| تخمین هزینه | `/estimate` | `/api/ai/voice/estimate` | — | duration/chars | estimate | — | Unknown |

## ۴. درخت موضوعی (`/api/ai/tree/*`)

| قابلیت | محل | API | مدل | ورودی | خروجی | محدودیت | تست |
|---|---|---|---|---|---|---|---|
| ساخت درخت | `treeDiagram/ai.ts` | `/api/ai/tree/generate` | LLM | متن تا ۴۰k | TreeDiagramData | ۴۰k، ۱۴۰ گره، عمق ۷ | `treeDiagram.test` |
| قابلیت‌ها | `routes/treeDiagram.ts` | `/api/ai/tree/capabilities` | — | — | providers | — | بخشی |

## ۵. جستجوی وب (Serper)

| قابلیت | محل | API | ورودی | خروجی | محدودیت |
|---|---|---|---|---|---|
| تحقیق موضوع | `serper.ts` | داخل `/generate` | موضوع کوتاه | WebSource[] | ۲۰k نویسه منبع |

## ۶. تنظیمات AI (`/api/ai/settings/*`)

| قابلیت | API |
|---|---|
| دریافت تنظیمات | GET `/api/ai/settings` |
| ذخیره تنظیمات | PUT `/api/ai/settings` |
| حذف کلید | DELETE `/api/ai/settings/key` |
| تست اتصال | POST `/api/ai/settings/test` |

## ۷. پیش‌نمایش دستیار (client)

- `AIDiffModal`, `SmartNoteModal`, `VoiceToNoteStudio` — رابط کاربری.
- `aiInsert.ts` — درج در ویرایشگر.

## ۸. قابلیت‌هایی که وجود ندارند (بر اساس ممیزی)

- Embedding / Vector DB / RAG.
- OCR / استخراج از PDF-Word (تست `pdfimport` وجود دارد ولی پیاده‌سازی کامل بررسی نشد).
- استخراج تصویر/جدول از فایل.
- Retry خودکار در `/api/ai/run` (در notes pipeline retry وجود دارد).
- ادامهٔ درخواست طولانی در `/api/ai/run`.
- مدیریت نسخه/rollback AI.
- A/B یا ارزیابی کیفیت.
- Streaming پاسخ.
- Multi-modal (تصویر به متن) به‌جز STT.
- ابزارهای عامل (tool calling).
- فیلتر/محدودیت محتوا.
- لاگ‌گیری متمرکز.

## ۹. وضعیت تست

- Unit/Integration: `ainotes.*`, `ai.prompts`, `ai.provider`, `treeDiagram`.
- فاقد تست: STT، Voice proofread، RAG (وجود ندارد)، E2E، RTL/فارسی (بخشی)، سندهای طولانی (بخشی).
