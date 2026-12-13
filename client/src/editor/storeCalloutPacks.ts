import type { EduBlocksSettings } from '@/types';
import { DEFAULT_EDU_BLOCKS } from '@/utils/eduBlocks';

/* ════════════════════════════════════════════════════════════════════════
   پک‌های استایل کادر (کادرهای آموزشی) — ۲ پک × ۵ استایل یکتا

   هر پک یک محصول فروشگاه است (slug در productSlug)؛ فقط بعد از خرید و
   تأیید مدیر، استایل‌هایش در «شخصی‌سازی کادرهای آموزشی → گالری تم‌ها»
   قابل اعمال‌اند. تم‌های پایهٔ برنامه (EDU_PRESETS) همیشه آزادند.
   ════════════════════════════════════════════════════════════════════════ */

export type CalloutStyle = {
  key: string;
  label: string;
  desc: string;
  swatch: string[];
  settings: EduBlocksSettings;
};

export type CalloutPack = {
  id: string;
  label: string;
  model: string;
  desc: string;
  productSlug: string;
  items: CalloutStyle[];
};

const style = (overrides: Partial<EduBlocksSettings>): EduBlocksSettings => ({
  ...JSON.parse(JSON.stringify(DEFAULT_EDU_BLOCKS)),
  ...overrides,
});

export const CALLOUT_PACKS: CalloutPack[] = [
  {
    id: 'deep',
    label: 'پک کادر عمیق',
    model: 'سرمه‌ای و طلایی',
    desc: 'کادرهای پرکنتراست با نوار عنوان کامل — مناسب جزوه و خلاصهٔ درسی',
    productSlug: 'calloutpack-deep',
    items: [
      {
        key: 'deep-sapphire',
        label: 'سرمه‌ای طلایی',
        desc: 'خط ۲ پیکسلی سرمه‌ای، عنوان پررنگ و نوار طلایی لبه',
        swatch: ['#1e3a5f', '#c5a24d', '#f8f5ec'],
        settings: style({
          base: 'tinted', tint: 'strong', borderColor: '#1e3a5f', borderWidth: 2,
          radius: 8, titleBar: 'full', titleWeight: 800, shadow: 'soft',
          accentBar: 'start',
          accentColors: { definition: '#c5a24d' },
          fillColors: { definition: '#1e3a5f', summary: '#175e7d', exam: '#1e3a5f' },
        }),
      },
      {
        key: 'deep-forest',
        label: 'جنگلی آرام',
        desc: 'سبز جنگلی با عنوان یکدست و گوشه‌های ملایم',
        swatch: ['#14532d', '#86efac', '#f8f5ec'],
        settings: style({
          base: 'tinted', tint: 'strong', borderColor: '#14532d', borderWidth: 1.5,
          radius: 10, titleBar: 'full', titleWeight: 700, shadow: 'soft',
          fillColors: { definition: '#14532d', keyterm: '#0a7d4f', example: '#0a7d4f' },
        }),
      },
      {
        key: 'deep-wine',
        label: 'شرابی امتحانی',
        desc: 'قرمز شرابی با نوار کناری و سایهٔ برجسته',
        swatch: ['#7f1d1d', '#fecaca', '#f8f5ec'],
        settings: style({
          base: 'tinted', tint: 'strong', borderColor: '#7f1d1d', borderWidth: 2,
          radius: 6, titleBar: 'full', titleWeight: 800, shadow: 'raised',
          accentBar: 'start', accentColors: { definition: '#7f1d1d' },
          fillColors: { definition: '#7f1d1d', warning: '#dc2626', important: '#b45309' },
        }),
      },
      {
        key: 'deep-slate',
        label: 'سنگی چاپی',
        desc: 'خاکستری سنگی، بدون سایه و کم‌مصرف',
        swatch: ['#334155', '#cbd5e1', '#f8f5ec'],
        settings: style({
          base: 'tinted', tint: 'soft', borderColor: '#334155', borderWidth: 1,
          radius: 4, titleBar: 'soft', titleWeight: 700, shadow: 'none',
          fillColors: { definition: '#334155', summary: '#64748b' },
        }),
      },
      {
        key: 'deep-amber',
        label: 'کهربایی گرم',
        desc: 'کهربایی گرم با خطچین و عنوان درشت',
        swatch: ['#b45309', '#fde68a', '#f8f5ec'],
        settings: style({
          base: 'tinted', tint: 'strong', borderStyle: 'dashed',
          borderColor: '#b45309', borderWidth: 1.5, radius: 12,
          titleBar: 'full', titleWeight: 800, shadow: 'soft',
          fillColors: { definition: '#b45309', highlight: '#f59e0b', keyterm: '#b45309' },
        }),
      },
    ],
  },
  {
    id: 'soft',
    label: 'پک کادر نرم',
    model: 'پاستلی و مینیمال',
    desc: 'کادرهای روشن و آرام با پس‌زمینهٔ ملایم — مناسب مطالعهٔ طولانی',
    productSlug: 'calloutpack-soft',
    items: [
      {
        key: 'soft-blush',
        label: 'صورتی پاستلی',
        desc: 'پس‌زمینهٔ صورتی ملایم با خط روشن',
        swatch: ['#fce7f3', '#db2777', '#f8f5ec'],
        settings: style({
          base: 'tinted', tint: 'soft', borderColor: '#f9a8d4', borderWidth: 1,
          radius: 14, titleBar: 'soft', titleWeight: 600, shadow: 'soft',
          fillColors: { definition: '#fce7f3', summary: '#fbcfe8', keyterm: '#fce7f3' },
        }),
      },
      {
        key: 'soft-sage',
        label: 'سبز مریم‌گلی',
        desc: 'سبز مریم‌گلی با گوشه‌های گرد و بدون نوار کناری',
        swatch: ['#dcfce7', '#15803d', '#f8f5ec'],
        settings: style({
          base: 'tinted', tint: 'soft', borderColor: '#bbf7d0', borderWidth: 1,
          radius: 16, titleBar: 'soft', titleWeight: 600, shadow: 'soft',
          fillColors: { definition: '#dcfce7', summary: '#bbf7d0', example: '#dcfce7' },
        }),
      },
      {
        key: 'soft-sky',
        label: 'آبی آسمانی',
        desc: 'آبی آسمانی روشن با خط ۱ پیکسلی',
        swatch: ['#e0f2fe', '#0369a1', '#f8f5ec'],
        settings: style({
          base: 'tinted', tint: 'soft', borderColor: '#7dd3fc', borderWidth: 1,
          radius: 12, titleBar: 'soft', titleWeight: 600, shadow: 'soft',
          fillColors: { definition: '#e0f2fe', summary: '#bae6fd', keyterm: '#e0f2fe' },
        }),
      },
      {
        key: 'soft-lilac',
        label: 'یاسی ملایم',
        desc: 'یاسی روشن با نوار عنوان ملایم',
        swatch: ['#f3e8ff', '#7e22ce', '#f8f5ec'],
        settings: style({
          base: 'tinted', tint: 'soft', borderColor: '#d8b4fe', borderWidth: 1,
          radius: 14, titleBar: 'full', titleWeight: 600, shadow: 'soft',
          fillColors: { definition: '#f3e8ff', summary: '#e9d5ff', highlight: '#f3e8ff' },
        }),
      },
      {
        key: 'soft-sand',
        label: 'شنی مینیمال',
        desc: 'شنی روشن با خط نقطه‌چین ظریف',
        swatch: ['#f8f5ec', '#a16207', '#e7e0cf'],
        settings: style({
          base: 'tinted', tint: 'soft', borderStyle: 'dotted',
          borderColor: '#d6c9a8', borderWidth: 1, radius: 18,
          titleBar: 'soft', titleWeight: 500, shadow: 'soft',
          fillColors: { definition: '#f8f5ec', keyterm: '#f3edd9' },
        }),
      },
    ],
  },
];

export function calloutPackBySlug(slug: string): CalloutPack | undefined {
  return CALLOUT_PACKS.find((p) => p.productSlug === slug);
}
