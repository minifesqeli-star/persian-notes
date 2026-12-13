import { useState } from 'react';
import { useStore } from '@/store/StoreProvider';
import { useApp } from '@/store/AppProvider';
import { NewNoteModal } from '@/components/notes/NewNoteModal';
import { resolveStoreTemplateKey } from '@/editor/storeTemplates';
import type { PageKind } from '@/types';
import type { StoreProduct } from '@/types/store';
import { StoreSection, ProductCard, StoreArt, BadgeTag, AiSheetArt } from '@/components/store/StoreBits';
import { ACCENT } from '@/components/store/StoreBits';
import { faDigits } from '@/utils/fa';
import { CheckIcon, StarsIcon } from '@/components/icons';

/* ════════════════════════════════════════════════════════════════════════
   صفحهٔ اصلی فروشگاه — پنج جعبهٔ پیمایشی روی هم:

   ۱) هوش مصنوعی (هیرو تیره + سه پلن)
   ۲) بسته‌های ویژه و زمستانی
   ۳) قالب و حاشیهٔ صفحهٔ A4 (شبکهٔ ۴ ستونه)
   ۴) استایل کادر و جدول (شبکهٔ ۳ ستونه)
   ۵) آیکون‌ها و اشکال (شبکهٔ ۲ ستونه)
   ════════════════════════════════════════════════════════════════════════ */

const of = (products: StoreProduct[], category: StoreProduct['category']) =>
  products.filter((product) => product.category === category);

/* قالب خریداری‌شده با کلیک روی خودِ کادر، همان ساختار برگه را در جزوهٔ تازه می‌سازد */
function useTemplateInEditor() {
  const { templates } = useApp();
  const [noteOpen, setNoteOpen] = useState(false);
  const [templateId, setTemplateId] = useState<string | undefined>(undefined);
  const [pageKind, setPageKind] = useState<PageKind | undefined>(undefined);

  const useInEditor = (product: { previewConfig: { templateKey?: string | null } }) => {
    const key = product.previewConfig.templateKey ?? null;
    const pageTemplate = resolveStoreTemplateKey(key);
    const template = key ? templates.find((entry) => entry.key === key) : undefined;
    setTemplateId(template?._id);
    setPageKind(template ? undefined : (pageTemplate?.pageKind ?? undefined));
    setNoteOpen(true);
  };

  const modal = (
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
  );

  return { useInEditor, modal };
}

export default function StorefrontPage() {
  const { products, loading, error, openPreview, addToCart, isInCart, isOwned, formatToman } = useStore();
  const { useInEditor, modal } = useTemplateInEditor();

  if (loading && !products.length) {
    return <div className="py-16 text-center text-[0.8125rem] text-ink-500">در حال بارگذاری فروشگاه…</div>;
  }
  if (error && !products.length) {
    return <div className="py-16 text-center text-[0.8125rem]" style={{ color: '#ff5b4f' }}>{error}</div>;
  }

  const plans = [...of(products, 'ai_plan'), ...of(products, 'ai_credit')];
  const bundles = of(products, 'bundle');
  const templates = of(products, 'template_border');
  const blocks = of(products, 'block_table');
  const icons = of(products, 'icon_shape');
  const featuredBundle = bundles.find((product) => product.isFeatured) ?? bundles[0];

  return (
    <>
      {/* ── ۱) هوش مصنوعی ──────────────────────────────────────────── */}
      <section className="overflow-hidden rounded-2xl bg-ink-900 text-white shadow-card dark:bg-surface-2">
        <div className="flex flex-col gap-6 p-5 sm:p-6 md:flex-row md:items-center">
          <div className="hidden h-36 shrink-0 md:block">
            <AiSheetArt />
          </div>
          <div className="min-w-0 grow">
            <p className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-white/70">
              <StarsIcon className="h-3.5 w-3.5" style={{ color: '#7cc8e8' }} aria-hidden="true" />
              دستیار مطالعه
            </p>
            <h2 className="mt-1.5 text-xl font-extrabold tracking-tight">هوش مصنوعی پرشین‌نوت</h2>
            <p className="mt-1.5 max-w-xl text-[0.8125rem] leading-6 text-white/75">
              دستیار هوشمند مطالعه و جزوه‌نویسی شما — خلاصه‌سازی خودکار، اصلاح نگارشی و ساخت جدول و فلش‌کارت از متن جزوه.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a
                href="/subscription"
                className="flex min-h-9 items-center rounded-lg bg-accent-600 px-3.5 text-[0.75rem] font-semibold text-white transition-colors hover:bg-accent-700"
              >
                فعال‌سازی رایگان
              </a>
              <a
                href="/subscription"
                className="flex min-h-9 items-center rounded-lg bg-white/10 px-3.5 text-[0.75rem] font-semibold text-white transition-colors hover:bg-white/15"
              >
                ارتقا به پرو
              </a>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 p-4 sm:p-5">
          <div className="grid gap-3 md:grid-cols-3">
            {plans.map((plan) => {
              const featured = plan.isFeatured;
              return (
                <div
                  key={plan._id}
                  className={`flex flex-col rounded-xl p-4 ${
                    featured ? 'bg-white text-ink-900 shadow-card-accent' : 'bg-white/[0.06] text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[0.75rem] font-semibold">{plan.titleFa}</p>
                    {plan.badgeType && <BadgeTag badge={plan.badgeType} />}
                  </div>
                  <p className={`mt-1 min-h-8 text-[0.6875rem] leading-5 ${featured ? 'text-ink-500' : 'text-white/65'}`}>
                    {plan.subtitleFa}
                  </p>
                  <p className="mt-2 text-lg font-extrabold tabular-nums tracking-tight">
                    {formatToman(plan.priceToman)}
                  </p>
                  <ul className="mt-2 space-y-1">
                    {plan.includedItemsFa.slice(0, 3).map((item) => (
                      <li
                        key={item}
                        className={`flex items-start gap-1.5 text-[0.6875rem] ${featured ? 'text-ink-600' : 'text-white/75'}`}
                      >
                        <CheckIcon className="mt-0.5 h-3 w-3 shrink-0" style={{ color: featured ? ACCENT : '#7cc8e8' }} aria-hidden="true" />
                        {item}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto flex gap-2 pt-3">
                    <button
                      type="button"
                      onClick={() => openPreview(plan)}
                      className={`min-h-8 flex-1 rounded-lg px-2 text-[0.6875rem] font-semibold transition-colors ${
                        featured
                          ? 'bg-accent-600 text-white hover:bg-accent-700'
                          : 'bg-white/10 text-white hover:bg-white/15'
                      }`}
                    >
                      {plan.priceToman === 0 ? 'فعال‌سازی رایگان' : 'خرید اشتراک'}
                    </button>
                    {plan.category === 'ai_credit' && (
                      <button
                        type="button"
                        onClick={() => (isInCart(plan._id) ? openPreview(plan) : addToCart(plan))}
                        className={`min-h-8 rounded-lg px-2 text-[0.6875rem] font-semibold transition-colors ${
                          isOwned(plan._id)
                            ? 'bg-white/10 text-white/60'
                            : 'bg-white/10 text-white hover:bg-white/15'
                        }`}
                      >
                        {isOwned(plan._id) ? 'خریداری شده' : isInCart(plan._id) ? 'در سبد' : 'افزودن به سبد'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── ۲) بسته‌های ویژه و زمستانی ───────────────────────────────── */}
      <StoreSection title="بسته‌های ویژه و زمستانی" href="/store/bundles">
        {featuredBundle ? (
          <FeaturedBundleCard product={featuredBundle} />
        ) : (
          <p className="py-8 text-center text-[0.75rem] text-ink-500">بسته‌ای موجود نیست.</p>
        )}
      </StoreSection>

      {/* ── ۳) قالب و حاشیهٔ A4 ───────────────────────────────────────── */}
      <StoreSection title="قالب و حاشیهٔ صفحه A4" href="/store/templates">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {templates.slice(0, 4).map((product) => (
            <ProductCard key={product._id} product={product} layout="a4" onUse={useInEditor} />
          ))}
        </div>
      </StoreSection>

      {/* ── ۴) استایل کادر و جدول ──────────────────────────────────────── */}
      <StoreSection title="استایل کادر و جدول" href="/store/blocks">
        <div className="grid gap-3 sm:grid-cols-3">
          {blocks.slice(0, 3).map((product) => (
            <ProductCard key={product._id} product={product} layout="wide" />
          ))}
        </div>
      </StoreSection>

      {/* ── ۵) آیکون‌ها و اشکال ────────────────────────────────────────── */}
      <StoreSection title="آیکون‌ها و اشکال" href="/store/icons">
        <div className="grid gap-3 sm:grid-cols-2">
          {icons.slice(0, 2).map((product) => (
            <ProductCard key={product._id} product={product} layout="wide" />
          ))}
        </div>
      </StoreSection>

      {modal}
    </>
  );
}

/** کارت بزرگ بستهٔ ویژه — پیش‌نمایش چندلایه + چک‌لیست + قیمت */
export function FeaturedBundleCard({ product }: { product: StoreProduct }) {
  const { openPreview, formatToman } = useStore();
  return (
    <div
      className="relative overflow-hidden rounded-xl p-4 sm:p-5"
      style={{
        background: 'linear-gradient(135deg, rgba(31,115,150,0.10), rgba(184,216,232,0.28))',
      }}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="w-32 shrink-0">
          <StoreArt product={product} variant="wide" />
        </div>
        <div className="min-w-0 grow">
          <div className="flex flex-wrap items-center gap-2">
            {product.seasonalTag && (
              <span
                className="rounded-full px-2 py-0.5 text-[0.625rem] font-semibold"
                style={{ color: ACCENT, backgroundColor: 'rgba(255,255,255,0.75)' }}
              >
                {product.seasonalTag}
              </span>
            )}
            {product.badgeType && <BadgeTag badge={product.badgeType} />}
          </div>
          <h3 className="mt-1.5 text-[0.9375rem] font-bold tracking-tight text-ink-900 dark:text-ink-100">
            {product.titleFa}
          </h3>
          <p className="mt-1 text-[0.75rem] leading-5 text-ink-600 dark:text-ink-300">
            {product.descriptionFa}
          </p>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
            {product.includedItemsFa.map((item) => (
              <li key={item} className="flex items-center gap-1 text-[0.6875rem] text-ink-600 dark:text-ink-300">
                <CheckIcon className="h-3 w-3" style={{ color: ACCENT }} aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-base font-extrabold tabular-nums tracking-tight text-ink-900 dark:text-white">
              {formatToman(product.priceToman)}
            </span>
            {product.originalPriceToman > product.priceToman && (
              <span className="text-[0.6875rem] text-ink-400 line-through tabular-nums dark:text-ink-500">
                {faDigits(product.originalPriceToman.toLocaleString('en-US'))}
              </span>
            )}
            <button
              type="button"
              onClick={() => openPreview(product)}
              className="min-h-9 rounded-lg bg-accent-600 px-3 text-[0.75rem] font-semibold text-white transition-colors hover:bg-accent-700"
            >
              خرید بسته
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
