import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '@/store/StoreProvider';
import { useApp } from '@/store/AppProvider';
import { NewNoteModal } from '@/components/notes/NewNoteModal';
import { FilterPills, ProductCard, SearchBox, StoreEmpty, SUCCESS } from '@/components/store/StoreBits';
import { AltArrowRightIcon } from '@/components/icons';
import { formatDate } from '@/utils/fa';
import { resolveStoreTemplateKey } from '@/editor/storeTemplates';
import type { PageKind } from '@/types';
import type { StoreProduct } from '@/types/store';

/* ════════════════════════════════════════════════════════════════════════
   خریدهای من و کتابخانهٔ دارایی‌ها

   • سربرگ + جستجو + بازگشت به فروشگاه
   • فیلتر دسته + شبکهٔ ۳ ستونهٔ دارایی‌های خریداری‌شده
   • «استفاده در جزوه جدید» — همان قالب را مستقیم در ویرایشگر باز می‌کند
   • تاریخچهٔ سفارش‌ها با مبلغ و وضعیت
   ════════════════════════════════════════════════════════════════════════ */

const CATEGORY_FILTERS: Array<{ id: string; label: string; match: (product: StoreProduct) => boolean }> = [
  { id: 'all', label: 'همه دارایی‌ها', match: () => true },
  { id: 'bundle', label: 'بسته‌ها', match: (product) => product.category === 'bundle' },
  {
    id: 'template_border',
    label: 'قالب و حاشیه',
    match: (product) => product.category === 'template_border',
  },
  { id: 'block_table', label: 'کادر و جدول', match: (product) => product.category === 'block_table' },
  { id: 'icon_shape', label: 'آیکون‌ها', match: (product) => product.category === 'icon_shape' },
];

export default function MyPurchasesPage() {
  const { ownedProducts, orders, loading, formatToman } = useStore();
  const { templates } = useApp();
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [templateId, setTemplateId] = useState<string | undefined>(undefined);
  const [pageKind, setPageKind] = useState<PageKind | undefined>(undefined);

  const filtered = useMemo(() => {
    const needle = query.trim();
    const rule = CATEGORY_FILTERS.find((entry) => entry.id === filter) ?? CATEGORY_FILTERS[0];
    return ownedProducts.filter((product) => {
      if (!rule.match(product)) return false;
      if (!needle) return true;
      return (
        product.titleFa.includes(needle) ||
        product.subtitleFa.includes(needle) ||
        product.descriptionFa.includes(needle)
      );
    });
  }, [ownedProducts, filter, query]);

  const useInEditor = (product: StoreProduct) => {
    const key = product.previewConfig.templateKey ?? null;
    /* دو نوع قالب: قالب‌های اختصاصی صفحه (pageKind) و قالب‌های محتوایی
       که در فهرست templates هستند. اولی مستقیم ساختار برگه را می‌سازد. */
    const pageTemplate = resolveStoreTemplateKey(key);
    const template = key ? templates.find((entry) => entry.key === key) : undefined;
    setTemplateId(template?._id);
    setPageKind(template ? undefined : (pageTemplate?.pageKind ?? undefined));
    setNoteOpen(true);
  };

  return (
    <>
      <div className="pn-store-heading flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Link
              to="/store"
              className="flex min-h-8 items-center gap-1 rounded-md px-1.5 text-[0.6875rem] font-medium text-ink-500 transition-colors hover:bg-surface-2 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-surface-3"
            >
              <AltArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
              بازگشت به فروشگاه
            </Link>
          </div>
          <h1 className="mt-1 text-lg font-extrabold tracking-tight text-ink-900 dark:text-ink-100">
            خریدهای من
          </h1>
          <p className="mt-0.5 text-[0.6875rem] text-ink-500 dark:text-ink-400">
            دارایی‌های خریداری‌شده در ویرایشگر فعال‌اند و هر لحظه قابل استفاده‌اند.
          </p>
        </div>
        <SearchBox value={query} onChange={setQuery} placeholder="جستجو در دارایی‌های من…" />
      </div>

      <div className="flex items-center gap-2">
        <FilterPills options={CATEGORY_FILTERS.map((entry) => entry.id)} value={filter} onChange={setFilter} />
      </div>

      {loading && !ownedProducts.length ? (
        <StoreEmpty>در حال بارگذاری…</StoreEmpty>
      ) : filtered.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => (
            <ProductCard key={product._id} product={product} layout="a4" onUse={useInEditor} />
          ))}
        </div>
      ) : (
        <StoreEmpty>
          هنوز دارایی‌ای در این دسته ندارید —{' '}
          <Link to="/store" className="font-semibold text-accent-700 dark:text-accent-300">
            گشت‌وگذار در فروشگاه
          </Link>
        </StoreEmpty>
      )}

      {orders.length > 0 && (
        <section className="rounded-2xl bg-white p-4 shadow-card dark:bg-surface-2 sm:p-5">
          <h2 className="mb-3 text-[0.9375rem] font-bold tracking-tight text-ink-900 dark:text-ink-100">
            تاریخچهٔ سفارش‌ها
          </h2>
          <ul className="divide-y divide-line">
            {orders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="text-[0.75rem] font-semibold text-ink-900 dark:text-ink-100">
                    {order.items.map((item) => item.titleFa).join('، ') || 'سفارش فروشگاه'}
                  </p>
                  <p className="mt-0.5 text-[0.625rem] text-ink-500 dark:text-ink-400">
                    {order.orderNumber} · {formatDate(order.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className="rounded-full px-2 py-0.5 text-[0.5625rem] font-semibold"
                    style={
                      order.status === 'paid'
                        ? { color: SUCCESS, backgroundColor: `${SUCCESS}14` }
                        : { color: '#f59e0b', backgroundColor: '#f59e0b1a' }
                    }
                  >
                    {order.status === 'paid'
                      ? 'تأییدشده و فعال'
                      : order.status === 'pending'
                        ? 'در انتظار بررسی مدیر'
                        : 'ردشده'}
                  </span>
                  <span className="text-[0.75rem] font-bold tabular-nums text-ink-900 dark:text-ink-100">
                    {formatToman(order.total)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <NewNoteModal
        open={noteOpen}
        onClose={() => {
          setNoteOpen(false);
          setTemplateId(undefined);
          setPageKind(undefined);
        }}
        initialTemplateId={templateId}
        initialPageKind={pageKind}
      />
    </>
  );
}
