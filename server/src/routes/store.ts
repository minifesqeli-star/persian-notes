import { Router } from 'express';
import { StoreProduct } from '../models/StoreProduct.js';
import { StoreOrder } from '../models/StoreOrder.js';
import { Coupon } from '../models/Coupon.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
import { paymentInstructions } from '../services/billing/orders.js';
import {
  grantProducts,
  ownedProductIds,
  toOrderView,
  productsOfOrder,
} from '../services/store/entitlements.js';

/* ════════════════════════════════════════════════════════════════════════
   فروشگاه — catalog, entitlements, coupons and checkout

   Every price, discount and total is computed HERE, never in the browser:
   the client only sends product slugs and an optional coupon code.

   Checkout creates a PURCHASE REQUEST (status pending). A paid product is
   only granted after an admin approves the request in the admin panel
   (/api/admin/store-requests); free items activate immediately.
   ════════════════════════════════════════════════════════════════════════ */

const router = Router();
router.use(requireAuth);

const MAX_CART_ITEMS = 20;

function orderNumber(): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const salt = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `PN-${stamp}-${salt}`;
}

/** resolve a coupon against a subtotal; throws a Persian ApiError when it
 *  cannot be used — the caller decides whether that is a validation or a
 *  checkout failure */
async function resolveCoupon(
  code: string | null | undefined,
  subtotal: number,
  userId: string
): Promise<{ coupon: null | { _id: unknown; code: string; discountType: 'percent' | 'fixed'; discountValue: number }; discount: number }> {
  if (!code) return { coupon: null, discount: 0 };
  const normalized = code.trim().toUpperCase();
  if (!normalized) return { coupon: null, discount: 0 };

  const coupon = await Coupon.findOne({ code: normalized, active: true });
  if (!coupon) throw new ApiError(404, 'کد تخفیف معتبر نیست.');
  if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
    throw new ApiError(400, 'این کد تخفیف منقضی شده است.');
  }
  if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) {
    throw new ApiError(400, 'سقف استفاده از این کد تخفیف پر شده است.');
  }
  if (coupon.maxUsesPerUser > 0) {
    const used = await StoreOrder.countDocuments({
      userId,
      couponCode: normalized,
      status: 'paid',
    });
    if (used >= coupon.maxUsesPerUser) {
      throw new ApiError(400, 'این کد تخفیف قبلاً توسط شما استفاده شده است.');
    }
  }

  const raw =
    coupon.discountType === 'percent'
      ? Math.floor((subtotal * coupon.discountValue) / 100)
      : Math.floor(coupon.discountValue);
  const discount = Math.max(0, Math.min(subtotal, raw));
  return {
    coupon: {
      _id: coupon._id,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
    },
    discount,
  };
}

/* ════════════════════════════════════════════════════════════════════════
   کاتالوگ
   ════════════════════════════════════════════════════════════════════════ */

router.get(
  '/catalog',
  asyncHandler(async (_req: AuthRequest, res) => {
    const products = await StoreProduct.find({ active: true })
      .sort({ sortOrder: 1, createdAt: 1 })
      .lean();
    res.json({ products, payment: paymentInstructions() });
  })
);

router.get(
  '/products/:slug',
  asyncHandler(async (req: AuthRequest, res) => {
    const product = await StoreProduct.findOne({ slug: req.params.slug, active: true }).lean();
    if (!product) throw new ApiError(404, 'محصول پیدا نشد.');
    res.json({ product });
  })
);

/* ════════════════════════════════════════════════════════════════════════
   دارایی‌های من + تاریخچهٔ سفارش‌ها
   ════════════════════════════════════════════════════════════════════════ */

router.get(
  '/my',
  asyncHandler(async (req: AuthRequest, res) => {
    const userId = req.user!.id;
    const [ownedIds, orders] = await Promise.all([
      ownedProductIds(userId),
      StoreOrder.find({ userId }).sort({ createdAt: -1 }).limit(40).lean(),
    ]);
    const products = ownedIds.length
      ? await StoreProduct.find({ _id: { $in: ownedIds }, active: true })
          .sort({ sortOrder: 1 })
          .lean()
      : [];
    res.json({
      products,
      ownedProductIds: ownedIds,
      orders: orders.map((order) => toOrderView(order)),
      payment: paymentInstructions(),
    });
  })
);

router.get(
  '/entitlements',
  asyncHandler(async (req: AuthRequest, res) => {
    res.json({ productIds: await ownedProductIds(req.user!.id) });
  })
);

/* ════════════════════════════════════════════════════════════════════════
   اعتبارسنجی کد تخفیف — no order is created here
   ════════════════════════════════════════════════════════════════════════ */

router.post(
  '/coupons/validate',
  asyncHandler(async (req: AuthRequest, res) => {
    const slugs: string[] = Array.isArray(req.body?.slugs)
      ? req.body.slugs.filter((slug: unknown): slug is string => typeof slug === 'string')
      : [];
    if (!slugs.length) throw new ApiError(400, 'سبد خرید خالی است.');
    if (slugs.length > MAX_CART_ITEMS) throw new ApiError(400, 'تعداد اقلام سبد بیش از حد مجاز است.');

    const products = await StoreProduct.find({ slug: { $in: slugs }, active: true }).lean();
    if (!products.length) throw new ApiError(400, 'محصولی برای این سفارش پیدا نشد.');
    const subtotal = products.reduce((sum, product) => sum + product.priceToman, 0);

    const { coupon, discount } = await resolveCoupon(
      req.body?.code,
      subtotal,
      req.user!.id
    );
    res.json({
      coupon: coupon
        ? {
            code: coupon.code,
            discountType: coupon.discountType,
            discountValue: coupon.discountValue,
          }
        : null,
      subtotal,
      discountAmount: discount,
      total: Math.max(0, subtotal - discount),
    });
  })
);

/* ════════════════════════════════════════════════════════════════════════
   پرداخت — creates the purchase request reviewed in the admin panel
   ════════════════════════════════════════════════════════════════════════ */

router.post(
  '/checkout',
  asyncHandler(async (req: AuthRequest, res) => {
    const userId = req.user!.id;
    const slugs: string[] = Array.isArray(req.body?.slugs)
      ? Array.from(
          new Set(
            req.body.slugs.filter(
              (slug: unknown): slug is string => typeof slug === 'string' && slug.length > 0
            )
          )
        )
      : [];
    if (!slugs.length) throw new ApiError(400, 'سبد خرید خالی است.');
    if (slugs.length > MAX_CART_ITEMS) throw new ApiError(400, 'تعداد اقلام سبد بیش از حد مجاز است.');

    const key =
      typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim()
        ? req.body.idempotencyKey.trim().slice(0, 80)
        : null;

    const products = await StoreProduct.find({ slug: { $in: slugs }, active: true }).lean();
    if (!products.length) throw new ApiError(400, 'محصولی برای این سفارش پیدا نشد.');

    /* «هر دارایی دقیقاً یک بار» — already-owned items never enter a new order */
    const owned = await ownedProductIds(userId);
    const ownedSet = new Set(owned);
    const fresh = products.filter((product) => !ownedSet.has(String(product._id)));
    if (!fresh.length) {
      throw new ApiError(409, 'همهٔ اقلام این سبد قبلاً خریداری شده‌اند.');
    }

    const subtotal = fresh.reduce((sum, product) => sum + product.priceToman, 0);
    const { coupon, discount } = await resolveCoupon(
      req.body?.couponCode,
      subtotal,
      userId
    );
    const total = Math.max(0, subtotal - discount);

    const payment = paymentInstructions();
    /* رایگان → فعال آنی. پولی → درخواست «pending» که مدیر در پنل بررسی
       می‌کند؛ تا تأیید نشود هیچ دارایی‌ای grant نمی‌شود. */
    const settled = total === 0;

    let order: InstanceType<typeof StoreOrder> | null = null;
    if (key) {
      order = await StoreOrder.findOne({ userId, idempotencyKey: key });
    }
    if (!order) {
      try {
        order = await StoreOrder.create({
          userId,
          orderNumber: orderNumber(),
          items: fresh.map((product) => ({
            productId: product._id,
            slug: product.slug,
            titleFa: product.titleFa,
            priceToman: product.priceToman,
          })),
          subtotal,
          discount,
          total,
          couponCode: coupon?.code ?? null,
          status: settled ? 'paid' : 'pending',
          paymentRef: settled ? `free:${Date.now().toString(36)}` : null,
          idempotencyKey: key,
        });
      } catch (err) {
        const mongoErr = err as { code?: number };
        if (mongoErr?.code === 11000 && key) {
          /* a concurrent retry won the race — reuse its order */
          order = await StoreOrder.findOne({ userId, idempotencyKey: key });
        }
        if (!order) throw err;
      }
    }

    if (order.status === 'paid') {
      await grantProducts(userId, order._id, await productsOfOrder(order));
    } else if (settled) {
      /* a retried free checkout whose first request stored it as pending */
      order.status = 'paid';
      order.paymentRef = order.paymentRef ?? `free:${Date.now().toString(36)}`;
      await order.save();
      await grantProducts(userId, order._id, await productsOfOrder(order));
    }

    if (order.status === 'paid' && coupon) {
      await Coupon.updateOne({ _id: coupon._id }, { $inc: { usedCount: 1 } });
    }

    res.status(201).json({
      order: toOrderView(order),
      payment,
      activated: order.status === 'paid',
      ownedProductIds: await ownedProductIds(userId),
      message:
        order.status === 'paid'
          ? 'محصول رایگان فعال شد.'
          : 'درخواست خرید ثبت شد و برای بررسی به پنل مدیریت رفت. پس از تأیید، دارایی‌ها در ویرایشگر فعال می‌شوند.',
    });
  })
);

export default router;
