import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { PaymentOrder } from '../models/PaymentOrder.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
import { env } from '../config/env.js';
import { activateOrder, failOrder, markPaid } from '../services/billing/orders.js';

/* ════════════════════════════════════════════════════════════════════════
   PAYMENT CALLBACK — the server-authoritative «پرداخت شد» signal

   Contract (any gateway script / bank webhook can implement it):
     POST /api/payments/callback
     x-pn-signature: hex( HMAC-SHA256(secret, "<orderNumber>.<status>.<refId>.<amount>") )
     { orderNumber, status: "ok" | "nok", refId?, amount?, reason? }

   Why a signature instead of trusting the body: a callback endpoint that
   accepts any POST is a free-subscription endpoint. The shared secret is
   server-only (PAYMENT_CALLBACK_SECRET) and absent by default, which makes
   the route answer 503 «درگاه پیکربندی نشده» instead of accepting claims.

   Idempotency: the route is safe to call any number of times. A verified
   callback for an order that is already activated returns 200 with
   `alreadyProcessed: true` and touches nothing.
   ════════════════════════════════════════════════════════════════════════ */

const router = Router();

const callbackSchema = z.object({
  orderNumber: z.string().min(3).max(64),
  status: z.enum(['ok', 'nok']),
  refId: z.string().max(120).optional(),
  amount: z.number().nonnegative().optional(),
  reason: z.string().max(300).optional(),
});

function sign(secret: string, payload: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

router.post(
  '/callback',
  asyncHandler(async (req, res) => {
    const secret = env.payments.callbackSecret;
    if (!secret) {
      throw new ApiError(503, 'درگاه پرداخت پیکربندی نشده است.');
    }

    const data = callbackSchema.parse(req.body ?? {});
    const signature = String(req.headers['x-pn-signature'] ?? '');
    const payload = `${data.orderNumber}.${data.status}.${data.refId ?? ''}.${data.amount ?? ''}`;

    if (!signature || !safeEqual(signature.toLowerCase(), sign(secret, payload))) {
      throw new ApiError(401, 'امضای درخواست معتبر نیست.');
    }

    const order = await PaymentOrder.findOne({ orderNumber: data.orderNumber });
    if (!order) throw new ApiError(404, 'سفارش پیدا نشد.');

    if (order.status === 'activated') {
      res.json({ ok: true, alreadyProcessed: true, orderNumber: order.orderNumber });
      return;
    }

    if (data.status === 'nok') {
      await failOrder(String(order._id), data.reason || 'پرداخت از سوی درگاه ناموفق بود.');
      res.json({ ok: true, orderNumber: order.orderNumber, status: 'failed' });
      return;
    }

    if (order.status !== 'pending' && order.status !== 'paid') {
      throw new ApiError(409, 'این سفارش در وضعیت قابل پرداخت نیست.');
    }

    await markPaid(String(order._id), {
      provider: 'gateway',
      providerRefId: data.refId,
      amount: data.amount,
      note: 'پرداخت از سوی درگاه تأیید شد.',
    });
    const activated = await activateOrder(String(order._id));

    res.json({
      ok: true,
      orderNumber: order.orderNumber,
      status: activated?.status ?? 'paid',
      subscriptionId: activated?.subscriptionId ?? null,
    });
  })
);

export default router;
