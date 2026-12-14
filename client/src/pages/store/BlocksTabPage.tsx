import { useMemo, useState } from 'react';
import { useStore } from '@/store/StoreProvider';
import {
  FilterPills,
  ProductCard,
  SearchBox,
  StoreEmpty,
} from '@/components/store/StoreBits';

/* ════════════════════════════════════════════════════════════════════════
   تب استایل کادر و جدول — شبکهٔ ۳ ستونهٔ کارت‌های عریض
   • فیلتر دسته + جستجو
   • دایره‌های پالت رنگی برای فیلتر بر اساس تم
   ════════════════════════════════════════════════════════════════════════ */

export default function BlocksTabPage() {
  const { products, loading, isOwned } = useStore();
  const [filter, setFilter] = useState('همه');
  const [query, setQuery] = useState('');
  const [color, setColor] = useState<string | null>(null);

  const blocks = useMemo(
    () => products.filter((product) => product.category === 'block_table'),
    [products]
  );

  const subCategories = useMemo(
    () => ['همه', ...Array.from(new Set(blocks.map((block) => block.subCategory))).filter(Boolean)],
    [blocks]
  );

  const swatches = useMemo(() => {
    const unique = new Set<string>();
    blocks.forEach((block) => block.colorPalette.forEach((hex) => unique.add(hex)));
    return Array.from(unique).slice(0, 6);
  }, [blocks]);

  const filtered = useMemo(() => {
    const needle = query.trim();
    return blocks.filter((block) => {
      const matchesFilter = filter === 'همه' || block.subCategory === filter;
      const matchesColor = !color || block.colorPalette.includes(color);
      const matchesQuery =
        !needle ||
        block.titleFa.includes(needle) ||
        block.subtitleFa.includes(needle) ||
        block.descriptionFa.includes(needle);
      return matchesFilter && matchesColor && matchesQuery;
    });
  }, [blocks, filter, color, query]);

  return (
    <>
      <div className="pn-store-heading flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold tracking-tight text-ink-900 dark:text-ink-100">
            کادر و جدول
          </h1>
          <p className="mt-0.5 text-[0.6875rem] text-ink-500 dark:text-ink-400">
            بلوک‌های آموزشی TipTap؛ با یک کلیک در پنل بلوک ویرایشگر درج می‌شوند.
          </p>
        </div>
        <SearchBox value={query} onChange={setQuery} placeholder="جستجو در کادرها…" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterPills options={subCategories} value={filter} onChange={setFilter} />
        {swatches.length > 0 && (
          <div className="flex items-center gap-1.5" role="group" aria-label="فیلتر بر اساس رنگ">
            <button
              type="button"
              onClick={() => setColor(null)}
              aria-pressed={color === null}
              className={`rounded-full px-2 py-1 text-[0.625rem] font-medium transition-colors ${
                color === null
                  ? 'bg-ink-900 text-white dark:bg-white dark:text-ink-900'
                  : 'text-ink-500 hover:bg-surface-2 dark:text-ink-400'
              }`}
            >
              همهٔ رنگ‌ها
            </button>
            {swatches.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setColor(color === hex ? null : hex)}
                aria-label={`فیلتر رنگ ${hex}`}
                aria-pressed={color === hex}
                className="flex h-6 w-6 items-center justify-center rounded-full transition-transform hover:scale-110"
                style={{
                  boxShadow:
                    color === hex
                      ? `0 0 0 2px #ffffff, 0 0 0 3.5px ${hex}`
                      : '0 0 0 1px rgba(0,0,0,0.12)',
                }}
              >
                <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: hex }} />
              </button>
            ))}
          </div>
        )}
      </div>

      {loading && !blocks.length ? (
        <StoreEmpty>در حال بارگذاری…</StoreEmpty>
      ) : filtered.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => (
            <div key={product._id} className="space-y-2">
              <ProductCard product={product} layout="wide" />
              {isOwned(product._id) && (
                <p className="rounded-lg bg-accent-600/8 px-2 py-1.5 text-[0.59375rem] leading-4 text-accent-800 dark:text-accent-200">
                  {product.subCategory === 'پک کادر'
                    ? 'در ویرایشگر فعال است: «شخصی‌سازی کادر» → گالری تم‌ها → بخش همین پک؛ استایل‌های کادر آن‌جا با یک کلیک اعمال می‌شوند.'
                    : 'در ویرایشگر فعال است: روی یک جدول کلیک کن → «قالب آماده» → بخش «پک‌های استایل جدول»؛ استایل‌های همین پک آن‌جا با یک کلیک اعمال می‌شوند.'}
                </p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <StoreEmpty>کادری با این مشخصات پیدا نشد.</StoreEmpty>
      )}
    </>
  );
}
