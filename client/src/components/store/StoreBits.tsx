import { CompactSearch } from '@/components/CompactSearch';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  AltArrowLeftIcon,
  BoltIcon,
  CheckIcon,
  ChecklistIcon,
  ClockCircleIcon,
  CoinsIcon,
  CrownIcon,
  DocumentTextIcon,
  FlaskIcon,
  HeartPulseIcon,
  LayersIcon,
  LightbulbIcon,
  ListOrderedIcon,
  MedicalKitIcon,
  NotebookIcon,
  QuestionCircleIcon,
  SquareAcademicCapIcon,
  StarIcon,
  StructureIcon,
  TableIcon,
  TestTubeIcon,
} from '@/components/icons';
import type { IconComponent } from '@/components/icons';
import { useStore } from '@/store/StoreProvider';
import { svgToDataUri } from '@/components/editor/iconAssets';
import { storeIconPack } from '@/editor/storeIconPacks';
import type { StoreBadge, StoreProduct } from '@/types/store';

/* ════════════════════════════════════════════════════════════════════════
   Building blocks مشترک ویترین:

   • StoreSection — جعبهٔ بخش با هدر یکنواخت (عنوان راست، «مشاهده همه» چپ)
   • StoreArt     — پیش‌نمایش گرافیکی هر دسته (برگهٔ A4، کادر، آیکون، پلن)
   • ProductCard  — کارت یکنواخت با وضعیت‌های باهوش (سبد/خریداری‌شده/رایگان)
   • BadgeTag / Swatches — نشان و پالت رنگی معنایی
   ════════════════════════════════════════════════════════════════════════ */

export const ACCENT = '#1f7396';
export const SUCCESS = '#10b981';
export const INFO = '#6366f1';
export const BADGE = '#f59e0b';
export const DANGER = '#ff5b4f';

const ICON_GRID: IconComponent[] = [
  DocumentTextIcon,
  TableIcon,
  NotebookIcon,
  LayersIcon,
  LightbulbIcon,
  QuestionCircleIcon,
  StarIcon,
  ListOrderedIcon,
  StructureIcon,
  ClockCircleIcon,
  CoinsIcon,
  BoltIcon,
];

const BLOCK_FAMILY: Record<string, IconComponent> = {
  'کادرهای آموزشی': LightbulbIcon,
  'جداول مقایسه‌ای': TableIcon,
  'نکته و هشدار': BoltIcon,
  'تایم‌لاین و پرسش و پاسخ': ClockCircleIcon,
};

const ICON_FAMILY: Record<string, IconComponent> = {
  'آیکون‌های تحصیلی': SquareAcademicCapIcon,
  'اشکال هندسی و نمودار': StructureIcon,
  'یادداشت چسبان': NotebookIcon,
  'علمی و پزشکی': MedicalKitIcon,
};

export function StoreSection({
  title,
  href,
  actionLabel = 'مشاهده همه',
  children,
  className = '',
}: {
  title: string;
  href?: string;
  actionLabel?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl bg-white p-4 shadow-card dark:bg-surface-2 sm:p-5 ${className}`}
    >
      <header className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-[0.9375rem] font-bold tracking-tight text-ink-900 dark:text-ink-100">
          {title}
        </h2>
        {href && (
          <Link
            to={href}
            className="flex min-h-9 items-center gap-0.5 rounded-md px-1.5 text-xs font-medium text-accent-700 transition-colors hover:bg-accent-50 dark:text-accent-300 dark:hover:bg-accent-950/40"
          >
            {actionLabel}
            <AltArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

export function BadgeTag({ badge }: { badge: StoreBadge }) {
  const map: Record<StoreBadge, { label: string; color: string }> = {
    special: { label: 'ویژه', color: BADGE },
    bestseller: { label: 'پرفروش', color: ACCENT },
    discount: { label: '٪ تخفیف', color: DANGER },
    free: { label: 'رایگان', color: INFO },
  };
  const { label, color } = map[badge];
  return (
    <span
      className="inline-flex items-center rounded-full px-2 py-0.5 text-[0.625rem] font-semibold"
      style={{ color, backgroundColor: `${color}1a` }}
    >
      {label}
    </span>
  );
}

export function Swatches({ colors }: { colors: string[] }) {
  if (!colors.length) return null;
  return (
    <span className="flex items-center gap-1" aria-hidden="true">
      {colors.slice(0, 4).map((color) => (
        <span
          key={color}
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: color, boxShadow: '0 0 0 1px rgba(0,0,0,0.08)' }}
        />
      ))}
    </span>
  );
}

/** پیش‌نمایش گرافیکی محصول — همه‌چیز با CSS/SVG ساخته می‌شود تا هر کارت
 *  تصویر واقعی همان نوع دارایی را نشان دهد (نه تصویر تزئینی). */
export function StoreArt({
  product,
  variant = 'a4',
}: {
  product: StoreProduct;
  variant?: 'a4' | 'wide' | 'compact' | 'large';
}) {
  const accent = product.colorPalette[0] ?? ACCENT;
  const second = product.colorPalette[1] ?? accent;
  const kind = product.previewConfig.kind;

  const frameClass =
    variant === 'a4'
      ? 'aspect-[1/1.414] w-full'
      : variant === 'wide'
        ? 'h-28 w-full'
        : variant === 'large'
          ? 'aspect-[1/1.414] w-full max-h-[420px]'
          : 'h-24 w-full';

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden rounded-xl bg-ink-50 p-3 dark:bg-surface-1 ${frameClass}`}
    >
      {kind === 'bundle' ? (
        <BundleArt accent={accent} second={second} samples={product.previewConfig.samples ?? []} />
      ) : kind === 'icon' ? (
        <IconArt accent={accent} family={product.subCategory} templateKey={product.previewConfig.templateKey} />
      ) : kind === 'block' ? (
        <BlockArt accent={accent} samples={product.previewConfig.samples ?? []} />
      ) : kind === 'plan' || kind === 'credit' ? (
        <PlanArt accent={accent} credit={kind === 'credit'} />
      ) : (
        <SheetArt
          accent={accent}
          second={second}
          templateKey={product.previewConfig.templateKey}
        />
      )}
    </div>
  );
}

function SheetArt({
  accent,
  second,
  templateKey,
}: {
  accent: string;
  second: string;
  /** قالب‌های اختصاصی ساختار خودشان را دارند؛ پیش‌نمایش هم باید همان باشد */
  templateKey?: string | null;
}) {
  const exclusive =
    templateKey === 'cornell' ||
    templateKey === 'grid' ||
    templateKey === 'exam' ||
    templateKey === 'timeline' ||
    templateKey === 'planner';

  return (
    <div className="relative h-full w-full max-w-[74%] rounded-[3px] bg-white p-2 shadow-[0_0_0_1px_rgba(0,0,0,0.06),0_2px_8px_rgba(0,0,0,0.06)] dark:bg-surface-3">
      <div
        className={`relative h-full overflow-hidden rounded-[2px] ${exclusive ? '' : 'flex flex-col p-2'}`}
        style={{ boxShadow: `inset 0 0 0 1.5px ${accent}` }}
      >
        {templateKey === 'cornell' && (
          <>
            <div className="h-[12%] w-full" style={{ backgroundColor: `${accent}1f`, borderBottom: `1px solid ${accent}66` }} />
            <div
              className="absolute bottom-[22%] left-0 right-[34%] top-[12%]"
              style={{ backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0 6px, rgba(0,0,0,0.10) 6px 7px)' }}
            />
            <div className="absolute bottom-[22%] right-[34%] top-[12%] w-[1px]" style={{ backgroundColor: `${accent}88` }} />
            <div className="absolute bottom-0 left-0 right-0 h-[22%]" style={{ backgroundColor: `${accent}12`, borderTop: `1px solid ${accent}66` }} />
          </>
        )}

        {templateKey === 'grid' && (
          <>
            <div
              className="absolute inset-0"
              style={{
                backgroundImage:
                  'linear-gradient(to left, rgba(0,0,0,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.14) 1px, transparent 1px)',
                backgroundSize: '7px 7px',
              }}
            />
            <div className="absolute left-0 right-0 top-0 h-[10%]" style={{ backgroundColor: `${accent}18`, borderBottom: `1px solid ${accent}77` }} />
          </>
        )}

        {templateKey === 'exam' && (
          <>
            <div className="absolute left-0 right-0 top-0 h-[18%]" style={{ backgroundColor: `${accent}14`, borderBottom: `1px solid ${accent}77` }} />
            <div className="absolute bottom-[8%] right-[15%] top-[18%] w-[1px]" style={{ backgroundColor: `${accent}66` }} />
            {Array.from({ length: 6 }, (_, i) => (
              <div
                key={i}
                className="absolute right-1.5 h-[3px] w-[3px]"
                style={{ top: `${24 + i * 10}%`, backgroundColor: `${accent}99` }}
              />
            ))}
            <div className="absolute bottom-[8%] left-0 right-0 h-[1px]" style={{ backgroundColor: `${accent}66` }} />
          </>
        )}

        {templateKey === 'timeline' && (
          <>
            <div className="absolute left-0 right-0 top-0 h-[12%]" style={{ backgroundColor: `${accent}18`, borderBottom: `1px solid ${accent}77` }} />
            <div className="absolute bottom-[4%] right-[15%] top-[12%] w-[2px]" style={{ backgroundColor: `${accent}66` }} />
            {Array.from({ length: 6 }, (_, i) => (
              <div
                key={i}
                className="absolute h-[5px] w-[5px] rounded-full"
                style={{ top: `${17 + i * 12}%`, right: '13%', backgroundColor: accent }}
              />
            ))}
          </>
        )}

        {templateKey === 'planner' && (
          <>
            <div className="absolute left-0 right-0 top-0 h-[10%]" style={{ backgroundColor: `${accent}18`, borderBottom: `1px solid ${accent}77` }} />
            <div className="absolute bottom-[4%] right-[25%] top-[10%] w-[1px]" style={{ backgroundColor: `${accent}66` }} />
            {Array.from({ length: 6 }, (_, i) => (
              <div
                key={i}
                className="absolute left-[6%] right-[25%] h-[1px]"
                style={{ top: `${22 + i * 11}%`, backgroundColor: 'rgba(0,0,0,0.14)' }}
              />
            ))}
          </>
        )}

        {!exclusive && (
          <>
            <div className="h-1 w-1/2 rounded-full" style={{ backgroundColor: accent }} />
            <div className="mt-1.5 h-1 w-1/3 rounded-full" style={{ backgroundColor: second }} />
            <div className="mt-2 space-y-1">
              <div className="h-[3px] w-full rounded-full bg-ink-200 dark:bg-ink-700" />
              <div className="h-[3px] w-11/12 rounded-full bg-ink-200 dark:bg-ink-700" />
              <div className="h-[3px] w-full rounded-full bg-ink-200 dark:bg-ink-700" />
              <div className="h-[3px] w-4/5 rounded-full bg-ink-200 dark:bg-ink-700" />
            </div>
            <div className="mt-auto flex justify-center">
              <span className="h-2 w-5 rounded-t-full" style={{ backgroundColor: `${accent}55` }} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function BlockArt({ accent, samples }: { accent: string; samples: string[] }) {
  const title = samples[0] ?? 'نکته';
  return (
    <div className="w-full max-w-[88%] space-y-1.5">
      {[0, 1].map((row) => (
        <div
          key={row}
          className="rounded-md bg-white p-2 dark:bg-surface-3"
          style={{
            boxShadow: `0 0 0 1px rgba(0,0,0,0.05), inset 3px 0 0 ${row === 0 ? accent : `${accent}66`}`,
          }}
        >
          <p className="text-[0.5625rem] font-semibold" style={{ color: accent }}>
            {row === 0 ? title : (samples[1] ?? 'مرور')}
          </p>
          <div className="mt-1 space-y-0.5">
            <div className="h-[2px] w-full rounded-full bg-ink-200 dark:bg-ink-700" />
            <div className="h-[2px] w-3/4 rounded-full bg-ink-200 dark:bg-ink-700" />
          </div>
        </div>
      ))}
    </div>
  );
}

function IconArt({ accent, family, templateKey }: { accent: string; family: string; templateKey?: string | null }) {
  /* پک‌های ۲۰تایی آیکون — پیش‌نمایش با آیکون‌های واقعی خودِ پک */
  const pack = templateKey?.startsWith('iconpack:')
    ? storeIconPack(templateKey.slice('iconpack:'.length) as Parameters<typeof storeIconPack>[0])
    : undefined;
  if (pack) {
    return (
      <div className="grid w-full max-w-[92%] grid-cols-4 gap-1.5">
        {pack.items.slice(0, 12).map((item) => (
          <span
            key={item.key}
            className="flex aspect-square items-center justify-center rounded-md bg-white dark:bg-surface-3"
            style={{ boxShadow: '0 0 0 1px rgba(0,0,0,0.05)' }}
            title={item.name}
          >
            <img src={svgToDataUri(item.svg)} alt="" width={16} height={16} draggable={false} loading="lazy" />
          </span>
        ))}
      </div>
    );
  }
  const FamilyMark = ICON_FAMILY[family] ?? SquareAcademicCapIcon;
  return (
    <div className="grid w-full max-w-[92%] grid-cols-4 gap-1.5">
      {ICON_GRID.slice(0, 12).map((Icon, index) => {
        const Mark = index === 0 ? FamilyMark : Icon;
        return (
          <span
            key={index}
            className="flex aspect-square items-center justify-center rounded-md bg-white dark:bg-surface-3"
            style={{ boxShadow: '0 0 0 1px rgba(0,0,0,0.05)' }}
          >
            <Mark
              className="h-3.5 w-3.5"
              style={{ color: index % 3 === 0 ? accent : undefined }}
              aria-hidden="true"
            />
          </span>
        );
      })}
    </div>
  );
}

function BundleArt({
  accent,
  second,
  samples,
}: {
  accent: string;
  second: string;
  samples: string[];
}) {
  return (
    <div className="relative h-full w-full max-w-[86%]">
      <div
        className="absolute inset-x-4 top-1 h-full rounded-[3px] opacity-40"
        style={{ backgroundColor: second }}
      />
      <div className="absolute inset-x-2 top-2.5 h-full rounded-[3px] bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.05)] dark:bg-surface-3" />
      <div className="relative h-full rounded-[3px] bg-white p-2 shadow-[0_0_0_1px_rgba(0,0,0,0.06),0_2px_8px_rgba(0,0,0,0.08)] dark:bg-surface-3">
        <div className="flex items-start justify-between">
          <div className="h-1 w-1/2 rounded-full" style={{ backgroundColor: accent }} />
          <span
            className="rounded-full px-1 text-[0.5rem] font-semibold"
            style={{ color: accent, backgroundColor: `${accent}1a` }}
          >
            {samples[0] ?? 'بسته'}
          </span>
        </div>
        <div className="mt-1.5 grid grid-cols-4 gap-1">
          {ICON_GRID.slice(0, 8).map((Icon, index) => (
            <span
              key={index}
              className="flex aspect-square items-center justify-center rounded bg-ink-50 dark:bg-surface-2"
            >
              <Icon
                className="h-2.5 w-2.5"
                style={{ color: index % 2 === 0 ? accent : undefined }}
                aria-hidden="true"
              />
            </span>
          ))}
        </div>
        <div className="mt-1.5 space-y-0.5">
          <div className="h-[2px] w-full rounded-full bg-ink-200 dark:bg-ink-700" />
          <div className="h-[2px] w-2/3 rounded-full bg-ink-200 dark:bg-ink-700" />
        </div>
      </div>
    </div>
  );
}

function PlanArt({ accent, credit }: { accent: string; credit: boolean }) {
  return (
    <div className="relative h-full w-full max-w-[76%]">
      <div className="relative h-full rounded-[3px] bg-white p-2 shadow-[0_0_0_1px_rgba(0,0,0,0.06)] dark:bg-surface-3">
        <div
          className="flex h-full flex-col items-center justify-center rounded-[2px]"
          style={{ boxShadow: `inset 0 0 0 1px ${accent}55` }}
        >
          <span
            className="flex h-7 w-7 items-center justify-center rounded-full"
            style={{ backgroundColor: `${accent}1a`, color: accent }}
          >
            {credit ? <CoinsIcon className="h-4 w-4" aria-hidden="true" /> : <CrownIcon className="h-4 w-4" aria-hidden="true" />}
          </span>
          <div className="mt-2 w-3/4 space-y-1">
            <div className="h-[3px] w-full rounded-full bg-ink-200 dark:bg-ink-700" />
            <div className="h-[3px] w-2/3 rounded-full bg-ink-200 dark:bg-ink-700" />
            <div className="h-[3px] w-5/6 rounded-full" style={{ backgroundColor: `${accent}55` }} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** کارت یکنواخت محصول — در ویترین، تب‌ها و «خریدهای من» همین یک کارت */
export function ProductCard({
  product,
  layout = 'a4',
  rounded = 'rounded-xl',
  onUse,
}: {
  product: StoreProduct;
  layout?: 'a4' | 'wide' | 'compact';
  rounded?: string;
  /** اگر دارایی خریداری‌شده باشد، کلیک روی خودِ کادر مستقیم به کارش می‌برد */
  onUse?: (product: StoreProduct) => void;
}) {
  const { isOwned, isInCart, addToCart, openPreview, formatToman } = useStore();
  const owned = isOwned(product._id);
  const inCart = isInCart(product._id);
  const free = product.priceToman === 0;
  const usable = owned && !!onUse;
  const activate = () => (usable ? onUse(product) : openPreview(product));

  return (
    <div
      className={`group relative overflow-hidden ${rounded} bg-white shadow-card transition-[box-shadow,transform] duration-150 hover:translate-y-[-2px] hover:shadow-card-hover dark:bg-surface-2`}
    >
      <button type="button" onClick={activate} className="block w-full text-right">
        <StoreArt product={product} variant={layout === 'wide' ? 'wide' : layout === 'compact' ? 'compact' : 'a4'} />
        {usable && (
          <span className="absolute inset-0 flex items-end justify-center bg-gradient-to-t from-black/35 via-transparent to-transparent pb-3 opacity-0 transition-opacity group-hover:opacity-100">
            <span className="rounded-lg bg-white/95 px-2.5 py-1 text-[0.625rem] font-bold text-accent-800 shadow">
              استفاده در ویرایشگر
            </span>
          </span>
        )}
      </button>
      <div className="p-3.5">
        <div className="flex items-start justify-between gap-2">
          <button type="button" onClick={activate} className="min-w-0 text-right">
            <h3 className="truncate text-[0.8125rem] font-semibold tracking-tight text-ink-900 transition-colors group-hover:text-accent-700 dark:text-ink-100 dark:group-hover:text-accent-300">
              {product.titleFa}
            </h3>
          </button>
          {product.badgeType && <BadgeTag badge={product.badgeType} />}
        </div>
        <p className="mt-1 line-clamp-2 min-h-8 text-[0.6875rem] leading-5 text-ink-500 dark:text-ink-400">
          {product.subtitleFa || product.descriptionFa}
        </p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <Swatches colors={product.colorPalette} />
          {product.itemCount > 1 && (
            <span className="text-[0.625rem] text-ink-400 dark:text-ink-500">
              {product.itemCount.toLocaleString('fa-IR')} قلم
            </span>
          )}
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-[0.8125rem] font-bold tabular-nums text-ink-900 dark:text-ink-100">
            {formatToman(product.priceToman)}
          </span>
          {owned ? (
            usable ? (
              <button
                type="button"
                onClick={() => onUse(product)}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 text-[0.6875rem] font-semibold transition-colors"
                style={{ color: SUCCESS, backgroundColor: `${SUCCESS}16` }}
              >
                <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
                استفاده
              </button>
            ) : (
              <span
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[0.6875rem] font-semibold"
                style={{ color: SUCCESS, backgroundColor: `${SUCCESS}14` }}
              >
                <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
                خریداری شده
              </span>
            )
          ) : inCart ? (
            <span
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[0.6875rem] font-semibold"
              style={{ color: ACCENT, backgroundColor: `${ACCENT}14` }}
            >
              <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
              در سبد خرید
            </span>
          ) : (
            <button
              type="button"
              onClick={() => addToCart(product)}
              className={`inline-flex min-h-8 items-center rounded-lg px-2.5 text-[0.6875rem] font-semibold transition-colors ${
                free
                  ? 'bg-accent-600 text-white hover:bg-accent-700'
                  : 'bg-accent-600/10 text-accent-700 hover:bg-accent-600/20 dark:text-accent-200'
              }`}
            >
              {free ? 'دریافت رایگان' : 'افزودن به سبد'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function FilterPills({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={`rounded-lg px-2.5 py-1.5 text-[0.6875rem] font-medium transition-colors ${
            value === option
              ? 'bg-ink-900 text-white dark:bg-white dark:text-ink-900'
              : 'bg-surface-2 text-ink-600 hover:bg-surface-3 dark:bg-surface-3 dark:text-ink-300'
          }`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
}) {
  return (
    <div className="pn-store-search w-full md:max-w-[240px]">
      <CompactSearch
        onClear={() => onChange('')}
        aria-label={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="min-h-9 w-full rounded-lg bg-white px-3 text-[0.75rem] text-ink-900 shadow-ring outline-none transition-[box-shadow] placeholder:text-ink-400 focus-visible:shadow-focus dark:bg-surface-1 dark:text-ink-100 dark:placeholder:text-ink-500"
      />
    </div>
  );
}

export function StoreEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="py-14 text-center text-[0.8125rem] text-ink-500 dark:text-ink-400">{children}</div>
  );
}

/** کادر اعتبار — for credit packs the item count is a coin count */
export function CreditPill({ amount }: { amount: number }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.625rem] font-semibold"
      style={{ color: ACCENT, backgroundColor: `${ACCENT}14` }}
    >
      <CoinsIcon className="h-3 w-3" aria-hidden="true" />
      {amount.toLocaleString('fa-IR')} کوین
    </span>
  );
}

/** فهرست قابلیت‌های همان ابزار — used in heroes and in the preview panel */
export function FeatureList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <li
          key={item}
          className="flex items-start gap-1.5 text-[0.75rem] text-ink-600 dark:text-ink-300"
        >
          <ChecklistIcon
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            style={{ color: ACCENT }}
            aria-hidden="true"
          />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** تصویرسازی برگهٔ A4 + نشان AI — هیروی تب هوش مصنوعی */
export function AiSheetArt() {
  return (
    <svg
      viewBox="0 0 120 160"
      role="img"
      aria-label="برگهٔ A4 با نشان هوش مصنوعی"
      className="h-full w-auto"
    >
      <rect x="10" y="6" width="100" height="148" rx="4" fill="#ffffff" opacity="0.96" />
      <rect
        x="18"
        y="14"
        width="84"
        height="132"
        rx="2"
        fill="none"
        stroke={ACCENT}
        strokeWidth="1.4"
        opacity="0.7"
      />
      <rect x="26" y="26" width="40" height="3" rx="1.5" fill={ACCENT} />
      <rect x="26" y="34" width="60" height="3" rx="1.5" fill="#d9d9d9" />
      <rect x="26" y="42" width="52" height="3" rx="1.5" fill="#d9d9d9" />
      <rect x="26" y="50" width="58" height="3" rx="1.5" fill="#d9d9d9" />
      <rect x="26" y="72" width="68" height="30" rx="3" fill="none" stroke="#d9d9d9" />
      <rect x="26" y="110" width="44" height="3" rx="1.5" fill="#d9d9d9" />
      <rect x="26" y="118" width="56" height="3" rx="1.5" fill="#d9d9d9" />
      <circle cx="96" cy="126" r="16" fill={ACCENT} />
      <text
        x="96"
        y="131"
        textAnchor="middle"
        fontSize="11"
        fontWeight="700"
        fill="#ffffff"
        fontFamily="Sahel, Tahoma, sans-serif"
      >
        AI
      </text>
    </svg>
  );
}

/** بازیسازی آمار پلن‌ها — the three-plan strip under the AI hero */
export function PlanStrip({
  products,
  onSelectPlan,
}: {
  products: StoreProduct[];
  onSelectPlan: (product: StoreProduct) => void;
}) {
  const featuredSlug = products.find((product) => product.isFeatured)?.slug;
  const ordered = [...products].sort((a, b) => {
    const score = (product: StoreProduct) => (product.slug === featuredSlug ? 1 : 0);
    return score(a) - score(b);
  });

  return (
    <div className="grid gap-3 md:grid-cols-3">
      {ordered.map((product) => {
        const featured = product.slug === featuredSlug;
        return (
          <div
            key={product._id}
            className={`relative flex flex-col rounded-xl bg-white p-4 dark:bg-surface-2 ${
              featured
                ? 'shadow-card-accent ring-1 ring-accent-600/25'
                : 'shadow-card'
            }`}
          >
            {featured && (
              <span
                className="absolute -top-2.5 right-3 rounded-full px-2 py-0.5 text-[0.5625rem] font-bold text-white"
                style={{ backgroundColor: ACCENT }}
              >
                پیشنهاد ما
              </span>
            )}
            <p className="text-[0.75rem] font-semibold text-ink-900 dark:text-ink-100">
              {product.titleFa}
            </p>
            <p className="mt-1 min-h-8 text-[0.6875rem] leading-5 text-ink-500 dark:text-ink-400">
              {product.subtitleFa}
            </p>
            <p className="mt-2 text-lg font-extrabold tabular-nums tracking-tight text-ink-900 dark:text-white">
              {product.priceToman === 0 ? 'رایگان' : product.priceToman.toLocaleString('fa-IR')}
              {product.priceToman > 0 && (
                <span className="mr-1 text-[0.6875rem] font-medium text-ink-500 dark:text-ink-400">تومان</span>
              )}
            </p>
            <div className="mt-3">
              <FeatureList items={product.includedItemsFa.slice(0, 4)} />
            </div>
            <button
              type="button"
              onClick={() => onSelectPlan(product)}
              className={`mt-4 min-h-9 rounded-lg px-3 text-[0.75rem] font-semibold transition-colors ${
                featured
                  ? 'bg-accent-600 text-white hover:bg-accent-700'
                  : 'bg-ink-900/[0.06] text-ink-900 hover:bg-ink-900/10 dark:bg-white/10 dark:text-ink-100 dark:hover:bg-white/15'
              }`}
            >
              {product.priceToman === 0 ? 'فعال‌سازی رایگان' : 'خرید اشتراک'}
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** ابزار برگه‌های A4 برای تب قالب و حاشیه (نسبت واقعی A4 حفظ می‌شود) */
export function A4Thumb({ accent }: { accent: string }) {
  return (
    <div className="aspect-[1/1.414] w-full rounded-md bg-ink-50 p-2 dark:bg-surface-1">
      <div className="h-full rounded-[2px] bg-white p-1.5 shadow-[0_0_0_1px_rgba(0,0,0,0.05)] dark:bg-surface-3">
        <div
          className="flex h-full flex-col rounded-[1px] p-1.5"
          style={{ boxShadow: `inset 0 0 0 1px ${accent}` }}
        >
          <div className="h-[2px] w-1/2 rounded-full" style={{ backgroundColor: accent }} />
          <div className="mt-1.5 space-y-1">
            <div className="h-[2px] w-full rounded-full bg-ink-200 dark:bg-ink-700" />
            <div className="h-[2px] w-5/6 rounded-full bg-ink-200 dark:bg-ink-700" />
            <div className="h-[2px] w-full rounded-full bg-ink-200 dark:bg-ink-700" />
            <div className="h-[2px] w-3/4 rounded-full bg-ink-200 dark:bg-ink-700" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** خانوادهٔ کادر برای پیش‌نمایش زندهٔ تب کادر و جدول */
export function BlockFamilyMark({ family }: { family: string }) {
  const Mark = BLOCK_FAMILY[family] ?? LightbulbIcon;
  return <Mark className="h-3.5 w-3.5" style={{ color: ACCENT }} aria-hidden="true" />;
}

/** خانوادهٔ آیکون برای پیش‌نمایش زندهٔ تب آیکون و اشکال */
export function IconFamilyMark({ family }: { family: string }) {
  const Mark = ICON_FAMILY[family] ?? SquareAcademicCapIcon;
  return <Mark className="h-3.5 w-3.5" style={{ color: ACCENT }} aria-hidden="true" />;
}

/** آیکون کوچک دسته برای پیل‌های فیلتر */
export function FamilyIcon({ family }: { family: string }) {
  const Mark = ICON_FAMILY[family] ?? BLOCK_FAMILY[family] ?? SquareAcademicCapIcon;
  return <Mark className="h-3 w-3" aria-hidden="true" />;
}

/* keep the icon module imports used by the previews above in ONE place */
export const STORE_ICONS = {
  DocumentTextIcon, TableIcon, NotebookIcon, LayersIcon, LightbulbIcon,
  QuestionCircleIcon, StarIcon, ListOrderedIcon, StructureIcon, ClockCircleIcon,
  CoinsIcon, BoltIcon, MedicalKitIcon, TestTubeIcon, FlaskIcon,
  HeartPulseIcon, ChecklistIcon, CrownIcon,
};
