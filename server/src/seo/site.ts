/**
 * Server-side SEO layer — the single source of truth for what crawlers see.
 *
 * The client is a single-page bundle, so every route used to ship the same
 * homepage <head>: a help article, the FAQs and the private app all looked
 * identical to a crawler that does not execute JavaScript. This module renders
 * the real per-route <head> (title, description, canonical, robots, Open Graph,
 * JSON-LD) and the static Persian content pages, before express.static ever
 * gets a chance to answer.
 *
 * Only facts that exist in the product are stated here. Feature copy is derived
 * from the editor, export pipeline, AI panel, groups and account screens — see
 * docs/seo-geo/technical-seo.md.
 */

export const SITE = 'https://sampanote.ir';

export const BRAND = {
  nameFa: 'سمپا نوت',
  nameEn: 'Sampa Note',
  publisher: 'aghasalar.ir',
  publisherUrl: 'https://aghasalar.ir/',
  tagline: 'دفترچه و جزوه‌نویس فارسی',
} as const;

/** Signed-in / personal surfaces: never indexable, never in the sitemap. */
export const PRIVATE_PATHS = [
  '/notes',
  '/favorites',
  '/recent',
  '/trash',
  '/subjects',
  '/templates',
  '/ai-notes',
  '/settings',
  '/subscription',
  '/store',
  '/search',
  '/admin',
  '/editor/',
  '/groups',
] as const;

/** Public help articles. Keep in sync with client/src/wiki/articles.ts. */
export const HELP_ARTICLES: Array<{ id: string; title: string; summary: string }> = [
  { id: 'start', title: 'شروع سریع: از ورود تا اولین صفحه', summary: 'مسیر کوتاه ساخت حساب، ساختن جزوه، نوشتن اولین صفحه و اطمینان از ذخیره‌شدن.' },
  { id: 'notes', title: 'ساخت، دسته‌بندی و مدیریت جزوه‌ها', summary: 'ساختن جزوه، انتخاب موضوع، علاقه‌مندی، انتقال به سطل زباله و بازیابی.' },
  { id: 'editor', title: 'ویرایشگر: نوشتن، بلوک‌ها و قالب‌بندی', summary: 'منوی بلوک، ابزارهای متن، فرمول، جدول، تصویر، حالت تمرکز و بازگردانی.' },
  { id: 'pages', title: 'صفحه‌ها، قالب صفحه و طراحی جزوه', summary: 'مرز صفحه، طراحی جلد، فهرست مطالب، قاب صفحه، بازهٔ چاپ و پیش‌نمایش.' },
  { id: 'ai', title: 'هوش مصنوعی: از متن خام تا جزوهٔ ساختاریافته', summary: 'فعال‌سازی کلید شخصی، ساخت هوشمند، انتخاب نوع خروجی، پیش‌نمایش و درج امن.' },
  { id: 'subjects', title: 'موضوعات، جستجوی سراسری و علاقه‌مندی‌ها', summary: 'موضوع‌ها، جستجو در متن و عنوان، ستاره‌دار کردن و پیدا کردن سریع جزوه‌ها.' },
  { id: 'export', title: 'چاپ، PDF و Word', summary: 'خروجی گرفتن از جزوه با صفحه‌بندی، قاب‌ها و قالب اصلی؛ و نکات کیفیت خروجی.' },
  { id: 'collaboration', title: 'گروه‌ها، همکاری زنده و پیشنهادها', summary: 'ساخت گروه، دعوت عضو، جزوهٔ گروهی، نقش‌ها، حضور زنده و بازبینی پیشنهاد.' },
  { id: 'account', title: 'حساب کاربری شما', summary: 'نام نمایشی، آیدی، تصویر پروفایل، ایمیل و وضعیت ورود.' },
  { id: 'security', title: 'رمز عبور، نشست‌ها و حریم خصوصی', summary: 'تغییر رمز، باطل‌شدن نشست‌ها، خروج امن و مالکیت داده‌ها.' },
  { id: 'privacy', title: 'حریم خصوصی، مالکیت و خروجی داده', summary: 'مالکیت جزوه‌ها، بازیابی از سطل زباله، ساخت خروجی و حذف حساب.' },
  { id: 'appearance', title: 'ظاهر، فونت، قاب و کادرهای آموزشی', summary: 'تم و پالت، فونت رابط، اندازه، قاب‌ها، گوشه‌ها و استایل کادرهای آموزشی.' },
  { id: 'notifications', title: 'اعلان‌ها و محل نمایش آن‌ها', summary: 'انواع اعلان، گروه‌های قابل کنترل، محل نمایش و رفتار اعلان‌های خطا.' },
  { id: 'shortcuts', title: 'میانبرهای صفحه‌کلید و منوی اسلش', summary: 'فهرست میانبرهای ویرایش، ابزارها و حالت‌ها برای نوشتن سریع‌تر.' },
  { id: 'navigation', title: 'منوی کنار صفحه و مسیرهای برنامه', summary: 'داشبورد، جزوه‌ها، موضوعات، گروه‌ها، جستجو و تنظیمات.' },
];

/** Same questions as the landing accordion (client/src/content/faqs.ts). */
export const HOME_FAQS: Array<{ q: string; a: string }> = [
  {
    q: 'برای استفاده باید چیزی نصب کنم؟',
    a: 'نه. سمپا نوت یک برنامهٔ وب است و در همان مرورگر اجرا می‌شود؛ روی ویندوز، مک یا تبلت. فایل پشتیبان .pnote هم همیشه قابل دانلود است.',
  },
  {
    q: 'هوش مصنوعی خودش جزوه می‌سازد؟',
    a: 'نه. دستیار فقط پیش‌نویس یا پیشنهاد می‌سازد؛ تا وقتی خودت «اعمال» یا «ایجاد جزوه» را نزنی هیچ نوتی ساخته یا تغییر داده نمی‌شود. اگر مدل در دسترس نباشد، گزینه به‌جای پاسخ ساختگی غیرفعال می‌شود.',
  },
  {
    q: 'جزوه‌هایم را کس دیگری می‌بیند؟',
    a: 'جزوه‌های شخصی فقط برای صاحب حساب قابل مشاهده‌اند. اشتراک‌گذاری تنها از راه گروه‌هایی است که خودت ساخته‌ای یا عضویت فعال در آن‌ها داری.',
  },
  {
    q: 'خروجی با چیزی که در ویرایشگر می‌بینم یکی است؟',
    a: 'بله. PDF، Word، HTML و .pnote از همان صفحه‌بندی A4 ویرایشگر ساخته می‌شوند؛ حاشیه، سربرگ، پاورقی و شمارهٔ صفحه جابه‌جا نمی‌شوند.',
  },
  {
    q: 'می‌توانم جزوه‌ها و PDFهای قبلی را بیاورم؟',
    a: 'فایل .pnote به‌صورت کامل بازیابی می‌شود. PDF هم وارد می‌شود، اما تبدیل آن بهترین‌تلاش است؛ پس از import، صفحه‌های پیچیده را یک‌بار مرور کن.',
  },
  {
    q: 'اگر اشتباهی چیزی را پاک کنم چه می‌شود؟',
    a: 'نوشتن خودکار ذخیره می‌شود، نسخه‌های قبلی در تاریخچه می‌مانند و جزوهٔ حذف‌شده به سطل بازیابی می‌رود. پیش از تغییرهای دستیار هم یک نسخهٔ پشتیبان گرفته می‌شود.',
  },
  {
    q: 'برای شروع پول یا کارت بانکی لازم است؟',
    a: 'ثبت‌نام رایگان است و برای شروع هیچ پرداختی لازم نیست. کافی است حساب بسازی و اولین صفحهٔ جزوه‌ات را بنویسی.',
  },
];
