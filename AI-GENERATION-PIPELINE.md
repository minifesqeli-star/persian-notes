# AI Generation Pipeline — Sampa Note

## ۱. Pipeline ساخت جزوه (`/api/ai/notes/generate`)

### مرحله ۰ — دریافت و اعتبارسنجی درخواست
- Route: `server/src/routes/aiNotes.ts` → `POST /generate`.
- Schema: `generateSchema` (Zod): `text` (۱..۶۰۰۰۰)، `noteType`، `title`، `purpose`، `intensity`، `instruction`.
- Auth: `requireAuth`.
- Resolve provider: `resolveAIForUser(userId)` → `LLMConfig | null`.
- اگر `!config && fallback === 'none'` → ۵۰۳.
- هزینه: `estimateGenerateUnits` + `ensureCanAffordAction` (فقط برای app provider).
- Research: اگر ورودی موضوع کوتاه باشد (`looksLikeResearchTopic`) و Serper تنظیم شده، `researchTopic` اجرا می‌شود و `buildResearchSource` متن منبع را می‌سازد.

### مرحله ۱ — تحلیل منبع (Source Analysis)
- `analyzeSource(raw)` در `notes/source.ts`:
  - `tidySource` (نرمال‌سازی فاصله/خط).
  - `normalizeForNotes` = `normalizePersianText` (زبان فارسی).
  - `splitParagraphs` (تشخیص عنوان/پاراگراف).
  - `splitSentences`.
  - `numericTokens`, `latinTermsOf`, `ambiguousPassages`.
  - `suggestTitle`.
- خروجی: `SourceModel` (متن نرمال‌شده، پاراگراف‌ها، جملات، اعداد، اصطلاحات لاتین، مبهم‌ها، عنوان).

### مرحله ۲ — چانک‌بندی
- `chunkSource(paragraphs, 9000)` در `source.ts`: تقسیم روی مرز موضوع (عنوان جدید → chunk جدید)، حداکثر ۹۰۰۰ نویسه در chunk.
- برای Tree: `splitOversizedParagraphs` + `chunkSource` با ۱۲۰۰۰.

### مرحله ۳ — تولید (Generation)
- `generateNoteDraft` در `pipeline.ts` (فایل کامل خوانده نشد؛ از شواهد):
  - اگر LLM موجود باشد: outline + content generation با promptهای `llm.ts`.
  - اگر نباشد: `localGenerator.ts` (ساختاری تعیینی).
- LLM: `providerChat` با `buildChatBody`، پاسخ JSON، `parseAiSections` (Zod) یا `sanitizeSections`.
- Retry: `NOTE_GEN_LIMITS.maxProviderRetries = 2`.
- خروجی: `NoteDraft` (IR sections).

### مرحله ۴ — اعتبارسنجی (QA)
- `validateDraft(sections, warnings, model, noteType)`:
  - ساختار: heading اول هر بخش، پرش سطح، بخش خالی، پاراگراف تکراری.
  - fidelity: اعداد اختراعی → خطا؛ اعداد گم‌شده → خطا/هشدار.
  - اصطلاحات لاتین گم‌شده → هشدار.
  - جدول مستطیلی.
  - callout flood.
- `sanitizeSections` برای rebuild.

### مرحله ۵ — تبدیل به TipTap
- `sectionsToNoteContent(sections)`:
  - `sectionsToFlowingDoc` (IR → TipTap nodes).
  - `paginateDoc` (درج pageBreak).
  - `floatingElements: []`.
  - optional `noteDesign`.

### مرحله ۶ — پاسخ به client
- `publicDraft`, `draftText`, `doc`, `pageCount`, `provider`, `webResearch`.

### مرحله ۷ — پیش‌نمایش و ویرایش
- Client رندر doc.
- `revise` (ویرایش متن) → `textToSections` → `validateDraft`.
- `refine` (تغییر هدفمند) → LLM با `instruction`.

### مرحله ۸ — commit
- `/commit`: QA دوباره، `validateGeneratedDoc`، بررسی `bodyTextOf`، ایجاد/به‌روزرسانی Note، Version snapshot، collab restore.

## ۲. Voice Pipeline

1. Client ضبط/آپلود صوت.
2. `/transcribe`: STT (Whisper/ElevenLabs) → متن.
3. `/proofread`: LLM/local → متن ویراسته.
4. Client می‌تواند `/generate` را با متن ویراسته صدا بزند.
5. هزینه: `costEstimator` (STT per minute، proofread per chars).

## ۳. Tree Pipeline

1. `/generate` tree: `generateTreeFromSource`:
   - `analyzeSource` + `chunkSource`.
   - برای هر chunk: `requestOneTree` (LLM) با retry یک‌بار.
   - `parseTreeModelOutput` (validation، cycle check).
   - merge chunks under root.
   - `normalizeTreeDiagram`.
2. ذخیره به‌عنوان بلوک `treeDiagram` در editor (نه Note).

## ۴. AI Actions Pipeline (`/api/ai/run`)

1. Auth + Zod.
2. `getAIProvider()` (local/openai از env).
3. اگر cloud: بررسی entitlements + monthly tokens + wallet.
4. Context note (title, subject, chapter).
5. Snapshot note (optional).
6. `provider.run(ctx)`:
   - Local: `runLocalAction`.
   - OpenAI: HTTP chat completion.
7. Track usage (تخمینی).
8. پاسخ `AIResult`.

## ۵. مدیریت خطای تولید

- LLM output: `parseAiSections` → Zod یا `sanitizeSections`.
- QA errors → ۴۲۲ در commit.
- Retry provider: ۲ بار.
- Tree: یک repair attempt.
- Timeout: ۵–۱۲۰s.
- Fallback: local/app/none.

## ۶. طولانی‌بودن و ادامه

- maxInputChars: ۶۰k (notes)، ۴۰k (tree)، ۲۰k (actions).
- chunking برای notes و tree.
- `partial` flag و `progress` در Draft.
- Resume: `jobs.ts` (Unknown جزئیات).
- `continue` action فقط LLM.

## ۷. ساختار خروجی

- JSON TipTap (doc, heading, paragraph, lists, table, keyTermBlock, exampleBlock, calloutBlock, questionBlock, formulaBlock, pageBreak).
- `validateGeneratedDoc` برای commit.

## ۸. Unknown / Requires Verification

- جزئیات `pipeline.ts` (outline generation، chunk orchestration).
- `jobs.ts` (draft store، lock، TTL).
- `localGenerator.ts` (ساختار تعیینی).
- `pagination.ts` (تخمین ارتفاع).
- Retry exact behavior.
- Client-side reflow (`aiNoteReflow.ts`).
