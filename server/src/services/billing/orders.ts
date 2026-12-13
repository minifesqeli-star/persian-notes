import mongoose from 'mongoose';
import { Plan, type IPlan } from '../../models/Plan.js';
import { Subscription } from '../../models/Subscription.js';
import { CoinTransaction } from '../../models/CoinTransaction.js';
import { Coupon } from '../../models/Coupon.js';
import { CouponRedemption } from '../../models/CouponRedemption.js';
import { PaymentOrder, newOrderNumber, type IPaymentOrder, type OrderKind } from '../../models/PaymentOrder.js';
import { ApiError } from '../../middleware/error.js';
import { env } from '../../config/env.js';
import { addInterval, daysLeft } from './dates.js';
import { getAccessSubscription } from './entitlements.js';
import { normalizeCouponCode, quoteWithCoupon } from './pricing.js';
import { earnCoins } from './wallet.js';

/* ════════════════════════════════════════════════════════════════════════
   ORDER STATE MACHINE — the only path from «انتخاب پلن» to «اشتراک فعال»

   Guarantees implemented here:
   1. Price is computed server-side from the Plan row + coupon; the client
      never sends an amount.
   2. An order is created BEFORE any money movement, with an immutable price
      snapshot (later plan edits cannot rewrite history).
   3. A subscription is activated ONLY from an order in `paid`/`processing`
      that was claimed atomically — so duplicate callbacks/confirms activate
      once. `Subscription.appliedOrders` is a second, per-subscription fence.
   4. Renewal extends `endDate` from `max(now, endDate)` and NEVER rewrites
      `startDate` (the old code moved startDate forward on every renewal).
   5. Coins are granted exactly once per order, anchored on the same fence.
   ════════════════════════════════════════════════════════════════════════ */

export interface PaymentInstructions {
  mode: 'manual' | 'sandbox';
  /** shown in the checkout / pending state */
  instructions: string;
  /** true when activation happens without an external payment step */
  instant: boolean;
}

export function paymentInstructions(): PaymentInstructions {
  if (env.payments.mode === 'sandbox') {
    return {
      mode: 'sandbox',
      instant: true,
      instructions:
        'حالت آزمایشی: پرداخت واقعی انجام نمی‌شود و اشتراک بلافاصله فعال می‌گردد. این حالت برای آزمون سیستم است.',
    };
  }
  if (env.payments.mode === 'gateway') {
    return {
      mode: 'manual',
      instant: false,
      instructions:
        'درگاه پرداخت آنلاین روی این سرور پیکربندی نشده است. سفارش شما ثبت شد و پس از تأیید پرداخت توسط پشتیبانی فعال می‌شود.',
    };
  }
  return {
    mode: 'manual',
    instant: false,
    instructions:
      env.payments.instructions ||
      'سفارش شما ثبت شد. برای هماهنگی پرداخت با پشتیبانی تماس بگیرید؛ اشتراک پس از تأیید پرداخت فعال می‌شود.',
  };
}

export interface OrderView {
  id: string;
  orderNumber: string;
  kind: OrderKind;
  status: IPaymentOrder['status'];
  plan: { slug: string; name: string; interval: string };
  baseAmount: number;
  discountAmount: number;
  payableAmount: number;
  couponCode: string | null;
  provider: string;
  createdAt: Date;
  paidAt: Date | null;
  activatedAt: Date | null;
  failureReason: string | null;
  subscriptionEndsAt: Date | null;
}

export function toOrderView(order: IPaymentOrder, subscriptionEndsAt: Date | null = null): OrderView {
  return {
    id: String(order._id),
    orderNumber: order.orderNumber,
    kind: order.kind,
    status: order.status,
    plan: { slug: order.plan.slug, name: order.plan.name, interval: order.plan.interval },
    baseAmount: order.baseAmount,
    discountAmount: order.discountAmount,
    payableAmount: order.payableAmount,
    couponCode: order.couponCode,
    provider: order.provider,
    createdAt: order.createdAt,
    paidAt: order.paidAt,
    activatedAt: order.activatedAt,
    failureReason: order.failureReason,
    subscriptionEndsAt,
  };
}

/* ── create ─────────────────────────────────────────────────────────── */

export interface CreateOrderInput {
  userId: string;
  planSlug: string;
  couponCode?: string;
  idempotencyKey?: string;
  /** admin-created orders skip the «already subscribed» guard */
  allowWhileActive?: boolean;
}

export interface CreateOrderResult {
  order: IPaymentOrder;
  payment: PaymentInstructions;
  /** true when the order completed inside this call (sandbox mode) */
  activatedNow: boolean;
}

export async function createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
  const plan = await Plan.findOne({ slug: input.planSlug, active: true });
  if (!plan) throw new ApiError(404, 'پلن پیدا نشد.');

  const key = input.idempotencyKey?.trim() || null;
  if (key) {
    const existing = await PaymentOrder.findOne({ userId: input.userId, idempotencyKey: key });
    if (existing) {
      return { order: existing, payment: paymentInstructions(), activatedNow: existing.status === 'activated' };
    }
  }

  /* free plans are not sold: they are the implicit default entitlement */
  if (plan.priceTomans <= 0) {
    throw new ApiError(400, 'پلن رایگان نیازی به خرید ندارد و به‌صورت پیش‌فرض فعال است.');
  }

  /* one open order at a time — otherwise a double-click (or a refreshed tab)
     creates two payable orders for the same plan and both could be paid. */
  await expireStaleOrders(env.payments.orderTtlHours * 3_600_000).catch(() => undefined);
  const inFlight = await PaymentOrder.findOne({
    userId: input.userId,
    status: { $in: ['pending', 'paid', 'processing'] },
  }).sort({ createdAt: -1 });
  if (inFlight) {
    throw new ApiError(
      409,
      `یک سفارش در انتظار پرداخت دارید (${inFlight.orderNumber}). ابتدا آن را تکمیل یا لغو کنید.`
    );
  }

  /* purchase vs renewal — preserves the existing business rule «یک اشتراک
     فعال در هر زمان»، but the SAME plan may be renewed instead of blocked. */
  const current = await getAccessSubscription(input.userId);
  let kind: OrderKind = 'purchase';
  if (current) {
    if (String(current.plan._id) !== String(plan._id) && !input.allowWhileActive) {
      throw new ApiError(
        409,
        `شما اشتراک فعال «${current.plan.name}» دارید. برای تغییر پلن، ابتدا آن را لغو کنید یا تا پایان دوره صبر کنید.`
      );
    }
    if (String(current.plan._id) === String(plan._id)) kind = 'renewal';
  }

  const quote = input.couponCode?.trim()
    ? await quoteWithCoupon({ plan, code: input.couponCode, userId: input.userId })
    : null;

  const order = await PaymentOrder.create({
    orderNumber: newOrderNumber(),
    userId: input.userId,
    kind,
    plan: {
      planId: plan._id,
      slug: plan.slug,
      name: plan.name,
      interval: plan.interval,
      priceTomans: plan.priceTomans,
      initialCoins: plan.initialCoins,
      monthlyApiTokens: plan.monthlyApiTokens,
    },
    baseAmount: quote?.baseAmount ?? plan.priceTomans,
    discountAmount: quote?.discountAmount ?? 0,
    payableAmount: quote?.payableAmount ?? plan.priceTomans,
    couponId: quote?.coupon?.coupon._id ?? null,
    couponCode: quote?.coupon?.code ?? null,
    status: 'pending',
    provider: env.payments.mode === 'sandbox' ? 'sandbox' : 'manual',
    idempotencyKey: key,
    history: [{ at: new Date(), status: 'pending', note: 'سفارش ایجاد شد.' }],
  }).catch((err: unknown) => {
    /* a concurrent retry won the idempotency index — return its order */
    if ((err as { code?: number })?.code === 11000 && key) return null;
    throw err;
  });

  if (!order) {
    const existing = await PaymentOrder.findOne({ userId: input.userId, idempotencyKey: key });
    if (existing) return { order: existing, payment: paymentInstructions(), activatedNow: existing.status === 'activated' };
    throw new ApiError(409, 'سفارش تکراری است. صفحه را دوباره بارگذاری کنید.');
  }

  const payment = paymentInstructions();

  /* sandbox: settle through the SAME machine so tests exercise real paths */
  if (payment.instant) {
    const settled = await markPaid(String(order._id), {
      provider: 'sandbox',
      providerRefId: `SBX-${order.orderNumber}`,
      note: 'پرداخت آزمایشی (sandbox).',
    });
    const activated = await activateOrder(String(order._id));
    return { order: activated ?? settled, payment, activatedNow: Boolean(activated?.status === 'activated') };
  }

  return { order, payment, activatedNow: false };
}

/* ── settle: pending → paid ─────────────────────────────────────────── */

/**
 * Record that the payment itself succeeded. Idempotent: only a `pending`
 * order transitions; calling it twice returns the order unchanged.
 */
export async function markPaid(
  orderId: string,
  opts: { provider?: IPaymentOrder['provider']; providerRefId?: string; note?: string; amount?: number }
): Promise<IPaymentOrder> {
  const order = await PaymentOrder.findById(orderId);
  if (!order) throw new ApiError(404, 'سفارش پیدا نشد.');

  if (order.status === 'activated' || order.status === 'paid' || order.status === 'processing') return order;
  if (order.status !== 'pending') {
    throw new ApiError(409, 'این سفارش دیگر قابل پرداخت نیست.');
  }

  /* amount is verified when the provider reports one (never trusted blindly,
     but also never silently ignored) */
  if (typeof opts.amount === 'number' && Number.isFinite(opts.amount) && opts.amount < order.payableAmount) {
    throw new ApiError(400, 'مبلغ پرداخت‌شده با مبلغ سفارش هم‌خوانی ندارد.');
  }

  const updated = await PaymentOrder.findOneAndUpdate(
    { _id: order._id, status: 'pending' },
    {
      $set: {
        status: 'paid',
        paidAt: new Date(),
        providerRefId: opts.providerRefId ?? order.providerRefId,
        provider: opts.provider ?? order.provider,
      },
      $push: { history: { at: new Date(), status: 'paid', note: opts.note ?? 'پرداخت تأیید شد.' } },
    },
    { new: true }
  );
  /* lost the race: another callback settled it first — same final state */
  return updated ?? (await PaymentOrder.findById(order._id))!;
}

/* ── activate: paid/processing → activated ──────────────────────────── */

/**
 * Apply the order's benefits exactly once.
 * Returns the (possibly already activated) order.
 */
export async function activateOrder(orderId: string): Promise<IPaymentOrder | null> {
  /* atomic claim — a second concurrent caller gets null and returns early */
  const claimed = await PaymentOrder.findOneAndUpdate(
    { _id: orderId, status: { $in: ['paid', 'processing'] } },
    { $set: { status: 'processing' } },
    { new: true }
  );
  if (!claimed) return PaymentOrder.findById(orderId);

  try {
    const sub = await applySubscription(claimed);
    await applyCoupon(claimed);
    const activationApplied = sub.appliedOrders.some((id) => String(id) === String(claimed._id));
    if (activationApplied) await grantOrderCoins(claimed);

    const done = await PaymentOrder.findByIdAndUpdate(
      claimed._id,
      {
        $set: {
          status: 'activated',
          activatedAt: new Date(),
          subscriptionId: sub._id,
          failureReason: null,
        },
        $push: { history: { at: new Date(), status: 'activated', note: `اشتراک تا ${sub.endDate.toISOString()} فعال شد.` } },
      },
      { new: true }
    );
    return done;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'خطا در فعال‌سازی اشتراک.';
    await PaymentOrder.findByIdAndUpdate(claimed._id, {
      $set: { status: 'failed', failureReason: message },
      $push: { history: { at: new Date(), status: 'failed', note: message } },
    });
    throw err instanceof ApiError ? err : new ApiError(500, 'فعال‌سازی اشتراک انجام نشد. با پشتیبانی تماس بگیرید.');
  }
}

/** create-or-extend the subscription for an order (idempotent) */
async function applySubscription(order: IPaymentOrder) {
  const now = new Date();
  const current = await getAccessSubscription(String(order.userId));

  /* RENEWAL: extend the paid period. startDate is deliberately untouched —
     it records when this subscription began, and moving it forward was the
     root cause of the «اشتراک از آینده شروع می‌شود» rows in production. */
  if (current && String(current.plan._id) === String(order.plan.planId)) {
    const base = new Date(current.endDate).getTime() > now.getTime() ? new Date(current.endDate) : now;
    const newEnd = addInterval(base, order.plan.interval);
    const updated = await Subscription.findOneAndUpdate(
      { _id: current.id, appliedOrders: { $ne: order._id } },
      {
        $set: {
          status: 'active',
          endDate: newEnd,
          paidAmount: order.payableAmount,
          couponCode: order.couponCode,
          lastOrderId: order._id,
          paymentRef: order.providerRefId ?? order.orderNumber,
        },
        $inc: { renewalCount: 1 },
        $addToSet: { appliedOrders: order._id },
      },
      { new: true }
    );
    if (updated) return updated;
    /* already applied by an earlier attempt — re-read */
    return (await Subscription.findById(current.id))!;
  }

  /* PURCHASE (also covers replacing an expired/cancelled period) */
  const startDate = now;
  const endDate = addInterval(startDate, order.plan.interval);
  const created = await Subscription.findOneAndUpdate(
    { lastOrderId: order._id },
    {
      $setOnInsert: {
        userId: order.userId,
        planId: order.plan.planId,
        status: 'active',
        startDate,
        endDate,
        autoRenew: false,
        paymentRef: order.providerRefId ?? order.orderNumber,
        groupId: null,
        paidAmount: order.payableAmount,
        couponCode: order.couponCode,
        lastOrderId: order._id,
        renewalCount: 0,
        appliedOrders: [order._id],
      },
    },
    { upsert: true, new: true }
  );
  return created!;
}

/** consume the coupon exactly once, after the money is confirmed */
async function applyCoupon(order: IPaymentOrder): Promise<void> {
  if (!order.couponId || !order.couponCode) return;
  try {
    await CouponRedemption.create({
      couponId: order.couponId,
      userId: order.userId,
      orderId: order._id,
      code: order.couponCode,
      discountAmount: order.discountAmount,
    });
    /* atomic inventory increment that can never exceed maxUses */
    await Coupon.updateOne(
      { _id: order.couponId, $expr: { $or: [{ $eq: ['$maxUses', 0] }, { $lt: ['$usedCount', '$maxUses'] }] } },
      [{ $set: { usedCount: { $add: ['$usedCount', 1] } } }]
    );
  } catch (err) {
    /* E11000 = the same user already redeemed this code in a parallel flow.
       The payment already happened, so the order is honoured; we only log. */
    if ((err as { code?: number })?.code !== 11000) throw err;
    await PaymentOrder.findByIdAndUpdate(order._id, {
      $push: { history: { at: new Date(), status: 'paid', note: 'کد تخفیف قبلاً برای این کاربر ثبت شده بود.' } },
    });
  }
}

/** grant the plan's coin bonus at most once per order */
async function grantOrderCoins(order: IPaymentOrder): Promise<void> {
  const amount = order.plan.initialCoins;
  if (!amount || amount <= 0) return;

  const already = await CoinTransaction.exists({
    userId: order.userId,
    refModel: 'PaymentOrder',
    refId: order._id,
    type: 'subscription_bonus',
  });
  if (already) return;

  await earnCoins(
    String(order.userId),
    amount,
    order.kind === 'renewal' ? `کوین هدیه تمدید «${order.plan.name}»` : `کوین هدیه اشتراک «${order.plan.name}»`,
    'subscription_bonus',
    'PaymentOrder',
    String(order._id)
  );
}

/* ── cancel / expire ────────────────────────────────────────────────── */

export async function cancelOrder(orderId: string, userId?: string): Promise<IPaymentOrder> {
  const filter: Record<string, unknown> = { _id: orderId, status: 'pending' };
  if (userId) filter.userId = userId;
  const updated = await PaymentOrder.findOneAndUpdate(
    filter,
    {
      $set: { status: 'cancelled' },
      $push: { history: { at: new Date(), status: 'cancelled', note: 'سفارش توسط کاربر لغو شد.' } },
    },
    { new: true }
  );
  if (!updated) {
    const existing = await PaymentOrder.findById(orderId);
    if (!existing) throw new ApiError(404, 'سفارش پیدا نشد.');
    if (existing.status === 'cancelled') return existing;
    throw new ApiError(409, 'این سفارش قابل لغو نیست.');
  }
  return updated;
}

/** mark an unpaid order failed (provider rejection / verification failure) */
export async function failOrder(orderId: string, reason: string): Promise<IPaymentOrder | null> {
  return PaymentOrder.findOneAndUpdate(
    { _id: orderId, status: { $in: ['pending', 'paid', 'processing'] } },
    {
      $set: { status: 'failed', failureReason: reason },
      $push: { history: { at: new Date(), status: 'failed', note: reason } },
    },
    { new: true }
  );
}

/** a pending order older than `ttlMs` can no longer be paid */
export async function expireStaleOrders(ttlMs = 72 * 3_600_000): Promise<number> {
  const res = await PaymentOrder.updateMany(
    { status: 'pending', createdAt: { $lt: new Date(Date.now() - ttlMs) } },
    {
      $set: { status: 'expired' },
      $push: { history: { at: new Date(), status: 'expired', note: 'مهلت پرداخت سفارش به پایان رسید.' } },
    }
  );
  return res.modifiedCount;
}

/* ── read ───────────────────────────────────────────────────────────── */

export async function findOpenOrders(userId: string): Promise<OrderView[]> {
  await expireStaleOrders().catch(() => undefined);
  const orders = await PaymentOrder.find({ userId, status: { $in: ['pending', 'paid', 'processing'] } })
    .sort({ createdAt: -1 })
    .limit(5);
  return orders.map((o) => toOrderView(o));
}

export async function getOrderForUser(orderId: string, userId: string): Promise<OrderView> {
  if (!mongoose.isValidObjectId(orderId)) throw new ApiError(400, 'شناسه سفارش نامعتبر است.');
  const order = await PaymentOrder.findOne({ _id: orderId, userId });
  if (!order) throw new ApiError(404, 'سفارش پیدا نشد.');
  const sub = order.subscriptionId ? await Subscription.findById(order.subscriptionId) : null;
  return toOrderView(order, sub?.endDate ?? null);
}

export { daysLeft, normalizeCouponCode, quoteWithCoupon };
export type { IPlan };
