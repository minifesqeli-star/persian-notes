import { useMemo, useState } from 'react';
import { useStore } from '@/store/StoreProvider';
import { svgToDataUri } from '@/components/editor/iconAssets';
import { storeIconPackBySlug } from '@/editor/storeIconPacks';
import {
  FilterPills,
  ProductCard,
  SearchBox,
  StoreEmpty,
} from '@/components/store/StoreBits';

/* ════════════════════════════════════════════════════════════════════════
   تب آیکون و اشکال — بسته‌های وکتوری برای FloatingLayer و درج در متن
   • فیلتر دسته + جستجو
   • شبکهٔ ۳ ستونهٔ کارت‌های بسته (هر کارت شبکهٔ نمونهٔ ۴×۳ دارد)
   ════════════════════════════════════════════════════════════════════════ */

export default function IconsTabPage() {
  const { products, loading, isOwned } = useStore();
  const [filter, setFilter] = useState('همه');
  const [query, setQuery] = useState('');
  const [openPack, setOpenPack] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  /* پک خریداری‌شده INSIDE همین سکشن قابل استفاده است: هر آیکون با یک
     کلیک به‌صورت SVG کپی می‌شود و در ویرایشگر هم در «پک‌های من» درج می‌شود */
  const copyIcon = async (key: string, svg: string) => {
    try {
      await navigator.clipboard.writeText(svg);
      setCopied(key);
      window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 1600);
    } catch {
      setCopied(null);
    }
  };

  const icons = useMemo(
    () => products.filter((product) => product.category === 'icon_shape'),
    [products]
  );

  const subCategories = useMemo(
    () => ['همه', ...Array.from(new Set(icons.map((item) => item.subCategory))).filter(Boolean)],
    [icons]
  );

  const filtered = useMemo(() => {
    const needle = query.trim();
    return icons.filter((pack) => {
      const matchesFilter = filter === 'همه' || pack.subCategory === filter;
      const matchesQuery =
        !needle ||
        pack.titleFa.includes(needle) ||
        pack.subtitleFa.includes(needle) ||
        pack.descriptionFa.includes(needle);
      return matchesFilter && matchesQuery;
    });
  }, [icons, filter, query]);

  return (
    <>
      <div className="pn-store-heading flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold tracking-tight text-ink-900 dark:text-ink-100">
            آیکون و اشکال
          </h1>
          <p className="mt-0.5 text-[0.6875rem] text-ink-500 dark:text-ink-400">
            بسته‌های آیکون و شکل وکتوری — آمادهٔ درج در متن و جدول.
          </p>
        </div>
        <SearchBox value={query} onChange={setQuery} placeholder="جستجو در آیکون‌ها…" />
      </div>

      <FilterPills options={subCategories} value={filter} onChange={setFilter} />

      {loading && !icons.length ? (
        <StoreEmpty>در حال بارگذاری…</StoreEmpty>
      ) : filtered.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => {
            const owned = isOwned(product._id);
            const pack = storeIconPackBySlug(product.slug);
            const open = openPack === product._id;
            return (
              <div key={product._id} className="space-y-2">
                <ProductCard product={product} layout="wide" />
                {owned && pack && (
                  <div className="rounded-xl bg-white p-2 shadow-card dark:bg-surface-2">
                    <button
                      type="button"
                      onClick={() => setOpenPack(open ? null : product._id)}
                      aria-expanded={open}
                      className="flex min-h-8 w-full items-center justify-between gap-2 rounded-lg bg-accent-600/8 px-2 text-[0.6875rem] font-semibold text-accent-800 transition-colors hover:bg-accent-600/15 dark:text-accent-200"
                    >
                      <span>استفاده از ۲۰ آیکون پک</span>
                      <span className="text-[0.625rem] font-bold">{open ? 'بستن' : 'باز کردن'}</span>
                    </button>
                    {open && (
                      <>
                        <p className="mt-1.5 px-1 text-[0.59375rem] leading-4 text-ink-500 dark:text-ink-400">
                          هر آیکون را بزن تا SVG همان آیکون کپی شود؛ در ویرایشگر هم
                          «افزودن → آیکون → پک‌های من» همان پک را نشان می‌دهد.
                        </p>
                        <div className="mt-1 grid grid-cols-10 gap-1">
                          {pack.items.map((item) => (
                            <button
                              key={item.key}
                              type="button"
                              title={item.name}
                              aria-label={`کپی ${item.name}`}
                              onClick={() => void copyIcon(`${pack.id}:${item.key}`, item.svg)}
                              className="flex aspect-square items-center justify-center rounded-md bg-white transition-colors hover:bg-accent-50 dark:bg-surface-3 dark:hover:bg-surface-1"
                              style={{ boxShadow: '0 0 0 1px rgba(0,0,0,0.05)' }}
                            >
                              <img src={svgToDataUri(item.svg)} alt="" width={16} height={16} draggable={false} loading="lazy" />
                            </button>
                          ))}
                        </div>
                        {copied?.startsWith(`${pack.id}:`) && (
                          <p className="mt-1 px-1 text-[0.59375rem] font-semibold text-emerald-700 dark:text-emerald-300">
                            SVG کپی شد
                          </p>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <StoreEmpty>بسته‌ای با این مشخصات پیدا نشد.</StoreEmpty>
      )}
    </>
  );
}
