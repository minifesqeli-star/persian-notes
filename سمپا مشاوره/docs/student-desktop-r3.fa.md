# بازطراحی اختصاصی پنل دسکتاپ دانش‌آموز — R3
## روش
این پوسته همان جریان‌های واقعی و منبع دادهٔ پنل دانش‌آموز را حفظ می‌کند. نمای دسکتاپ با عرض واقعی پنجره و قابلیت اشاره‌گر دقیق فعال می‌شود (از ۱۰۲۴ پیکسل؛ تبلت فقط لمسی در همان عرض، نمای تطبیقی قبلی را دارد). در ۱۰۲۴، ۱۲۸۰، ۱۴۴۰ و ۱۹۲۰، فضای محتوایی ابتدا به کار اصلی و سپس به زمینه/جزئیات اختصاص می‌یابد. عرض فرم و متن محدود است، نه عرض جدول و تقویم. در راست‌به‌چپ ریل اصلی سمت راست، نشان انتخاب واضح، گروه‌های ناوبری ثابت، سطح سفید/خاکستری یا تیرهٔ طبیعی، رنگ بنفش اختصاصی، تایپوگرافی هستی/ساحل و Solar حفظ می‌شوند. نظم فاصله‌ها بر پایه ۴، ۸، ۱۲، ۱۶، ۲۰، ۲۴ و ۳۲ پیکسل است. هیچ معیار ساختگی، تکرار متن، نمودار غیرواقعی یا API جدید اضافه نشده است.

| صفحه | تصمیم اختصاصی |
| --- | --- |
| خانه / مسیر امروز | تمرکز روی پیشرفت روز و فعالیت بعدی؛ خلاصهٔ واقعی، جدول فعالیت و پنل جزئیات، پیگیری یکپارچه |
| گزارش روزانه | هفت روز قابل انتخاب در نوار بالا، خلاصه هدف/ثبت و جدول کامل ثبت یا ویرایش |
| گزارش هفتگی | سه سنجهٔ واقعی و میله‌های عدددار قابل انتخاب، جزئیات همان روز کنار نمودار |
| پیگیری | تب‌های وضعیت، جدول قابل مرور و جزئیات کار انتخاب‌شده |
| درس‌ها | جدول درس/مبحث و جزئیات مرتبط؛ مسیر مستقیم به روند مطالعه |
| روند مطالعه | مجموع بازه، روزهای دارای گزارش، نقشه ۶۰روزه RTL با صفر/بدون گزارش متمایز، نمودار دقیق و انتخاب روز |
| تاریخچه | فهرست نسخه‌ها و نسخهٔ انتخاب‌شده در دو ناحیه؛ بازخوانی نسخه جاری/قبلی بدون تغییر داده |
| برنامه و دریافت | سند جاری و اقدامات مشاهده/دانلود به همراه پیش‌نمایش هفت‌روزهٔ واقعی با انتخاب مستقیم روز |
| برنامه روزانه/هفتگی | انتخاب روز در فهرست، پارت‌ها در بوم مستقل؛ تقویم واقعی ۷ ستون با فعالیت، زمان و وضعیت |
| آزمون | فهرست/جست‌وجو، جزئیات نتیجه، درصد و شمارش قابل خواندن، ابزارها، تحلیل و منابع در ناحیهٔ مستقل |
| گفت‌وگو | ناوبری پایدار پیام/جلسه/آزمون، بوم مطالعهٔ پیام، جست‌وجو و سنجاق/فایل، ناحیه ارسال همیشه قابل دسترسی |
| پرونده | هویت، حقایق مطالعه و تنظیمات قابل ویرایش در گروه‌های مشخص؛ فرم‌ها با عرض خوانا و حفظ رضایت/اعتبارسنجی |
| امور مالی | وضعیت اشتراک، اقدامات و جدول سوابق واقعی؛ پرداخت، پیگیری و صفحهٔ حساس در فرم متمرکز |
| بیشتر / تنظیمات | فهرست تنظیمات و محتوای پنل، گروه‌های پایدار و کنترل‌های دسترس‌پذیر |
| پشتیبانی | فهرست درخواست‌ها و خلاصهٔ موارد بارگیری‌شده (نه شمارش جعلی کل)، گفت‌وگوی انتخابی یا فرم سؤال؛ رضایت انتقال و نگهبان پیش‌نویس بدون تغییر |

## سنجش کیفیت
- وضعیت با نوشته و آیکون/نشان مشخص می‌شود و صرفاً به رنگ متکی نیست. ترتیب حرکت با صفحه‌کلید، حلقهٔ فوکوس، زوم و بازآرایی متناسب با عرض، بزرگ‌شدن نوشته‌ها، کاهش حرکت.
- تست اپ واقعی کامپایل‌شده با دادهٔ مصنوعی و مسدودسازی همه درخواست‌های خارج از fixture؛ کنترل سرریز، ستون‌های جدول، مسیر کلی، وضعیت انتخاب، دانلودهای قابل دسترسی، عدم تغییر ناخواستهٔ داده. تست دسترسیِ لمس در تبلت و رگرسیون موبایل.
- CSS دسکتاپ به‌صورت پویا بارگذاری می‌شود، پیش‌نمایش برنامه نیز فقط در دسکتاپ بار می‌شود. هیچ دارایی تصویری جدیدی وارد نشده. بودجه‌های فعلی startup/aggregate بدون افزایش حفظ می‌شوند. Core Web Vitals در دستگاه واقعی هنوز باید اندازه‌گیری شود.
- پرداخت، ثبت گزارش، ارسال پیام، رضایت، اطلاعات پرونده، لاگین، API و حفاظت دادهٔ سرور دست‌نخورده هستند.

## مراجع
- [Apple HIG: Layout](https://developer.apple.com/design/human-interface-guidelines/layout)، [Split views](https://developer.apple.com/design/human-interface-guidelines/split-views)
- [Material canonical adaptive layouts](https://developer.android.com/develop/adaptive-apps/guides/canonical-layouts)
- [Fluent Layout](https://fluent2.microsoft.design/layout)، [Typography](https://fluent2.microsoft.design/typography)، [Color](https://fluent2.microsoft.design/color)
- [Canvas student To Do](https://community.instructure.com/en/instructure/kb/articles/662819-how-do-i-use-the-to-do-list-for-all-my-courses-in-the-list-view-dashboard-as-a-student)
- [Outlook My Day and tasks](https://support.microsoft.com/en-gb/outlook/calendar/use-my-day-with-to-do-in-outlook)
- [Carbon dashboards](https://www.carbondesignsystem.com/building-blocks/data-visualization/dashboards)، [Legends](https://www.carbondesignsystem.com/building-blocks/data-visualization/legends)، [Data table](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines)
- [USWDS step indicator](https://designsystem.digital.gov/patterns/complete-a-complex-form/progress-easily/)، [Form templates](https://designsystem.digital.gov/templates/form-templates/)، [File input](https://designsystem.digital.gov/components/file-input/)
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/)، [ARIA authoring practices](https://www.w3.org/WAI/ARIA/apg/patterns/)، [W3C directionality](https://www.w3.org/International/questions/qa-html-dir.html)
- [Web Vitals](https://web.dev/articles/vitals)
