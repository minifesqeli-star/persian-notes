# DESIGN-SYSTEM-SPEC.md

**Product:** Sampa Note\
**Module:** Document Design System\
**Version:** 3.0 — Complete Design System & Implementation Specification\
**Status:** Consolidated specification (architecture + component catalog + Luna tool contract + roadmap)\
**Source of truth for current behavior:** `docs/ai/document-design-system/DESIGN-SYSTEM-AUDIT.md`\
**Supersedes:** v2.1

> این سند رفتار، مرز داده، قرارداد ابزار و مسیر پیاده‌سازی را مشخص می‌کند. کدی پیاده‌سازی نمی‌کند.
> هر قابلیت یکی از این وضعیت‌ها را دارد: `Existing`، `Adapter Required`، `Partial`، `Missing`، `Proposed`.
> هیچ قابلیتی فقط به دلیل نوشته‌شدن در این سند، پیاده‌شده تلقی نمی‌شود.

---

## 1. Metadata و Revision History

### 1.1. Metadata

| فیلد | مقدار |
| --- | --- |
| نام سند | Sampa Note Document Design System Specification |
| نسخه | 3.0 |
| نوع | مشخصات معماری + کاتالوگ کامپوننت + قرارداد ابزار + نقشهٔ راه |
| مبنا | `DESIGN-SYSTEM-AUDIT.md` (شواهد کد) و v2.1 |
| دامنه | فقط مستندات؛ بدون تغییر کد برنامه |
| زبان | متن فارسی، اصطلاح فنی انگلیسی |

### 1.2. Revision History

| نسخه | تغییر اصلی | وضعیت |
| --- | --- | --- |
| 1.0 | پیشنهاد اولیهٔ موتور تم مستقل | جایگزین شد |
| 2.0 | بازنویسی بر مبنای `NoteDesign`؛ افزودن فازبندی، جدول وضعیت، معیار پذیرش | جایگزین شد |
| 2.1 | بستن هشت تصمیم باز (typographyExtra، نقشهٔ override، copy-on-apply، مالکیت تم، Word، سقف override، سطح قفل) | حفظ شد |
| 3.0 | ادغام کاتالوگ کامپوننت، قرارداد ابزار Luna و نقشهٔ راه؛ پنج اصلاح معماری (استقلال فاز، تقدم تایپوگرافی، دانه‌بندی constraint، ویرایش غیرمخرب AI، مسئولیت قرارداد ابزار) | این نسخه |

### 1.3. چه چیزی در v3.0 عوض نشد

- مدل `NoteDesign` مبنا است.
- `border`, `eduBlocks`, `typography`, `preset` سازگار می‌مانند.
- شش فاز و ترتیبشان حفظ شد.
- تصمیم‌های v2.1 حفظ شد، به‌جز تصمیم سطح قفل که در بخش 7.3 گسترش یافت.
- ویرایش دستی مستقل از Luna کار می‌کند.
- Luna فقط ورودی متنی می‌گیرد.

### 1.4. تغییرهای v3.0 در یک نگاه

| # | تغییر | محل |
| --- | --- | --- |
| A1 | استقلال فاز و قاعدهٔ وابستگی | 16.1، 16.9 |
| A2 | تقدم قطعی `typographyExtra` بر `typography` | 5.4، 6.3، 7.2 |
| A3 | سه دامنهٔ constraint (سند، کامپوننت، property کامپوننت) | 5.5، 7.3 |
| A4 | ویرایش غیرمخرب AI به‌عنوان اصل سراسری | 3.6، 7.6، 14 |
| A5 | قرارداد کامل ابزار Luna به‌جای ارجاع | 11 |
| B | کاتالوگ کامپوننت | 8 |
| C | قرارداد ابزار قابل اجرا | 11 |
| D | نقشهٔ راه مهندسی | 16، 17 |

---

## 2. Purpose and Scope

### 2.1. هدف

سیستم طراحی اسناد سمپا نوت که:

- روی `NoteDesign` موجود ساخته می‌شود و آن را گسترش می‌دهد.
- ویرایش دستی را به‌عنوان محیط کامل حفظ می‌کند.
- به Luna امکان می‌دهد طراحی را بخواند، بسازد، اعتبارسنجی کند و به‌صورت کنترل‌شده تغییر دهد.
- تغییرات دستی و تصاویر کاربر را از بازنویسی محافظت می‌کند.
- در فازهای مستقل قابل تحویل است.

### 2.2. خارج از دامنه

- موتور تم موازی و مستقل از `NoteDesign`.
- جایگزینی ویرایشگر دستی.
- درک تصویر توسط Luna.
- تعهد به تحویل هم‌زمان همهٔ فازها.
- تغییر کد در این نسخه.

### 2.3. مخاطب

| مخاطب | استفاده |
| --- | --- |
| مهندس بک‌اند | مدل داده، sanitize، migration، ابزارها |
| مهندس فرانت‌اند/ادیتور | پنل طراحی، رندر، override، undo |
| توسعه‌دهندهٔ Luna | قرارداد ابزار، مجوز، محدودهٔ تغییر |
| تست | معیارهای پذیرش بخش 17 |

---

## 3. Architectural Principles

اصول زیر حاکم‌اند. هر بخش دیگر باید با این‌ها سازگار باشد. اگر تعارضی دیده شد، این بخش برنده است.

### 3.1. `NoteDesign` مبنا است

هیچ سیستم طراحی دومی ساخته نمی‌شود. هر قابلیت جدید افزودنی به `content.noteDesign` است.

### 3.2. سازگاری با گذشته

فیلدهای موجود حذف یا تغییر نام نمی‌شوند. فیلد جدید اختیاری است. نبودش یعنی «مقدار فعلی».

### 3.3. برابری ویرایش دستی و AI

هر دو از یک مدل سند و یک موتور حل استایل استفاده می‌کنند.

### 3.4. استایل حل‌شده ذخیره نمی‌شود

`resolvedStyle` خروجی محاسبه‌شده است. در سند نوشته نمی‌شود.

### 3.5. حل استایل قطعی است

ورودی یکسان → خروجی یکسان. ترتیب کلیدها و ترتیب پیمایش در نتیجه اثر ندارد.

### 3.6. ویرایش غیرمخرب AI (اصل سراسری)

> **یک عملیات AI فقط می‌تواند ناحیه‌ها و propertyهای صریحاً مجاز را تغییر دهد. هر چیزی بیرون از محدودهٔ مجاز باید بدون تغییر بماند.**

این اصل بر همهٔ انواع داده اثر دارد:

| داده | قاعده |
| --- | --- |
| متن و محتوا | فقط بلوک‌های در محدوده بازنویسی می‌شوند |
| شناسهٔ عناصر (`elementId`) | هرگز تغییر نمی‌کند؛ حذف و ساخت مجدد بلوک ممنوع است مگر در محدودهٔ مجاز |
| ترتیب بلوک و ساختار سند | خارج از محدوده ثابت می‌ماند |
| تصاویر و data URL اصلی | بایت‌ها و رشتهٔ data URL تغییر نمی‌کند |
| جدول و ساختار آن | تعداد سطر/ستون و ادغام‌ها خارج از محدوده ثابت است |
| فرمول | منبع فرمول (LaTeX/رشته) تغییر نمی‌کند مگر در محدوده |
| اشیای شناور | موقعیت، اندازه، شناسه و ترتیب حفظ می‌شود |
| override دستی عنصر و کامپوننت | بدون مجوز صریح بازنویسی نمی‌شود |
| layout و تنظیمات طراحی | فقط با `design.patch` مجاز و در محدودهٔ مجاز |

دو کلاس عملیات جدا می‌شوند:

| کلاس | چه چیزی را عوض می‌کند | ابزار |
| --- | --- | --- |
| `content` | TipTap JSON: متن، جدول، فرمول، ترتیب | مسیر تولید محتوای موجود (خارج از این سند) |
| `design` | `noteDesign` و overrideهای طراحی | ابزارهای بخش 11 |

قواعد:

1. عملیات `design` هرگز محتوای TipTap را تغییر نمی‌دهد.
2. عملیات `content` هرگز `noteDesign` را تغییر نمی‌دهد.
3. بازتولید کامل سند (`full regeneration`) مجاز است، اما باید محدودهٔ مجاز داشته باشد و خارج از آن دست نزند.
4. اگر حفظ دادهٔ خارج از محدوده تضمین نشود، عملیات **باید با شکست امن متوقف شود** (بخش 11.5).
5. گزارش تغییر باید `changedProperties` و `blockedChanges` را برگرداند.

### 3.7. Luna فقط متن می‌گیرد

Luna محتوای تصویر را نمی‌فهمد. ساختار سند را می‌بیند، محتوای تصویر را نه. درک تصویر افزونهٔ اختیاری آینده است (بخش 19.2).

### 3.8. تم با copy-on-apply

اعمال تم مقدارها را در لایهٔ طراحی سند کپی می‌کند. سند به تم خارجی وابسته نمی‌شود.

### 3.9. قفل کاربر مطلق است

Luna نمی‌تواند constraint بسازد، عوض کند یا حذف کند. فقط کاربر از پنل طراحی دستی این کار را می‌کند.

### 3.10. گسترش‌پذیری بدون موتور موازی

کامپوننت جدید از طریق ثبت در کاتالوگ (بخش 8.4) اضافه می‌شود، نه با ساخت سیستم دوم.

---

## 4. System Architecture

### 4.1. نمای لایه‌ها

```
┌──────────────────────────────────────────────────────────────┐
│ 6. Resolved Styles  (محاسبه‌شده؛ مصرفی ویرایشگر، چاپ، ابزارها) │
│    resolvedStyle(scope, property)                            │
└───────────────▲──────────────────────────────────────────────┘
                │ موتور حل استایل (بخش 7)
┌───────────────┴──────────────────────────────────────────────┐
│ 5. User Constraints  (سند / کامپوننت / property کامپوننت)      │
├──────────────────────────────────────────────────────────────┤
│ 4. Element & Component Overrides  (با provenance)             │
├───────────────▲──────────────────────────────────────────────┤
│ 3. Component Styles  (استایل انواع عنصر — بخش 8)              │
├───────────────▲──────────────────────────────────────────────┤
│ 2. Reusable Themes / Presets  (فاز ۵؛ copy-on-apply)          │
├───────────────▲──────────────────────────────────────────────┤
│ 1. Document Design Data  (content.noteDesign — موجود)         │
└───────────────▲──────────────────────────────────────────────┘
                │
      ┌─────────┴──────────┐
      │  Tool Executor     │  ← کد قطعی برنامه، نه مدل AI
      │  (بخش 11)          │
      └─────────▲──────────┘
                │ ساختاریافته (structured tool calls)
            Luna / مدل
```

### 4.2. مسئولیت لایه‌ها

| لایه | محل ذخیره | مسئولیت | وضعیت |
| --- | --- | --- | --- |
| 1. Document design data | `Note.content.noteDesign` | هویت بصری همین سند | Existing |
| 2. Themes / presets | `notePresets.ts` (داخلی) / کتابخانهٔ کاربر (فاز ۵) | الگوی قابل استفادهٔ مجدد | Partial |
| 3. Component styles | داخل `noteDesign.components` + `eduBlocks` + `border` | استایل پایهٔ هر نوع عنصر | Partial |
| 4. Overrides | `noteDesign.overrides` (فاز ۳) | استایل یک عنصر یا یک نوع | Missing |
| 5. Constraints | `noteDesign.constraints` (فاز ۲) | قفل و ممنوعیت | Missing |
| 6. Resolved styles | محاسبه‌شده در اجرا | ورودی مشترک همهٔ مصرف‌کننده‌ها | Partial |

### 4.3. قاعدهٔ مرز

- لایه‌های ۱ تا ۵ داده‌اند و ذخیره می‌شوند.
- لایهٔ ۶ ذخیره نمی‌شود.
- لایهٔ ۴ هرگز لایهٔ ۵ را دور نمی‌زند.
- اعمال لایهٔ ۲ مقدارها را در لایهٔ ۱ می‌نویسد.

### 4.4. مرز اجرا

- Tool Executor کد قطعی است. اعتبارسنجی، مجوز، تراکنش و rollback در آن انجام می‌شود.
- Luna فقط ورودی ساختاریافته می‌سازد. اعتماد به payload مدل ممنوع است.
- UI automation یا شبیه‌سازی کلیک مکانیزم اصلی نیست.

---

## 5. Data Model and Backward Compatibility

### 5.1. مدل موجود (شاهد audit)

`NoteDesign` در `client/src/types/index.ts`:

```
NoteDesign {
  preset?: string
  border?: BorderSettings
  eduBlocks?: EduBlocksSettings
  typography?: NoteTypographySettings
}
```

- `BorderSettings`: قاب صفحه، سرصفحه/پاصفحه، شمارهٔ صفحه، برچسب.
- `EduBlocksSettings`: رنگ، حاشیه، radius، padding، سایه، نوار تأکید، عنوان، override هر خانواده.
- `NoteTypographySettings`: رنگ `accent`/`heading`/`text`/`muted`، `font`، `size`، `lineHeight`، `spacing`، `density`، مقیاس `h1`–`h3`.
- `preset`: نام preset انتخاب‌شده.

این چهار فیلد بدون تغییر معنایی حفظ می‌شوند.

### 5.2. شکل هدف `NoteDesign` نسخهٔ ۲

همهٔ فیلدهای جدید اختیاری‌اند.

```
NoteDesign {
  // موجود
  preset?: string
  border?: BorderSettings
  eduBlocks?: EduBlocksSettings
  typography?: NoteTypographySettings

  designVersion?: number            // 1 = شکل قدیمی، 2 = این نسخه
  colors?: ColorTokens              // فاز ۱
  components?: ComponentStyles      // فاز ۱
  typographyExtra?: TypographyExtra // فاز ۱
  constraints?: DesignConstraints    // فاز ۲
  overrides?: ElementOverrideMap     // فاز ۳
  designMeta?: DesignMeta            // فاز ۳
  layout?: LayoutSettings            // فاز ۴
  themeRef?: { themeId: string, themeVersion: number }  // فاز ۵، خاموش
}
```

### 5.3. `ColorTokens`

```
ColorTokens {
  primary?: string
  secondary?: string
  accent?: string
  background?: string
  surface?: string
  text?: string
  mutedText?: string
  border?: string
  success?: string
  warning?: string
  danger?: string
  info?: string
  scales?: { [token: string]: { [step: string]: string } }  // 50..900
}
```

قواعد:

- فقط hex پذیرفته می‌شود.
- توکن غایب از `typography` فعلی یا preset خوانده می‌شود.
- توکن جدید نباید ظاهر فعلی را عوض کند.

### 5.4. تایپوگرافی: `typography` و `typographyExtra` (اصلاح A2)

**تصمیم:** `typography` حفظ می‌شود. `typographyExtra` مکمل است، نه جانشین.

```
TypographyExtra {
  fontFamily?: string
  headingFontFamily?: string
  latinFontFamily?: string
  numeralsFontFamily?: string
  bodySize?: number
  bodyWeight?: number
  headingWeight?: number
  lineHeight?: number
  paragraphSpacing?: number
  letterSpacing?: number
  display?: TypographyLevel
  h1?: TypographyLevel
  h2?: TypographyLevel
  h3?: TypographyLevel
  h4?: TypographyLevel
  caption?: TypographyLevel
  label?: TypographyLevel
}

TypographyLevel {
  size?: number
  weight?: number
  lineHeight?: number
  color?: string
  letterSpacing?: number
}
```

قواعد تقدم (قطعی):

1. مقدار صریح در `typographyExtra` بالاتر از مقدار معادل در `typography` است.
2. `typography` بالاتر از مقدار preset است.
3. preset بالاتر از پیش‌فرض ویرایشگر است.
4. property غایب در `typographyExtra` از معادل قدیمی خود در `typography` پر می‌شود (بخش 6.3).
5. property غایب در هر دو، از preset و سپس پیش‌فرض ویرایشگر می‌آید.
6. تعریف تکراری مجاز نیست: هر property فقط یک منبع معتبر دارد.
7. رفتار CSS موجود برای سندهای بدون `typographyExtra` تغییر نمی‌کند.

`typographyExtra` هرگز جای `typography` را نمی‌گیرد و `typography` هرگز حذف نمی‌شود. ادغام کامل فقط در نسخهٔ major آینده و با migration بررسی می‌شود.

### 5.5. `DesignConstraints` (اصلاح A3)

سه دامنهٔ constraint:

```
DesignConstraints {
  version: 1
  allowOverrides?: boolean
  allowThemeModification?: boolean

  // دامنهٔ سند
  lockedProperties?: { [property: string]: ConstraintValue }
  forbiddenStyles?: ForbiddenStyle[]

  // دامنهٔ کامپوننت
  components?: {
    [componentKind: string]: {
      lockedProperties?: { [property: string]: ConstraintValue }
      forbiddenStyles?: ForbiddenStyle[]
    }
  }

  // رزرو آینده — در این نسخه پیاده نمی‌شود
  elements?: never
}

ConstraintValue {
  value: string | number
  scope: 'document' | 'component'
  setBy: 'user'
  updatedAt: string
}

ForbiddenStyle {
  style: string                       // 'heavy-decoration' | 'neon-colors' | نام قاعده
  scope: 'document' | 'component'
  component?: string                  // لازم وقتی scope = component
  property?: string                   // محدود کردن قاعده به یک property
  values?: string[]                   // مقدارهای ممنوع
}
```

قواعد:

- `lockedProperties` در سطح سند روی همهٔ کامپوننت‌ها اثر دارد.
- `lockedProperties` در سطح کامپوننت فقط روی همان نوع اثر دارد.
- `forbiddenStyles` هم در سطح سند و هم در سطح کامپوننت مجاز است.
- فقط کاربر از پنل طراحی این‌ها را می‌نویسد. ابزارهای Luna دسترسی نوشتن ندارند.
- دامنهٔ `elements` برای آینده رزرو است و در این نسخه رد می‌شود (`DESIGN_UNSUPPORTED_SCOPE`).
- ساختار قابل گسترش است: افزودن دامنهٔ جدید نیازمند تغییر شکل دامنه‌های موجود نیست.

نمونه:

```
{
  "version": 1,
  "allowOverrides": true,
  "lockedProperties": {
    "fontFamily": { "value": "Vazirmatn", "scope": "document", "setBy": "user", "updatedAt": "..." },
    "textColor":   { "value": "#1f2937", "scope": "document", "setBy": "user", "updatedAt": "..." }
  },
  "forbiddenStyles": [
    { "style": "neon-colors", "scope": "document" }
  ],
  "components": {
    "table": {
      "lockedProperties": {
        "borderWidth": { "value": 1, "scope": "component", "setBy": "user", "updatedAt": "..." }
      },
      "forbiddenStyles": [
        { "style": "heavy-decoration", "scope": "component", "component": "table" }
      ]
    }
  }
}
```

### 5.6. `ComponentStyles` و `ElementOverride`

```
ComponentStyles {
  [componentKind: string]: ComponentStyle
}

ComponentStyle {
  backgroundColor?: string
  textColor?: string
  borderColor?: string
  borderWidth?: number
  borderStyle?: 'none' | 'solid' | 'dashed' | 'dotted'
  radius?: number
  padding?: number
  margin?: number
  width?: string | number
  alignment?: 'start' | 'center' | 'end'
  fontFamily?: string
  fontSize?: number
  fontWeight?: number
  lineHeight?: number
  letterSpacing?: number
  textDecoration?: 'none' | 'underline' | 'line-through'
  shadow?: string
  opacity?: number
  internalSpacing?: number
  decoration?: string
  variant?: string
}
```

```
ElementOverrideMap { [elementId: string]: ElementOverride }

ElementOverride {
  component: string
  styles: Partial<ComponentStyle>
  source: 'manual' | 'ai' | 'theme'
  authorId?: string
  createdAt: string
  operationId?: string
}
```

`eduBlocks` و `border` فعلی جدا می‌مانند و زیرمجموعهٔ همین مفهوم هستند. `ComponentStyle` جای آن‌ها را نمی‌گیرد.

### 5.7. `LayoutSettings` (فاز ۴)

```
LayoutSettings {
  pageSize?: 'A4' | 'A5' | 'Letter' | 'custom'
  customSize?: { width: number, height: number, unit: 'mm' | 'px' }
  orientation?: 'portrait' | 'landscape'
  margins?: { top: number, right: number, bottom: number, left: number }
  contentWidth?: number
  columns?: 1 | 2 | 3
  columnGap?: number
  sectionSpacing?: number
  elementSpacing?: number
}
```

### 5.8. `DesignMeta` و provenance

```
DesignMeta {
  history?: DesignHistoryEntry[]       // کران‌دار
  appliedOperations?: AppliedOperation[] // کران‌دار، برای idempotency
  lastRevision?: number
}

DesignHistoryEntry {
  operationId: string
  source: 'manual' | 'ai' | 'theme'
  authorId?: string
  timestamp: string
  changedProperties: string[]
  before?: Partial<NoteDesign>   // برای undo
  after?: Partial<NoteDesign>
  documentRevision: number
  undone?: boolean
}

AppliedOperation {
  operationId: string
  payloadHash: string
  resultRevision: number
  timestamp: string
}
```

قواعد:

- `history` و `appliedOperations` کران‌دارند (پیشنهاد: ۱۰۰ و ۵۰ رکورد؛ قدیمی‌ترها حذف می‌شوند). اگر ورودی undo از کران بیرون برود، undo برای آن عملیات ممکن نیست و باید صریح گزارش شود.
- `before`/`after` فقط تفاوت طراحی است، نه محتوا.
- `designMeta` دادهٔ کمکی است و sanitize می‌شود.

### 5.9. آنچه در مدل داده نیست

- محتوای متنی: در TipTap JSON می‌ماند.
- بایت‌های تصویر: به‌صورت data URL داخل سند (بخش 12).
- استایل حل‌شده: محاسبه‌شده، ذخیره نمی‌شود.
- تم کتابخانه: خارج از سند در فاز ۵.

### 5.10. Migration و سازگاری

قواعد سخت:

1. سند بدون `designVersion` = نسخهٔ ۱.
2. فیلد ناشناخته در خواندن نادیده گرفته می‌شود و در نوشتن حفظ نمی‌شود.
3. هیچ فیلد موجودی حذف یا تغییر نام نمی‌شود.
4. هر فیلد جدید اختیاری است.
5. `preset` حفظ می‌شود و اعمال preset **merge** است، نه جایگزینی کامل.
6. تغییر شکل ذخیره‌شده → افزایش `CURRENT_DOCUMENT_SCHEMA_VERSION`.
7. Migration فقط افزودنی است: پر کردن پیش‌فرض، بدون حذف داده.
8. استایل resolve‌شده هرگز در سند نوشته نمی‌شود، پس migration آن لازم نیست.

زنجیرهٔ fallback:

```
typographyExtra → typography → preset → editor default
colors/components → typography/eduBlocks/border → preset → editor default
```

### 5.11. Sanitization

`sanitizeNoteDesign()` گسترش می‌یابد:

| نوع | قاعده |
| --- | --- |
| رنگ | `/^#[0-9a-fA-F]{3,8}$/` |
| فونت | `/^[A-Za-z][A-Za-z0-9 -]{0,59}$/` |
| عدد | بازهٔ کران‌دار: `borderWidth` ۰–۲۰، `radius` ۰–۴۸، `opacity` ۰–۱، `fontSize` ۸–۹۶ |
| enum | فقط مقدارهای مجاز |
| `componentKind` | فقط مقدارهای ثبت‌شده در کاتالوگ (بخش 8.4) |
| `overrides` | فقط `elementId` معتبر؛ کلید یتیم حذف |
| اندازهٔ نقشه‌ها | سقف بخش 9.4 |
| `shadow`, `decoration` | الگوی محدود، طول کران‌دار |
| `constraints` | فقط دامنهٔ سند و کامپوننت؛ `elements` رد می‌شود |
| فیلد ناشناخته | حذف |

---

## 6. Design Tokens and Typography

### 6.1. توکن رنگ

| Token | کاربرد | وضعیت |
| --- | --- | --- |
| `primary` | هویت اصلی | Proposed (فاز ۱) |
| `secondary` | مکمل | Proposed |
| `accent` | تأکید | Partial (معادل `typography.accent`) |
| `background` | پس‌زمینهٔ صفحه | Proposed |
| `surface` | سطح کادرها | Proposed |
| `text` | متن اصلی | Partial (`typography.text`) |
| `mutedText` | متن ثانویه | Partial (`typography.muted`) |
| `border` | خط و مرز | Partial |
| `success`, `warning`, `danger`, `info` | معنایی | Proposed |

طیف‌ها (`50`–`900`) اختیاری‌اند. مصرف‌کننده اگر طیف نبود از مقدار پایه استفاده می‌کند.

قواعد رنگ:

- کنتراست متن و پس‌زمینه بررسی می‌شود؛ نتیجه **هشدار** است، نه خطای سخت.
- `accent` نباید بیش از حد تکرار شود؛ این قاعده راهنماست و به‌صورت سخت اعمال نمی‌شود.
- Luna رنگ خارج از پالت را بدون مجوز وارد نمی‌کند (بخش 11.6).

### 6.2. سلسله‌مراتب تایپوگرافی

| سطح | منبع فعلی | منبع جدید | وضعیت |
| --- | --- | --- | --- |
| Display | — | `typographyExtra.display` | Proposed |
| H1 | `typography.h1` | `typographyExtra.h1` | Partial |
| H2 | `typography.h2` | `typographyExtra.h2` | Partial |
| H3 | `typography.h3` | `typographyExtra.h3` | Partial |
| H4 | CSS-only | `typographyExtra.h4` | Missing |
| Body | `typography.size` | `typographyExtra.bodySize` | Partial |
| Caption | — | `typographyExtra.caption` | Missing |
| Label | — | `typographyExtra.label` | Missing |

### 6.3. جدول تقدم تایپوگرافی (A2)

| Property نهایی | منبع ۱ (بالاترین) | منبع ۲ | منبع ۳ | منبع ۴ |
| --- | --- | --- | --- | --- |
| `fontFamily` | `typographyExtra.fontFamily` | `typography.font` | preset | default |
| `headingFontFamily` | `typographyExtra.headingFontFamily` | `typography.font` | preset | default |
| `latinFontFamily` | `typographyExtra.latinFontFamily` | preset (بود اگر موجود) | default | — |
| `bodySize` | `typographyExtra.bodySize` | `typography.size` | preset | default |
| `lineHeight` | `typographyExtra.lineHeight` | `typography.lineHeight` | preset | default |
| `paragraphSpacing` | `typographyExtra.paragraphSpacing` | `typography.spacing` | preset | default |
| `bodyWeight` | `typographyExtra.bodyWeight` | default | — | — |
| `headingWeight` | `typographyExtra.headingWeight` | default | — | — |
| `letterSpacing` | `typographyExtra.letterSpacing` | default | — | — |
| `textColor` | `colors.text` | `typography.text` | preset | default |
| `mutedTextColor` | `colors.mutedText` | `typography.muted` | preset | default |
| `headingColor` | `colors.primary` | `typography.heading` | preset | default |
| `accentColor` | `colors.accent` | `typography.accent` | preset | default |
| `h1.size` | `typographyExtra.h1.size` | `typography.h1` | preset | default |
| `h2.size` | `typographyExtra.h2.size` | `typography.h2` | preset | default |
| `h3.size` | `typographyExtra.h3.size` | `typography.h3` | preset | default |
| `h4.size` | `typographyExtra.h4.size` | CSS فعلی | preset | default |

نکته: نام دقیق فیلدهای `NoteTypographySettings` از تایپ فعلی `client/src/types/index.ts` گرفته می‌شود. این جدول نام‌های منطقی را نشان می‌دهد. اگر نام واقعی متفاوت باشد، adapter نگاشت می‌سازد و شکل ذخیره‌شده تغییر نمی‌کند.

### 6.4. پشتیبانی فارسی

- RTL پیش‌فرض اسناد فارسی.
- متن ترکیبی فارسی/انگلیسی پشتیبانی می‌شود.
- نیم‌فاصله و نشانه‌گذاری فارسی در متن دست‌نخورده می‌ماند.
- فونت جدا برای فرمول و اصطلاح لاتین ممکن است.
- خوانایی در چاپ مرورگر تعهد می‌شود؛ در Word فقط تا سطح بخش 13.3.

---

## 7. Style Resolution and Constraints

### 7.1. اولویت قطعی

| اولویت | منبع | نوع |
| --- | --- | --- |
| L0 | constraint کاربر (سند → کامپوننت → property) | hard |
| L1 | override عنصر با `source: manual` | manual |
| L2 | override کامپوننت با `source: manual` | manual |
| L3 | override عنصر با `source: ai` و مجوز معتبر | ai |
| L4 | override کامپوننت با `source: ai` و مجوز معتبر | ai |
| L5 | توکن‌های طراحی سند (`noteDesign`) | document |
| L6 | پیش‌فرض preset | preset |
| L7 | پیش‌فرض ویرایشگر | default |

قواعد:

- L0 همیشه برنده است، حتی بر L1 و L2.
- L1 بر L2 مقدم است.
- وجود override دستی برای یک property، مقدار AI همان property را بی‌اثر می‌کند.
- AI می‌تواند propertyهای بدون override دستی را تغییر دهد.
- خروجی تابع خالص است.

### 7.2. شبه‌کد حل

```
resolve(scope, property):
    # scope = { kind: 'document' | 'component' | 'element', component?, elementId? }

    c = effectiveConstraint(scope, property)
    if c.locked:                       # L0
        return c.value
    if c.forbiddenMatches(candidate):
        return nearestAllowed(candidate)

    if scope.kind == 'element':
        o = overrides[scope.elementId]
        if o and o.source == 'manual' and property in o.styles:
            return o.styles[property]                    # L1

    co = overridesForComponent(scope.component)
    if co and co.source == 'manual' and property in co.styles:
        return co.styles[property]                       # L2

    if scope.kind == 'element':
        o = overrides[scope.elementId]
        if o and o.source == 'ai' and authorized(o, property):
            return o.styles[property]                    # L3

    if co and co.source == 'ai' and authorized(co, property):
        return co.styles[property]                       # L4

    return firstDefined(
        documentToken(property),                         # L5
        presetDefault(property),                         # L6
        editorDefault(property)                          # L7
    )
```

`effectiveConstraint()` در بخش 7.3 تعریف شده است.

### 7.3. حل تعارض constraint (اصلاح A3)

دامنه‌ها: سند، کامپوننت، property کامپوننت. قاعدهٔ قطعی:

| حالت | نتیجه | گزارش |
| --- | --- | --- |
| فقط قفل سند برای property | مقدار سند اعمال می‌شود | — |
| فقط قفل کامپوننت | مقدار کامپوننت اعمال می‌شود | — |
| قفل سند + قفل کامپوننت با مقدار یکسان | مقدار مشترک | — |
| قفل سند + قفل کامپوننت با مقدار متفاوت | **قفل سند برنده** | `CONSTRAINT_SHADOWED` |
| `forbiddenStyles` سند + کامپوننت | هر دو جدا بررسی می‌شوند؛ هر منع منطبق، منع است | `STYLE_FORBIDDEN` |
| قاعدهٔ property مشخص در برابر قاعدهٔ عمومی | قاعدهٔ property مشخص‌تر؛ اما هیچ‌کدام قفل را دور نمی‌زند | — |

قواعد:

1. دامنهٔ باریک‌تر هرگز قفل دامنهٔ گسترده‌تر را دور نمی‌زند.
2. تعارض به‌صورت قطعی و بدون تصادف حل می‌شود: گسترده‌تر برنده است.
3. تعارض خاموش نیست: در پاسخ ابزار و در لاگ ثبت می‌شود.
4. `forbiddenStyles` با `scope` و اختیاری `component` و `property` تعریف می‌شود.
5. دامنهٔ عنصر در این نسخه وجود ندارد. ساختار `DesignConstraints` برای افزودن `elements` در آینده بسته نیست.
6. Luna نمی‌تواند constraint بسازد، عوض کند یا حذف کند. تلاش برای نوشتن در `constraints` با `DESIGN_CONSTRAINT_PROTECTED` رد می‌شود.
7. تغییر قفل فقط از پنل طراحی دستی و با ثبت در `designMeta` انجام می‌شود.

### 7.4. مجوز صریح

تغییر AI روی مقدار دستی یا مقدار قفل‌شده غیرمجاز است، مگر با مجوز محدود.

```
DesignAuthorization {
  scope: 'operation' | 'property-set'
  targets: string[]        // مثال: 'element:abc:backgroundColor'
  grantedBy: 'user'
  grantedAt: string
  expiresAt?: string
}
```

قواعد:

1. سرور فهرست propertyهای تغییر‌یافته را با `targets` تطبیق می‌دهد.
2. تغییر خارج از `targets` → کل درخواست رد می‌شود. اعمال جزئی مجاز نیست.
3. `grantedBy` از نشست کاربر می‌آید، نه از payload مدل.
4. مجوز منقضی بی‌اثر است.
5. مجوز روی قفل اثر ندارد. برای تغییر مقدار قفل‌شده، کاربر اول قفل را برمی‌دارد.
6. هر اعمال موفق با `operationId` در `designMeta` ثبت می‌شود.

### 7.5. شکل مجوز در سطح عنصر

- override دستی عنصر با `source: 'manual'` محافظت می‌شود.
- AI فقط با `targets` شامل همان `elementId` و همان property می‌تواند آن را عوض کند.
- اگر عنصر `elementId` پایدار نداشته باشد (پیش از فاز ۳)، override عنصری وجود ندارد و ابزار عنصری expose نمی‌شود.

### 7.6. اعتبارسنجی محدودهٔ عملیات (A4)

هر عملیات طراحی یک محدودهٔ صریح دارد:

```
DesignOperationScope {
  kind: 'document' | 'component' | 'element'
  components?: string[]
  elementIds?: string[]
  properties: string[]
}
```

پیش از اعمال:

1. هر تغییر باید داخل محدوده باشد. تغییر بیرون محدوده → `DESIGN_SCOPE_VIOLATION`.
2. پیش از اعمال، snapshot از طراحی گرفته می‌شود.
3. پس از اعمال، هش خروجی خارج از محدوده با snapshot مقایسه می‌شود.
4. هر اختلاف → rollback کامل و خطا.
5. اگر rollback ممکن نباشد، عملیات پیش از نوشتن رد می‌شود. نوشتن نیمه‌کاره مجاز نیست.

---

## 8. Component Catalog

این بخش تعریف می‌کند سیستم طراحی کدام اجزای بصری را می‌تواند استایل دهد. هر جزء یک وضعیت دارد. وضعیت یعنی قابلیت امروز، نه طرح آینده.

### 8.1. خانواده‌ها

| خانواده | مسئولیت | نمونه |
| --- | --- | --- |
| Document structure | قالب صفحه و ناوبری سند | Page, Cover, Chapter, Header, Footer, Page number, Divider |
| Text and typography | متن و سلسله‌مراتب | Display, H1–H4, Paragraph, Caption, Label, Emphasis, Highlight, Quote |
| Educational | کادرهای آموزشی | Callout, Definition, Important, Warning, Example, Summary, Exercise, Key takeaway |
| Structured content | محتوای ساختاریافته | Table, Formula, Image, Icon, Shape, Tree diagram |

### 8.2. واژگان property

کلیدهای کوتاه در جدول‌های کاتالوگ استفاده می‌شوند.

| کلید | Property | نوع | بازه/مقدار | دامنهٔ اعمال |
| --- | --- | --- | --- | --- |
| `bg` | backgroundColor | color | hex | سند (توکن) / کامپوننت / عنصر |
| `fg` | textColor | color | hex | سند / کامپوننت / عنصر |
| `bc` | borderColor | color | hex | سند / کامپوننت / عنصر |
| `bw` | borderWidth | number | ۰–۲۰ | کامپوننت / عنصر |
| `bs` | borderStyle | enum | none, solid, dashed, dotted | کامپوننت / عنصر |
| `r` | radius | number | ۰–۴۸ | کامپوننت / عنصر |
| `p` | padding | number | ۰–۹۶ | کامپوننت / عنصر |
| `m` | margin | number | ۰–۱۲۸ | کامپوننت / عنصر |
| `w` | width | number/string | px یا % | کامپوننت / عنصر |
| `align` | alignment | enum | start, center, end | کامپوننت / عنصر |
| `ff` | fontFamily | string | regex فونت | سند (توکن) / کامپوننت / عنصر |
| `fs` | fontSize | number | ۸–۹۶ | سند (مقیاس) / کامپوننت / عنصر |
| `fw` | fontWeight | number | ۱۰۰–۹۰۰ | سند / کامپوننت / عنصر |
| `lh` | lineHeight | number | ۱–۳ | سند / کامپوننت / عنصر |
| `ls` | letterSpacing | number | ‎-۲ تا ۸ | سند / کامپوننت / عنصر |
| `td` | textDecoration | enum | none, underline, line-through | کامپوننت / عنصر |
| `shadow` | shadow | string | الگوی محدود | کامپوننت / عنصر |
| `opacity` | opacity | number | ۰–۱ | کامپوننت / عنصر |
| `gap` | internalSpacing | number | ۰–۴۸ | کامپوننت / عنصر |
| `deco` | decoration | string | شناسهٔ تزئین مجاز | کامپوننت / عنصر |
| `variant` | variant | string | از فهرست بخش 8.4 | کامپوننت |

قاعدهٔ دامنه:

- property در سطح سند فقط از طریق توکن یا `typographyExtra` قابل تنظیم است، نه با override کامپوننت.
- property در سطح کامپوننت از `components[kind]` یا override کامپوننت می‌آید.
- property در سطح عنصر از `overrides[elementId]` می‌آید و به فاز ۳ وابسته است.
- قفل در هر سه دامنه مجاز است (بخش 7.3).
- property پشتیبانی‌نشده برای یک جزء، در اعتبارسنجی رد می‌شود (`DESIGN_PROPERTY_NOT_APPLICABLE`).

### 8.3. کاتالوگ — Document structure

| جزء | `kind` | Status | Phase | propertyهای قابل اعمال | variant |
| --- | --- | --- | --- | --- | --- |
| Page | `page` | Existing (A4 ثابت) | 1 | bg, m, w (فاز ۴) | standard |
| Cover | `cover` | Partial (PageKind موجود) | 1 | bg, fg, align, p, deco | minimal, hero, academic |
| Chapter opening | `chapter` | Partial (PageKind موجود) | 1 | bg, fg, ff, fs, fw, deco | simple, banded, numbered |
| Section heading | `heading` | Existing (H1–H3) | 1 | fg, ff, fs, fw, lh, ls, m, align, deco | minimal, accented, bordered, decorative |
| Page header | `pageHeader` | Existing (`BorderSettings`) | 1 | fg, fs, ff, bw, bc, align, deco | line, boxed |
| Page footer | `pageFooter` | Existing (`BorderSettings`) | 1 | fg, fs, ff, bw, bc, align, deco | line, boxed |
| Page number | `pageNumber` | Existing (`BorderSettings`) | 1 | fg, fs, ff, align | plain, circled |
| Divider | `divider` | Missing | 1 | bc, bw, bs, m, w, opacity, deco | hairline, thick, dotted, ornamental |

شاهد: `PageKind` با مقدارهای `framed`, `blank`, `notebook`, `cover`, `toc`, `booklet`, `cornell`, `grid`, `exam`, `timeline`, `planner`؛ `BorderSettings` برای قاب، سرصفحه، پاصفحه و شمارهٔ صفحه.

### 8.4. کاتالوگ — Text and typography

| جزء | `kind` | Status | Phase | propertyهای قابل اعمال | variant |
| --- | --- | --- | --- | --- | --- |
| Display title | `display` | Missing (فقط در spec) | 1 | fg, ff, fs, fw, lh, ls, m, align | plain, accent-bar, underline |
| H1 | `h1` | Existing (`typography.h1`) | 1 | fg, ff, fs, fw, lh, ls, m, deco | minimal, accented, bordered, decorative |
| H2 | `h2` | Existing (`typography.h2`) | 1 | fg, ff, fs, fw, lh, ls, m, deco | minimal, accented, bordered |
| H3 | `h3` | Existing (`typography.h3`) | 1 | fg, ff, fs, fw, lh, ls, m, deco | minimal, accented |
| H4 | `h4` | Partial (فقط CSS) | 1 | fg, ff, fs, fw, lh, ls, m | minimal, accented |
| Paragraph | `paragraph` | Missing (استایل سراسری CSS) | 1 | fg, ff, fs, fw, lh, ls, m, align | body, lead, compact |
| Caption | `caption` | Missing | 1 | fg, fs, fw, lh, align, m | image-caption, source-note |
| Label | `label` | Missing | 1 | fg, fs, fw, ls, bg, p, r | plain, chip |
| Inline emphasis | `emphasis` | Existing (بولد/ایتالیک ادیتور) | 1 | fg, fw, td, bg | bold, italic, accent |
| Highlight | `highlight` | Partial (mark ادیتور) | 1 | bg, fg, p, r | marker, soft, outlined |
| Quote | `quote` | Missing (بلوک quote موجود، استایل طراحی نه) | 1 | fg, bg, bc, bw, p, m, ff, fs, lh, align, deco | simple, highlighted, editorial |

### 8.5. کاتالوگ — Educational

| جزء | `kind` | Status | Phase | propertyهای قابل اعمال | variant |
| --- | --- | --- | --- | --- | --- |
| Callout | `callout` | Partial (`EduBlocksSettings`) | 1 | bg, fg, bc, bw, r, p, m, shadow, gap, deco, variant | neutral, info, success, warning, danger |
| Definition box | `definition` | Partial (خانوادهٔ edu) | 1 | bg, fg, bc, bw, r, p, m, ff, gap, deco | term-first, side-accent |
| Important note | `important` | Partial (خانوادهٔ edu) | 1 | bg, fg, bc, bw, r, p, m, deco | plain, flagged, accented |
| Warning box | `warning` | Partial (خانوادهٔ edu) | 1 | bg, fg, bc, bw, r, p, m, deco | soft, strong |
| Example box | `example` | Partial (خانوادهٔ edu) | 1 | bg, fg, bc, bw, r, p, m, deco | plain, numbered |
| Summary box | `summary` | Partial (خانوادهٔ edu) | 1 | bg, fg, bc, bw, r, p, m, deco | checklist, paragraph |
| Exercise/question box | `exercise` | Missing | 1 | bg, fg, bc, bw, r, p, m, gap, deco | numbered, blank-line |
| Key takeaway | `takeaway` | Missing | 1 | bg, fg, bc, bw, r, p, m, fw, deco | banner, sidebar |

شاهد: `EduBlocksSettings` رنگ، حاشیه، radius، padding، سایه، نوار تأکید، عنوان و override هر خانواده را دارد. هشت جزء بالا با این خانواده‌ها نگاشت می‌شوند؛ نگاشت دقیق در فاز ۱ تعریف می‌شود.

### 8.6. کاتالوگ — Structured content

| جزء | `kind` | Status | Phase | propertyهای قابل اعمال | variant |
| --- | --- | --- | --- | --- | --- |
| Table | `table` | Missing (استایل ثابت) | 1 | bg, fg, bc, bw, r, p, gap, align, ff, fs | minimal, bordered, striped, compact |
| Formula | `formula` | Partial (node فرمول موجود) | 1 | fg, fs, ff, m, align, bg, p | plain, boxed, numbered |
| Image | `image` | Existing (data URL) | 1 | w, align, m, r, bc, bw, shadow, opacity | standard, framed, captioned |
| Icon | `icon` | Missing | 1 | fg, w, opacity, align | glyph, badge |
| Shape | `shape` | Partial (اشیای شناور) | 1 | bg, bc, bw, r, w, opacity, shadow, deco | box, circle, line, callout-arrow |
| Tree diagram | `tree` | Partial (node نمودار موجود) | 1 | fg, bg, bc, bw, r, gap, ff, fs | classic, compact, colored |

قاعده: استایل تصویر (`components.image`) فقط ظرف تصویر را عوض می‌کند. بایت‌ها و data URL هرگز تغییر نمی‌کنند.

### 8.7. مدل variant

variant یک انتخاب از فهرست بستهٔ هر جزء است. variant مجموعه‌ای از مقدارهای property است.

```
ComponentVariant {
  id: string                 // 'warning.strong'
  label: string
  styles: Partial<ComponentStyle>
  supportedProperties: string[]
}
```

قواعد:

1. variant در `components[kind].variant` نوشته می‌شود.
2. variant مقدار پایه می‌دهد. property صریح روی variant مقدم است.
3. variant نمی‌تواند قفل را دور بزند.
4. variant ناشناخته رد می‌شود (`DESIGN_UNKNOWN_VARIANT`).
5. variant فقط از فهرست ثبت‌شده در کاتالوگ است؛ Luna variant جدید نمی‌سازد.

جدول variantهای حداقلی در بخش 8.3 تا 8.6 آمده است. همهٔ variantها `Proposed` هستند مگر جایی که `EduBlocksSettings` معادل داشته باشد.

### 8.8. گسترش کاتالوگ

کامپوننت جدید با ثبت در کاتالوگ اضافه می‌شود، نه با تغییر موتور.

```
ComponentDefinition {
  kind: string
  family: 'structure' | 'text' | 'educational' | 'structured'
  status: 'Existing' | 'Partial' | 'Missing' | 'Proposed'
  minPhase: number
  properties: string[]           // از واژگان بخش 8.2
  variants?: ComponentVariant[]
  inherits?: string              // kind والد برای propertyهای مشترک
  renderTarget: 'css-class' | 'node-attribute' | 'page-frame'
}
```

مراحل ثبت:

1. `kind` یکتا و پایدار انتخاب می‌شود (حروف کوچک، بدون فاصله).
2. `properties` فقط از واژگان بخش 8.2 انتخاب می‌شود.
3. `ComponentDefinition` به کاتالوگ اضافه می‌شود.
4. `sanitizeNoteDesign()` فهرست `kind` را از کاتالوگ می‌خواند، نه از فهرست ثابت در کد.
5. اگر جزء به فاز بالاتر نیاز دارد، `minPhase` مانع expose شدن ابزارش می‌شود.
6. Luna فقط جزءهای expose‌شده را می‌بیند (بخش 11.9).
7. کامپوننت جدید نباید CSS موجود را بشکند.

قاعدهٔ سازگاری: کاتالوگ داده است، نه کد تولیدشده. حذف یا تغییر نام `kind` ممنوع است. منسوخ‌کردن با `deprecated: true` و نگه‌داشتن نگاشت انجام می‌شود.

---

## 9. Element Overrides and Provenance

### 9.1. پیش‌نیاز: شناسهٔ پایدار

بلوک‌های معمولی TipTap امروز `elementId` پایدار ندارند. فقط اشیای شناور شناسه دارند. بنابراین override عنصری پیش از فاز ۳ ممکن نیست.

قواعد `elementId`:

- یکتا در سند.
- در ویرایش متن عوض نمی‌شود.
- با copy/paste یک شناسهٔ جدید می‌گیرد.
- با undo به مقدار قبلی برمی‌گردد.
- در migration به بلوک‌های موجود اضافه می‌شود.

### 9.2. چرخهٔ override

1. کاربر یک عنصر را انتخاب می‌کند.
2. پنل طراحی propertyهای قابل تغییر را نشان می‌دهد؛ property قفل‌شده غیرفعال است.
3. تغییر در `overrides[elementId].styles` نوشته می‌شود.
4. `source`, `authorId`, `createdAt`, `operationId` ثبت می‌شود.
5. حل استایل از L1 استفاده می‌کند.
6. حذف override یعنی حذف همان کلید؛ مقدار به لایهٔ پایین برمی‌گردد.

### 9.3. محافظت

| تهدید | محافظت |
| --- | --- |
| بازتولید AI متن | override دستی حفظ می‌شود؛ AI فقط L3/L4 |
| اعمال preset | merge ایمن؛ property دارای override دستی پر نمی‌شود |
| اعمال تم | همان قاعدهٔ preset |
| حذف بلوک | override یتیم در sanitize پاک می‌شود |
| تغییر قفل | Luna دسترسی ندارد؛ فقط کاربر |
| تکرار شناسه | اعتبارسنجی هنگام نوشتن رد می‌کند |

### 9.4. سقف و اندازه

- حداکثر ۱۰۰۰ عنصر override در هر سند.
- حداکثر ۱۲ property برای هر عنصر.
- کلید اضافه در sanitize حذف می‌شود.
- UI نزدیک سقف هشدار می‌دهد؛ حذف بی‌صدا مجاز نیست.

### 9.5. Undo grouping

همهٔ تغییرهای یک عملیات طراحی یک `operationId` دارند. undo یک `operationId` همهٔ تغییرهای همان عملیات را برمی‌گرداند، نه بخشی از آن. اگر بخشی از تاریخچه از کران بیرون رفته باشد، undo برای آن عملیات صریحاً ناممکن گزارش می‌شود و حالت نیمه‌کاره اعمال نمی‌شود.

---

## 10. Theme and Preset System

### 10.1. وضعیت موجود

- `client/src/theme/notePresets.ts` شش preset دارد: `minimal-formal`, `educational`, `note-focused`, `exam`, `colorful`, `print-compact`.
- هر preset یک `NoteDesign` کامل می‌نویسد.
- کتابخانهٔ تم کاربر وجود ندارد.
- `preset` نام انتخاب‌شده را نگه می‌دارد.

### 10.2. اعمال preset با merge ایمن

اعمال فعلی «جایگزینی کامل» است. در فاز ۲ به merge تغییر می‌کند.

```
applyPreset(document, preset):
    target = document.noteDesign
    for property in preset.properties:
        if hasManualOverride(property): continue      # تغییر نمی‌کند
        if isLocked(property): continue                # تغییر نمی‌کند
        target[property] = preset[property]
    target.preset = preset.id
    return target
```

قواعد:

1. property دارای override دستی حفظ می‌شود.
2. property قفل‌شده حفظ می‌شود.
3. `preset` نام preset جدید را نگه می‌دارد، حتی اگر بعضی propertyها اعمال نشده باشند.
4. گزارش `warnings` شامل propertyهای ردشده است.
5. حذف propertyهای موجود که در preset نیستند، ممنوع است.

### 10.3. مدل تم کتابخانه (فاز ۵)

```
DesignTheme {
  id: string
  ownerId: string
  name: string
  description?: string
  version: number
  basedOnPreset?: string
  design: Partial<NoteDesign>      // بدون overrides و بدون designMeta
  constraints?: DesignConstraints  // فقط پیشنهاد؛ هنگام اعمال اعمال نمی‌شود مگر کاربر تأیید کند
  createdAt: string
  updatedAt: string
}
```

قواعد:

- تم متعلق به یک حساب است (`ownerId`).
- تم هرگز `overrides`، `designMeta` یا محتوا را در خود ندارد.
- ذخیره، تغییر نام، duplicate، حذف و بازگردانی به پیش‌فرض وجود دارد.
- duplicate یک نسخهٔ مستقل با `id` جدید می‌سازد.
- نسخهٔ جدید تم، سندهای موجود را عوض نمی‌کند.
- اعمال تم روی چند سند مجاز است، با copy-on-apply.
- constraintهای تم فقط پیشنهادند. اعمال قفل جدید نیازمند تأیید صریح کاربر است.

### 10.4. `themeRef`

- پیش‌فرض خاموش است.
- اگر روشن شود، فقط برای نمایش «منبع طرح» و پیشنهاد به‌روزرسانی است.
- حل استایل هرگز به تم خارجی وابسته نیست.
- حذف تم، ظاهر سند را عوض نمی‌کند.

### 10.5. نسخه‌بندی و migration تم

- هر تم `version` دارد.
- تغییر شکل `design` یعنی افزایش نسخه و migration.
- migration تم فقط افزودنی است.
- نسخهٔ قبلی تم قابل بازیابی است.
- اگر migration ممکن نباشد، تم به‌عنوان «ناسازگار» علامت می‌خورد و اعمال نمی‌شود. طرح نیمه‌کاره نوشته نمی‌شود.

---

## 11. Luna Design Tool Contract

این بخش قرارداد اجرایی بین Luna و سیستم طراحی است. Luna فقط فراخوانی ساختاریافته می‌سازد. اجرا، اعتبارسنجی، مجوز و تراکنش در Tool Executor است. Executor کد قطعی برنامه است، نه مدل AI.

### 11.1. مرز اجرا

| لایه | کار | اجازهٔ تغییر |
| --- | --- | --- |
| Luna / مدل | ساخت payload ساختاریافته | ندارد |
| Tool Executor | اعتبارسنجی، مجوز، تراکنش، persist | دارد (کنترل‌شده) |
| Storage | نوشتن `noteDesign` و `designMeta` | دارد |

قواعد:

1. کلیک شبیه‌سازی‌شده یا UI automation مکانیزم اصلی نیست.
2. Executor به payload مدل اعتماد نمی‌کند. `grantedBy` از نشست می‌آید.
3. هر ابزار پیش از اجرا: schema → constraint → مجوز → محدوده → revision.

### 11.2. تایپ‌های مشترک

```
Scope =
  | { kind: 'document' }
  | { kind: 'component', component: string }
  | { kind: 'element', elementId: string, component: string }

DesignChange {
  target: Scope
  property: string            // از واژگان بخش 8.2 یا 'colors.*' / 'typography.*'
  value: string | number      // یا null برای حذف مقدار
}

OperationContext {
  operationId: string         // یکتا؛ از executor ساخته می‌شود
  documentRevision: number    // برای optimistic concurrency
  authorization?: DesignAuthorization
}

DesignAuthorization {
  scope: 'operation' | 'property-set'
  targets: string[]           // '<scope>:<key>:<property>'
  grantedBy: 'user'
  grantedAt: string
  expiresAt?: string
}

ToolResponse<T> {
  ok: boolean
  operationId: string
  documentRevision: number
  changedProperties: string[]
  blockedChanges: BlockedChange[]
  warnings: Warning[]
  errors: ToolError[]
  data?: T
}

BlockedChange { target: Scope, property: string, reason: string, code: string }
Warning { code: string, message: string, target?: Scope }
ToolError { code: string, message: string, target?: Scope }
```

قواعد تایپ‌های مشترک:

- `Scope` در همهٔ ابزارها یکی است. تکرار schema مجاز نیست.
- `property` فقط از واژگان کاتالوگ یا مسیر توکن می‌آید.
- `value: null` یعنی حذف مقدار و بازگشت به لایهٔ پایین.
- `documentRevision` عدد صحیح یکنواست.
- پاسخ هرگز کل سند را برنمی‌گرداند.

### 11.3. کدهای خطا

| کد | معنا | HTTP-like |
| --- | --- | --- |
| `DESIGN_INVALID_PAYLOAD` | schema نامعتبر | 400 |
| `DESIGN_PROPERTY_NOT_APPLICABLE` | property برای این جزء مجاز نیست | 400 |
| `DESIGN_UNKNOWN_COMPONENT` | `kind` ثبت نشده | 400 |
| `DESIGN_UNKNOWN_VARIANT` | variant ثبت نشده | 400 |
| `DESIGN_VALUE_OUT_OF_RANGE` | مقدار خارج از بازه | 400 |
| `DESIGN_INVALID_COLOR` | رنگ غیر hex | 400 |
| `DESIGN_INVALID_FONT` | فونت غیرمجاز | 400 |
| `DESIGN_CONSTRAINT_PROTECTED` | تلاش Luna برای تغییر constraint | 403 |
| `DESIGN_UNAUTHORIZED_CHANGE` | تغییر روی مقدار دستی بدون مجوز | 403 |
| `DESIGN_SCOPE_VIOLATION` | تغییر بیرون محدوده | 403 |
| `DESIGN_REVISION_CONFLICT` | `documentRevision` قدیمی | 409 |
| `DESIGN_IDEMPOTENCY_CONFLICT` | همان `operationId` با payload متفاوت | 409 |
| `DESIGN_CONSTRAINT_CONFLICT` | تعارض قفل‌ها | 409 |
| `DESIGN_UNSUPPORTED_SCOPE` | دامنه در این فاز پشتیبانی نمی‌شود | 422 |
| `DESIGN_UNSUPPORTED_OPERATION` | عملیات مجاز نیست | 422 |
| `DESIGN_LIMIT_EXCEEDED` | سقف override یا history | 422 |
| `DESIGN_EXECUTION_FAILED` | خطای اجرا و rollback موفق | 500 |
| `DESIGN_ROLLBACK_FAILED` | rollback ناموفق؛ نیازمند بررسی | 500 |

### 11.4. `design.get`

**کار:** خواندن طراحی فعلی و استایل‌های حل‌شدهٔ مرتبط. فقط خواندن.

| ورودی | نوع | لازم | توضیح |
| --- | --- | --- | --- |
| `documentId` | string | بله | شناسهٔ سند |
| `scopes` | Scope[] | خیر | به‌طور پیش‌فرض سند |
| `properties` | string[] | خیر | فیلتر property |
| `includeResolved` | boolean | خیر | پیش‌فرض `true` |
| `includeConstraints` | boolean | خیر | پیش‌فرض `true` |

خروجی `data`:

```
data: {
  design: NoteDesign              // بدون designMeta.history
  resolved?: ResolvedStyleMap     // فقط scopeهای درخواستی
  constraints: DesignConstraints
  componentCatalog: string[]      // فقط kindهای ثبت‌شده
  capabilities: { phases: number[], stableElementIds: boolean }
}
```

اعتبارسنجی: `scopes` باید معتبر باشد؛ `includeResolved` حجم پاسخ را کران‌دار می‌کند.

مجوز: ندارد. قفل‌ها هم خواندنی‌اند.

خطاها: `DESIGN_INVALID_PAYLOAD`, `DESIGN_UNKNOWN_COMPONENT`, `DESIGN_UNSUPPORTED_SCOPE`.

### 11.5. `design.validate`

**کار:** اعتبارسنجی دادهٔ طراحی پیشنهادی بدون نوشتن. فقط خواندن.

| ورودی | نوع | لازم | توضیح |
| --- | --- | --- | --- |
| `documentId` | string | بله | سند مبنا |
| `proposed` | Partial<NoteDesign> یا `DesignChange[]` | بله | پیشنهاد |
| `checkContrast` | boolean | خیر | پیش‌فرض `true` |
| `checkScope` | boolean | خیر | بررسی محدوده |

خروجی `data`:

```
data: {
  valid: boolean
  errors: ToolError[]
  warnings: Warning[]          // کنتراست پایین، مقدار نزدیک سقف
  wouldBlock: BlockedChange[]  // propertyهای قفل یا override دستی
  normalized?: Partial<NoteDesign>  // پس از sanitize
}
```

قواعد: هیچ نوشتنی انجام نمی‌شود. `valid: false` یعنی `ok: false` با `errors`. کنتراست ضعیف `warning` است، نه خطا.

خطاها: `DESIGN_INVALID_PAYLOAD`, `DESIGN_INVALID_COLOR`, `DESIGN_INVALID_FONT`, `DESIGN_VALUE_OUT_OF_RANGE`.

### 11.6. `design.applyTokens`

**کار:** نوشتن توکن‌های رنگ و تایپوگرافی در سطح سند. merge، نه جایگزینی.

| ورودی | نوع | لازم | توضیح |
| --- | --- | --- | --- |
| `documentId` | string | بله | سند |
| `context` | OperationContext | بله | `operationId`, `documentRevision` |
| `colors` | Partial<ColorTokens> | خیر | توکن رنگ |
| `typography` | Partial<TypographyExtra> | خیر | توکن تایپوگرافی |
| `scales` | object | خیر | طیف‌ها |
| `dryRun` | boolean | خیر | پیش‌فرض `false` |

قواعد:

1. حداقل یکی از `colors`, `typography`, `scales` لازم است.
2. هر توکن قفل‌شده رد می‌شود و در `blockedChanges` می‌آید. کل عملیات به دلیل قفل شکست نمی‌خورد، چون قفل در سطح property اعمال می‌شود و این ابزار چند property را می‌نویسد.
3. `dryRun: true` فقط `wouldBlock` و `normalized` را برمی‌گرداند.
4. تغییر توکن سند روی همهٔ کامپوننت‌هایی که مقدار صریح ندارند اثر دارد. این اثر در `warnings` گزارش می‌شود.

مجوز: برای توکن بدون override دستی لازم نیست. برای توکنی که مقدار دستی دارد، `authorization.targets` باید شامل `document:colors.<token>` باشد.

خطاها: `DESIGN_CONSTRAINT_PROTECTED`, `DESIGN_UNAUTHORIZED_CHANGE`, `DESIGN_REVISION_CONFLICT`, `DESIGN_INVALID_COLOR`, `DESIGN_INVALID_FONT`.

### 11.7. `design.patch`

**کار:** اعمال patch هدف‌دار روی طراحی. ابزار عمومی و کنترل‌شده.

| ورودی | نوع | لازم | توضیح |
| --- | --- | --- | --- |
| `documentId` | string | بله | سند |
| `context` | OperationContext | بله | — |
| `changes` | DesignChange[] | بله | حداکثر ۱۰۰ تغییر |
| `atomic` | boolean | خیر | پیش‌فرض `true` |
| `allowConstraintEdit` | boolean | بله باید `false` باشد | اگر `true` → رد |

قواعد:

1. `changes` خالی مجاز نیست.
2. هر تغییر باید در محدودهٔ `context.authorization` باشد اگر مقدار دستی هدف است.
3. تغییر `constraints` ممنوع است: `DESIGN_CONSTRAINT_PROTECTED`.
4. `property` باید برای `target.component` مجاز باشد.
5. `value: null` مقدار را حذف می‌کند و به لایهٔ پایین برمی‌گردد.
6. `atomic: true` (پیش‌فرض): اگر یک تغییر نامعتبر باشد، هیچ تغییری نوشته نمی‌شود.
7. `atomic: false` فقط برای ابزارهای داخلی مجاز است، نه برای Luna.

خطاها: همهٔ کدهای 11.3 به‌جز `DESIGN_UNSUPPORTED_OPERATION`.

### 11.8. `design.styleComponent`

**کار:** استایل یک نوع کامپوننت برای کل سند.

| ورودی | نوع | لازم | توضیح |
| --- | --- | --- | --- |
| `documentId` | string | بله | سند |
| `context` | OperationContext | بله | — |
| `component` | string | بله | `kind` ثبت‌شده |
| `styles` | Partial<ComponentStyle> | بله | حداکثر ۱۲ property |
| `variant` | string | خیر | از فهرست کاتالوگ |
| `dryRun` | boolean | خیر | — |

قواعد:

1. `component` باید در کاتالوگ باشد و `minPhase` آن فعال باشد.
2. `styles` فقط propertyهای مجاز همان جزء را می‌پذیرد.
3. property قفل‌شده رد می‌شود (`blockedChanges`).
4. override دستی کامپوننت فقط با مجوز بازنویسی می‌شود.
5. override دستی عنصر در سطح پایین‌تر حفظ می‌شود؛ این ابزار آن را عوض نمی‌کند.

خطاها: `DESIGN_UNKNOWN_COMPONENT`, `DESIGN_PROPERTY_NOT_APPLICABLE`, `DESIGN_UNKNOWN_VARIANT`, `DESIGN_CONSTRAINT_PROTECTED` (اگر variant قفل را نقض کند).

### 11.9. `design.styleElement`

**کار:** استایل یک عنصر مشخص. **فقط از فاز ۳ و با `elementId` پایدار.**

| ورودی | نوع | لازم | توضیح |
| --- | --- | --- | --- |
| `documentId` | string | بله | سند |
| `context` | OperationContext | بله | — |
| `elementId` | string | بله | شناسهٔ پایدار |
| `component` | string | بله | نوع عنصر |
| `styles` | Partial<ComponentStyle> | بله | حداکثر ۱۲ property |
| `clear` | string[] | خیر | propertyهای حذف‌شدنی |
| `dryRun` | boolean | خیر | — |

قواعد:

1. اگر `stableElementIds: false` باشد، ابزار ساخته نمی‌شود. صدا زدنش `DESIGN_UNSUPPORTED_OPERATION` است.
2. `elementId` باید در سند وجود داشته باشد.
3. `component` باید با نوع واقعی عنصر بخواند.
4. قفل و override دستی همان قواعد بخش 7.4 را دارند.
5. این ابزار ساختار سند، ترتیب، تصویر و فرمول را تغییر نمی‌دهد.

خطاها: `DESIGN_UNSUPPORTED_OPERATION`, `DESIGN_INVALID_PAYLOAD`, `DESIGN_CONSTRAINT_PROTECTED`, `DESIGN_UNAUTHORIZED_CHANGE`, `DESIGN_LIMIT_EXCEEDED`.

### 11.10. `design.audit`

**کار:** بررسی یکپارچگی طراحی، بدون تغییر.

| ورودی | نوع | لازم | توضیح |
| --- | --- | --- | --- |
| `documentId` | string | بله | سند |
| `checks` | enum[] | خیر | `contrast`, `consistency`, `orphanOverride`, `constraintShadow`, `variantDrift` |
| `scope` | Scope | خیر | پیش‌فرض سند |

خروجی `data`:

```
data: {
  findings: Finding[]        // severity: info | warning | error
  summary: { errors: number, warnings: number, infos: number }
}
Finding { code: string, message: string, target: Scope, property?: string, severity: string }
```

قواعد: هیچ نوشتنی ندارد؛ `changedProperties` خالی است. `changedProperties` خالی بودن یعنی «تغییر نکرد»، نه «انجام نشد».

خطاها: `DESIGN_INVALID_PAYLOAD`, `DESIGN_UNSUPPORTED_SCOPE`.

### 11.11. `design.applyPreset`

**کار:** اعمال preset با merge ایمن.

| ورودی | نوع | لازم | توضیح |
| --- | --- | --- | --- |
| `documentId` | string | بله | سند |
| `context` | OperationContext | بله | — |
| `preset` | string | بله | از فهرست شش preset موجود |
| `dryRun` | boolean | خیر | — |

قواعد:

1. `preset` ناشناخته → `DESIGN_INVALID_PAYLOAD`.
2. merge طبق بخش 10.2.
3. override دستی و قفل حفظ می‌شود و در `warnings` گزارش می‌شود.
4. `preset` نام جدید را نگه می‌دارد.
5. حذف property موجود ممنوع است.

خطاها: `DESIGN_INVALID_PAYLOAD`, `DESIGN_CONSTRAINT_PROTECTED`, `DESIGN_REVISION_CONFLICT`.

### 11.12. جدول خلاصهٔ ابزارها

| ابزار | نوشتن | Scope | مجوز | فاز اجرا |
| --- | --- | --- | --- | --- |
| `design.get` | خیر | document/component/element | — | 1 |
| `design.validate` | خیر | هر سه | — | 1 |
| `design.applyTokens` | بله | document | برای مقدار دستی | 2 |
| `design.patch` | بله | هر سه | برای مقدار دستی | 2 |
| `design.styleComponent` | بله | component | برای override دستی | 2 |
| `design.styleElement` | بله | element | برای override دستی | 3 |
| `design.audit` | خیر | هر سه | — | 2 |
| `design.applyPreset` | بله | document | برای قفل/دستی | 2 |

ابزار جدید فقط وقتی اضافه می‌شود که قابلیت تازه و مستقلی بدهد. ابزار تکراری مجاز نیست.

### 11.13. اتمی بودن و شکست جزئی

| عملیات | اتمی | شکست جزئی |
| --- | --- | --- |
| `design.applyTokens` | بله | مجاز نیست؛ property قفل‌شده در `blockedChanges` می‌آید و بقیه نوشته می‌شود |
| `design.patch` | بله (پیش‌فرض) | مجاز نیست؛ یک تغییر نامعتبر = رد کل |
| `design.styleComponent` | بله | یک property نامعتبر = رد کل |
| `design.styleElement` | بله | یک property نامعتبر = رد کل |
| `design.applyPreset` | بله | قفل/دستی نادیده گرفته می‌شود، بقیه merge می‌شود |
| `design.get`, `design.validate`, `design.audit` | بی‌اثر | — |

قاعدهٔ مهم: قفل و override دستی «خطای اعتبارسنجی» نیستند. آن‌ها محدودیت‌اند و در `blockedChanges` گزارش می‌شوند. خطای واقعی (schema، بازه، مجوز، revision) کل عملیات را رد می‌کند.

روش اجرا:

1. خواندن سند و `documentRevision`.
2. اعتبارسنجی کامل همهٔ تغییرها.
3. بررسی قفل، مجوز و محدوده.
4. ساخت طرح جدید در حافظه.
5. بررسی خروجی خارج از محدوده با snapshot.
6. نوشتن یک‌بارهٔ `noteDesign` و `designMeta`.
7. اگر نوشتن یا بررسی شکست خورد، طرح قبلی برمی‌گردد.
8. اگر rollback شکست خورد، `DESIGN_ROLLBACK_FAILED` و سند قفل بررسی می‌شود.

### 11.14. Idempotency، retry و revision

- `operationId` از executor ساخته می‌شود و در `designMeta.appliedOperations` ذخیره می‌شود.
- درخواست تکراری با همان `operationId` و همان هش payload → همان نتیجهٔ قبلی، بدون نوشتن دوباره.
- همان `operationId` با payload متفاوت → `DESIGN_IDEMPOTENCY_CONFLICT`.
- retry فقط برای خطاهای گذرا (شبکه، قفل موقت) مجاز است. خطای اعتبارسنجی و مجوز retry نمی‌شود.
- `documentRevision` نادرست → `DESIGN_REVISION_CONFLICT` همراه با revision فعلی.
- دو نوشتن هم‌زمان: یکی برنده، دیگری `DESIGN_REVISION_CONFLICT`.
- `appliedOperations` کران‌دار است (پیشنهاد: ۵۰). رکورد قدیمی‌تر از کران دیگر برای idempotency معتبر نیست؛ executor در این حالت به revision تکیه می‌کند.

### 11.15. Undo و audit

هر عملیات موفق یک رکورد در `designMeta.history` می‌سازد:

| فیلد | کاربرد |
| --- | --- |
| `operationId` | کلید undo گروهی |
| `source` | manual / ai / theme |
| `authorId` | مسئول تغییر |
| `timestamp` | ترتیب و audit |
| `changedProperties` | گزارش تغییر |
| `before` / `after` | دادهٔ undo |
| `documentRevision` | تطبیق با نسخهٔ سند |
| `undone` | جلوگیری از undo دوباره |

قواعد:

1. undo یک `operationId` کامل را برمی‌گرداند.
2. undo با `documentRevision` ناسازگار رد می‌شود؛ اول باید به نسخهٔ درست برگشت.
3. undo خودش یک عملیات با `operationId` جدید است و در تاریخچه ثبت می‌شود.
4. عملیات ردشده هم در audit ثبت می‌شود، با `ok: false` و کد خطا، اما در `history` (قابل undo) نیست.
5. audit log فقط خواندنی است.

### 11.16. Discovery و expose دینامیک

Luna همهٔ ابزارها را برای هر درخواست نمی‌بیند.

| نوع درخواست | ابزارهای expose |
| --- | --- |
| تغییر رنگ/فونت | `design.get`, `design.validate`, `design.applyTokens` |
| استایل یک نوع کامپوننت | `design.get`, `design.validate`, `design.styleComponent` |
| استایل یک عنصر | `design.get`, `design.validate`, `design.styleElement` (فقط اگر `stableElementIds`) |
| بررسی یکپارچگی | `design.get`, `design.audit` |
| اعمال preset | `design.get`, `design.validate`, `design.applyPreset` |
| پرسش دربارهٔ طراحی | `design.get` |
| ویرایش محتوا | ابزارهای محتوا؛ ابزارهای طراحی فقط اگر درخواست طراحی هم باشد |

قواعد:

1. ابزار ناشناخته یا فاز غیرفعال expose نمی‌شود.
2. `design.styleElement` در فازهای ۱ و ۲ expose نمی‌شود.
3. ابزار نوشتن بدون `design.validate` در همان درخواست expose نمی‌شود، مگر عملیات ساده و قطعی.
4. ابزار خواندن در همهٔ درخواست‌های طراحی expose می‌شود.
5. اگر درخواست مبهم باشد، فقط ابزار خواندن و `design.validate` expose می‌شود.
6. فهرست ابزار به مدل «همه‌چیز» داده نمی‌شود تا انتخاب اشتباه کم شود.

---

## 12. Manual Editor and Image Continuity

ویرایشگر سنتی یک محیط کامل و مستقل است. کاربر باید بتواند بدون Luna تمام سند را بسازد.

### 12.1. قابلیت‌های دستی

| قابلیت | وضعیت | وابستگی به AI |
| --- | --- | --- |
| ویرایش متن | Existing | ندارد |
| جدول | Existing | ندارد |
| کادر آموزشی | Existing | ندارد |
| صفحه و نوع صفحه | Existing | ندارد |
| اشیای شناور | Existing | ندارد |
| ورود تصویر از دستگاه | Existing | ندارد |
| پنل طراحی و قفل | Partial (فقط طراحی فعلی) | ندارد |
| override عنصر | Missing (فاز ۳) | ندارد |

قواعد:

1. هیچ قابلیت ویرایشگر به AI وابسته نمی‌شود.
2. تغییر طراحی دستی همان `noteDesign` را می‌نویسد که AI استفاده می‌کند.
3. پنل طراحی property قفل‌شده را غیرفعال نشان می‌دهد.
4. برداشتن قفل فقط از پنل دستی و با ثبت در `designMeta` است.
5. تغییر طراحی دستی هم در `designMeta.history` ثبت می‌شود.

### 12.2. تصاویر — وضعیت موجود (شاهد audit)

- ورود از دستگاه با `client/src/utils/imageFile.ts`.
- تبدیل به data URL.
- کوچک‌سازی ضلع بلند به ۱۶۰۰ پیکسل.
- ذخیرهٔ data URL داخل سند.
- ذخیره‌سازی دارایی جداگانه وجود ندارد.

### 12.3. قواعد حفاظت از تصویر

1. عملیات AI هرگز data URL را بازنویسی نمی‌کند.
2. حذف، جابه‌جایی یا تغییر ترتیب تصویر بیرون محدودهٔ مجاز ممنوع است.
3. استایل تصویر فقط از `components.image` یا override می‌آید؛ بایت‌ها دست نمی‌خورند.
4. اگر بازتولید نیاز به ساخت سند جدید دارد، هر تصویر با همان node و همان data URL منتقل می‌شود.
5. هر اختلاف در data URL پس از عملیات → rollback و `DESIGN_SCOPE_VIOLATION`.
6. تصویر بزرگ‌تر از سقف موجود همان رفتار فعلی کوچک‌سازی را دارد؛ عملیات AI این رفتار را عوض نمی‌کند.

### 12.4. محدودیت Luna

- ورودی Luna فقط متن است.
- ساختار تصویر دیده می‌شود، محتوای آن نه.
- هیچ بخش این سند به درک تصویر وابسته نیست.
- درک تصویر افزونهٔ اختیاری آینده است (بخش 19.2).

---

## 13. Rendering, Printing, and Export

### 13.1. مسیر واحد

```
NoteDesign ──► resolveStyle() ──► noteDesignCss() ──┬─► editor
                                                     ├─► print preview
                                                     └─► PDF (browser print)
```

قواعد:

1. `noteDesignCss()` نقطهٔ واحد تولید CSS است و گسترش می‌یابد، نه تکرار.
2. CSS جدید scoped و با پیشوند اضافه می‌شود؛ قاعدهٔ موجود عوض نمی‌شود.
3. ویرایشگر و چاپ از یک مقدار resolved استفاده می‌کنند.
4. dark mode از همان توکن‌ها مشتق می‌شود.
5. استایل resolved هرگز در سند نوشته نمی‌شود.

### 13.2. PDF

- خروجی از چاپ مرورگر است.
- تطابق ظاهر با ویرایشگر تعهد می‌شود.
- فونت‌های بستهٔ فعلی حفظ می‌شوند.
- RTL و فونت فارسی باید در PDF بررسی شود.
- صفحه‌بندی با `layout` (فاز ۴) باید دوباره تست شود.

### 13.3. Word

تعهد محدود (تصمیم 18.6):

| حفظ می‌شود | تضمین نمی‌شود |
| --- | --- |
| متن و ساختار (تیتر، لیست، جدول) | قاب تزئینی صفحه |
| رنگ، اندازهٔ فونت، وزن | اشیای شناور |
| جهت RTL | صفحه‌بندی دقیق |
| فونت‌های اصلی | تطابق پیکسلی |

دلیل: خروجی Word از HTML ساخته می‌شود و صفحه‌بندی را خودش تعیین می‌کند.

### 13.4. Dark mode

- مقدار روشن/تیره از توکن مشتق می‌شود، نه hard-code.
- کنتراست در هر دو حالت بررسی می‌شود.
- اگر توکنی برای حالت تیره نباشد، قاعدهٔ فعلی حفظ می‌شود.

---

## 14. Luna Integration and AI Editing Safety

### 14.1. اصل (A4)

> یک عملیات AI فقط ناحیه‌ها و propertyهای صریحاً مجاز را تغییر می‌دهد. بقیه بدون تغییر می‌ماند. اگر حفظ ممکن نباشد، عملیات با شکست امن متوقف می‌شود.

### 14.2. کلاس‌های عملیات

| کلاس | ابزار | چه چیزی را عوض می‌کند | چه چیزی را هرگز عوض نمی‌کند |
| --- | --- | --- | --- |
| `design` | ابزارهای بخش 11 | `noteDesign` و overrideهای طراحی | محتوای TipTap، ترتیب، تصویر، فرمول |
| `content` | مسیر تولید محتوا | متن، بلوک، جدول، فرمول در محدوده | `noteDesign`، override، layout |

### 14.3. قواعد عملیات طراحی

1. محدودهٔ صریح (`DesignOperationScope`) اجباری است.
2. پیش‌بررسی با `design.validate` اجباری است.
3. قفل با `DESIGN_CONSTRAINT_PROTECTED` شکست می‌خورد؛ Luna دسترسی نوشتن ندارد.
4. override دستی بدون مجوز بازنویسی نمی‌شود.
5. هر تغییر با `operationId` قابل undo است.
6. payload پیش از ذخیره sanitize می‌شود.

### 14.4. قواعد عملیات محتوا

1. ناحیهٔ مجاز صریح است (بلوک یا بازه).
2. `elementId` موجود در محدوده حفظ می‌شود.
3. بلوک بیرون محدوده از نظر هش محتوا و ترتیب ثابت می‌ماند.
4. دادهٔ تصویر در محدوده و بیرون محدوده ثابت می‌ماند.
5. جدول و فرمول بیرون محدوده ساختارشان عوض نمی‌شود.
6. بازتولید کامل سند باید محدودهٔ صریح داشته باشد و خروجی خارج از محدوده را نگه دارد.
7. اگر نگه‌داشتن ممکن نباشد، عملیات رد می‌شود و سند قبلی می‌ماند.

### 14.5. بازتولید کامل

بازتولید کامل مجاز است، اما:

- طراحی موجود (`noteDesign`) بدون مجوز حفظ می‌شود.
- override دستی حفظ می‌شود.
- تصاویر حفظ می‌شوند.
- اشیای شناور حفظ می‌شوند.
- اگر هر کدام قابل حفظ نباشد، نتیجه به کاربر نشان داده می‌شود و اعمال نمی‌شود. جایگزینی خاموش ممنوع است.

### 14.6. وضعیت فعلی Luna

| مورد | وضعیت |
| --- | --- |
| استفاده از `defaultNoteDesign` در تولید سند | Existing |
| sanitize طراحی در سرور | Existing |
| ابزار طراحی برای Luna | Missing (`Adapter Required`) |
| درک تصویر | Missing (`Proposed`) |

---

## 15. Implementation Status Matrix

| # | قابلیت | Status | شاهد | فاز | پیش‌نیاز | معیار پذیرش |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | دادهٔ طراحی داخل سند | Existing | `content.noteDesign` | — | — | بدون تغییر می‌ماند |
| 2 | `border`, `eduBlocks`, `typography`, `preset` | Existing | audit §3.1 | — | — | سند قدیمی بی‌تغییر |
| 3 | preset داخلی (شش مورد) | Existing | `notePresets.ts` | — | — | ظاهر فعلی حفظ |
| 4 | sanitize طراحی | Existing | `sanitizeNoteDesign()` | — | — | فیلد جدید هم پوشش |
| 5 | CSS مشترک ویرایشگر/چاپ | Existing | `noteDesignCss()` | — | — | یک projection |
| 6 | قاب و سرصفحه/پاصفحه | Existing | `PageBorder.tsx`, `BorderSettings` | — | — | حفظ |
| 7 | ورود تصویر با data URL | Existing | `imageFile.ts` | — | — | حفظ در عملیات AI |
| 8 | dark mode از توکن | Partial | CSS مشتق‌شده | 2 | 1 | کنتراست حفظ |
| 9 | نسخهٔ طراحی | Missing | فقط `schemaVersion` سند | 1 | — | سند بی‌نسخه = ۱ |
| 10 | توکن رنگ معنایی | Partial | رنگ در `typography`/`eduBlocks` | 1 | ف1 | توکن غایب = مقدار فعلی |
| 11 | تایپوگرافی کامل | Partial | فقط h1–h3 | 1 | ف1 | ظاهر فعلی حفظ |
| 12 | مقیاس Display/Caption/Label | Missing | وجود ندارد | 1 | ف1 | fallback قطعی |
| 13 | استایل کامپوننت | Partial | فقط eduBlocks و border | 1 | ف1 | یک جزء بقیه را عوض نکند |
| 14 | کاتالوگ کامپوننت قابل گسترش | Proposed | تدوین در بخش 8 | 1 | ف1 | `kind` از کاتالوگ |
| 15 | variant کامپوننت | Proposed | معادل eduBlocks جزئی | 1 | ف14 | variant ناشناخته رد |
| 16 | موتور حل استایل | Missing | فقط precedence در CSS | 2 | ف1 | خروجی قطعی |
| 17 | constraint سه‌دامنه | Missing | وجود ندارد | 2 | ف1 | قفل سند بر کامپوننت |
| 18 | قاعدهٔ منع استایل با scope | Missing | وجود ندارد | 2 | ف17 | منع منطبق اعمال |
| 19 | merge-based preset | Missing | جایگزینی فعلی | 2 | ف16 | override دستی حفظ |
| 20 | بررسی کنتراست | Missing | وجود ندارد | 2 | ف10 | هشدار، نه خطا |
| 21 | شناسهٔ پایدار بلوک | Missing | فقط floating | 3 | — | پایدار پس از reload |
| 22 | override عنصر | Missing | وجود ندارد | 3 | ف21 | فقط همان عنصر |
| 23 | provenance و مجوز | Missing | وجود ندارد | 3 | ف22 | تغییر بی‌مجوز رد |
| 24 | undo گروهی | Missing | grouping نیست | 3 | ف23 | یک undo = یک عملیات |
| 25 | اندازه/حاشیه/ستون صفحه | Missing | A4 ثابت | 4 | ف1 | سند بدون layout = A4 |
| 26 | کتابخانهٔ تم | Missing | فقط preset | 5 | ف1،ف2 | اعمال روی چند سند |
| 27 | نسخه‌بندی تم | Missing | وجود ندارد | 5 | ف26 | نسخهٔ جدید سند را نشکند |
| 28 | اجراکنندهٔ ابزار طراحی | Missing | وجود ندارد | 2 (داخلی) | ف16 | همهٔ کدهای خطا |
| 29 | ابزارهای Luna | Missing (`Adapter Required`) | فقط `defaultNoteDesign` | 6 | ف1–3 | patch بی‌مجوز رد |
| 30 | expose دینامیک ابزار | Missing | وجود ندارد | 6 | ف29 | ابزار غیرفعال expose نشود |
| 31 | حفاظت تصویر در AI | Missing | فقط ذخیرهٔ فعلی | 6 | ف29 | data URL ثابت |
| 32 | ویرایش غیرمخرب AI | Missing | وجود ندارد | 6 | ف29 | نقض محدوده = rollback |
| 33 | درک تصویر Luna | Proposed (آینده) | Luna فقط متن | آینده | اختیاری | بدون وابستگی |

---

## 16. Implementation Roadmap

### 16.1. قاعدهٔ فازها (اصلاح A1)

- هر فاز یک واحد مستقل و قابل تحویل است.
- هر فاز به‌تنهایی ارزش دارد: مثلاً فاز ۱ بدون فاز ۲ طراحی غنی‌تر می‌دهد.
- وابستگی فنی اعلام‌شده اجباری است و هیچ فاز نمی‌تواند آن را دور بزند.
- فاز می‌تواند در چند انتشار تحویل شود؛ اما فاز با نبودن پیش‌نیاز خود تحویل نمی‌شود.
- اگر فازی وابسته است و پیش‌نیاز آماده نیست، فاز متوقف می‌ماند. تحویل نیمه‌کاره با ادعای تکمیل ممنوع است.

### 16.2. Phase 1 — Extend `NoteDesign`

| مورد | مقدار |
| --- | --- |
| Objective | طراحی نسخه‌دار، توکن رنگ، تایپوگرافی گسترده، استایل کامپوننت، سازگاری کامل |
| Status | Partial (پایه) + Proposed (فیلدهای جدید) |
| Dependencies | هیچ فاز دیگری |
| Subsystems (شاهد) | `client/src/types/index.ts`, `server/src/services/ai/notes/design.ts` (`sanitizeNoteDesign`), `client/src/utils/noteDesignCss.ts`, `client/src/theme/notePresets.ts` |
| Backend | گسترش sanitize برای فیلدهای جدید؛ حفظ رفتار موجود؛ محدودسازی اندازه |
| Frontend | نوع‌های جدید؛ گسترش projection؛ استفادهٔ `typographyExtra` با تقدم بخش 6.3 |
| Migration | فقط افزودنی: تنظیم `designVersion: 2` عند الحفظ؛ خواندن سند قدیمی بدون تغییر |
| Testing | snapshot رندر سند قدیمی؛ تست sanitize؛ تست fallback تایپوگرافی |
| Risks | تغییر ظاهر سند قدیمی؛ بزرگ شدن payload |
| Rollback | حذف فیلدهای جدید از نوشتن؛ سند قدیمی بدون دادهٔ جدید سالم است |
| DoD | سند قدیمی بی‌تغییر؛ فیلد جدید sanitize می‌شود؛ هیچ خطای نوع |

| ID | تسک | پیش‌نیاز | خروجی | تأیید |
| --- | --- | --- | --- | --- |
| P1-01 | افزودن `designVersion`, `colors`, `typographyExtra`, `components` به تایپ | — | تایپ‌های جدید | typecheck |
| P1-02 | گسترش `sanitizeNoteDesign` (رنگ/عدد/enum/کاتالوگ) | P1-01 | sanitizer | تست واحد sanitize |
| P1-03 | نگاشت `typographyExtra` → `typography` و اجرای تقدم | P1-01 | تابع نگاشت | تست حل property |
| P1-04 | ثبتی کاتالوگ `kind` و `minPhase` | P1-01 | فهرست ثبت | تست kind ناشناخته |
| P1-05 | projection توکن/کامپوننت در `noteDesignCss` | P1-02 | CSS جدید | snapshot CSS |
| P1-06 | بررسی عدم‌تغییر CSS قدیمی | P1-05 | گزارش snapshot | تست رگرسیون |

### 16.3. Phase 2 — Style Resolution and Constraints

| مورد | مقدار |
| --- | --- |
| Objective | حل قطعی، constraint سه‌دامنه، merge ایمن preset، اجراکنندهٔ داخلی ابزار |
| Status | Missing |
| Dependencies | Phase 1 |
| Subsystems | `noteDesignCss.ts` (resolved projection), `notePresets.ts` (merge), لایهٔ طراحی API |
| Backend | اعتبارسنجی constraint؛ اجراکنندهٔ تراکنشی؛ idempotency؛ revision |
| Frontend | پنل قفل؛ نمایش property غیرفعال؛ استفادهٔ resolved |
| Migration | افزودن `constraints` اختیاری؛ بدون نیاز به پر کردن |
| Testing | حل قطعی؛ تعارض قفل؛ merge preset؛ کنتراست |
| Risks | ناسازگاری CSS فعلی؛ پیچیدگی حل |
| Rollback | خاموش کردن constraint با `allowOverrides`؛ حل قبلی حفظ می‌شود |
| DoD | حل دو بار متوالی یکسان؛ قفل برنده؛ preset مقدار دستی را نگه می‌دارد |

| ID | تسک | پیش‌نیاز | خروجی | تأیید |
| --- | --- | --- | --- | --- |
| P2-01 | پیاده‌سازی `resolveStyle()` خالص | P1-03 | ماژول حل | تست واحد جدول L0–L7 |
| P2-02 | مدل `constraints` سه‌دامنه + sanitize | P1-02 | نوع + sanitizer | تست constraint |
| P2-03 | حل تعارض قفل (سند بر کامپوننت) + هشدار | P2-02 | قاعدهٔ قطعی | تست تعارض |
| P2-04 | تبدیل اعمال preset به merge | P2-01 | تابع merge | تست حفظ override |
| P2-05 | اجراکنندهٔ ابزار (validate/حدود/اتمی) | P2-01 | executor | تست خطاها |
| P2-06 | idempotency و revision | P2-05 | رکورد `appliedOperations` | تست تکرار/تعارض |
| P2-07 | بررسی کنتراست به‌عنوان هشدار | P2-01 | بررسی | تست کنتراست |
| P2-08 | پنل قفل دستی | P2-02 | UI | بررسی دستی |
| P2-09 | هم‌ترازی ویرایشگر/چاپ | P2-01 | projection واحد | تست تطابق |

> در بخش 11.12، «فاز» یعنی اولین فازی که ابزار در آن قابل اجراست. اجراکنندهٔ داخلی در فاز ۲ ساخته می‌شود؛ **expose به Luna** فقط در فاز ۶ است.

### 16.4. Phase 3 — Element-Level Customization

| مورد | مقدار |
| --- | --- |
| Objective | شناسهٔ پایدار، override عنصر، provenance، undo گروهی |
| Status | Missing |
| Dependencies | Phase 2 (برای حل و مجوز)؛ تغییر schema تیپ‌تپ |
| Subsystems | schema بلوک‌ها در ادیتور، مسیر ذخیرهٔ سند، projection CSS |
| Backend | اعتبارسنجی `overrides`؛ سقف ۱۰۰۰/۱۲؛ پاک‌سازی کلید یتیم |
| Frontend | تخصیص `elementId`؛ پنل عنصر؛ undo grouping |
| Migration | افزودن `elementId` به بلوک‌های موجود؛ حفظ محتوا |
| Testing | پایداری شناسه؛ override ایزوله؛ undo کامل |
| Risks | عوض شدن شناسه در ویرایش؛ حجم سند |
| Rollback | overrideها دادهٔ مستقل‌اند؛ حذف آن‌ها ظاهر را به لایهٔ پایین برمی‌گرداند |
| DoD | شناسه پس از reload ثابت؛ override دستی پس از theme و AI می‌ماند |

| ID | تسک | پیش‌نیاز | خروجی | تأیید |
| --- | --- | --- | --- | --- |
| P3-01 | افزودن `elementId` به همهٔ بلوک‌ها | — | schema جدید | تست پایداری |
| P3-02 | migration سندهای موجود | P3-01 | اسکریپت migration | تست سند قدیمی |
| P3-03 | ذخیرهٔ `overrides` + سقف | P3-02 | نوع + sanitize | تست سقف |
| P3-04 | رندر override در ویرایشگر/چاپ | P3-03 | projection | تست بصری محدود |
| P3-05 | ثبت provenance و history | P3-03 | `designMeta` | تست ثبت |
| P3-06 | undo گروهی | P3-05 | undo | تست undo کامل |
| P3-07 | ابزار `design.styleElement` | P3-04 | ابزار | تست رد بدون شناسه |

### 16.5. Phase 4 — Advanced Page Layout

| مورد | مقدار |
| --- | --- |
| Objective | اندازه/جهت/حاشیه/ستون/فاصله؛ سازگاری صفحه‌بندی |
| Status | Missing |
| Dependencies | Phase 1 (`layout`), رندر صفحه و اندازه‌گیری |
| Subsystems | رندر صفحه، `BorderSettings`, مسیر چاپ/PDF |
| Backend | اعتبارسنجی `layout`؛ کران اندازه |
| Frontend | رندر داینامیک؛ کنترل‌های UI پس از پشتیبانی |
| Migration | بدون `layout` = A4 فعلی |
| Testing | صفحه‌بندی؛ برش محتوا؛ PDF |
| Risks | شکستن صفحه‌بندی؛ کندی رندر |
| Rollback | حذف `layout` = بازگشت به A4 |
| DoD | هیچ محتوایی بریده نمی‌شود؛ سند بی‌layout همان A4 |

| ID | تسک | پیش‌نیاز | خروجی | تأیید |
| --- | --- | --- | --- | --- |
| P4-01 | مدل `layout` + sanitize | P1-02 | نوع + sanitizer | تست کران |
| P4-02 | رندر صفحه با اندازه/حاشیه | P4-01 | رندر | تست بصری |
| P4-03 | سازگاری صفحه‌بندی و چاپ | P4-02 | صفحه‌بندی | تست PDF |
| P4-04 | گسترش سرصفحه/پاصفحه | P4-02 | `BorderSettings` | تست چیدمان |
| P4-05 | کنترل‌های UI | P4-03 | پنل | بررسی دستی |

### 16.6. Phase 5 — Reusable Theme Library

| مورد | مقدار |
| --- | --- |
| Objective | تم کاربر؛ ذخیره، تغییر نام، duplicate، نسخه، استفادهٔ مجدد |
| Status | Missing |
| Dependencies | Phase 1 و Phase 2 |
| Subsystems | ذخیره‌سازی تم، API تم، پنل کتابخانه |
| Backend | CRUD تم؛ مالکیت؛ نسخه‌بندی؛ migration تم |
| Frontend | کتابخانه؛ اعمال copy-on-apply؛ نمایش منبع |
| Migration | تم بدون نسخه = ۱ |
| Testing | اعمال چند سند؛ duplicate؛ نسخهٔ جدید |
| Risks | تکثیر تم؛ دادهٔ بی‌صاحب |
| Rollback | غیرفعال کردن `themeRef`؛ سندها مستقل‌اند |
| DoD | تم روی دو سند اعمال؛ سند سوم دست‌نخورده |

| ID | تسک | پیش‌نیاز | خروجی | تأیید |
| --- | --- | --- | --- | --- |
| P5-01 | مدل و ذخیرهٔ تم | P2-04 | ذخیره‌سازی | تست CRUD |
| P5-02 | API نسخه‌دار | P5-01 | endpoint | تست نسخه |
| P5-03 | اعمال copy-on-apply | P5-02 | عملیات | تست حفظ override |
| P5-04 | پنل کتابخانه | P5-01 | UI | بررسی دستی |
| P5-05 | نسخه‌بندی و migration تم | P5-02 | migration | تست نسخه |
| P5-06 | اعمال چندسندی | P5-03 | عملیات | تست دو سند |

### 16.7. Phase 6 — Luna Integration

| مورد | مقدار |
| --- | --- |
| Objective | اجرای ابزارهای طراحی از طرف Luna، با مجوز، اتمی و قابل audit |
| Status | Missing (`Adapter Required`) |
| Dependencies | Phase 1–3 (و 4/5 برای قابلیت مربوط) |
| Subsystems | اجراکننده، لایهٔ مجوز، ثبت audit، انتخاب ابزار |
| Backend | اتصال ابزارها؛ مجوز محدود؛ idempotency؛ audit |
| Frontend | نمایش `blockedChanges` و پیش‌نمایش پیش از اعمال |
| Migration | ندارد |
| Testing | مجوز؛ محدوده؛ تصویر؛ undo |
| Risks | اعمال ناخواسته؛ payload ساختگی |
| Rollback | غیرفعال کردن expose ابزار؛ مسیر دستی کار می‌کند |
| DoD | تغییر بی‌مجوز رد؛ تصویر ثابت؛ undo کامل؛ دادهٔ خارج از محدوده دست‌نخورده |

| ID | تسک | پیش‌نیاز | خروجی | تأیید |
| --- | --- | --- | --- | --- |
| P6-01 | schema ابزارها + اتصال executor | P2-05 | ابزارها | تست schema |
| P6-02 | لایهٔ مجوز محدود به property | P6-01 | مجوز | تست رد |
| P6-03 | expose دینامیک و gating فاز | P6-01 | فهرست ابزار | تست عدم‌expose |
| P6-04 | بررسی محدودهٔ غیرمخرب | P6-01 | pre/post check | تست تصویر/ترتیب |
| P6-05 | audit log قبول/رد | P6-02 | log | تست ثبت |
| P6-06 | undo از مسیر AI | P3-06 | undo | تست undo |
| P6-07 | حفظ تصویر در بازتولید محتوا | P6-04 | بررسی | تست data URL |
| P6-08 | آزمون محاوره‌ای محدود | P6-01…P6-06 | مجموعهٔ تست | اجرای تست |

### 16.8. Testing Strategy

| دسته | نمونه تست | نوع | فاز |
| --- | --- | --- | --- |
| Unit | `resolveStyle` برای هر سطح L0–L7 | خودکار | 2 |
| Sanitization | رنگ غیر hex، عدد خارج بازه، kind ناشناخته، override یتیم | خودکار | 1–3 |
| Migration | سند نسخهٔ ۱ → ۲ بدون تغییر محتوا | خودکار | 1، 3 |
| Resolution | قطعیت (دو بار حل)، تعارض قفل سند/کامپوننت | خودکار | 2 |
| Authorization | patch بدون مجوز، مجوز منقضی، `grantedBy` از payload | خودکار | 2، 6 |
| Non-destructive AI | صحت data URL، ترتیب بلوک، فرمول، اشیای شناور | خودکار | 6 |
| RTL/Persian | نیم‌فاصله، متن ترکیبی، فونت | خودکار + بررسی دستی | 1، 4 |
| Editor/print parity | یک عنصر، یک مقدار resolved | خودکار | 2 |
| Image preservation | ورود تصویر → عملیات AI → بازخوانی | خودکار | 3، 6 |
| Undo/redo | undo یک `operationId` کامل | خودکار | 3، 6 |
| Regression | باز شدن و رندر سندهای موجود | خودکار | همه |
| Contrast | متن روی پس‌زمینه، dark mode | خودکار (هشدار) | 2 |
| Idempotency | تکرار `operationId` با payload یکسان/متفاوت | خودکار | 2 |
| Concurrency | دو نوشتن هم‌زمان با یک revision | خودکار | 2 |

### 16.9. Sequencing

| نوع | موارد |
| --- | --- |
| مستقل و قابل تحویل فوری | فاز ۱ (به‌جز بخش کامپوننت که به کاتالوگ وابسته است)؛ افزودن `elementId` در فاز ۳ (تسک P3-01) |
| باید منتظر پیش‌نیاز بماند | فاز ۲ ← ف۱؛ فاز ۳ ← ف۲؛ فاز ۴ ← ف۱ + رندر؛ فاز ۵ ← ف۱،ف۲؛ فاز ۶ ← ف۱–۳ |
| قابل تعویق | فاز ۵ (کتابخانهٔ تم)، `themeRef` زنده، دامنهٔ constraint عنصری، درک تصویر |
| تحویل تدریجی | فاز ۱ در دو انتشار: توکن/تایپوگرافی، سپس کامپوننت؛ فاز ۲: حل اول، merge بعد |

قاعده: تحویل فاز ۶ بدون فاز ۲ بی‌معنا است، چون ابزار نوشتن به executor و حل استایل وابسته است. تحویل فاز ۳ بدون فاز ۲ ممکن است، اما override بدون حل قطعی قابل اتکا نیست.

---

## 17. Testing Strategy and Acceptance Criteria

### 17.1. معیارهای پذیرش کل سیستم

1. سند موجود پس از افزودن فیلدها بدون تغییر باز و رندر می‌شود.
2. سند بدون `typography` با پیش‌فرض فعلی رندر می‌شود.
3. `typographyExtra` بر `typography` تقدم دارد و property غایب از `typography` می‌آید.
4. اعمال preset محتوا را خراب نمی‌کند و override دستی را نگه می‌دارد.
5. تغییر طراحی دستی ذخیره و بازخوانی می‌شود.
6. payload طراحی AI پیش از ذخیره sanitize و کران‌دار می‌شود.
7. قفل سند و قفل کامپوننت در همهٔ مسیرها اعمال می‌شوند و تعارض قطعی حل می‌شود.
8. Luna نمی‌تواند constraint را عوض کند.
9. override عنصر پس از تغییر تم باقی می‌ماند.
10. ویرایشگر و چاپ از یک مقدار resolved استفاده می‌کنند.
11. متن فارسی RTL در مرورگر و PDF درست است.
12. حل استایل قطعی است و به ترتیب کلیدها وابسته نیست.
13. تغییر AI بدون مجوز رد می‌شود و هیچ بخشی از درخواست اعمال نمی‌شود.
14. undo یک عملیات طراحی، همهٔ تغییرهای همان عملیات را برمی‌گرداند.
15. تصویر واردشده پس از عملیات AI و بازتولید محتوا تغییر نمی‌کند.
16. همهٔ قابلیت‌های ویرایشگر دستی بدون AI کار می‌کنند.
17. اعمال تم روی دو سند، سند سوم را تغییر نمی‌دهد.
18. هر ابزار طراحی پاسخ ساختاریافته با `operationId`, `documentRevision`, `changedProperties`, `blockedChanges`, `warnings`, `errors` می‌دهد.
19. ابزار ناشناخته یا فاز غیرفعال به Luna expose نمی‌شود.
20. تغییر بیرون محدودهٔ مجاز باعث rollback می‌شود، نه نوشتن نیمه‌کاره.

### 17.2. مالکیت تست

| تست | مسئول |
| --- | --- |
| sanitize، migration، executor | بک‌اند |
| حل استایل، رندر، override، undo | فرانت‌اند/ادیتور |
| قرارداد ابزار، مجوز، محدوده | مشترک بک‌اند/Luna |
| چاپ، PDF، Word | فرانت‌اند + بررسی دستی |

---

## 18. Architectural Decisions

| # | تصمیم | نتیجه | دلیل |
| --- | --- | --- | --- |
| 18.1 | مبنای سیستم | `NoteDesign` داخل سند | موتور دوم، سازگاری و migration را می‌شکند |
| 18.2 | محل تایپوگرافی جدید | `typographyExtra` جدا | حفظ CSS و preset فعلی |
| 18.3 | تقدم تایپوگرافی | `typographyExtra` > `typography` > preset > default | یک قاعدهٔ ساده و قطعی (A2) |
| 18.4 | ذخیرهٔ override | نقشهٔ جدا در `noteDesign.overrides` | محتوای تیپ‌تپ دست‌نخورده می‌ماند |
| 18.5 | اتصال تم | copy-on-apply؛ `themeRef` خاموش | سند مستقل می‌ماند |
| 18.6 | تطابق Word | متن/ساختار/رنگ/RTL؛ بدون قاب و صفحه‌بندی | خروجی HTML کنترل کامل ندارد |
| 18.7 | سقف override | ۱۰۰۰ عنصر، ۱۲ property | کران payload |
| 18.8 | سطح قفل | سند + کامپوننت + property کامپوننت | پوشش نیاز واقعی بدون پیچیدگی عنصری (A3) |
| 18.9 | مالکیت تم | حساب کاربر | مدل ساده، بدون conflict |
| 18.10 | ویرایش AI | فقط محدودهٔ مجاز؛ خارج از محدوده ثابت | جلوگیری از تخریب کار کاربر (A4) |
| 18.11 | مرز اجرا | executor قطعی؛ مدل فقط payload | payload مدل قابل اعتماد نیست |
| 18.12 | قرارداد ابزار | بخشی از همین سند | قرارداد جدا، مرجع دوگانه و واگرایی می‌سازد (A5) |
| 18.13 | استقلال فاز | هر فاز واحد قابل تحویل؛ وابستگی اجباری | امکان تحویل تدریجی (A1) |
| 18.14 | اتمی بودن | all-or-nothing برای هر عملیات منطقی | جلوگیری از طراحی نیمه‌خراب |
| 18.15 | variant | فهرست بسته و ثبت‌شده | جلوگیری از سبک بی‌پایان و ناسازگار |
| 18.16 | گسترش کامپوننت | کاتالوگ داده‌ای + `minPhase` | افزودن جزء بدون تغییر موتور (B4) |

### 18.17. دامنهٔ قفل عنصری

در این نسخه وجود ندارد. ساختار `DesignConstraints` با `elements?: never` بسته شده و در sanitize رد می‌شود. افزودنش در آینده نیازمند نسخهٔ جدید قرارداد ابزار است.

---

## 19. Risks and Future Extensions

### 19.1. ریسک‌ها

| ریسک | اثر | کاهش |
| --- | --- | --- |
| شکستن ظاهر سند قدیمی | کاربر داده از دست می‌دهد | تست snapshot؛ فیلد افزودنی؛ rollback |
| بزرگ شدن payload | کندی ذخیره | سقف override؛ کران تاریخچه |
| عوض شدن `elementId` | override یتیم | تست پایداری؛ sanitize یتیم |
| پیچیدگی حل استایل | رفتار غیرقابل پیش‌بینی | تابع خالص؛ جدول L0–L7 |
| اعمال ناخواستهٔ AI | از دست رفتن کار دستی | محدودهٔ صریح؛ مجوز؛ بررسی پس از اعمال |
| ناسازگاری صفحه‌بندی فاز ۴ | برش محتوا | تست PDF؛ کنترل‌های محدود |
| تکثیر تم | آشفتگی کتابخانه | duplicate کنترل‌شده؛ نسخه‌بندی |
| تطابق Word | انتظار نادرست کاربر | تعهد محدود در UI |
| محدودیت history | undo ناممکن | گزارش صریح؛ بدون undo نیمه‌کاره |

### 19.2. افزونه‌های آینده

| قابلیت | وضعیت | پیش‌نیاز |
| --- | --- | --- |
| قفل سطح عنصر | Proposed | نسخهٔ جدید قرارداد |
| درک تصویر توسط Luna | Proposed | طراحی جدا و اختیاری |
| کتابخانهٔ تم مشترک | Proposed | فاز ۵ |
| نمودار و فلوچارت پیشرفته | Proposed | کاتالوگ کامپوننت |
| کنترل کامل صفحه‌بندی دستی | Proposed | فاز ۴ |
| ایمپورت تم از فایل | Proposed | فاز ۵ + sanitize |
| پیش‌نمایش زندهٔ تم قبل از اعمال | Proposed | executor + UI |

هیچ افزونهٔ آینده پیش‌نیاز فازهای فعلی نیست.

---

**End of Design System Specification v3.0**
