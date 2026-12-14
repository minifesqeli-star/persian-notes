import { useMemo, useState } from 'react';
import { useStore } from '@/store/StoreProvider';
import { useApp } from '@/store/AppProvider';
import { NewNoteModal } from '@/components/notes/NewNoteModal';
import { resolveStoreTemplateKey } from '@/editor/storeTemplates';
import type { PageKind } from '@/types';
import {
  FilterPills,
  ProductCard,
  SearchBox,
  StoreEmpty,
} from '@/components/store/StoreBits';

/* ════════════════════════════════════════════════════════════════════════
   تب قالب و حاشیه — گالری ۴ ستونهٔ عمودی A4
   فیلترهای سبک (همه · کادردار · ساده · دفترچه‌ای · اسلیمی · مدرن) + جستجو
   ════════════════════════════════════════════════════════════════════════ */

export default function TemplatesTabPage() {
  const { products, loading } = useStore();
  const { templates: contentTemplates } = useApp();
  const [filter, setFilter] = useState('همه');
  const [query, setQuery] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [templateId, setTemplateId] = useState<string | undefined>(undefined);
  const [pageKind, setPageKind] = useState<PageKind | undefined>(undefined);

  /* کادر خریداری‌شده با کلیک مستقیم همان ساختار برگه را در جزوهٔ تازه می‌سازد */
  const useInEditor = (product: { previewConfig: { templateKey?: string | null } }) => {
    const key = product.previewConfig.templateKey ?? null;
    const pageTemplate = resolveStoreTemplateKey(key);
    const template = key ? contentTemplates.find((entry) => entry.key === key) : undefined;
    setTemplateId(template?._id);
    setPageKind(template ? undefined : (pageTemplate?.pageKind ?? undefined));
    setNoteOpen(true);
  };

  const templates = useMemo(
    () => products.filter((product) => product.category === 'template_border'),
    [products]
  );

  const subCategories = useMemo(
    () =>
      ['همه', ...Array.from(new Set(templates.map((template) => template.subCategory))).filter(Boolean)],
    [templates]
  );

  /* قالب‌های اختصاصی ساختار برگه را عوض می‌کنند و بالای گالری
     نمایش داده می‌شوند تا تفاوتشان با «رنگ‌های متفاوت» دیده شود. */
  const exclusives = useMemo(
    () => templates.filter((template) => template.subCategory === 'اختصاصی'),
    [templates]
  );

  const filtered = useMemo(() => {
    const needle = query.trim();
    return templates.filter((template) => {
      const matchesFilter = filter === 'همه' || template.subCategory === filter;
      const matchesQuery =
        !needle ||
        template.titleFa.includes(needle) ||
        template.subtitleFa.includes(needle) ||
        template.descriptionFa.includes(needle);
      return matchesFilter && matchesQuery;
    });
  }, [templates, filter, query]);

  return (
    <>
      <div className="pn-store-heading flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold tracking-tight text-ink-900 dark:text-ink-100">
            قالب و حاشیه
          </h1>
          <p className="mt-0.5 text-[0.6875rem] text-ink-500 dark:text-ink-400">
            قالب‌های صفحهٔ A4 با نسبت واقعی — پس از خرید، در «طراحی صفحه» و نوار
            قالب ویرایشگر فعال می‌شوند و روی برگه‌های تازه به کار می‌روند.
          </p>
        </div>
        <SearchBox value={query} onChange={setQuery} placeholder="جستجو در قالب‌ها…" />
      </div>

      <FilterPills options={subCategories} value={filter} onChange={setFilter} />

      {filter === 'همه' && !query.trim() && exclusives.length > 0 && (
        <section className="mt-3 rounded-lg border border-accent-600/25 bg-accent-600/[0.04] p-3 dark:border-accent-400/25 dark:bg-white/[0.02]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-[0.8125rem] font-extrabold text-ink-900 dark:text-ink-100">
              اختصاصی · ساختار جدید برگه
            </h2>
            <span className="rounded-md bg-accent-600/10 px-2 py-0.5 text-[0.625rem] font-bold text-accent-800 dark:bg-accent-300/10 dark:text-accent-200">
              {exclusives.length} قالب
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {exclusives.map((product) => (
              <ProductCard key={product._id} product={product} layout="a4" onUse={useInEditor} />
            ))}
          </div>
        </section>
      )}

      {loading && !templates.length ? (
        <StoreEmpty>در حال بارگذاری…</StoreEmpty>
      ) : filtered.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((product) => (
            <ProductCard key={product._id} product={product} layout="a4" onUse={useInEditor} />
          ))}
        </div>
      ) : (
        <StoreEmpty>قالبی با این مشخصات پیدا نشد.</StoreEmpty>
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
