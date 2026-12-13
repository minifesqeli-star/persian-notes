# AI Technical Gap Analysis — Sampa Note

## معماری هدف

1. Document Workspace
2. AI Creation Engine
3. AI Editing Engine
4. Source Intelligence
5. Document Quality & Export
6. AI Orchestration Layer
7. Model Gateway
8. Document Schema
9. Job Management
10. Usage & Billing

## ۱. Document Workspace

- وضعیت: **کامل (بسیار خوب)**.
- موجود: TipTap editor، صفحه‌بندی، همکاری زنده (Yjs)، versioning، subjects/tags.
- قابل استفاده مجدد: کل editor schema.
- کمبود: AI-specific metadata در Note (وجود دارد: `aiNoteType`, `aiDraftId`).
- ریسک: پایین.
- اولویت: نگهداری.

## ۲. AI Creation Engine

- وضعیت: **کامل (قوی)**.
- موجود: ۵ نوع جزوه، ۴ purpose، ۴ intensity، IR، QA، pagination، preview، commit.
- کمبود: streaming، partial resume کامل (Unknown)، ارزیابی کیفیت خودکار.
- ریسک: متوسط (prompt size، token cost).
- اولویت: حفظ + بهینه‌سازی.

## ۳. AI Editing Engine

- وضعیت: **ناقص**.
- موجود: ۱۱ action در `/api/ai/run`، local + LLM.
- کمبود: کلید کاربر در `/api/ai/run` پشتیبانی نمی‌شود (فقط env)، retry، streaming، context window بزرگ‌تر، ابزارهای agent.
- ریسک: متوسط.
- اولویت: بالا (یکپارچه‌سازی با providerConfig).

## ۴. Source Intelligence

- وضعیت: **ناقص**.
- موجود: Serper web research، source analysis (numbers, latin terms, ambiguous).
- کمبود: PDF/Word import (تست وجود دارد، پیاده‌سازی کامل بررسی نشد)، OCR، استخراج جدول/تصویر، حفظ شماره صفحه.
- ریسک: بالا (وابستگی به فرمت فایل).
- اولویت: بالا.

## ۵. Document Quality & Export

- وضعیت: **کامل (خوب)**.
- موجود: validateDraft، validateGeneratedDoc، export (routes/export.ts).
- کمبود: ارزیابی خودکار کیفیت، تست RTL/فارسی سیستماتیک.
- ریسک: پایین.
- اولویت: متوسط.

## ۶. AI Orchestration Layer

- وضعیت: **ناقص**.
- موجود: pipeline notes، tree، voice (جداگانه).
- کمبود: یک orchestrator یکپارچه، صف job، retry/backoff، observability.
- ریسک: بالا.
- اولویت: بالا (برای مقیاس).

## ۷. Model Gateway

- وضعیت: **ناقص (اما قوی در بخش providerConfig)**.
- موجود: OpenAI-compatible adapter، SSRF guard، reasoning models، per-user keys.
- کمبود: retry، circuit breaker، rate limiting، streaming، cost tracking دقیق، fallback chain.
- ریسک: متوسط.
- اولویت: بالا.

## ۸. Document Schema

- وضعیت: **کامل (قوی)**.
- موجود: IR + Zod + validateDoc + cloneGeneratedDoc.
- کمبود: versioning schema، migration.
- ریسک: پایین.
- اولویت: نگهداری.

## ۹. Job Management

- وضعیت: **ناقص/نامشخص**.
- موجود: draft store in-memory (TTL ۲h)، lock commit.
- کمبود: persistent jobs، queue، resume، scalability (server restart → draft loss).
- ریسک: بالا.
- اولویت: بالا.

## ۱۰. Usage & Billing

- وضعیت: **ناقص**.
- موجود: ApiUsage، CoinWallet، Subscription/Plan، monthly limits.
- کمبود: token counting دقیق (length/3)، per-action pricing، invoice، analytics، user-level dashboards.
- ریسک: متوسط.
- اولویت: متوسط.

## خلاصهٔ شکاف‌ها

| بخش | وضعیت | اولویت |
|---|---|---|
| Document Workspace | کامل | — |
| AI Creation Engine | کامل | نگهداری |
| AI Editing Engine | ناقص | بالا |
| Source Intelligence | ناقص | بالا |
| Document Quality & Export | کامل | متوسط |
| AI Orchestration Layer | ناقص | بالا |
| Model Gateway | ناقص | بالا |
| Document Schema | کامل | نگهداری |
| Job Management | ناقص | بالا |
| Usage & Billing | ناقص | متوسط |

## نکات کلیدی

- قوی‌ترین بخش: Document Schema + Creation Engine + SSRF/Security.
- ضعیف‌ترین بخش: Job Management (in-memory) + Source Intelligence (import) + Orchestration.
- دو مسیر AI موازی باید یکپارچه شوند.
- Token counting تخمینی باید دقیق شود.
- Draft persistence باید به DB منتقل شود.
- RAG/Embedding وجود ندارد (Target ممکن است آن را بخواهد).
