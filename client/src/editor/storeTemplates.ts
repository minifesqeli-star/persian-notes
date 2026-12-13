import type { BorderSettings, PageKind } from '@/types';

/* ════════════════════════════════════════════════════════════════════════
   قالب‌های فروشگاه — قرارداد مشترک بین فروشگاه و ویرایشگر

   هر محصول «قالب صفحه» یک templateKey دارد؛ همین کلید در ویرایشگر به یک
   PageKind واقعی نگاشت می‌شود. سه قالب اختصاصی (کورنل / شبکهٔ مهندسی /
   پاسخنامه) ساختار صفحه را عوض می‌کنند، نه فقط رنگ قاب را.

   مالکیت از سرور می‌آید (StoreEntitlement)؛ این فایل فقط نگاشت است و هیچ
   قیمت یا دسترسی‌ای را محاسبه نمی‌کند.
   ════════════════════════════════════════════════════════════════════════ */

export type StorePageTemplateId = 'cornell' | 'grid' | 'exam' | 'timeline' | 'planner';

export interface StorePageTemplate {
  /** کلید محصول در فروشگاه (previewConfig.templateKey) */
  id: StorePageTemplateId;
  pageKind: PageKind;
  label: string;
  tagline: string;
  /** توضیح یک‌خطی ساختارِ صفحه (برای کارت پنل طراحی) */
  structure: string;
  accent: string;
  /** پچ پیش‌فرض قاب که همراه قالب اعمال می‌شود */
  border?: Partial<BorderSettings>;
  productSlug: string;
}

export const STORE_PAGE_TEMPLATES: StorePageTemplate[] = [
  {
    id: 'cornell',
    pageKind: 'cornell',
    label: 'کورنل',
    tagline: 'یادداشت‌برداری فعال',
    structure: 'ستون کلیدها + ناحیهٔ یادداشت + نوار خلاصه',
    accent: '#1f7396',
    productSlug: 'tpl-cornell',
  },
  {
    id: 'grid',
    pageKind: 'grid',
    label: 'شبکهٔ مهندسی',
    tagline: 'برگهٔ ۵ میلی‌متری',
    structure: 'شبکهٔ دقیق + خط‌کش بالای صفحه + مهر گوشه',
    accent: '#2f6b4f',
    productSlug: 'tpl-grid',
  },
  {
    id: 'exam',
    pageKind: 'exam',
    label: 'پاسخنامه',
    tagline: 'برگهٔ آزمون',
    structure: 'کادر هویت + نوار شمارهٔ سؤال + خط پایان',
    accent: '#7a2e2e',
    productSlug: 'tpl-exam-sheet',
  },
  {
    id: 'timeline',
    pageKind: 'timeline',
    label: 'خط زمان',
    tagline: 'تاریخ‌ها پشت سر هم',
    structure: 'ریل زمان + نقطه و شمارهٔ هر رویداد',
    accent: '#a16207',
    productSlug: 'tpl-timeline',
  },
  {
    id: 'planner',
    pageKind: 'planner',
    label: 'برنامهٔ هفتگی',
    tagline: 'هفت روز روی یک برگه',
    structure: 'هفت ردیف روز + ستون برچسب روز',
    accent: '#0f766e',
    productSlug: 'tpl-planner',
  },
];

export const STORE_PAGE_KINDS = new Set<PageKind>(STORE_PAGE_TEMPLATES.map((t) => t.pageKind));

/** محصولات قدیمی فروشگاه که هنوز کلیدهای قدیمی دارند — همان قالب واقعی
 *  ویرایشگر، تا خریدِ قبلی هم بعد از آپدیت قابل استفاده باشد. */
const LEGACY_TEMPLATE_KEYS: Record<
  string,
  { pageKind: PageKind; border?: Partial<BorderSettings>; label: string }
> = {
  university: {
    pageKind: 'framed',
    label: 'حاشیهٔ اسلیمی',
    border: { enabled: true, style: 'ornate', primaryColor: '#1e3a5f', secondaryColor: '#c5a24d' },
  },
  biology: {
    pageKind: 'blank',
    label: 'قالب مینیمال',
    border: { enabled: false, style: 'none' },
  },
  physiology: { pageKind: 'notebook', label: 'دفترچهٔ خط‌دار' },
  anatomy: {
    pageKind: 'booklet',
    label: 'قاب رنگی',
    border: { enabled: true, primaryColor: '#de1d8d', secondaryColor: '#7928ca' },
  },
  'math-equations': {
    pageKind: 'framed',
    label: 'برگهٔ نقطه‌ای',
    border: { enabled: true, style: 'minimal', primaryColor: '#1f7396', secondaryColor: '#b8d8e8' },
  },
  'exam-summary': {
    pageKind: 'framed',
    label: 'قالب مرور',
    border: { enabled: true, style: 'minimal', primaryColor: '#ff5b4f', secondaryColor: '#f2d4dc' },
  },
};

export function storeTemplateOfKey(key?: string | null): StorePageTemplate | null {
  if (!key) return null;
  return STORE_PAGE_TEMPLATES.find((t) => t.id === key) ?? null;
}

/** کلید محصول → (نوع صفحه، پچ قاب، برچسب). null یعنی این محصول قالب صفحه نیست. */
export function resolveStoreTemplateKey(key?: string | null): {
  pageKind: PageKind;
  border?: Partial<BorderSettings>;
  label: string;
} | null {
  const exclusive = storeTemplateOfKey(key);
  if (exclusive) {
    return { pageKind: exclusive.pageKind, border: exclusive.border, label: exclusive.label };
  }
  return key && LEGACY_TEMPLATE_KEYS[key] ? LEGACY_TEMPLATE_KEYS[key] : null;
}

export function isStorePageKind(kind: PageKind): boolean {
  return STORE_PAGE_KINDS.has(kind);
}
