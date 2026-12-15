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

export { WIKI_ARTICLES as HELP_ARTICLES } from '../shared/guide.js';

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
    a: 'برای حفظ صفحه‌بندی از پیش‌نمایش چاپ، PDF بگیر. اگر می‌خواهی متن را جای دیگری ویرایش کنی، خروجی Word بگیر و چیدمان را دوباره بررسی کن. برای ادامهٔ کار در سمپا نوت، فایل پشتیبان ‎.pnote را نگه دار.',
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
