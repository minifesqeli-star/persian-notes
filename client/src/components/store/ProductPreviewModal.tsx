import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '@/components/ui';
import { useStore } from '@/store/StoreProvider';
import { storeApi } from '@/api/store';
import { faDigits } from '@/utils/fa';
import { ACCENT, SUCCESS, StoreArt, Swatches } from '@/components/store/StoreBits';
import {
  CheckIcon,
  CoinsIcon,
  GiftIcon,
  LockIcon,
  ShopIcon,
} from '@/components/icons';

/* ════════════════════════════════════════════════════════════════════════
   مدال پیش‌نمایش زنده + پرداخت

   ستون راست: جزئیات، چک‌لیست اقلام، کد تخفیف و دکمهٔ پرداخت
   ستون چپ : پیش‌نمایش A4 / کادر / آیکون همان محصول
   قیمت و تخفیف فقط از سرور خوانده می‌شود (هیچ محاسبه‌ای این‌جا نیست)
   ════════════════════════════════════════════════════════════════════════ */

export function ProductPreviewModal() {
  const {
    preview,
    closePreview,
    isOwned,
    isInCart,
    addToCart,
    removeFromCart,
    checkout,
    formatToman,
  } = useStore();
  const [coupon, setCoupon] = useState('');
  const [quote, setQuote] = useState<{ discountAmount: number; total: number } | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    setCoupon('');
    setQuote(null);
    setQuoteError('');
    setDone(null);
  }, [preview?._id]);

  const product = preview;
  if (!product) return null;

  const owned = isOwned(product._id);
  const inCart = isInCart(product._id);
  const free = product.priceToman === 0;
  const total = quote ? quote.total : product.priceToman;

  const applyCoupon = async () => {
    if (!coupon.trim()) return;
    setCouponBusy(true);
    setQuoteError('');
    try {
      const result = await storeApi.validateCoupon(coupon.trim(), [product.slug]);
      setQuote({ discountAmount: result.discountAmount, total: result.total });
    } catch (err) {
      setQuote(null);
      setQuoteError((err as Error).message || 'کد تخفیف اعمال نشد.');
    } finally {
      setCouponBusy(false);
    }
  };

  const buyNow = async () => {
    setBusy(true);
    setDone(null);
    try {
      if (!inCart && !owned) addToCart(product);
      const result = await checkout(quote ? coupon.trim() : null);
      setDone(result.message);
    } catch (err) {
      setDone((err as Error).message || 'پرداخت انجام نشد.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={closePreview} title={product.titleFa} wide>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        {/* ── ستون راست: جزئیات و پرداخت ────────────────────────────── */}
        <div className="min-w-0">
          {product.seasonalTag && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.625rem] font-semibold"
              style={{ color: ACCENT, backgroundColor: `${ACCENT}14` }}
            >
              <GiftIcon className="h-3 w-3" aria-hidden="true" />
              {product.seasonalTag}
            </span>
          )}
          <p className="mt-2 text-[0.8125rem] font-semibold text-ink-900 dark:text-ink-100">
            {product.subtitleFa}
          </p>
          <p className="mt-2 text-[0.75rem] leading-6 text-ink-500 dark:text-ink-400">
            {product.descriptionFa}
          </p>

          <div className="mt-4">
            <h3 className="mb-2 text-[0.75rem] font-bold text-ink-900 dark:text-ink-100">
              آنچه دریافت می‌کنید
            </h3>
            <ul className="space-y-1.5">
              {product.includedItemsFa.map((item) => (
                <li key={item} className="flex items-start gap-1.5 text-[0.75rem] text-ink-600 dark:text-ink-300">
                  <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: SUCCESS }} aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <Swatches colors={product.colorPalette} />
            <span className="text-[0.625rem] text-ink-400 dark:text-ink-500">
              {product.billingCycle === 'monthly'
                ? 'اشتراک ماهانه'
                : product.billingCycle === 'yearly'
                  ? 'اشتراک سالانه'
                  : 'خرید یک‌باره'}
            </span>
          </div>

          {product.category === 'ai_plan' || product.category === 'ai_credit' ? (
            <div className="mt-4 rounded-lg bg-surface-2 p-3 text-[0.6875rem] leading-5 text-ink-600 dark:bg-surface-1 dark:text-ink-300">
              <p className="flex items-center gap-1.5 font-medium">
                <CoinsIcon className="h-3.5 w-3.5" style={{ color: ACCENT }} aria-hidden="true" />
                پلن‌های هوش مصنوعی از صفحهٔ اشتراک فعال می‌شوند.
              </p>
              <Link
                to="/subscription"
                onClick={closePreview}
                className="mt-2 inline-flex min-h-9 items-center rounded-lg bg-accent-600 px-3 text-[0.75rem] font-semibold text-white transition-colors hover:bg-accent-700"
              >
                رفتن به صفحهٔ اشتراک
              </Link>
            </div>
          ) : owned ? (
            <div
              className="mt-4 flex items-center gap-2 rounded-lg p-3 text-[0.75rem] font-semibold"
              style={{ color: SUCCESS, backgroundColor: `${SUCCESS}12` }}
            >
              <CheckIcon className="h-4 w-4" aria-hidden="true" />
              این دارایی قبلاً خریداری شده و در ویرایشگر فعال است.
            </div>
          ) : (
            <>
              <div className="mt-4 flex items-center gap-2">
                <label className="relative block min-w-0 grow">
                  <span className="sr-only">کد تخفیف</span>
                  <input
                    value={coupon}
                    onChange={(event) => setCoupon(event.target.value)}
                    placeholder="کد تخفیف"
                    className="min-h-9 w-full rounded-lg bg-white px-3 text-[0.75rem] shadow-ring outline-none transition-[box-shadow] placeholder:text-ink-400 focus-visible:shadow-focus dark:bg-surface-1 dark:text-ink-100"
                  />
                </label>
                <button
                  type="button"
                  onClick={applyCoupon}
                  disabled={couponBusy || !coupon.trim()}
                  className="min-h-9 shrink-0 rounded-lg bg-ink-900/[0.06] px-3 text-[0.75rem] font-semibold text-ink-900 transition-colors hover:bg-ink-900/10 disabled:opacity-40 dark:bg-white/10 dark:text-ink-100"
                >
                  {couponBusy ? '…' : 'اعمال'}
                </button>
              </div>
              {quoteError && (
                <p role="alert" className="mt-1.5 text-[0.6875rem]" style={{ color: '#ff5b4f' }}>
                  {quoteError}
                </p>
              )}
            </>
          )}

          {!owned && product.category !== 'ai_plan' && product.category !== 'ai_credit' && (
            <div className="mt-4 border-t border-line pt-3">
              <div className="flex items-center justify-between text-[0.75rem] text-ink-500 dark:text-ink-400">
                <span>جمع</span>
                <span className="tabular-nums">{formatToman(product.priceToman)}</span>
              </div>
              {quote && quote.discountAmount > 0 && (
                <div className="mt-1 flex items-center justify-between text-[0.75rem]" style={{ color: SUCCESS }}>
                  <span>تخفیف</span>
                  <span className="tabular-nums">− {formatToman(quote.discountAmount)}</span>
                </div>
              )}
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[0.75rem] font-semibold text-ink-900 dark:text-ink-100">
                  مبلغ قابل پرداخت
                </span>
                <span className="text-base font-extrabold tabular-nums tracking-tight text-ink-900 dark:text-white">
                  {formatToman(total)}
                </span>
              </div>
              <button
                type="button"
                onClick={buyNow}
                disabled={busy}
                className="mt-3 min-h-10 w-full rounded-lg bg-accent-600 px-3 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-accent-700 disabled:opacity-50"
              >
                {busy ? 'در حال ثبت درخواست…' : free ? 'دریافت رایگان و فعال‌سازی' : 'ثبت درخواست خرید'}
              </button>
              {!inCart && !free && (
                <button
                  type="button"
                  onClick={() => addToCart(product)}
                  className="mt-2 min-h-9 w-full rounded-lg bg-ink-900/[0.06] px-3 text-[0.75rem] font-semibold text-ink-900 transition-colors hover:bg-ink-900/10 dark:bg-white/10 dark:text-ink-100"
                >
                  افزودن به سبد
                </button>
              )}
              {inCart && (
                <button
                  type="button"
                  onClick={() => removeFromCart(product._id)}
                  className="mt-2 min-h-9 w-full rounded-lg px-3 text-[0.75rem] font-medium text-ink-500 transition-colors hover:bg-surface-2 dark:text-ink-400"
                >
                  حذف از سبد خرید
                </button>
              )}
            </div>
          )}

          {done && (
            <p
              role="status"
              className="mt-3 rounded-lg px-3 py-2 text-[0.75rem] font-medium"
              style={{ color: SUCCESS, backgroundColor: `${SUCCESS}12` }}
            >
              {done}
            </p>
          )}
        </div>

        {/* ── ستون چپ: پیش‌نمایش زنده ────────────────────────────────── */}
        <div className="min-w-0">
          <div className="rounded-xl bg-ink-50 p-4 dark:bg-surface-1">
            <StoreArt product={product} variant="large" />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-surface-2 px-3 py-2 text-[0.625rem] text-ink-500 dark:bg-surface-1 dark:text-ink-400">
            <span className="flex items-center gap-1.5">
              <ShopIcon className="h-3 w-3" aria-hidden="true" />
پس از تأیید مدیر، در ویرایشگر فعال می‌شود
            </span>
            <span className="flex items-center gap-1">
              <LockIcon className="h-3 w-3" aria-hidden="true" />
              فقط برای حساب شما
            </span>
          </div>
          {product.itemCount > 1 && (
            <p className="mt-2 text-center text-[0.625rem] text-ink-400 dark:text-ink-500">
              شامل {faDigits(product.itemCount)} قلم
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
