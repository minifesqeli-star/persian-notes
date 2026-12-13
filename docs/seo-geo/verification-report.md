> این گزارش مربوط به فاز اول پیاده‌سازی است. نتایج فاز نهایی‌سازی و اعداد به‌روز در `finalization-report.md` آمده است.

# گزارش بررسی و تست

تاریخ: ۲۰۲۶-۱۲-۰۷ · سرور تولید · آدرس تست: `http://127.0.0.1:4000` با `Host: sampanote.ir` (همان مسیری که nginx پروکسی می‌کند) و بازبینی نهایی روی `https://sampanote.ir`

## ۱. بیلد و سرویس

| بررسی | نتیجه |
|---|---|
| `npm run typecheck -w server` | ✅ بدون خطا |
| `npm run build -w server` (tsc) | ✅ موفق |
| `npm run build -w client` (tsc --noEmit + vite) | ✅ موفق (`built in ~58s`) |
| `systemctl restart persian-notes` | ✅ فعال؛ لاگ: `✓ متصل به MongoDB` و `✓ سرور روی http://localhost:4000` |
| `/api/health` | ✅ ۲۰۰ |
| پوستهٔ SPA بعد از تغییر | ✅ اسکریپت اصلی در HTML، `/assets/index-*.js` → ۲۰۰ |

## ۲. دسترسی خزنده‌ها (روی `/features`)

| User-Agent | Status | Content-Type | عنوان |
|---|---|---|---|
| Googlebot | 200 | text/html; charset=utf-8 | ✅ |
| Bingbot | 200 | text/html; charset=utf-8 | ✅ |
| OAI-SearchBot | 200 | text/html; charset=utf-8 | ✅ |
| GPTBot | 200 | text/html; charset=utf-8 | ✅ |
| PerplexityBot | 200 | text/html; charset=utf-8 | ✅ |
| ClaudeBot | 200 | text/html; charset=utf-8 | ✅ |

هیچ CAPTCHA، rate-limit یا Bot Protection در مسیر خصوصی نیست؛ nginx فقط TLS/gzip/HTTP2 انجام می‌دهد.

## ۳. صفحات خصوصی

| مسیر | Status | X-Robots-Tag | متای robots |
|---|---|---|---|
| `/notes` | 200 | `noindex, nofollow` | `noindex, follow, …` |
| `/editor/abc` | 200 | `noindex, nofollow` | `noindex, follow, …` |
| `/settings` | 200 | `noindex, nofollow` | `noindex, follow, …` |
| `/admin` | 200 | `noindex, nofollow` | `noindex, follow, …` |

هدر روی دامنهٔ زنده هم بررسی شد: `curl -I https://sampanote.ir/notes` → `x-robots-tag: noindex, nofollow`.

## ۴. متادیتای هر مسیر

| مسیر | Canonical | عنوان یکتا | H1 در HTML سرور |
|---|---|---|---|
| `/` | `/` | ✅ | سمپا نوت — دفترچهٔ جزوهٔ فارسی |
| `/features` | `/features` | ✅ | امکانات سمپا نوت |
| `/jozve-nevisi` | `/jozve-nevisi` | ✅ | جزوه‌نویسی فارسی آنلاین |
| `/pdf` | `/pdf` | ✅ | ساخت PDF فارسی حرفه‌ای |
| `/ai` | `/ai` | ✅ | هوش مصنوعی سمپا نوت |
| `/notebook` | `/notebook` | ✅ | دفتر دیجیتال و یادداشت‌برداری ساختاریافته |
| `/faq` | `/faq` | ✅ | سوالات متداول سمپا نوت |
| `/about` | `/about` | ✅ | درباره سمپا نوت |
| `/help` | `/help` | ✅ | راهنمای استفاده از سمپا نوت |
| `/help/ai` | `/help/ai` | ✅ | هوش مصنوعی: از متن خام تا جزوهٔ ساختاریافته |

- `lang="fa"` و `dir="rtl"` در همهٔ اسناد.
- `hreflang="fa-IR"` + `x-default` خودارجاع.

## ۵. داده‌های ساختاریافته

| مسیر | تعداد بلوک | معتبر (JSON) | انواع |
|---|---|---|---|
| `/` | ۲ | ✅ | FAQPage، WebSite، Organization، SoftwareApplication |
| `/features` | ۱ | ✅ | WebPage، BreadcrumbList، FAQPage |
| `/jozve-nevisi` | ۱ | ✅ | WebPage، BreadcrumbList، FAQPage |
| `/pdf` | ۱ | ✅ | WebPage، BreadcrumbList، FAQPage |
| `/ai` | ۱ | ✅ | WebPage، BreadcrumbList، FAQPage |
| `/notebook` | ۱ | ✅ | WebPage، BreadcrumbList، FAQPage |
| `/faq` | ۱ | ✅ | WebPage، BreadcrumbList، FAQPage |
| `/about` | ۱ | ✅ | WebPage، BreadcrumbList، FAQPage |
| `/help` | ۲ | ✅ | CollectionPage، BreadcrumbList، WebSite، Organization، SoftwareApplication |
| `/help/ai` | ۲ | ✅ | TechArticle، BreadcrumbList، WebSite، Organization، SoftwareApplication |

**Rich Results Test گوگل اجرا نشده است** (نیاز به اجرای ابزار بیرونی روی URL عمومی)؛ اعتبارسنجی نحوی JSON و مطابقت محتوا با صفحه بررسی شد.

## ۶. robots / sitemap / llms

- `/robots.txt` → `200 text/plain; charset=utf-8`؛ شامل `Googlebot`, `Bingbot`, `OAI-SearchBot`, `PerplexityBot`, `GPTBot`, `ClaudeBot`, `Google-Extended`, `CCBot` و خط `Sitemap: https://sampanote.ir/sitemap.xml`.
- `/sitemap.xml` → `200 application/xml; charset=utf-8`، **۲۵ URL**؛ هیچ مسیر خصوصی داخل آن نیست.
- `/llms.txt` → `200 text/plain; charset=utf-8`، ۵۲۳۸ بایت (پیش از این: HTML صفحهٔ اصلی).

### خزش کامل سایت‌مپ

```
urls: 25  unique titles: 25  problems: none
```

یعنی هر ۲۵ آدرس: `200`، عنوان یکتا، canonical خودارجاع، و بدون `noindex`.

## ۷. لینک داخلی و مسیر بدون JS

- `<noscript>` صفحهٔ اصلی: لینک به `/features`, `/jozve-nevisi`, `/pdf`, `/ai`, `/notebook`, `/faq`, `/about` ✅
- فوتر لندینگ (بعد از هیدریت): همان مسیرها با `<a href>` واقعی ✅
- هر صفحهٔ محتوایی: ناوبری کامل + بخش «صفحه‌های مرتبط» ✅
- `noscript` اختصاصی هر مسیر با H1 همان صفحه (رفع محتوای تکراری صفحات راهنما) ✅

## ۸. رفتار URL و کارایی

- `/about/` → `301` به `/about` ✅
- مسیر ناشناخته (`/www-test`) → `200` با `noindex` ✅ (SPA نمی‌شکند، ولی ایندکس نمی‌شود)
- HTTP → HTTPS توسط nginx/Certbot ✅
- `www.sampanote.ir` رکورد DNS ندارد و گواهی فقط `sampanote.ir` را پوشش می‌دهد.
- فشرده‌سازی: `/features` با gzip ≈ ۴٫۸KB.

## ۹. آنالیتیکس

- `sign_up` و `cta_click` در باندل نهایی (`client/dist/assets/index-*.js`) وجود دارند.
- **تست انتها-به-انتها در مرورگر انجام نشده**؛ نیاز به یک ثبت‌نام آزمایشی + GTM Preview دارد.

## ۱۰. تست‌های انجام‌نشده و محدودیت‌ها

| مورد | دلیل |
|---|---|
| Google Rich Results Test / Schema Validator آنلاین | نیاز به اجرای ابزار خارجی؛ اعتبارسنجی محلی انجام شد |
| Lighthouse/CWV بعد از تغییرات | تغییر عملکردی هدف این فاز نبود؛ صفحات جدید سبک‌اند |
| کلیک‌به‌کلیک UI لندینگ و ثبت‌نام | خارج از دامنهٔ این فاز؛ بیلد و تایپ‌چک موفق است |
| رفتار واقعی ChatGPT/Perplexity/Gemini | نیاز به زمان ایندکس و پایش انسانی |
| ثبت GSC/Bing | نیاز به حساب و تأیید مالکیت |
| تست از IP خارجی متفاوت | تست از خود سرور و از دامنهٔ زنده انجام شد |
