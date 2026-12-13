import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { storeApi } from '@/api/store';
import { invalidateOwnedStoreTemplates } from '@/hooks/useOwnedStoreTemplates';
import { setOwnedStoreSlugs } from '@/editor/storeOwnershipCache';
import { useApp } from '@/store/AppProvider';
import { faDigits } from '@/utils/fa';
import type {
  StoreCheckoutResult,
  StoreOrder,
  StorePayment,
  StoreProduct,
} from '@/types/store';

/* ════════════════════════════════════════════════════════════════════════
   Store state — یک منبع برای سبد، دارایی‌ها، پیش‌نمایش و کشوی سبد.

   • catalog + entitlements come from the API (never computed here)
   • the cart keeps SLUGS in localStorage, so a reload restores it and
     only the really-owned items are filtered out
   • one-time digital assets are bought once (quantity is always ۱)
   ════════════════════════════════════════════════════════════════════════ */

const CART_KEY = 'pn_store_cart';

interface StoreState {
  products: StoreProduct[];
  ownedProducts: StoreProduct[];
  orders: StoreOrder[];
  ownedIds: Set<string>;
  payment: StorePayment | null;
  loading: boolean;
  error: string;
  cart: StoreProduct[];
  cartCount: number;
  cartOpen: boolean;
  preview: StoreProduct | null;
  busy: boolean;
  addToCart: (product: StoreProduct) => void;
  removeFromCart: (productId: string) => void;
  isInCart: (productId: string) => boolean;
  isOwned: (productId: string) => boolean;
  openCart: () => void;
  closeCart: () => void;
  openPreview: (product: StoreProduct) => void;
  closePreview: () => void;
  refresh: () => Promise<void>;
  checkout: (couponCode?: string | null) => Promise<StoreCheckoutResult>;
  formatToman: (amount: number) => string;
}

const Ctx = createContext<StoreState | null>(null);

function readCart(): string[] {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((slug): slug is string => typeof slug === 'string')
      : [];
  } catch {
    return [];
  }
}

function writeCart(slugs: string[]) {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(slugs));
  } catch {
    /* quota/private mode — the cart simply does not survive a reload */
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const { user, toast } = useApp();
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [ownedProducts, setOwnedProducts] = useState<StoreProduct[]>([]);
  /* مالکیت برای builderهای غیرِ React (گالری استایل جدول) — اسلاگ‌ها را
     به کش ماژول می‌ریزیم تا پک‌های فروشگاه بدون خرید اعمال نشوند */
  useEffect(() => {
    setOwnedStoreSlugs(ownedProducts.map((p) => p.slug));
  }, [ownedProducts]);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [ownedIds, setOwnedIds] = useState<Set<string>>(new Set());
  const [payment, setPayment] = useState<StorePayment | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cartSlugs, setCartSlugs] = useState<string[]>(readCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [preview, setPreview] = useState<StoreProduct | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) {
      setProducts([]);
      setOwnedProducts([]);
      setOrders([]);
      setOwnedIds(new Set());
      return;
    }
    setLoading(true);
    try {
      const [catalog, mine] = await Promise.all([storeApi.catalog(), storeApi.my()]);
      setProducts(catalog.products);
      setPayment(catalog.payment);
      setOwnedProducts(mine.products);
      setOrders(mine.orders);
      setOwnedIds(new Set(mine.ownedProductIds));
      setError('');
    } catch (err) {
      setError((err as Error).message || 'بارگذاری فروشگاه انجام نشد.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  /* drop cart entries whose product disappeared or is already owned */
  useEffect(() => {
    if (!products.length) return;
    const available = new Set(products.map((product) => product.slug));
    setCartSlugs((current) => {
      const next = current.filter((slug) => available.has(slug));
      if (next.length !== current.length) writeCart(next);
      return next.length === current.length ? current : next;
    });
  }, [products]);

  const cart = useMemo(
    () =>
      cartSlugs
        .map((slug) => products.find((product) => product.slug === slug))
        .filter((product): product is StoreProduct => Boolean(product)),
    [cartSlugs, products]
  );

  const addToCart = useCallback(
    (product: StoreProduct) => {
      if (!product || product.priceToman < 0) return;
      if (ownedIds.has(product._id)) return;
      setCartSlugs((current) => {
        if (current.includes(product.slug)) return current;
        const next = [...current, product.slug];
        writeCart(next);
        return next;
      });
    },
    [ownedIds]
  );

  const removeFromCart = useCallback((productId: string) => {
    setCartSlugs((current) => {
      const target = products.find((product) => product._id === productId);
      const next = target ? current.filter((slug) => slug !== target.slug) : current;
      writeCart(next);
      return next;
    });
  }, [products]);

  const isInCart = useCallback(
    (_productId: string) => {
      const product = products.find((p) => p._id === _productId);
      return product ? cartSlugs.includes(product.slug) : false;
    },
    [cartSlugs, products]
  );

  const isOwned = useCallback((productId: string) => ownedIds.has(productId), [ownedIds]);

  const checkout = useCallback(
    async (couponCode?: string | null) => {
      const slugs = cart.map((product) => product.slug);
      if (!slugs.length) throw new Error('سبد خرید خالی است.');
      setBusy(true);
      try {
        const key = `co-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
        const result = await storeApi.checkout(slugs, couponCode?.trim() || null, key);
        /* قالب‌های تازه‌خریداری‌شده باید بی‌درنگ در ویرایشگر باز شوند؛
           کش مالکیت ویرایشگر را باطل کن تا دوباره از سرور خوانده شود. */
        invalidateOwnedStoreTemplates();
        setOwnedIds(new Set(result.ownedProductIds));
        setCartSlugs([]);
        writeCart([]);
        await refresh();
        toast(result.message, 'success');
        return result;
      } finally {
        setBusy(false);
      }
    },
    [cart, refresh, toast]
  );

  const formatToman = useCallback((amount: number) => {
    if (!amount) return 'رایگان';
    return `${faDigits(amount.toLocaleString('en-US'))} تومان`;
  }, []);

  const value = useMemo<StoreState>(
    () => ({
      products,
      ownedProducts,
      orders,
      ownedIds,
      payment,
      loading,
      error,
      cart,
      cartCount: cart.length,
      cartOpen,
      preview,
      busy,
      addToCart,
      removeFromCart,
      isInCart,
      isOwned,
      openCart: () => setCartOpen(true),
      closeCart: () => setCartOpen(false),
      openPreview: (product: StoreProduct) => setPreview(product),
      closePreview: () => setPreview(null),
      refresh,
      checkout,
      formatToman,
    }),
    [
      products, ownedProducts, orders, ownedIds, payment, loading, error, cart,
      cartOpen, preview, busy, addToCart, removeFromCart, isInCart, isOwned,
      refresh, checkout, formatToman,
    ]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): StoreState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>');
  return ctx;
}
