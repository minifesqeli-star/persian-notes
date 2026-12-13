# تحویل — SEO / GEO / AEO (پس از فاز نهایی‌سازی)

آخرین به‌روزرسانی: ۲۰۲۶-۱۲-۰۷ · سرور: `85.9.106.122` · مسیر: `/opt/persian-notes`

## ۱. وضعیت فعلی در یک نگاه

| لایه | وضعیت |
|---|---|
| متادیتای سرور برای هر مسیر | فعال (عنوان، توضیح، canonical، robots، OG/Twitter) |
| noindex صفحات خصوصی | فعال (متا + `X-Robots-Tag`) |
| robots.txt | داینامیک، سه گروه Search / AI-Answer / AI-Training |
| sitemap.xml | داینامیک، ۲۵ URL canonical |
| llms.txt / llms-full.txt | فعال (`text/plain`) |
| صفحات محتوایی | ۷ صفحهٔ HTML کامل بدون JS + راهنمای `/help/*` |
| JSON-LD | معتبر؛ بدون قیمت/امتیاز/بازدید ساختگی |
| آنالیتیکس | `sign_up` در SPA، `cta_click` در SPA و صفحات استاتیک |
| www | ۳۰۱ HTTP آماده؛ HTTPS نیازمند DNS + گواهی |
| GSC / Bing | زیرساخت آماده، ثبت/ارسال نیازمند مالک |

## ۲. فایل‌های کلیدی

### لایهٔ سرور
| فایل | نقش |
|---|---|
| `server/src/seo/site.ts` | ثابت‌های برند، مسیرهای خصوصی، فهرست راهنماها، FAQ صفحهٔ اصلی |
| `server/src/seo/content.ts` | ۷ صفحهٔ محتوایی (متن، بخش‌ها، FAQ، تاریخ ویرایش) |
| `server/src/seo/render.ts` | تولید `<head>`، `noscript` مسیر، قالب صفحات محتوایی، JSON-LD، GTM صفحات استاتیک |
| `server/src/seo/feeds.ts` | `robots.txt`، `sitemap.xml`، `llms.txt`، `llms-full.txt` |
| `server/src/seo/routes.ts` | ثبت مسیرها و تزریق متادیتا پیش از `express.static` |
| `server/src/app.ts` | یک import و یک فراخوانی `registerSeoRoutes(app, clientDist)` |

### کلاینت
| فایل | نقش |
|---|---|
| `client/index.html` | مارکرهای `<!--seo:start/end-->`، `noscript`، گراف `WebSite`/`Organization`/`SoftwareApplication`، GTM |
| `client/src/utils/analytics.ts` | هلپر `track()` برای `dataLayer` |
| `client/src/store/AppProvider.tsx` | رویداد `sign_up` بعد از ثبت‌نام موفق |
| `client/src/main.tsx` | شنوندهٔ `cta_click` در SPA |
| `client/src/pages/landing-stage1/LandingPage.tsx` | لینک فوتر به صفحات محتوایی |

### سرور (سیستم)
| مسیر | تغییر |
|---|---|
| `/etc/nginx/sites-enabled/sampanote.ir` | ۳۰۱ www روی HTTP، کش `llms.txt` و `llms-full.txt` |

## ۳. مستندات

`docs/seo-geo/`: `finalization-report.md` (گزارش این فاز با نتایج تست)، `audit.md`، `implementation-plan.md`، `technical-seo.md`، `geo-aeo-strategy.md`، `content-strategy.md`، `analytics-setup.md`، `verification-report.md`، `handoff.md`، `nginx-www-443-redirect.conf`.

## ۴. تست‌های اجراشده (خلاصه)

| تست | نتیجه |
|---|---|
| بیلد سرور و کلاینت | موفق |
| ری‌استارت سرویس + `/api/health` | فعال، ۲۰۰ |
| ۱۵۵ بررسی خودکار (مسیرها، canonical، robots، feeds، JSON-LD، لینک‌ها، ریدایرکت‌ها، UAs، موبایل) | ۰ خطا |
| خزش ۲۵ URL سایت‌مپ | همه ۲۰۰، عنوان یکتا، canonical خودارجاع |
| ۸ ربات (Googlebot…Applebot) روی `/features` | همه ۲۰۰ HTML |
| ۳۰۱ `/about/` و ۳۰۱ `http://www` (IP عمومی) | موفق |
| مرورگر واقعی ۳۹۰px روی `/features`, `/pdf`, `/faq` | بدون سرریز افقی، RTL و فونت درست |
| رویداد `cta_click` روی صفحهٔ استاتیک | در `dataLayer` با `gtm.uniqueEventId` |

تست‌نشده: Rich Results Test، Lighthouse مجدد، ثبت‌نام واقعی/`sign_up` انتها-به-انتها، DebugView، ایندکس واقعی گوگل/بینگ. جزئیات و دلیل در `finalization-report.md`.

## ۵. اقدامات مالک (به ترتیب اولویت)

1. **www**: در Cloudflare رکورد `CNAME www → sampanote.ir` (DNS only) بسازید؛ سپس `certbot --nginx -d sampanote.ir -d www.sampanote.ir --expand` و نصب snippet موجود. جایگزین: رکورد Proxied + Redirect Rule در Cloudflare.
2. **Google Search Console**: بررسی تأیید Domain property (رکورد TXT از قبل در DNS هست)، ارسال `https://sampanote.ir/sitemap.xml`، درخواست ایندکس برای `/`, `/features`, `/jozve-nevisi`, `/pdf`.
3. **Bing Webmaster Tools**: Import from GSC، ارسال sitemap، بررسی AI Performance.
4. **GTM/GA4**: Triggerهای `sign_up` و `cta_click`، Key Event، گروه کانال `AI Referral` (دستورها در `analytics-setup.md`).
5. **تصمیم GPTBot**: سیاست فعلی «مجاز». مقایسهٔ دو سناریو و پیشنهاد در `finalization-report.md` بخش ۷.
6. **قیمت در Schema**: `offers` حذف شد؛ اگر قیمت پلن‌ها ثابت است، با قیمت واقعی برگردانده شود.

## ۶. کارهای فاز بعد

1. راه‌اندازی `/blog` با `BlogPosting` و انتشار تدریجی ۳ مقاله.
2. انتقال متن کامل راهنماها به منبع مشترک سرور برای ربات بدون JS.
3. تصویر واقعی محصول برای `SoftwareApplication.image` و OG اختصاصی صفحات کلیدی.
4. `/press` و `sameAs` پس از ساخت پروفایل‌های واقعی برند.
5. پایش ماهانهٔ GSC، GA4 (AI Assistant/AI Referral) و ۵ پرسش ثابت در ChatGPT/Perplexity/Gemini.

## ۷. بازگشت سریع

```bash
cd /opt/persian-notes
BK=.patch-backup-final-20261207-233817
cp $BK/server__src__seo__content.ts   server/src/seo/content.ts
cp $BK/server__src__seo__feeds.ts     server/src/seo/feeds.ts
cp $BK/server__src__seo__render.ts    server/src/seo/render.ts
cp $BK/server__src__seo__routes.ts    server/src/seo/routes.ts
cp $BK/client__index.html             client/index.html
cp $BK/nginx-sampanote.ir             /etc/nginx/sites-enabled/sampanote.ir
npm run build -w server && npm run build -w client
systemctl restart persian-notes && nginx -t && systemctl reload nginx
```

برای حذف کامل لایهٔ SEO (بازگشت به رفتار پیش از پروژه): حذف فراخوانی `registerSeoRoutes` از `server/src/app.ts` کافی است؛ مارکرها در `index.html` در این حالت همان متای صفحهٔ اصلی را سرو می‌کنند و سایت نمی‌شکند.
