import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { useStore } from '@/store/StoreProvider';
import { storeApi } from '@/api/store';
import { ACCENT, SUCCESS, StoreArt } from '@/components/store/StoreBits';
import { CloseIcon, TrashBinMinimalisticIcon } from '@/components/icons';

/* ════════════════════════════════════════════════════════════════════════
   کشوی سبد خرید — از سمت چپ (انتهای RTL) باز می‌شود تا کاربر موقعیت
   اسکرول خود را در فروشگاه از دست ندهد.

   • هدر: عنوان + تعداد اقلام + دکمهٔ بستن
   • ردیف‌ها: پیش‌نمایش کوچک، عنوان، دسته، قیمت و حذف
   • فوتر: کد تخفیف + جمع + دکمهٔ پرداخت (قیمت‌ها فقط از API)
   ════════════════════════════════════════════════════════════════════════ */

export function CartDrawer() {
  const { cartOpen, closeCart, cart, cartCount, removeFromCart, checkout, formatToman } =
    useStore();
  const [coupon, setCoupon] = useState('');
  const [quote, setQuote] = useState<{ discountAmount: number; total: number } | null>(null);
  const [couponError, setCouponError] = useState('');
  const [busy, setBusy] = useState(false);
  const [couponBusy, setCouponBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!cartOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeCart();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cartOpen, closeCart]);

  useEffect(() => {
    setQuote(null);
    setCouponError('');
    setMessage('');
  }, [cart.length]);

  const subtotal = cart.reduce((sum, product) => sum + product.priceToman, 0);
  const total = quote ? quote.total : subtotal;

  const applyCoupon = async () => {
    if (!coupon.trim() || !cart.length) return;
    setCouponBusy(true);
    setCouponError('');
    try {
      const result = await storeApi.validateCoupon(
        coupon.trim(),
        cart.map((product) => product.slug)
      );
      setQuote({ discountAmount: result.discountAmount, total: result.total });
    } catch (err) {
      setQuote(null);
      setCouponError((err as Error).message || 'کد تخفیف اعمال نشد.');
    } finally {
      setCouponBusy(false);
    }
  };

  const pay = async () => {
    setBusy(true);
    setMessage('');
    try {
      const result = await checkout(quote ? coupon.trim() : null);
      setMessage(result.message);
    } catch (err) {
      setMessage((err as Error).message || 'پرداخت انجام نشد.');
    } finally {
      setBusy(false);
    }
  };

  if (!cartOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[490]" dir="rtl">
      <button
        type="button"
        aria-label="بستن سبد خرید"
        onClick={closeCart}
        className="absolute inset-0 bg-black/30 backdrop-blur-[2px]"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="سبد خرید"
        className="absolute inset-y-0 left-0 flex w-full max-w-md flex-col bg-white shadow-popover dark:bg-surface-2"
        style={{ animation: 'pn-fade-in 0.15s ease-out' }}
      >
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-[0.9375rem] font-bold text-ink-900 dark:text-ink-100">سبد خرید</h2>
            <span
              className="rounded-full px-2 py-0.5 text-[0.625rem] font-semibold"
              style={{ color: ACCENT, backgroundColor: `${ACCENT}14` }}
            >
              {cartCount} کالا
            </span>
          </div>
          <button
            type="button"
            onClick={closeCart}
            aria-label="بستن"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-500 transition-colors hover:bg-surface-2 hover:text-ink-900 dark:hover:bg-surface-3 dark:hover:text-ink-100"
          >
            <CloseIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 grow overflow-y-auto">
          {cart.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
              <p className="text-[0.8125rem] text-ink-500 dark:text-ink-400">
                سبد خرید خالی است.
              </p>
              <button
                type="button"
                onClick={closeCart}
                className="min-h-9 rounded-lg bg-accent-600 px-3 text-[0.75rem] font-semibold text-white transition-colors hover:bg-accent-700"
              >
                ادامهٔ گشت‌وگذار در فروشگاه
              </button>
              {message && (
                <p
                  role="status"
                  className="rounded-lg px-3 py-2 text-[0.75rem] font-medium"
                  style={{ color: SUCCESS, backgroundColor: `${SUCCESS}12` }}
                >
                  {message}
                </p>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {cart.map((product) => (
                <li key={product._id} className="flex items-start gap-3 px-4 py-3">
                  <div className="w-14 shrink-0">
                    <StoreArt product={product} variant="compact" />
                  </div>
                  <div className="min-w-0 grow">
                    <p className="truncate text-[0.8125rem] font-semibold text-ink-900 dark:text-ink-100">
                      {product.titleFa}
                    </p>
                    <p className="mt-0.5 text-[0.625rem] text-ink-500 dark:text-ink-400">
                      {product.subCategory}
                    </p>
                    <p className="mt-1 text-[0.75rem] font-bold tabular-nums text-ink-900 dark:text-ink-100">
                      {formatToman(product.priceToman)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFromCart(product._id)}
                    aria-label={`حذف ${product.titleFa} از سبد`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-surface-2 hover:text-ink-900 dark:hover:bg-surface-3 dark:hover:text-ink-100"
                  >
                    <TrashBinMinimalisticIcon className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <footer className="shrink-0 border-t border-line bg-surface-1 p-4 dark:bg-surface-3">
          {cart.length > 0 && (
            <>
              <div className="flex items-center gap-2">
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
              {couponError && (
                <p role="alert" className="mt-1.5 text-[0.6875rem]" style={{ color: '#ff5b4f' }}>
                  {couponError}
                </p>
              )}

              <div className="mt-3 space-y-1">
                <div className="flex items-center justify-between text-[0.75rem] text-ink-500 dark:text-ink-400">
                  <span>جمع کل</span>
                  <span className="tabular-nums">{formatToman(subtotal)}</span>
                </div>
                {quote && quote.discountAmount > 0 && (
                  <div className="flex items-center justify-between text-[0.75rem]" style={{ color: SUCCESS }}>
                    <span>تخفیف</span>
                    <span className="tabular-nums">− {formatToman(quote.discountAmount)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[0.8125rem] font-semibold text-ink-900 dark:text-ink-100">
                    مبلغ قابل پرداخت
                  </span>
                  <span className="text-base font-extrabold tabular-nums tracking-tight text-ink-900 dark:text-white">
                    {formatToman(total)}
                  </span>
                </div>
              </div>
            </>
          )}

          {message && (
            <p
              role="status"
              className="mt-3 rounded-lg px-3 py-2 text-[0.75rem] font-medium"
              style={{ color: SUCCESS, backgroundColor: `${SUCCESS}12` }}
            >
              {message}
            </p>
          )}

          <button
            type="button"
            onClick={pay}
            disabled={busy || cart.length === 0}
            className="mt-3 min-h-10 w-full rounded-lg bg-accent-600 px-3 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-accent-700 disabled:opacity-40"
          >
            {busy ? 'در حال ثبت درخواست…' : 'ثبت درخواست خرید'}
          </button>
          <Link
            to="/store/purchases"
            onClick={closeCart}
            className="mt-2 flex min-h-9 items-center justify-center rounded-lg text-[0.75rem] font-medium text-ink-500 transition-colors hover:bg-surface-2 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-surface-3 dark:hover:text-ink-100"
          >
            مشاهدهٔ خریدهای من
          </Link>
        </footer>
      </aside>
    </div>,
    document.body
  );
}
