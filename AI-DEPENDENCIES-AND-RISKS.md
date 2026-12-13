# AI Dependencies and Risks — Sampa Note

## ۱. وابستگی‌های npm (server)

- `mongoose`, `express`, `zod`, `jsonwebtoken`, `bcryptjs`, `cors`, `ws`, `yjs`, `y-protocols`, `dotenv`.
- dev: `tsx`, `typescript`, `supertest`.
- بدون SDK رسمی OpenAI — از `fetch` مستقیم.

## ۲. وابستگی‌های محیطی (.env)

| متغیر | کاربرد | الزامی |
|---|---|---|
| `AI_PROVIDER` | local/openai | اختیاری (پیش‌فرض local) |
| `OPENAI_API_KEY` | کلید برنامه | فقط openai |
| `OPENAI_BASE_URL` | base URL | اختیاری |
| `OPENAI_MODEL` | مدل | اختیاری |
| `OPENAI_TIMEOUT_MS` | timeout | اختیاری |
| `OPENAI_MAX_TOKENS` | budget | اختیاری |
| `OPENAI_REASONING_EFFORT` | reasoning | اختیاری |
| `AI_KEY_SECRET` | رمزنگاری کلید کاربر | توصیه (fallback JWT) |
| `AI_ALLOW_PRIVATE_BASE_URL` | URL خصوصی | اختیاری |
| `STT_API_URL`/`STT_API_KEY`/`STT_MODEL` | Whisper | برای STT |
| `ELEVENLABS_API_KEY` | ElevenLabs | اختیاری |
| `SERPER_API_KEY` | جستجوی وب | اختیاری |
| `MONGODB_URI` | DB | الزامی |
| `JWT_SECRET` | احراز هویت | الزامی (prod) |

## ۳. سرویس‌های خارجی

- LLM provider (OpenAI-compatible): OpenAI/OpenRouter/Groq/custom/Ollama.
- STT: Whisper (gapgpt) / ElevenLabs.
- Serper (Google Search).
- MongoDB (local).
- SMTP/Resend/Brevo (برای email verification، خارج از AI).

## ۴. محدودیت‌های فنی

- maxInputChars: ۶۰k (notes)، ۴۰k (tree)، ۲۰k (actions)، ۶۰k (voice proofread).
- chunkChars: ۹k (notes)، ۱۲k (tree).
- maxSections: ۶۰، maxBlocksPerSection: ۸۰.
- maxNodes (tree): ۱۴۰، maxDepth: ۷.
- draft TTL: ۲h.
- audio max: ۱۸MB، ۷۲۰۰s.
- STT cache: ۵۰ item، ۳۰min.
- proofread cache: ۲۰۰ item، ۳۰min.

## ۵. ریسک‌های فنی

1. **Draft در حافظهٔ سرور**: restart → از دست رفتن draftها.
2. **دو مسیر AI**: `getAIProvider` (env) vs `providerConfig` (per-user) — ناهماهنگی، `/api/ai/run` کلید کاربر را نادیده می‌گیرد.
3. **Token counting تخمینی**: `length/3` — هزینهٔ واقعی متفاوت.
4. **Prompt injection**: mitigation در notes (source as data)، اما در `/api/ai/run` و voice proofread نامشخص.
5. **SSRF**: guard قوی در providerConfig، اما `openaiProvider.ts` (legacy) guard را دور می‌زند (مستقیم fetch با env URL).
6. **مقیاس**: in-memory cache/draft، بدون queue.
7. **هزینهٔ LLM**: promptهای بسیار بزرگ (GPT6 rules) → token cost بالا.
8. **عدم retry در `/api/ai/run`**.
9. **عدم streaming** → UX برای پاسخ‌های طولانی.
10. **RAG/Embedding ندارد** → context محدود به ۶۰k.
11. **OCR/PDF import** نامشخص.
12. **لاگ‌گیری متمرکز** ندارد (console.error).

## ۶. Unknown / Requires Verification

- `jobs.ts` (draft lock, TTL, cleanup).
- `pipeline.ts` (outline generation، retry exact).
- `localGenerator.ts`.
- `pagination.ts`.
- client `aiInsert.ts`, `aiNoteReflow.ts`.
- تست‌های E2E / RTL.
- PDF import implementation.
- `routes/treeDiagram.ts` (کامل خوانده نشد).
- `notes.ts` route (maybeCreateVersion).
- collab restore.

## ۷. توصیه‌های اولیه (بدون تغییر)

- یکپارچه‌سازی `/api/ai/run` با `providerConfig`.
- انتقال draftها به DB/Redis.
- token counting دقیق (tiktoken یا provider usage).
- افزودن retry/backoff در gateway.
- مستندسازی promptها (انجام شد در prompts test).
- تست‌های E2E برای RTL/فارسی.
- بررسی PDF import.
- افزودن observability (structured logs).
- بررسی هزینهٔ promptهای بزرگ.
