# Analytics و مانیتورینگ

هیچ شناسهٔ جعلی وارد نشده است. هرجا نیاز به حساب یا تأیید مالکیت است، به‌صراحت به‌عنوان اقدام دستی آمده است.

## ۱. وضعیت موجود

- **GTM**: کانتینر `GTM-W3H3X3M3` در `client/index.html` و در صفحات محتوایی استاتیک (`server/src/seo/render.ts`) نصب است. در هر دو جا بعد از `load` + `requestIdleCallback` بارگذاری می‌شود تا با LCP رقابت نکند. `window.dataLayer` از اولین خط `<head>` وجود دارد، بنابراین رویداد زودتر از GTM از دست نمی‌رود.
- **GA4**: از طریق همان کانتینر. Measurement ID در کد نیست و در GTM تنظیم می‌شود.
- **Search Console / Bing Webmaster**: ثبت نشده‌اند (نیاز به تأیید مالکیت). رکورد TXT گوگل در DNS موجود است؛ وضعیت property باید در حساب بررسی شود.

## ۲. رویدادهای پیاده‌شده

| رویداد | کجا | پارامترها | توضیح |
|---|---|---|---|
| `sign_up` | `client/src/store/AppProvider.tsx` — بعد از `authApi.register` موفق، `setToken`، `setUser` و `loadUserData` | `method: 'email'` | تبدیل اصلی؛ در مسیر خطا هرگز اجرا نمی‌شود |
| `cta_click` | `client/src/main.tsx` (SPA) و `server/src/seo/render.ts` (صفحات استاتیک) | `cta: 'signup'` | هر کلیک روی لینک `/signup`، با یک شنوندهٔ سراسری روی `document` |

`client/src/utils/analytics.ts` فقط به `dataLayer` می‌نویسد. هیچ ایمیل، نام، عنوان جزوه یا محتوای کاربر ارسال نمی‌شود.

### جلوگیری از ثبت تکراری

- در SPA یک شنوندهٔ واحد روی `document` است، نه شنونده روی هر لینک؛ کلیک روی فرزندِ لینک هم فقط یک بار به شنونده می‌رسد.
- در صفحات استاتیک همان الگو با یک شنوندهٔ واحد در هر بار بارگذاری صفحه اجرا می‌شود.
- `sign_up` فقط در نقطهٔ موفقیت فراخوانی می‌شود و بلافاصله بعد از آن کاربر به داشبورد می‌رود؛ مسیر خطا یا تلاش دوباره رویداد نمی‌فرستد.
- در صفحات استاتیک، اگر GTM هنوز آماده نشده باشد، ناوبری ۳۰۰ میلی‌ثانیه عقب می‌افتد تا رویداد در `dataLayer` بماند و با بارگذاری کانتینر پردازش شود؛ اگر GTM آماده باشد هیچ تأخیری اعمال نمی‌شود.

## ۳. تنظیمات GTM (اقدام مالک)

1. `tagmanager.google.com` → کانتینر `GTM-W3H3X3M3`.
2. تگ **GA4 Configuration** با Measurement ID موجود (Trigger: All Pages). این تگ باید `page_view` را برای صفحات جدید هم بفرستد؛ در GTM Preview روی `/features` و `/faq` بررسی کنید.
3. Trigger از نوع **Custom Event** با نام دقیق `sign_up` → تگ GA4 Event با نام `sign_up` و پارامتر `method`.
4. Trigger دوم با نام `cta_click` → تگ GA4 Event با نام `cta_click` و پارامتر `cta`.
5. Preview: یک صفحهٔ محتوایی باز کنید، روی «ساخت حساب رایگان» کلیک کنید؛ باید `cta_click` را ببینید. برای `sign_up` با یک حساب آزمایشی ثبت‌نام کنید (روی محیط تولید حساب واقعی نسازید مگر با هماهنگی).
6. Publish نسخهٔ کانتینر.

## ۴. GA4 — Key Event

1. GA4 → Admin → Events (یا Key events).
2. `sign_up` را به‌عنوان **Key event** علامت بزنید (تبدیل اصلی).
3. `cta_click` را Key event نکنید؛ سیگنال میانی است. در صورت نیاز فقط برای تحلیل قیف استفاده شود.
4. در Reports → Engagement → Events، شمارش هر دو رویداد را بعد از ۲۴ ساعت بررسی کنید.

## ۵. GA4 — کانال ترافیک AI

GA4 از می ۲۰۲۶ یک کانال پیش‌فرض با نام **AI Assistant** دارد که وقتی referrer با فهرست دستیارهای AI مطابقت کند، medium را `ai-assistant` می‌گذارد. اول همین کانال را ببینید: Reports → Acquisition → Traffic acquisition → ستون *Session default channel group*.

برای اینکه ترافیک AI در یک گروه اختصاصی و قابل گزارش جمع شود، یک **Channel group** سفارشی بسازید:

Admin → Data display → Channel groups → Create new channel group → نام: `AI Referral`

| ترتیب | نام کانال | شرط |
|---|---|---|
| ۱ | AI Referral | Session source **contains** `chatgpt.com` |
| ۲ | AI Referral | Session source **contains** `chat.openai.com` |
| ۳ | AI Referral | Session source **contains** `perplexity` |
| ۴ | AI Referral | Session source **contains** `claude.ai` |
| ۵ | AI Referral | Session source **contains** `gemini.google.com` |
| ۶ | AI Referral | Session source **contains** `copilot.microsoft.com` |
| ۷ | AI Referral | Session source **contains** `copilot.com` |
| ۸ | AI Referral | Session source **contains** `you.com` |
| ۹ | AI Referral | Session source **contains** `deepseek.com` |
| ۱۰ | AI Referral | Session source **contains** `grok.com` |

نکات مهم برای جلوگیری از دسته‌بندی اشتباه:

- **`google.com` را اضافه نکنید.** AI Overviews و AI Mode در نتایج گوگل با referrer گوگل می‌آیند و درست‌ترین جای آن‌ها Organic Search است؛ افزودن گوگل به AI Referral، ترافیک ارگانیک را خراب می‌کند.
- **ChatGPT دو حالت دارد:** لینک‌های ChatGPT معمولاً `utm_source=chatgpt.com` دارند و referrer ممکن است حذف شود. چون فقط source اضافه می‌شود، بعضی سشن‌ها با medium خالی می‌آیند و در گزارش پیش‌فرض به Unassigned می‌روند؛ شرط «source contains» این‌ها را می‌گیرد. سشن‌های بدون referrer و بدون UTM (کپی لینک در مرورگر) قابل تفکیک نیستند و Direct می‌مانند.
- **Perplexity** گاهی با referrer و بدون UTM می‌آید؛ شرط `perplexity` هم `perplexity.ai` و هم `perplexity` را می‌گیرد.
- گروه‌های کانال سفارشی regex ندارند و به ترتیب ارزیابی می‌شوند؛ شرط‌های اختصاصی‌تر را بالا بگذارید.
- برای دیدن صفحهٔ مقصد: در گزارش، dimension دوم را **Landing page** بگذارید. این همان جایی است که مشخص می‌شود کدام صفحهٔ محتوایی در پاسخ AI نقل شده است.

## ۶. Google Search Console (اقدام مالک)

1. Property از نوع **Domain** برای `sampanote.ir`. اگر از قبل ساخته شده، رکورد TXT موجود در DNS (`google-site-verification=…`) باید تأیید را نگه دارد.
2. Settings → Sitemaps → ارسال `https://sampanote.ir/sitemap.xml`.
3. URL Inspection برای `/`, `/features`, `/jozve-nevisi`, `/pdf`.
4. پایش: Pages، Core Web Vitals، Queries برند و «جزوه نویسی فارسی»، Search appearance.
5. دوره‌ای «Page indexing → Excluded by noindex» را ببینید؛ باید فقط مسیرهای خصوصی باشند.

## ۷. Bing Webmaster Tools (اقدام مالک)

1. `bing.com/webmasters` → Add site → **Import from Google Search Console**.
2. ارسال همان sitemap و بررسی URL Inspection برای سه صفحهٔ کلیدی.
3. بخش **AI Performance**: نمایش/ارجاع در پاسخ‌های Copilot را ماهانه ثبت کنید.

## ۸. شاخص‌های پیشنهادی ماهانه

| شاخص | منبع | هدف اولیه |
|---|---|---|
| صفحات ایندکس‌شدهٔ عمومی | GSC | ۱۰۰٪ URLهای sitemap |
| کلیک/Impression برند | GSC | رشد ماهانه |
| ثبت‌نام از ورودی ارگانیک | GA4 (`sign_up` + source/medium) | رشد ماهانه |
| سشن کانال AI Assistant / AI Referral | GA4 | ثبت و رشد |
| صفحهٔ مقصد ترافیک AI | GA4 (Landing page) | شناسایی صفحات قابل استناد |
| خطاهای خزش | GSC / Bing | صفر 5xx روی صفحات عمومی |

## ۹. حریم خصوصی

- هیچ PII (ایمیل، نام، محتوای جزوه، شناسهٔ سند) در رویدادها نیست.
- IP و User-Agent توسط خود GA4 پردازش می‌شوند؛ Data retention و IP anonymization در GA4 بررسی شود.
- صفحات خصوصی `noindex` هستند و رویداد اختصاصی محتوا ندارند.
