/* ════════════════════════════════════════════════════════════════════════
   پک‌های آیکون فروشگاه — هر پک دقیقاً ۲۰ آیکون از یک «مدل» (ست) متفاوت.

   شش مدلِ بصریِ جدا از هم (Iconify، همه آفلاین در باندل):
     • line     — خطی نازک (Phosphor)
     • outline  — خطی ضخیم (Tabler)
     • duotone  — دوتون خط‌دار (MingCute)
     • solid    — توپر مدرن (Material Symbols)
     • color    — فلت رنگی (Fluent Emoji Flat)
     • geo      — هندسی مینیمال (Iconoir)

   مالکیت از entitlements سرور می‌آید؛ پک خریداری‌شده در پیکر آیکون
   ویرایشگر (تب «پک‌های من») و در تب آیکون فروشگاه قابل استفاده است.
   ════════════════════════════════════════════════════════════════════════ */

export type StoreIconPackId = 'line' | 'outline' | 'duotone' | 'solid' | 'color' | 'geo';

export interface StoreIconItem {
  /** نام فایل SVG (بدون پسوند) — کلید پایدار */
  key: string;
  name: string;
  svg: string;
}

export interface StoreIconPack {
  id: StoreIconPackId;
  productSlug: string;
  label: string;
  tagline: string;
  /** نام مدل/ست تصویری — برای فیلتر و توضیح */
  model: string;
  accent: string;
  items: StoreIconItem[];
}

const raw = import.meta.glob('../assets/icons/packs/*/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const FA_NAMES: Record<string, string> = {
  book: 'کتاب',
  books: 'کتاب‌ها',
  'book-open': 'کتاب باز',
  notebook: 'دفتر',
  school: 'مدرسه',
  'graduation-cap': 'کلاه فارغ‌التحصیلی',
  pencil: 'مداد',
  'pencil-simple': 'مداد ساده',
  edit: 'ویرایش',
  memo: 'یادداشت',
  lightbulb: 'لامپ',
  'light-bulb': 'لامپ',
  bulb: 'لامپ',
  brain: 'مغز',
  psychology: 'روان‌شناسی',
  calculator: 'ماشین‌حساب',
  abacus: 'چرتکه',
  flask: 'ارلن',
  'test-tube': 'لولهٔ آزمایش',
  science: 'علم',
  experiment: 'آزمایش',
  globe: 'کرهٔ زمین',
  world: 'جهان',
  calendar: 'تقویم',
  'calendar-month': 'تقویم ماه',
  clock: 'ساعت',
  schedule: 'برنامه',
  check: 'تیک',
  'check-circle': 'تیک دایره‌ای',
  'check-square': 'تیک مربعی',
  checkbox: 'چک‌باکس',
  checklist: 'چک‌لیست',
  list: 'فهرست',
  'list-check': 'فهرست تیک‌دار',
  ruler: 'خط‌کش',
  straighten: 'خط‌کش',
  scissors: 'قیچی',
  'content-cut': 'برش',
  search: 'جستجو',
  'magnifying-glass': 'ذره‌بین',
  chart: 'نمودار',
  'chart-line': 'نمودار خطی',
  'graph-up': 'نمودار صعودی',
  target: 'هدف',
  bullseye: 'هدف',
  medal: 'مدال',
  certificate: 'گواهی',
  trophy: 'جام',
  atom: 'اتم',
  clipboard: 'تختهٔ یادداشت',
  layer: 'لایه',
  box: 'جعبه',
  star: 'ستاره',
  heart: 'قلب',
  rocket: 'موشک',
  sun: 'خورشید',
  cloud: 'ابر',
  fire: 'آتش',
  moon: 'ماه',
  leaf: 'برگ',
};

function itemsOf(pack: string): StoreIconItem[] {
  return Object.entries(raw)
    .filter(([p]) => p.includes(`/packs/${pack}/`))
    .map(([p, svg]) => {
      const key = p.replace(/^.*\//, '').replace(/\.svg$/, '');
      return { key, name: FA_NAMES[key] ?? key, svg };
    })
    .sort((a, b) => a.key.localeCompare(b.key));
}

const PACK_META: Array<Omit<StoreIconPack, 'items'>> = [
  {
    id: 'line',
    productSlug: 'iconpack-line-20',
    label: 'پک خطی روشن',
    tagline: '۲۰ آیکون خط‌نازک برای جزوه',
    model: 'خطی نازک',
    accent: '#1f7396',
  },
  {
    id: 'outline',
    productSlug: 'iconpack-outline-20',
    label: 'پک خطی ضخیم',
    tagline: '۲۰ آیکون خط‌ضخیم خوانا',
    model: 'خطی ضخیم',
    accent: '#2f6b4f',
  },
  {
    id: 'duotone',
    productSlug: 'iconpack-duotone-20',
    label: 'پک دوتون',
    tagline: '۲۰ آیکون دوتون نرم',
    model: 'دوتون',
    accent: '#7c3aed',
  },
  {
    id: 'solid',
    productSlug: 'iconpack-solid-20',
    label: 'پک توپر مدرن',
    tagline: '۲۰ آیکون توپر برای سربرگ',
    model: 'توپر',
    accent: '#b45309',
  },
  {
    id: 'color',
    productSlug: 'iconpack-color-20',
    label: 'پک فلت رنگی',
    tagline: '۲۰ آیکون رنگی برای جلد',
    model: 'فلت رنگی',
    accent: '#0f766e',
  },
  {
    id: 'geo',
    productSlug: 'iconpack-geo-20',
    label: 'پک هندسی مینیمال',
    tagline: '۲۰ آیکون هندسی ساده',
    model: 'هندسی',
    accent: '#1e3a5f',
  },
];

export const STORE_ICON_PACKS: StoreIconPack[] = PACK_META.map((meta) => ({
  ...meta,
  items: itemsOf(meta.id).slice(0, 20),
}));

const BY_ID = new Map(STORE_ICON_PACKS.map((p) => [p.id, p]));
const BY_SLUG = new Map(STORE_ICON_PACKS.map((p) => [p.productSlug, p]));

export function isStoreIconPackId(v: string | null | undefined): v is StoreIconPackId {
  return !!v && BY_ID.has(v as StoreIconPackId);
}

export function storeIconPack(id: StoreIconPackId): StoreIconPack {
  return BY_ID.get(id)!;
}

export function storeIconPackBySlug(slug: string): StoreIconPack | undefined {
  return BY_SLUG.get(slug);
}

/** آیکون یک پک با کلید پایدار — برای پیش‌نمایش و درج */
export function storeIconSvg(id: StoreIconPackId, key: string): string | undefined {
  return BY_ID.get(id)?.items.find((i) => i.key === key)?.svg;
}
