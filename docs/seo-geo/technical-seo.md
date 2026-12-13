# SEO فنی — معماری پیاده‌شده

## چرا لایهٔ سرور

سایت یک SPA است. پیش از این، هر URL همان `index.html` را با عنوان صفحهٔ اصلی سرو می‌کرد. حالا یک لایهٔ کوچک در Express، **قبل از** `express.static`، پاسخ HTML را برای هر مسیر شخصی‌سازی می‌کند. هیچ تغییری در معماری React، روتینگ، احراز هویت یا دیتابیس داده نشده است.

## فایل‌ها

| فایل | نقش |
|---|---|
| `server/src/seo/site.ts` | ثابت‌های برند، `SITE`، مسیرهای خصوصی، فهرست مقالات راهنما، FAQ صفحهٔ اصلی |
| `server/src/seo/content.ts` | تعریف هفت صفحهٔ محتوایی (عنوان، توضیح، H2ها، FAQ، لینک‌های مرتبط، تاریخ ویرایش) |
| `server/src/seo/render.ts` | تولید بلوک `<head>`، تزریق آن بین مارکرها، `noscript` اختصاصی هر مسیر، قالب کامل صفحات محتوایی، JSON-LD، GTM صفحات استاتیک |
| `server/src/seo/feeds.ts` | تولید `robots.txt`، `sitemap.xml`، `llms.txt`، `llms-full.txt` |
| `server/src/seo/routes.ts` | ثبت مسیرها و تزریق متادیتا؛ تنها نقطهٔ اتصال به Express |
| `server/src/app.ts` | یک import و یک فراخوانی `registerSeoRoutes(app, clientDist)` پیش از `express.static` |

## جریان یک درخواست

```
GET /help/ai
  ├─ /robots.txt, /sitemap.xml, /llms.txt, /llms-full.txt   → تولید در حافظه
  ├─ /features, /faq, /about, /pdf, /ai,
  │  /jozve-nevisi, /notebook                              → سند کامل استاتیک
  ├─ اسلش انتهایی                                           → 301 به نسخهٔ بدون اسلش
  └─ هر مسیر HTML دیگر
        ├─ index.html از dist (کش بر اساس mtime)
        ├─ استخراج متای مسیر (metaForPath)
        ├─ جایگزینی بلوک بین <!--seo:start--> و <!--seo:end-->
        ├─ جایگزینی <noscript> با بلوک همان مسیر
        └─ اگر مسیر خصوصی بود: هدر X-Robots-Tag: noindex, nofollow
```

`/api/*`, `/assets/*`, `/brand/*`, `/vendor/*` و هر مسیری با پسوند فایل عبور می‌کنند و دست‌نخورده به استاتیک می‌رسند.

## مارکرها در `client/index.html`

بلوک SEO صفحه (title، description، robots، canonical، hreflang، OG، Twitter، آیکن‌ها و manifest) بین دو کامنت قرار گرفته است:

```html
<!--seo:start-->
...
<!--seo:end-->
```

- در حالت عادی (بیلد استاتیک یا اگر لایهٔ سرور غیرفعال باشد) همین بلوک سرو می‌شود؛ سایت خراب نمی‌شود.
- سرور فقط وقتی مارکرها را پیدا کند بازنویسی می‌کند. نبودِ مارکر = رفتار قبلی، نه صفحهٔ سفید.

## سیاست canonical و دامنه

- نسخهٔ اصلی: `https://sampanote.ir` (بدون `www`، بدون اسلش انتهایی).
- `www.sampanote.ir` رکورد DNS ندارد؛ گواهی TLS فقط `sampanote.ir` را پوشش می‌دهد. بنابراین امروز نسخهٔ تکراری وجود ندارد.
- قاعدهٔ ۳۰۱ برای www در بلوک HTTP نginx آماده و تست‌شده است (`http://www` → `https://sampanote.ir`).
- برای فعال‌سازی HTTPS روی www: رکورد DNS → `certbot --expand` با هر دو دامنه → نصب `docs/seo-geo/nginx-www-443-redirect.conf` و حذف `www` از `server_name` بلوک اصلی. جایگزین: رکورد Proxied + Redirect Rule در Cloudflare.
- HTTP → HTTPS توسط Certbot/nginx انجام می‌شود.

## robots.txt

تولیدشده از `site.ts` + `feeds.ts`. سه بخش:

1. **Search**: `Googlebot`, `Googlebot-Image`, `Bingbot`, `DuckDuckBot`, `YandexBot`, `Applebot` — `Allow: /` و `Disallow` مسیرهای خصوصی و `/api/`.
2. **AI answer engines**: `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Perplexity-User`, `Claude-SearchBot`, `Claude-User` — همان دسترسی.
3. **AI training**: `GPTBot`, `Google-Extended`, `ClaudeBot`, `CCBot`, `Applebot-Extended` — جدا و صریح، تا تغییر سیاست آموزشی یک خط باشد.
4. `User-agent: *` با همان قواعد عمومی + خط `Sitemap:`.

مسیرهای خصوصی هم اینجا `Disallow` می‌شوند و هم هدر `X-Robots-Tag: noindex` می‌گیرند؛ robots جای احراز هویت را نمی‌گیرد و صفحات خصوصی همچنان در سرور بررسی دسترسی می‌شوند.

## sitemap.xml

- فقط URLهای canonical عمومی: `/`, هفت صفحهٔ محتوایی, `/help`, پانزده مقالهٔ راهنما, `/signup` (۲۵ URL).
- `lastmod` واقعی: صفحات محتوایی تاریخ `updated` خودشان را دارند؛ مسیرهای SPA تاریخ آخرین تغییر `index.html`.
- مسیرهای خصوصی و `/login` داخل sitemap نیستند.

## llms.txt و llms-full.txt

- `llms.txt`: خلاصهٔ ساختاریافتهٔ برند، صفحه‌ها، راهنماها، قابلیت‌های تأییدشده، محدودیت‌ها و آنچه تأیید نشده. فقط لینک‌های واقعی.
- `llms-full.txt`: متن کامل و پیوستهٔ همان هفت صفحه، تولیدشده از همان `CONTENT_PAGES` (منبع دوم ندارد، پس کهنه نمی‌شود). برای مدل‌هایی که یک فایل را کامل می‌خوانند.
- هر دو با `text/plain; charset=utf-8` و `Cache-Control: public, max-age=3600` سرو می‌شوند (لوکیشن دقیق در nginx اضافه شده است).

## داده‌های ساختاریافته

- `index.html`: گراف ثابت `WebSite` + `Organization` + `SoftwareApplication` روی همهٔ صفحات.
- سرور: `FAQPage` (صفحهٔ اصلی و صفحات دارای FAQ)، `WebPage`, `BreadcrumbList`, `TechArticle`, `CollectionPage`.
- شناسهٔ اسکریپت `route-jsonld` مشترک است تا کلاینت همان گره را بازنویسی کند و گراف تکراری ساخته نشود.
- هیچ `Review`/`Rating`/`AggregateRating` ساختگی وجود ندارد.
- `offers` (قیمت ۰) و `screenshot` (کارت برند به‌جای تصویر برنامه) از `SoftwareApplication` حذف شدند تا اطلاعات گمراه‌کننده نباشد.

## آنالیتیکس در دو لایه

| سطح | رویداد | مکانیزم |
|---|---|---|
| SPA | `sign_up` | `AppProvider` پس از ثبت‌نام موفق |
| SPA | `cta_click` | شنوندهٔ واحد روی `document` در `main.tsx` |
| صفحات استاتیک | `cta_click` | شنوندهٔ واحد در `render.ts` + GTM تأخیری |

در صفحات استاتیک اگر GTM هنوز آماده نشده باشد، ناوبری ۳۰۰ms عقب می‌افتد تا رویداد در `dataLayer` پردازش شود.

## نکات نگهداری

1. **فهرست مقالات راهنما** در `server/src/seo/site.ts` با `client/src/wiki/articles.ts` هم‌گام نگه داشته شود.
2. **صفحهٔ محتوایی جدید**: یک ورودی در `content.ts` + لینک در `NAV_ITEMS`/`related`. sitemap، `llms.txt` و `llms-full.txt` خودکار به‌روز می‌شوند.
3. **کش**: `index.html` بر اساس `mtime` کش می‌شود؛ فیدها یک ساعت.
4. **nginx**: `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/llms-full.txt` لوکیشن دقیق دارند؛ بقیه از `/` عبور می‌کنند.

## بیلد و استقرار

```bash
cd /opt/persian-notes
npm run build -w server     # tsc
npm run build -w client     # tsc --noEmit && vite build
systemctl restart persian-notes
```

تغییر در `content.ts`/`feeds.ts`/`render.ts` فقط بیلد سرور می‌خواهد؛ تغییر در `client/index.html` بیلد کلاینت هم لازم دارد.
