import { createFloatingElement, type FloatingElement } from '@/components/editor/FloatingLayer';
import { pageContentBounds } from '@/editor/pageCapacity';
import type { PageKind } from '@/types';
import { strokesToPng } from './penRender';
import type { PenStroke } from './penStore';

/* ════════════════════════════════════════════════════════════════════════
   جوهر قلم — ذخیرهٔ خودکار داخل خودِ صفحه

   هر صفحه یک «شیء جوهر» دارد که در همان floatingElements صفحه می‌نشیند؛
   پس مثل هر شیء دیگری با autosave ذخیره می‌شود، با کپی/تکثیر صفحه همراه
   می‌آید و در چاپ/PDF هم رندر می‌شود. برخلاف تصویر معمولی:

     • منبع حقیقت، strokeهای برداری داخل `ink` است (پاک‌کن/واگرد/رندر
       مجدد بدون افت کیفیت روی همان‌ها کار می‌کنند)
     • `src` فقط هنگام خروجی (PDF/چاپ) از همان strokeها ساخته می‌شود،
       بنابراین سند با PNGهای سنگین پر نمی‌شود
     • خودِ ادیتور این شیء را در FloatingLayer رندر نمی‌کند؛ PenSurface
       همان برداری‌ها را زنده و شارپ می‌کشد
   ════════════════════════════════════════════════════════════════════════ */

export function isInkElement(el: FloatingElement): boolean {
  return el.penInk === true;
}

/** strokeهای ذخیره‌شدهٔ یک صفحه (۰ یا ۱ شیء جوهر) */
export function inkStrokesOf(elements: FloatingElement[] | undefined): PenStroke[] {
  const el = elements?.find(isInkElement);
  return el?.ink ?? [];
}

/**
 * لیست اشیای صفحه را با جوهر تازه برمی‌گرداند:
 * خالی → شیء جوهر حذف می‌شود، پر → همان شیء با strokeهای جدید به‌روز می‌شود.
 */
export function upsertInk(
  elements: FloatingElement[],
  strokes: PenStroke[],
  kind: PageKind = 'framed',
): FloatingElement[] {
  const others = elements.filter((el) => !isInkElement(el));
  if (strokes.length === 0) return others;
  const existing = elements.find(isInkElement);
  const box = pageContentBounds(kind);
  const ratio = box.width / box.height;
  const base = existing ?? createFloatingElement('image', 0, 0, {
    width: box.width,
    height: box.height,
    aspectRatio: ratio,
  });
  /* شناسهٔ پایدار و یکتا (شمارندهٔ float-* بعد از بارگذاری دوباره تکرار می‌شود) */
  if (!existing) {
    base.id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? `pen-ink-${crypto.randomUUID()}`
      : `pen-ink-${Date.now().toString(36)}`;
  }
  return [
    ...others,
    {
      ...base,
      type: 'image',
      x: 0,
      y: 0,
      width: box.width,
      height: box.height,
      aspectRatio: ratio,
      rotation: 0,
      borderRadius: 0,
      opacity: 1,
      filter: '',
      shadow: false,
      isNew: false,
      src: '',
      penInk: true,
      ink: strokes,
    },
  ];
}

/** رونوشتِ آمادهٔ خروجی: PNG هر شیء جوهر را از strokeهایش می‌سازد */
export function withRasterizedInk(elements: FloatingElement[]): FloatingElement[] {
  return elements.map((el) => {
    if (!el.penInk) return el;
    const ink = el.ink ?? [];
    return {
      ...el,
      src: ink.length
        ? strokesToPng(ink)
        : '',
    };
  });
}
