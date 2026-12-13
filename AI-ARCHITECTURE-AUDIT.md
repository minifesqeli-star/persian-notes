# AI Architecture Audit — Sampa Note

تاریخ ممیزی: ۲۰۲۶-۱۲-۱۱ (بر اساس کد موجود در `/opt/persian-notes`).

## ۱. دامنهٔ ممیزی

این سند فقط شناسایی، تحلیل و مستندسازی است. هیچ تغییری در کد، دیتابیس، تنظیمات یا API ایجاد نشده است.

## ۲. نمای کلی

Sampa Note یک ویرایشگر سند فارسی (TipTap/ProseMirror) با همکاری زنده (Yjs) است. لایهٔ AI در دو سطح کار می‌کند:

1. **AI سندی (AI Note Generator)** — ساخت جزوهٔ کامل از متن/موضوع، با پیش‌نمایش، ویرایش پیش‌نویس و تأیید صریح.
2. **AI ویرایشی (AI Actions)** — عملیات روی متن انتخاب‌شده (اصلاح، خلاصه، ادامه و …).
3. **AI صوتی (Voice Pipeline)** — STT + ویراستاری + ساخت جزوه.
4. **AI درخت موضوعی (Tree Diagram)** — ساخت نمودار درختی از متن.
5. **AI کمکی** — پیشنهاد دستیار در ویرایشگر، ویراستاری صوتی.

## ۳. نمودار معماری

```mermaid
flowchart TD
  Client[React Client (Vite)] -->|REST| Express[Express Server]
  Express --> Auth[Auth middleware (JWT)]
  Auth --> AINotes[/api/ai/notes/*]
  Auth --> AI[/api/ai/run, /status]
  Auth --> AISettings[/api/ai/settings/*]
  Auth --> AIVoice[/api/ai/voice/*]
  Auth --> AITree[/api/ai/tree/*]
  AINotes --> Pipeline[Note generation pipeline]
  Pipeline --> Source[Source analysis]
  Pipeline --> LLM[LLM adapter]
  Pipeline --> Local[Local structurer]
  LLM --> ProviderCfg[providerConfig (OpenAI-compatible)]
  ProviderCfg --> External[(External LLM)]
  Pipeline --> QA[Validation / QA]
  QA --> TipTap[IR -> TipTap JSON]
  TipTap --> DB[(MongoDB Note)]
  AI --> LocalProvider[LocalProvider]
  AI --> OpenAIProvider[OpenAIProvider (legacy)]
  AIVoice --> STT[Whisper / ElevenLabs STT]
  AIVoice --> Proofread[voiceProofread]
  AITree --> TreeAI[treeDiagram/ai]
  TreeAI --> ProviderCfg
  Settings[(Settings per user)] --> ProviderCfg
  Env[.env] --> ProviderCfg
  CoinWallet[(CoinWallet)] --> Cost[costEstimator]
  ApiUsage[(ApiUsage)] --> Cost
```

## ۴. محل پیاده‌سازی

### Backend
- `server/src/services/ai/` — هستهٔ AI.
  - `index.ts` — factory `getAIProvider()` (فقط `local` / `openai`).
  - `types.ts` — `AIAction`, `AIScope`, `AIRequestContext`, `AIResult`.
  - `providerConfig.ts` — تنظیمات LLM کاربر/برنامه، SSRF guard، transport، `resolveAIForUser`.
  - `openaiProvider.ts` — provider قدیمی OpenAI (برای `/api/ai/run`).
  - `localProvider.ts` / `localActions.ts` — موتور محلی تعیینی.
  - `prompts.ts` — promptهای قدیمی.
  - `keyVault.ts` — AES-256-GCM برای کلیدهای کاربر.
  - `costEstimator.ts` — تخمین هزینه/کوین/سهمیه.
  - `stt/index.ts` — STT (Whisper/ElevenLabs).
  - `voiceProofread.ts` — ویراستاری صوتی.
  - `notes/*` — pipeline ساخت جزوه.
  - `treeDiagram/ai.ts` — ساخت درخت موضوعی.

### Frontend
- `client/src/components/ai/` — `AIDiffModal`, `SmartNoteModal`, `VoiceToNoteStudio`.
- `client/src/components/settings/AISettingsPanel.tsx`.
- `client/src/pages/AiNotesPage.tsx`.
- `client/src/editor/aiInsert.ts`.
- `client/src/utils/aiNoteLayout.ts`, `aiNoteReflow.ts`.
- `client/src/types/aiNotes.ts`.

### Routes
- `/api/ai/status`, `/api/ai/run` (`routes/ai.ts`).
- `/api/ai/notes/*` (`routes/aiNotes.ts`).
- `/api/ai/settings/*` (`routes/aiSettings.ts`).
- `/api/ai/voice/*` (`routes/aiVoice.ts`).
- `/api/ai/tree/*` (`routes/treeDiagram.ts`).

## ۵. Providers و مدل‌ها

- دو provider در `getAIProvider`: `local` (پیش‌فرض) و `openai` (OpenAI-compatible).
- برای AI Notes و Voice و Tree از `providerConfig.ts` استفاده می‌شود (نه `getAIProvider`).
- `AIProviderId`: `openai`, `openrouter`, `groq`, `custom`.
- پیش‌فرض‌ها: OpenAI `gpt-4o-mini`, OpenRouter `openai/gpt-4o-mini`, Groq `llama-3.3-70b-versatile`.
- تنظیمات کاربر در `Settings.ai` ذخیره می‌شود (base URL, model, key رمزنگاری‌شده, fallback, maxTokens, reasoningEffort).
- تنظیمات برنامه از `.env`: `AI_PROVIDER`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`, `OPENAI_TIMEOUT_MS`, `OPENAI_MAX_TOKENS`, `OPENAI_REASONING_EFFORT`.
- STT: `STT_API_URL`/`STT_API_KEY`/`STT_MODEL` (پیش‌فرض `gapgpt/whisper-1`) یا ElevenLabs (`ELEVENLABS_API_KEY`, `ELEVENLABS_STT_MODEL`).
- جستجوی وب: `SERPER_API_KEY`.

## ۶. مدیریت کلیدها

- کلید برنامه فقط در `.env` سمت سرور.
- کلید کاربر: AES-256-GCM با کلید مشتق‌شده از `AI_KEY_SECRET` (fallback `JWT_SECRET`), ذخیره در `Settings.ai.apiKeyEnc`, فقط ۴ کاراکتر آخر نمایش داده می‌شود.
- SSRF guard: HTTPS اجباری (مگر `AI_ALLOW_PRIVATE_BASE_URL=true`), بدون credentials، رد hostهای خصوصی/localhost/metadata، resolve DNS قبل از هر درخواست، redirect غیرفعال، timeout ۵–۱۲۰ ثانیه، پاسخ تا ۲۰۰KB.

## ۷. داده‌ها و مدل‌ها

- MongoDB (Mongoose). مدل‌های مرتبط: `Settings`, `Note`, `Subject`, `Version`, `ApiUsage`, `CoinWallet`, `Subscription`, `Plan`, `User`.
- Draftها در حافظهٔ سرور نگهداری می‌شوند (TTL ۲ ساعت) — `jobs.ts` (در ممیزی کامل خوانده نشد؛ نیاز به بررسی جدا).

## ۸. امنیت

- JWT auth روی تمام routeهای AI.
- کلیدها هرگز به frontend نمی‌روند.
- جداسازی دادهٔ کاربران از طریق `userId` در queryها.
- Snapshot قبل از تغییر AI (`maybeCreateVersion`).
- Prompt injection mitigation در LLM notes: source text به عنوان دادهٔ غیرقابل اعتماد معرفی می‌شود.
- `validateGeneratedDoc` برای commit.

## ۹. هزینه و مصرف

- `ApiUsage` ثبت توکن‌های ورودی/خروجی (تخمینی، `length/3`).
- `CoinWallet` و `Subscription`/`Plan` برای محدودیت ماهانه.
- `costEstimator` تخمین واحدها.
- کاربران پرمصرف: از طریق aggregate ماهانه قابل شناسایی است.

## ۱0. تست‌ها

- سرور: `ainotes.*.test.mts`, `ai.prompts.test.mts`, `ai.provider.test.mts`, `treeDiagram.test.mts`.
- client: تست‌های مرورگر/Playwright ذکر نشده در repo (Unknown).

## ۱1. نقاط قوت

- طراحی IR + schema + QA قوی.
- SSRF guard پیشرفته.
- رمزنگاری کلید کاربر.
- Preview قبل از commit.
- Fidelity checks (اعداد، اصطلاحات لاتین).

## ۱2. بدهی‌ها / ریسک‌ها (خلاصه)

- دو مسیر AI موازی: `getAIProvider` (قدیمی) و `providerConfig` (جدید) — ناهماهنگی.
- Token counting تخمینی (length/3).
- Draftها در حافظهٔ سرور (مقیاس‌پذیری محدود).
- `OpenAIProvider.run` از `env.ai.openai` مستقیم می‌خواند و `resolveAIForUser` را نادیده می‌گیرد (برای `/api/ai/run` کلید کاربر پشتیبانی نمی‌شود).
- RAG/Embedding وجود ندارد.
- OCR/PDF import: تست `pdfimport.test.mts` وجود دارد ولی پیاده‌سازی کامل بررسی نشد.

## ۱3. Unknown / Requires Verification

- جزئیات `jobs.ts` (ذخیرهٔ draft، lock، TTL).
- جزئیات `pipeline.ts` (چانک‌بندی، retry).
- جزئیات client components.
- تست‌های E2E.
- مقدار واقعی `.env` (پنهان ماند).
- مدل DB schema کامل (فقط Settings و ApiUsage خوانده شد).
