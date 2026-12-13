/* ════════════════════════════════════════════════════════════════════════
   پک‌های «استایل کادر و جدول» — هر پک چند استایل جدولِ یکتا و ترند.

   ۴ پک × ۵ استایل = ۲۰ استایل تازه (در کنار ۸ استایل پایه، مجموع ۲۸).
   هر استایل یک توکن data-tstyle است؛ CSS همان توکن در index.css
   (ویرایشگر) و printCss.ts (PDF/Word) تعریف شده است، پس خروجی و
   ویرایشگر یکسان دیده می‌شوند.
   ════════════════════════════════════════════════════════════════════════ */

export type StoreTablePackId = 'paper' | 'modern' | 'bold' | 'study';

export interface StoreTableStyle {
  /** مقدار data-tstyle روی جدول */
  id: string;
  label: string;
  desc: string;
  swatch: [string, string];
  attrs: { tstyle: string | null; striped: boolean; borderless: boolean };
  /** مشخصات پیش‌نمایش کوچک کارت (همان چیزی که روی برگه می‌بینی) */
  preview: {
    head: string;
    headText: string;
    border: string;
    rowLine: string;
    striped?: boolean;
    radius?: number;
    boxShadow?: string;
  };
}

export interface StoreTablePack {
  id: StoreTablePackId;
  productSlug: string;
  label: string;
  tagline: string;
  accent: string;
  styles: StoreTableStyle[];
}

export const STORE_TABLE_PACKS: StoreTablePack[] = [
  {
    id: 'paper',
    productSlug: 'tablepack-paper',
    label: 'پک کاغذی و دفتری',
    tagline: '۵ جدول شبیه دفتر دست‌نویس',
    accent: '#a16207',
    styles: [
      {
        id: 'tp-journal',
        label: 'ژورنال',
        desc: 'خطوط آبی دفتری با سرستون کاغذی',
        swatch: ['#f8f5ec', '#1f4e79'],
        attrs: { tstyle: 'tp-journal', striped: false, borderless: false },
        preview: { head: '#f8f5ec', headText: '#1f4e79', border: '1px solid #b9cde2', rowLine: '1px solid #c9d8e6' },
      },
      {
        id: 'tp-letter',
        label: 'نامه',
        desc: 'خط پایین سرستون و خطوط ظریف نامه',
        swatch: ['#ffffff', '#7a2e2e'],
        attrs: { tstyle: 'tp-letter', striped: false, borderless: false },
        preview: { head: '#ffffff', headText: '#7a2e2e', border: '1px solid #e5d5d5', rowLine: '1px solid #eee0e0' },
      },
      {
        id: 'tp-memo',
        label: 'یادداشت اداری',
        desc: 'کادر پستی با سرستون خاکستری',
        swatch: ['#eef1f4', '#334155'],
        attrs: { tstyle: 'tp-memo', striped: false, borderless: false },
        preview: { head: '#eef1f4', headText: '#334155', border: '1px solid #cbd5e1', rowLine: '1px dashed #d7dee6' },
      },
      {
        id: 'tp-syllabus',
        label: 'برنامهٔ درس',
        desc: 'سرستون رنگی درس با ردیف‌های شماره‌دار',
        swatch: ['#e0f2fe', '#075985'],
        attrs: { tstyle: 'tp-syllabus', striped: true, borderless: false },
        preview: { head: '#e0f2fe', headText: '#075985', border: '1px solid #bae6fd', rowLine: '1px solid #dbeafe', striped: true },
      },
      {
        id: 'tp-ledger',
        label: 'دفتر حساب',
        desc: 'خطوط راهنمای سبز و ستون‌های جدا',
        swatch: ['#ecfdf5', '#166534'],
        attrs: { tstyle: 'tp-ledger', striped: false, borderless: false },
        preview: { head: '#ecfdf5', headText: '#166534', border: '1px solid #a7f3d0', rowLine: '1px solid #d1fae5' },
      },
    ],
  },
  {
    id: 'modern',
    productSlug: 'tablepack-modern',
    label: 'پک مدرن',
    tagline: '۵ استایل نرم و امروزی جدول',
    accent: '#1e3a5f',
    styles: [
      {
        id: 'tp-neo',
        label: 'نئومورفیک',
        desc: 'گوشه‌های نرم و سایهٔ ملایم',
        swatch: ['#eef2f7', '#475569'],
        attrs: { tstyle: 'tp-neo', striped: false, borderless: false },
        preview: { head: '#eef2f7', headText: '#475569', border: '1px solid #e2e8f0', rowLine: '1px solid #edf2f7', radius: 10, boxShadow: '0 2px 8px rgba(30,58,95,.10)' },
      },
      {
        id: 'tp-glass',
        label: 'شیشه‌ای',
        desc: 'پس‌زمینهٔ محو و خطوط روشن',
        swatch: ['#f0f9ff', '#0369a1'],
        attrs: { tstyle: 'tp-glass', striped: false, borderless: false },
        preview: { head: '#f0f9ff', headText: '#0369a1', border: '1px solid #e0f2fe', rowLine: '1px solid #f1f9ff', radius: 8 },
      },
      {
        id: 'tp-hairline',
        label: 'خط مویی',
        desc: 'فقط خطوط مویی افقی، بدون کادر',
        swatch: ['#ffffff', '#64748b'],
        attrs: { tstyle: 'tp-hairline', striped: false, borderless: true },
        preview: { head: '#ffffff', headText: '#64748b', border: 'none', rowLine: '1px solid #eef1f5' },
      },
      {
        id: 'tp-pill',
        label: 'قرصی',
        desc: 'سرستون قرصی و ردیف‌های منظم',
        swatch: ['#fff7ed', '#9a3412'],
        attrs: { tstyle: 'tp-pill', striped: false, borderless: false },
        preview: { head: '#fff7ed', headText: '#9a3412', border: '1px solid #ffedd5', rowLine: '1px solid #fde9d8', radius: 12 },
      },
      {
        id: 'tp-grid',
        label: 'گرید کامل',
        desc: 'شبکهٔ کامل با سرستون تیره',
        swatch: ['#111827', '#f9fafb'],
        attrs: { tstyle: 'tp-grid', striped: false, borderless: false },
        preview: { head: '#111827', headText: '#f9fafb', border: '1px solid #374151', rowLine: '1px solid #4b5563' },
      },
    ],
  },
  {
    id: 'bold',
    productSlug: 'tablepack-bold',
    label: 'پک پررنگ',
    tagline: '۵ استایل جسور برای چاپ',
    accent: '#7a2e2e',
    styles: [
      {
        id: 'tp-brutal',
        label: 'بروتالیست',
        desc: 'خط مشکی ضخیم و سرستون فولادی',
        swatch: ['#171717', '#f5f5f5'],
        attrs: { tstyle: 'tp-brutal', striped: false, borderless: false },
        preview: { head: '#171717', headText: '#f5f5f5', border: '2px solid #171717', rowLine: '2px solid #171717' },
      },
      {
        id: 'tp-ink',
        label: 'جوهری',
        desc: 'سرمه‌ای عمیق با متن سفید',
        swatch: ['#0f172a', '#e2e8f0'],
        attrs: { tstyle: 'tp-ink', striped: true, borderless: false },
        preview: { head: '#0f172a', headText: '#ffffff', border: '1px solid #1e293b', rowLine: '1px solid #334155', striped: true },
      },
      {
        id: 'tp-stamp',
        label: 'مهر',
        desc: 'کادر دوتایی شبیه مهر رسمی',
        swatch: ['#ffffff', '#7a2e2e'],
        attrs: { tstyle: 'tp-stamp', striped: false, borderless: false },
        preview: { head: '#ffffff', headText: '#7a2e2e', border: '3px double #7a2e2e', rowLine: '1px solid #e7cfcf' },
      },
      {
        id: 'tp-block',
        label: 'بلوک رنگی',
        desc: 'سرستون بلوک رنگی پر',
        swatch: ['#1f7396', '#ffffff'],
        attrs: { tstyle: 'tp-block', striped: false, borderless: false },
        preview: { head: '#1f7396', headText: '#ffffff', border: '1px solid #1a5f7d', rowLine: '1px solid #d7e7ef' },
      },
      {
        id: 'tp-signal',
        label: 'نوار سیگنال',
        desc: 'نوار رنگی بالای جدول',
        swatch: ['#fef3c7', '#92400e'],
        attrs: { tstyle: 'tp-signal', striped: false, borderless: false },
        preview: { head: '#fff7ed', headText: '#92400e', border: '1px solid #f59e0b', rowLine: '1px solid #fde68a' },
      },
    ],
  },
  {
    id: 'study',
    productSlug: 'tablepack-study',
    label: 'پک مطالعه',
    tagline: '۵ استایل برای مرور و آزمون',
    accent: '#2f6b4f',
    styles: [
      {
        id: 'tp-highlighter',
        label: 'هایلایت',
        desc: 'سرستون هایلایت زرد و ردیف‌های روشن',
        swatch: ['#fef9c3', '#713f12'],
        attrs: { tstyle: 'tp-highlighter', striped: false, borderless: false },
        preview: { head: '#fef9c3', headText: '#713f12', border: '1px solid #fde68a', rowLine: '1px solid #fef3c7' },
      },
      {
        id: 'tp-flashcard',
        label: 'فلش‌کارت',
        desc: 'کادر کرم با گوشهٔ گرد برای مرور',
        swatch: ['#fffbeb', '#92400e'],
        attrs: { tstyle: 'tp-flashcard', striped: false, borderless: false },
        preview: { head: '#fffbeb', headText: '#92400e', border: '1px solid #fde68a', rowLine: '1px solid #fef3c7', radius: 8 },
      },
      {
        id: 'tp-lecture',
        label: 'کلاس دانشگاه',
        desc: 'آکادمیک با قاعدهٔ بالا و پایین',
        swatch: ['#ffffff', '#1f2937'],
        attrs: { tstyle: 'tp-lecture', striped: false, borderless: false },
        preview: { head: '#ffffff', headText: '#1f2937', border: '1px solid #d1d5db', rowLine: '1px solid #e5e7eb' },
      },
      {
        id: 'tp-exam',
        label: 'پاسخنامه',
        desc: 'سرستون خاکستری و خطوط پاسخ',
        swatch: ['#f3f4f6', '#374151'],
        attrs: { tstyle: 'tp-exam', striped: false, borderless: false },
        preview: { head: '#f3f4f6', headText: '#374151', border: '1px solid #d1d5db', rowLine: '1px solid #e5e7eb' },
      },
      {
        id: 'tp-checklist',
        label: 'چک‌لیست',
        desc: 'ردیف‌های تیک‌دار سبز',
        swatch: ['#ecfdf5', '#065f46'],
        attrs: { tstyle: 'tp-checklist', striped: true, borderless: false },
        preview: { head: '#ecfdf5', headText: '#065f46', border: '1px solid #a7f3d0', rowLine: '1px solid #d1fae5', striped: true },
      },
    ],
  },
];

const BY_ID = new Map(STORE_TABLE_PACKS.map((p) => [p.id, p]));
const BY_SLUG = new Map(STORE_TABLE_PACKS.map((p) => [p.productSlug, p]));

export function storeTablePack(id: StoreTablePackId): StoreTablePack | undefined {
  return BY_ID.get(id);
}

export function storeTablePackBySlug(slug: string): StoreTablePack | undefined {
  return BY_SLUG.get(slug);
}

/** استایل‌های یک پک + نام پک — برای گالری «قالب آماده» جدول */
export function storeTableStyles(packId: StoreTablePackId): StoreTableStyle[] {
  return BY_ID.get(packId)?.styles ?? [];
}
