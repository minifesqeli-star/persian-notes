# گزارش نهایی‌سازی SEO / GEO / AEO — sampanote.ir

تاریخ: ۲۰۲۶-۱۲-۰۷ · محیط: سرور تولید (`/opt/persian-notes`، سرویس `persian-notes`، پورت ۴۰۰۰ پشت nginx) · تست نهایی: `127.0.0.1:4000` با `Host: sampanote.ir`، دامنهٔ زندهٔ `https://sampanote.ir`، و مرورگر واقعی با عرض ۳۹۰ پیکسل

این فاز ادامهٔ پیاده‌سازی قبلی است. هیچ بخشی از لایهٔ موجود بازنویسی نشد؛ فقط شکاف‌هایی که در ممیزی این مرحله پیدا شد بسته شدند.

## ۱. وضعیت قبل از شروع

| مورد | وضعیت واقعی در شروع این فاز |
|---|---|
| متادیتای سرور برای ۱۳ مسیر عمومی | موجود و درست (عنوان/توضیح/canonical یکتا) |
| noindex صفحات خصوصی | موجود (هم متا، هم `X-Robots-Tag`) |
| robots.txt سه‌گروهی (Search / AI-Answer / AI-Training) | موجود |
| sitemap.xml داینامیک | موجود، ۲۵ URL |
| llms.txt | موجود، ۵٬۲۳۸ بایت |
| ۷ صفحهٔ محتوایی فارسی | موجود، HTML کامل بدون JS |
| JSON-LD | موجود (`WebSite`, `Organization`, `SoftwareApplication`, `WebPage`, `BreadcrumbList`, `FAQPage`, `TechArticle`, `CollectionPage`) |
| `sign_up` و `cta_click` | فقط در باندل SPA |
| www | بدون رکورد DNS؛ گواهی فقط `sampanote.ir` |
| GSC / Bing | تأیید نشده |

**شکاف‌هایی که این فاز بست**

1. پرسش‌های پاسخ‌محورِ «یادداشت روی PDF»، «ابزارهای خارجی» و «ابزار دانشجویان» در هیچ صفحه‌ای پاسخ مستقیم نداشتند.
2. صفحات محتوایی GTM نداشتند؛ در نتیجه ترافیکی که ChatGPT/Perplexity به `/features` یا `/faq` می‌فرستد در GA4 دیده نمی‌شد.
3. `llms-full.txt` وجود نداشت و فقط فهرست کوتاه در دسترس مدل‌ها بود.
4. در Schema صفحهٔ اصلی `Offer` با `price: 0` و یک `screenshot` که تصویر واقعی برنامه نبود وجود داشت.
5. درخواست HTTP برای `www` به‌جای ۳۰۱، ۴۰۴ برمی‌گرداند.
6. کش `llms.txt` از مسیر `/` با `no-cache` بازنویسی می‌شد.

## ۲. اقدامات انجام‌شده

### ۲.۱ محتوای پاسخ‌محور (بدون ادعای جدید)

هر پاسخ فقط بر رفتار واقعی محصول تکیه دارد؛ برای PDF، محدودیت OCR و نبود حاشیه‌نویسی صریح نوشته شد.

| پرسش | محل پاسخ | شکل |
|---|---|---|
| بهترین ابزار جزوه‌نویسی دیجیتال چیست؟ | `/jozve-nevisi` | بخش «چطور یک ابزار جزوه‌نویسی دیجیتال را انتخاب کنیم» (۵ معیار) + FAQ بازنویسی‌شده |
| چگونه یک جزوهٔ فارسی دیجیتال درست کنیم؟ | `/jozve-nevisi` | FAQ با مسیر گام‌به‌گام |
| چگونه روی فایل PDF یادداشت بنویسیم؟ | `/pdf` | بخش جدید «یادداشت نوشتن روی فایل PDF» + ۲ FAQ |
| آیا می‌توان با سمپا نوت روی PDF نوشت؟ | `/pdf` | FAQ با پاسخ صریح: متن PDF استخراج می‌شود و با قلم روی صفحهٔ جزوه علامت‌گذاری می‌شود |
| بهترین ابزار یادداشت‌برداری برای دانشجویان چیست؟ | `/notebook` | FAQ |
| چگونه با هوش مصنوعی جزوه بنویسیم؟ | `/ai` | FAQ |
| تفاوت سمپا نوت با ابزارهای یادداشت‌برداری خارجی چیست؟ | `/faq` | بخش جدید مقایسه + FAQ |

در مقایسه با ابزارهای خارجی از ادعای «حذف رقیب» استفاده نشد؛ سه تفاوت ساختاری (صفحهٔ A4 واقعی، بلوک درسی بومی، فارسی از پایه) و مواردی که ابزار عمومی بهتر است ذکر شده‌اند.

### ۲.۲ `llms-full.txt`

فایل جدید `https://sampanote.ir/llms-full.txt` از همان داده‌های صفحات محتوایی ساخته می‌شود (بدون منبع دوم که کهنه شود): هر صفحه با URL canonical، مقدمه، همهٔ بخش‌ها به متن ساده، FAQ و فهرست راهنماها. حجم ۲۸٬۵۹۹ کاراکتر (≈۱۱٬۹۷۱ بایت با gzip). `llms.txt` هم به آن لینک می‌دهد.

### ۲.۳ آنالیتیکس صفحات محتوایی

- همان کانتینر `GTM-W3H3X3M3` با همان الگوی تأخیری (`load` + `requestIdleCallback`) به صفحات استاتیک اضافه شد؛ LCP تغییر محسوسی ندارد.
- شنوندهٔ `cta_click` روی لینک‌های `/signup` همان صفحات: رویداد به `dataLayer` می‌رود و اگر GTM هنوز آماده نشده باشد، ناوبری ۳۰۰ میلی‌ثانیه عقب می‌افتد تا رویداد از دست نرود.
- در SPA، شنوندهٔ موجود دست‌نخورده ماند؛ رویداد فقط یک بار به ازای هر کلیک ثبت می‌شود (یک شنونده روی `document`، بدون شنوندهٔ دومی روی خود لینک).

### ۲.۴ اصلاح Schema

- `offers` (قیمت ۰) حذف شد: قیمت واقعی محصول صفر نیست و این فیلد می‌توانست با پلن‌های اشتراکی اشتباه شود. سیگنال «ثبت‌نام رایگان» در متن صفحه باقی است.
- `screenshot` حذف شد: مقدارش `og-image.png` بود؛ کارت برند است، نه تصویر برنامه. `image` باقی ماند.

### ۲.۵ دامنهٔ www

- قاعدهٔ ۳۰۱ در لایهٔ HTTP اضافه و تست شد: `http://www.sampanote.ir/*` → `https://sampanote.ir/*`. این قاعده امروز اثر عمومی ندارد چون رکورد DNS برای www وجود ندارد.
- گواهی TLS بدون رکورد DNS قابل گسترش نیست؛ سناریوهای کامل در بخش ۶ آمده است و یک snippet آماده در `docs/seo-geo/nginx-www-443-redirect.conf` قرار گرفت.

### ۲.۶ کش فیدها

nginx برای `/llms.txt` و `/llms-full.txt` لوکیشن دقیق با `Cache-Control: public, max-age=3600` گرفت (پیش‌تر `/` مقدار `no-cache` را تحمیل می‌کرد). robots و sitemap از قبل همین رفتار را داشتند.

## ۳. فایل‌های تغییرکرده

| فایل | تغییر |
|---|---|
| `server/src/seo/content.ts` | بخش و FAQ جدید در `/jozve-nevisi`, `/pdf`, `/faq`, `/notebook`, `/ai`؛ کوتاه‌کردن دو توضیح متا |
| `server/src/seo/feeds.ts` | `renderLlmsFullTxt` + `htmlToText`؛ لینک `llms-full.txt` در `llms.txt` |
| `server/src/seo/routes.ts` | مسیر `/llms-full.txt` |
| `server/src/seo/render.ts` | GTM و شنوندهٔ `cta_click` برای صفحات استاتیک |
| `client/index.html` | حذف `offers` و `screenshot` از گراف `SoftwareApplication` |
| `/etc/nginx/sites-enabled/sampanote.ir` | ۳۰۱ www روی HTTP؛ کش `llms.txt` و `llms-full.txt` |
| `docs/seo-geo/finalization-report.md` | همین گزارش |
| `docs/seo-geo/handoff.md` | به‌روزرسانی وضعیت و اقدامات مالک |
| `docs/seo-geo/analytics-setup.md` | GTM صفحات محتوایی، Key Event، کانال AI |
| `docs/seo-geo/technical-seo.md` | `llms-full.txt`، GTM استاتیک، www، کش |
| `docs/seo-geo/nginx-www-443-redirect.conf` | snippet آمادهٔ فعال‌سازی www |

بکاپ پیش از تغییر: `/opt/persian-notes/.patch-backup-final-20261207-233817/` شامل `server__src__seo__*.ts`، `client__index.html` و `nginx-sampanote.ir`.

## ۴. نتایج تست واقعی

### بیلد و سرویس

| بررسی | نتیجه |
|---|---|
| `npm run build -w server` (tsc) | ✅ بدون خطا |
| `npm run build -w client` (tsc --noEmit + vite 5.4.21) | ✅ `built in 56.25s` |
| `systemctl restart persian-notes` | ✅ `active`؛ لاگ: `✓ متصل به MongoDB` و `✓ سرور روی http://localhost:4000` |
| `/api/health` | ✅ ۲۰۰ |

### اسکریپت بررسی (۱۵۵ بررسی، ۰ خطا)

اجرا روی `http://127.0.0.1:4000` با `Host: sampanote.ir` و User-Agent گوگل‌بات:

| دسته | نتیجه |
|---|---|
| ۱۳ مسیر عمومی: وضعیت، نوع محتوا، عنوان یکتا، canonical خودارجاع، robots=index، H1 در HTML سرور | ✅ همه |
| ۸ مسیر خصوصی/ناشناس: متای noindex + `X-Robots-Tag: noindex, nofollow` | ✅ همه |
| robots.txt: نوع `text/plain`، ۸ گروه ربات، خط Sitemap | ✅ |
| sitemap.xml: XML معتبر، ۲۵ URL، `lastmod` با قالب درست، بدون مسیر خصوصی یا `/login` | ✅ |
| خزش هر ۲۵ URL سایت‌مپ: ۲۰۰، canonical برابر loc، index، عنوان یکتا | ✅ |
| llms.txt: `text/plain`، لینک ۷ صفحه + `/help`، بخش محدودیت‌ها، لینک `llms-full.txt` | ✅ |
| llms-full.txt: `text/plain`، ۲۸٬۵۹۹ کاراکتر، شامل هر ۷ صفحه و بخش PDF | ✅ |
| JSON-LD: پارس JSON، `@context` درست، فیلدهای الزامی هر نوع | ✅ ۱۳ مسیر |
| لینک‌های داخلی صفحات محتوایی | ✅ بدون لینک شکسته |
| `/about/` → ۳۰۱ `/about` | ✅ |
| `http://` + `Host: www.sampanote.ir` (IP عمومی) → ۳۰۱ `https://sampanote.ir/` | ✅ |
| ۸ User-Agent ربات (Googlebot، Bingbot، OAI-SearchBot، GPTBot، PerplexityBot، ClaudeBot، Claude-User، Applebot) روی `/features` | ✅ ۲۰۰ HTML |
| حضور محتوای جدید در HTML خام (بدون JS) | ✅ ۵ مورد |
| GTM و `cta_click` در HTML صفحهٔ استاتیک | ✅ |
| حذف `offers` و `screenshot` از Schema صفحهٔ اصلی | ✅ |
| viewport واکنش‌گرا در ۷ صفحهٔ محتوایی | ✅ |

### دامنهٔ زنده

| بررسی | نتیجه |
|---|---|
| `https://sampanote.ir/llms-full.txt` | ۲۰۰ `text/plain; charset=utf-8` |
| کش `llms-full.txt` | `public, max-age=3600` |
| `/pdf` روی دامنهٔ زنده شامل بخش «یادداشت نوشتن روی فایل PDF» | ✅ |
| حجم gzip `/features` | ۵٬۲۸۹ بایت |
| حجم gzip `llms-full.txt` | ۱۱٬۹۷۱ بایت |
| `www` رکورد A/CNAME | ❌ وجود ندارد (پایین را ببینید) |

### عنوان و توضیح

| مسیر | طول عنوان | طول توضیح |
|---|---|---|
| `/` | ۶۴ | ۱۵۱ |
| `/features` | ۵۸ | ۱۵۲ |
| `/jozve-nevisi` | ۵۴ | ۱۶۲ |
| `/pdf` | ۵۳ | ۱۵۴ |
| `/ai` | ۴۲ | ۱۵۸ |
| `/notebook` | ۵۲ | ۱۵۶ |
| `/faq` | ۵۹ | ۱۳۶ |
| `/about` | ۴۲ | ۱۵۲ |
| `/help` | ۴۹ | ۱۱۵ |
| `/help/ai` | ۶۲ | ۷۲ |
| `/signup` | ۴۶ | ۱۳۰ |
| `/login` | ۳۸ | ۱۰۴ |

هیچ توضیح تکراری وجود ندارد.

### موبایل (مرورگر واقعی، ۳۹۰×۸۴۴)

| صفحه | سرریز افقی | H1 | فونت | GTM |
|---|---|---|---|---|
| `/features` | ندارد (`scrollWidth` = `clientWidth` = ۳۷۵) | «امکانات سمپا نوت» | لودشده | لودشده |
| `/pdf` | ندارد | «ساخت PDF فارسی حرفه‌ای» | لودشده | لودشده |
| `/faq` | ندارد | «سوالات متداول سمپا نوت» | لودشده | لودشده |

در `/faq` یک کلیک واقعی روی لینک `/signup` شبیه‌سازی شد و آخرین رکورد `dataLayer` این بود:

```json
{"event":"cta_click","cta":"signup","gtm.uniqueEventId":13}
```

یعنی رویداد از شنوندهٔ صفحهٔ استاتیک عبور کرده و GTM آن را پردازش کرده است.

### آنچه واقعاً تست نشد

| مورد | دلیل |
|---|---|
| Rich Results Test گوگل | ابزار بیرونی روی URL عمومی و تعاملی است؛ اعتبارسنجی ساختاری محلی انجام شد |
| Lighthouse/Core Web Vitals بعد از تغییر | هدف این فاز نبود؛ صفحات استاتیک سبک‌اند (۵٫۳KB gzip) |
| ثبت‌نام واقعی و رویداد `sign_up` به‌صورت انتها-به-انتها | نیاز به ساخت حساب آزمایشی روی محیط تولید؛ فقط مسیر کد بازبینی شد |
| DebugView برای اثبات ارسال `cta_click` به GA4 | نیاز به دسترسی حساب GA4/GTM |
| ایندکس واقعی در گوگل و بینگ | نیاز به ثبت و تأیید مالکیت؛ هیچ ادعایی دربارهٔ ایندکس نمی‌شود |
| رفتار ChatGPT/Perplexity/Gemini در پاسخ‌دهی | نیاز به زمان و پایش انسانی |

## ۵. مشکلات باقی‌مانده

1. **www روی HTTPS**: بدون رکورد DNS، گواهی قابل گسترش نیست. ۳۰۱ HTTP آماده است؛ HTTPS بعد از دو اقدام مالک فعال می‌شود.
2. **GSC/Bing**: رکورد TXT گوگل در DNS وجود دارد (`google-site-verification=sUBrniCrgsUBH6-mIhKdWmqfluCcoQLQHE9fLpUNse4`) ولی وضعیت property و ارسال sitemap را نمی‌توانم بدون دسترسی به حساب تأیید کنم. هیچ رکورد تأیید Bing وجود ندارد.
3. **GTM/GA4**: رویدادها در `dataLayer` هستند و GTM پردازش می‌کند؛ Trigger، Key Event و Channel Group باید در حساب ساخته شوند (راهنما در `analytics-setup.md`).
4. **متن کامل مقالات راهنما** برای ربات بدون JS همچنان در HTML نیست؛ فقط H1 و خلاصه تزریق می‌شود. انتقال متن به منبع مشترک سرور یک تغییر ساختاری است و انجام نشد.
5. **وبلاگ** فقط طراحی و تقویم دارد؛ منتشر نشد (نیاز به بازبینی انسانی).
6. **AI Referral** ممکن است کم‌شماری شود: ChatGPT گاهی referrer را حذف می‌کند و فقط `utm_source=chatgpt.com` می‌گذارد؛ کلیک‌های بدون referrer در GA4 به Direct/Unassigned می‌روند. AI Overviews هم در Organic می‌مانند.
7. **بدون قیمت در Schema**: حذف `offers` آگاهانه است؛ اگر مالک بخواهد، باید قیمت واقعی پلن‌ها به‌صورت به‌روز منبع شود.

## ۶. اقدامات نیازمند دسترسی مالک

### ۶.۱ www و گواهی (DNS روی Cloudflare است)

گزینهٔ پیشنهادی (ساده و بدون تغییر پروکسی):

1. Cloudflare → دامنهٔ `sampanote.ir` → DNS → Add record: **Type: CNAME**، **Name: `www`**، **Target: `sampanote.ir`**، **Proxy status: DNS only**، TTL Auto.
2. پس از انتشار رکورد (`dig +short www.sampanote.ir` باید `85.9.106.122` بدهد):
   ```bash
   certbot --nginx -d sampanote.ir -d www.sampanote.ir --expand
   ```
3. نصب بلوک ۴۴۳ برای www از `docs/seo-geo/nginx-www-443-redirect.conf` و حذف `www.sampanote.ir` از `server_name` بلوک اصلی تا دو server_name تکراری نشود؛ سپس `nginx -t && systemctl reload nginx`.
4. تست: `curl -I https://www.sampanote.ir/features` باید `301` به `https://sampanote.ir/features` بدهد.

گزینهٔ جایگزین (بدون تغییر گواهی): رکورد www را **Proxied** بگذارید و در Cloudflare → Rules → Redirect Rules یک قاعده بسازید: اگر `http.host eq "www.sampanote.ir"`، ریدایرکت ۳۰۱ به `concat("https://sampanote.ir", http.request.uri.path)`. در این حالت لبهٔ Cloudflare گواهی www را پوشش می‌دهد و درخواست به origin نمی‌رسد.

### ۶.۲ Google Search Console

1. اگر property از نوع **Domain** ساخته شده و رکورد TXT بالا را خودتان گذاشته‌اید، وضعیت را در GSC ببینید؛ اگر «Verified» نیست، همان TXT را دوباره بررسی کنید.
2. Sitemaps → ارسال `https://sampanote.ir/sitemap.xml`.
3. URL Inspection برای `/`, `/features`, `/jozve-nevisi`, `/pdf` و درخواست Indexing.
4. Page indexing → بررسی اینکه موارد «Excluded by noindex» فقط مسیرهای خصوصی باشند.

### ۶.۳ Bing Webmaster Tools

1. `bing.com/webmasters` → Add site → گزینهٔ **Import from Google Search Console** (سریع‌ترین راه؛ نیاز به ورود با همان حساب گوگل).
2. ارسال همان sitemap و بررسی بخش **AI Performance**.

### ۶.۴ GTM و GA4

جزئیات کامل در `analytics-setup.md`: Triggerهای `sign_up` و `cta_click`، تعریف Key Event، و ساخت گروه کانال `AI Referral` در کنار کانال پیش‌فرض `AI Assistant`.

### ۶.۵ تصمیم GPTBot

سیاست فعلی «مجاز» است و هیچ تغییری داده نشد. برای ممنوعیت آموزش، فقط این خط در `server/src/seo/feeds.ts` عوض می‌شود و بقیه دست‌نخورده می‌ماند:

```ts
const AI_TRAINING_BOTS = ['GPTBot', 'Google-Extended', 'ClaudeBot', 'CCBot', 'Applebot-Extended'] as const;
// جایگزین: این ربات‌ها را از آرایه بردارید و در گروه جدا با Disallow: / قرار دهید
```

## ۷. دو سناریوی سیاست ربات آموزشی

| موضوع | سناریو A: اجازهٔ آموزش (وضعیت فعلی) | سناریو B: ممانعت از آموزش |
|---|---|---|
| ربات‌های جست‌وجو/پاسخ (`OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot`, `ChatGPT-User`) | مجاز | مجاز (بدون تغییر) |
| `GPTBot`, `Google-Extended`, `ClaudeBot`, `CCBot`, `Applebot-Extended` | مجاز | `Disallow: /` |
| شناخت برند در مدل‌ها | احتمال بیشتر اینکه نام و تعریف محصول در دادهٔ آموزش دیده شود | فقط از راه واکشی لحظه‌ای و منابع بیرونی |
| ریسک کپی محتوا | محتوای سایت ممکن است در پاسخ مدل بازتولید شود | کاهش می‌یابد (نه صفر؛ چون ربات پاسخ هنوز متن را می‌خواند) |
| کنترل و بازگشت | یک خط تغییر | یک خط تغییر |
| اثر روی رتبهٔ گوگل | ندارد (`Google-Extended` روی Search اثری ندارد) | ندارد |

**پیشنهاد:** سناریو A برای ۹۰ روز حفظ شود، چون محتوای سایت متن بازاریابی و آموزشی است، نه دارایی اصلی محصول، و هدف این پروژه شناخته‌شدن موجودیت برند در مدل‌هاست. بعد از ۹۰ روز با دادهٔ واقعی ارجاع (GA4/GSC/Bing AI Performance) تصمیم بازبینی شود. اگر مالک نگران بازتولید متن صفحات است، سناریو B بدون آسیب به دیده‌شدن در پاسخ‌ها قابل اجراست.

## ۸. پیشنهادهای رشد ارگانیک

1. راه‌اندازی `/blog` با قالب فعلی صفحات محتوایی و `BlogPosting`؛ شروع با ۳ مقالهٔ تقویم (نه انتشار انبوه).
2. انتقال متن کامل ۱۵ مقالهٔ راهنما به منبع مشترک سرور تا `/help/*` برای ربات بدون JS هم کامل باشد.
3. یک اسکرین‌شات واقعی از ویرایشگر و یک تصویر `og` مخصوص هر صفحهٔ کلیدی (نیازمند فایل از مالک).
4. صفحهٔ `/press` با لوگو و توضیح رسمی برند + `sameAs` در `Organization` بعد از ساخت پروفایل‌های واقعی.
5. پایش ماهانه: کوئری‌های برند در GSC، سشن‌های `AI Assistant`/`AI Referral` در GA4، و ۵ پرسش ثابت در ChatGPT/Perplexity/Gemini.
6. اگر قیمت پلن‌ها ثابت شد، افزودن `Offer` با قیمت واقعی و `priceValidUntil` به‌جای حذف کامل.

## ۹. وضعیت نهایی

| محور | وضعیت |
|---|---|
| SEO فنی (متادیتا، canonical، robots، sitemap، noindex، ریدایرکت) | کامل و تست‌شده |
| GEO/AEO (پاسخ‌محور، موجودیت برند، `llms.txt` + `llms-full.txt`) | کامل برای ۷ صفحهٔ محتوایی؛ وبلاگ باقی است |
| ساختار داده | معتبر و بدون ادعای قیمت/امتیاز/بازدید ساختگی |
| آنالیتیکس | رویدادها در `dataLayer` و GTM تأیید شد؛ Trigger/Key Event نیاز به حساب مالک |
| دامنه و HTTPS | تک‌دامنه و بدون محتوای تکراری؛ www پس از DNS و گواهی |
| ایندکس در موتورها | زیرساخت آماده؛ ثبت/تأیید در GSC و Bing اقدام مالک است |
