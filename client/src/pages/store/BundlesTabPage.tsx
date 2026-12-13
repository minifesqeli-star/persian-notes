import { useMemo, useState } from 'react';
import { useStore } from '@/store/StoreProvider';
import { FilterPills, ProductCard, StoreEmpty } from '@/components/store/StoreBits';
import { FeaturedBundleCard } from '@/pages/store/StorefrontPage';

/* ════════════════════════════════════════════════════════════════════════
   تب بسته‌های ویژه
   • پیل‌های زیرمجموعه: همه · فصلی و مناسبتی · پزشکی · مهندسی · کنکور
   • کارت هیرو مناسبتی (بزرگ‌ترین بستهٔ ویژه)
   • شبکهٔ ۳ ستونهٔ بسته‌های رشته‌ای
   ════════════════════════════════════════════════════════════════════════ */

export default function BundlesTabPage() {
  const { products, loading } = useStore();
  const [filter, setFilter] = useState('همه بسته‌ها');

  const bundles = useMemo(
    () => products.filter((product) => product.category === 'bundle'),
    [products]
  );

  const subCategories = useMemo(() => {
    const unique = Array.from(new Set(bundles.map((bundle) => bundle.subCategory))).filter(Boolean);
    return ['همه بسته‌ها', ...unique];
  }, [bundles]);

  const filtered = useMemo(() => {
    if (filter === 'همه بسته‌ها') return bundles;
    return bundles.filter((bundle) => bundle.subCategory === filter);
  }, [bundles, filter]);

  const hero = useMemo(
    () => filtered.find((bundle) => bundle.isFeatured) ?? filtered[0],
    [filtered]
  );
  const grid = filtered.filter((bundle) => bundle._id !== hero?._id);

  if (loading && !bundles.length) {
    return <p className="py-16 text-center text-[0.8125rem] text-ink-500">در حال بارگذاری…</p>;
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-extrabold tracking-tight text-ink-900 dark:text-ink-100">
          بسته‌های ویژه
        </h1>
        <FilterPills options={subCategories} value={filter} onChange={setFilter} />
      </div>

      {hero && <FeaturedBundleCard product={hero} />}

      {grid.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {grid.map((product) => (
            <ProductCard key={product._id} product={product} layout="a4" />
          ))}
        </div>
      ) : !hero ? (
        <StoreEmpty>در این دسته‌بندی بسته‌ای موجود نیست.</StoreEmpty>
      ) : null}
    </>
  );
}
