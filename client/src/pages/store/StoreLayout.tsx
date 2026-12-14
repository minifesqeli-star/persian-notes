import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useStore } from '@/store/StoreProvider';
import { ProductPreviewModal } from '@/components/store/ProductPreviewModal';
import { CartDrawer } from '@/components/store/CartDrawer';
import {
  BillIcon,
  FrameIcon,
  GiftIcon,
  ShopIcon,
  StarsIcon,
  TableIcon,
  GalleryIcon,
} from '@/components/icons';

/* ════════════════════════════════════════════════════════════════════════
   پوستهٔ فروشگاه — بالاتر از همهٔ تب‌هاست:

   • هدر: عنوان «فروشگاه» در راست | «خریدهای من» + دکمهٔ سبد در چپ
   • نوار دسته‌بندی چسبان: پنج تب آیکون‌دار (تب فعال با آبی نفتی)
   • Outlet: صفحهٔ اصلی یا یکی از تب‌های اختصاصی
   • مدال پیش‌نمایش و کشوی سبد: یک بار این‌جا، برای همهٔ تب‌ها
   ════════════════════════════════════════════════════════════════════════ */

const STORE_TABS = [
  { to: '/store/ai', label: 'هوش مصنوعی', icon: StarsIcon },
  { to: '/store/bundles', label: 'بسته‌های ویژه', icon: GiftIcon },
  { to: '/store/templates', label: 'قالب و حاشیه', icon: FrameIcon },
  { to: '/store/blocks', label: 'کادر و جدول', icon: TableIcon },
  { to: '/store/icons', label: 'آیکون و اشکال', icon: GalleryIcon },
] as const;

export default function StoreLayout() {
  const { pathname } = useLocation();
  const categories = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const row = categories.current;
    const tab = row?.querySelector('[aria-current="page"]');
    if (!row || !tab) return;
    const item = tab.getBoundingClientRect();
    const box = row.getBoundingClientRect();
    row.scrollBy({ left: item.left - box.left + (item.width - box.width) / 2 });
  }, [pathname]);
  const { cartCount, openCart } = useStore();

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-5 sm:px-6">
      {/* ── هدر فروشگاه ────────────────────────────────────────────── */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-600/10 text-accent-700 dark:bg-accent-600/20 dark:text-accent-300">
            <ShopIcon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold tracking-tight text-ink-900 dark:text-ink-100">
              فروشگاه
            </h1>
            <p className="truncate text-[0.6875rem] text-ink-500 dark:text-ink-400">
              ابزارها، قالب‌ها و قابلیت‌های هوش مصنوعی
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/store/purchases"
            className="flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-[0.75rem] font-medium text-ink-600 transition-colors hover:bg-surface-2 hover:text-ink-900 dark:text-ink-300 dark:hover:bg-surface-3 dark:hover:text-ink-100"
          >
            <BillIcon className="h-4 w-4" aria-hidden="true" />
            خریدهای من
          </Link>
          <button
            type="button"
            onClick={openCart}
            className="relative flex min-h-11 items-center gap-1.5 rounded-lg bg-ink-900 px-3 text-[0.75rem] font-semibold text-white transition-colors hover:bg-ink-700 dark:bg-white dark:text-ink-900 dark:hover:bg-surface-3"
          >
            <ShopIcon className="h-4 w-4" aria-hidden="true" />
            سبد خرید
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -left-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-600 px-1 text-[0.625rem] font-bold text-white">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* ── نوار دسته‌بندی چسبان ───────────────────────────────────── */}
      <nav
        aria-label="دسته‌بندی‌های فروشگاه"
        className="sticky top-0 z-20 -mx-4 mt-4 border-b-[0.5px] border-line bg-ink-50/85 px-4 backdrop-blur sm:-mx-6 sm:px-6 dark:bg-surface-1/85"
      >
        <ul ref={categories} className="flex gap-1 overflow-x-auto py-1">
          {STORE_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <li key={tab.to} className="shrink-0">
                <NavLink
                  to={tab.to}
                  className={({ isActive }) =>
                    `flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[0.75rem] font-medium transition-colors ${
                      isActive
                        ? 'bg-accent-600/12 text-accent-700 dark:bg-accent-600/20 dark:text-accent-200'
                        : 'text-ink-500 hover:bg-surface-2 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-surface-3 dark:hover:text-ink-100'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {tab.label}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-5 space-y-6">
        <Outlet />
      </div>

      <ProductPreviewModal />
      <CartDrawer />
    </div>
  );
}
