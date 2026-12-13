# AI–Editor Integration — Sampa Note

## ۱. قرارداد (Contract)

- AI هرگز HTML تولید نمی‌کند. خروجی یک IR (`Block[]`) است که به TipTap JSON تبدیل می‌شود.
- `types.ts` → `Block` union (۱۰ نوع).
- `schema.ts` → Zod (`aiBlockSchema`, `aiSectionsSchema`).
- `validate.ts` → `sanitizeBlock`, `sanitizeSections`.
- `tipTap.ts` → `blockToNode`, `sectionsToFlowingDoc`, `sectionsToNoteContent`.
- `validateDoc.ts` → `validateGeneratedDoc` برای commit.

## ۲. انواع Nodeهای پشتیبانی‌شده

| IR Block | TipTap Node | attrs |
|---|---|---|
| heading | heading | level 1..3 |
| paragraph | paragraph | — |
| bullets | bulletList/listItem | — |
| numbers | orderedList/listItem | — |
| keyterm | keyTermBlock | term |
| example | exampleBlock | title |
| callout | calloutBlock | kind, title, style* |
| table | table/tableRow/tableHeader/tableCell | — |
| question | questionBlock | question, answerText, showAnswer, answerAt |
| formula | formulaBlock | — |

## ۳. درج و جایگزینی

- در AI Note Generator: doc کامل جایگزین/append می‌شود (`commit`).
- در AI Actions: خروجی متن جایگزین selection/paragraph می‌شود (client-side).
- `aiInsert.ts` (client) درج را انجام می‌دهد.

## ۴. دسترسی AI به محتوای سند

- `/api/ai/run`: `text` (selection/document) + `noteId` → Note title, subject, chapter, sectionTitle.
- `/api/ai/notes/generate`: متن ورودی کاربر یا موضوع.
- `/api/ai/notes/refine`: متن پیش‌نویس قبلی.

## ۵. Preview قبل از اعمال

- Generate → Draft + Doc → client preview.
- `validate-doc` قبل از commit بررسی می‌کند متن doc با draft یکسان است.
- Commit با `doc` اختیاری (browser-refined pagination).

## ۶. Formatting و RTL

- Inline: `**bold**` → marks bold.
- RTL: CSS/Editor سمت راست به چپ؛ AI متن فارسی را نرمال می‌کند (ZWNJ، علائم).
- ترکیب فارسی/انگلیسی: `latinTermsOf` و fidelity checks.
- جداول: rectangular validation.
- تصاویر: در IR تصویر نیست؛ AI تصویر تولید نمی‌کند.
- لیست‌ها: bullets/numbers.
- بلوک‌های اختصاصی: keyTerm, example, callout, question, formula.

## ۷. جلوگیری از تخریب ساختار

- `validateDraft` (QA).
- `sanitizeBlock` / `sanitizeSections`.
- `validateGeneratedDoc` (node subset, attrs, bounds).
- `cloneGeneratedDoc` (حذف کلیدهای اضافی).
- Snapshot قبل از AI (`maybeCreateVersion`).
- `bodyTextOf` برای اثبات عدم تغییر متن.

## ۸. صفحه‌بندی

- `paginateDoc` (server) + client refine با DOM metrics.
- pageBreak top-level only.
- maxPages: ۲۰۰.

## ۹. Unknown

- جزئیات client-side `aiInsert.ts`.
- نحوهٔ انتخاب selection در editor.
- نحوهٔ reflow (`aiNoteReflow.ts`).
- collaboration restore flow.
