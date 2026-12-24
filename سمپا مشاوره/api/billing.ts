import { firstMonthPrice } from "./launchPricing";
import { simulate } from "./economy/simulation";
import { enabled } from "./bridge";
import { direct, begin, check } from "./zarin";
import { closePending, confirmPaid } from "./orders";
import { exclusive, requireSeat, seats } from "./capacity";
import { track } from "./funnel";
import {
  orderState,
  reservationMinutes,
  termsVersion,
  tracks,
} from "../purchase";
import { plans } from "../src/publicContent";
import { code } from "./office";
import { Router } from "express";
import { z } from "zod";
import { randomUUID, createHmac, timingSafeEqual } from "node:crypto";
import { db, oid, id, Req, handle, ApiError, line, text } from "./db";
const tier = z.enum(["base", "smart", "all"]);
const format = z.object({
  tier,
  amount: z.number().int().positive().max(1000000000),
  share: z.number().int().min(0).max(100),
  days: z.number().int().min(1).max(366),
  enabled: z.boolean(),
});
export const billing = Router(),
  finance = Router();
export async function financeIndexes() {
  await db("offers").createIndex({ tier: 1 }, { unique: true });
  await db("orders").createIndex({ number: 1 }, { unique: true });
  await db("orders").createIndex({ ref: 1 }, { unique: true, sparse: true });
  await db("orders").createIndex({ student: 1, paid: 1, until: -1 });
  await db("orders").createIndex(
    { checkoutStudent: 1 },
    {
      unique: true,
      partialFilterExpression: { checkoutStudent: { $type: "string" } },
    },
  );
  await db("orders").createIndex(
    { introStudent: 1 },
    {
      unique: true,
      partialFilterExpression: { introStudent: { $type: "string" } },
    },
  );
  await db("orders").createIndex({ coach: 1, paid: 1, _id: -1 });
  await db("locks").createIndex({ key: 1 }, { unique: true });
}
export async function level(student: string) {
  const live = await db("orders")
    .find({ student, paid: true, until: { $gt: new Date() } })
    .toArray();
  return live.some((d) => d.tier === "all")
    ? 3
    : live.some((d) => d.tier === "smart") ||
        (enabled() &&
          (await db("links").findOne({
            uid: student,
            until: { $gt: new Date() },
          })))
      ? 2
      : live.length
        ? 1
        : 0;
}
export async function feature(student: string, n: number) {
  if ((await level(student)) < n)
    throw new ApiError(403, "اشتراک مناسب این قابلیت فعال نیست.");
}
const signature = (s: string) =>
  createHmac("sha256", process.env.CONSULT_PAYMENT_SECRET!)
    .update(s)
    .digest("hex");
const gateway = () =>
  !!(
    process.env.CONSULT_PAYMENT_SECRET &&
    process.env.CONSULT_PAYMENT_SECRET.length >= 32 &&
    process.env.CONSULT_CHECKOUT_URL?.startsWith("https://")
  );
/** Online checkout is offered only while a payment provider is configured. */
export const checkoutOpen = () => gateway() || direct();
export const callback = handle(async (req, res) => {
  if (!gateway() || direct()) throw new ApiError(503, "درگاه فعال نیست.");
  const { number, amount, ref } = z
    .object({
      number: z.string().uuid(),
      amount: z.number().int().positive(),
      ref: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
    })
    .parse(req.body);
  const mac = Buffer.from(signature(["paid", number, amount, ref].join(".")));
  const header = Buffer.from(req.get("x-sampa-signature") || "");
  if (header.length !== mac.length || !timingSafeEqual(mac, header))
    throw new ApiError(403, "امضای نامعتبر");
  const order = await db("orders").findOne({ number, amount });
  if (!order) throw new ApiError(400, "مغایرت سفارش");
  await confirmPaid({ number, amount }, ref);
  if (!(await db("orders").findOne({ number, ref, paid: true })))
    throw new ApiError(409, "سفارش قبلاً پردازش شده است.");
  res.json({ ok: true });
});
// A coach may also have purchased a subscription. Only work they actually
// provided belongs in their earnings, independently of the student's history.
billing.get(
  "/earnings",
  handle(async (req: Req, res) => {
    const coach = req.user!.id;
    const { before } = z
      .object({ before: id.optional() })
      .strict()
      .parse(req.query);
    if (!(await db("coaches").findOne({ uid: coach, active: true })))
      throw new ApiError(403, "دسترسی به درآمد مشاور فعال نیست.");
    const rows = await db("orders")
      .find(
        { coach, paid: true, ...(before ? { _id: { $lt: oid(before) } } : {}) },
        {
          projection: {
            student: 1,
            tier: 1,
            amount: 1,
            payout: 1,
            paid: 1,
            at: 1,
            until: 1,
            requested: 1,
            settled: 1,
            receipt: 1,
          },
        },
      )
      .sort({ _id: -1 })
      .limit(501)
      .toArray();
    res.json({
      orders: rows.slice(0, 500),
      next: rows.length > 500 ? rows[499]._id : null,
    });
  }),
);
// The verified admin can compare hypothetical plans even before opening
// a payroll period. This route never loads ledgers or enables live actions.
finance.post(
  "/simulation",
  handle(async (req, res) => {
    res.json(simulate(req.body));
  }),
);
billing.get(
  "/",
  handle(async (req: Req, res) => {
    const uid = req.user!.id;
    const offers = await db("offers")
      .find({ enabled: true }, { projection: { share: 0 } })
      .toArray();
    const orders = await db("orders")
      .find(
        { student: uid },
        {
          projection: {
            ref: 0,
            number: 0,
            pricing: 0,
            authority: 0,
            checkoutUrl: 0,
          },
        },
      )
      .sort({ at: -1 })
      .limit(100)
      .toArray();
    res.json({
      offers,
      orders: orders.map((o) => ({ ...o, state: orderState(o) })),
      on: checkoutOpen(),
      level: await level(uid),
      assigned: !!(await db("cases").findOne({ student: uid }))?.coach,
      seats: await seats(),
      terms: termsVersion,
      reservationMinutes,
      guardian: process.env.CONSULT_GUARDIAN_PURCHASE === "true",
    });
  }),
);
async function priceOffer(body: any, student: string) {
  const offer = await db("offers").findOne({
    tier: tier.parse(body.tier),
    enabled: true,
  });
  if (!offer) throw new ApiError(400, "طرح فعال نیست.");
  const installments = z
    .union([z.literal(1), z.literal(2), z.literal(3)])
    .default(1)
    .parse(body.installments);
  if (offer.days % installments !== 0 || offer.amount < installments)
    throw new ApiError(400, "تعداد اقساط با طرح سازگار نیست.");
  const discount = body.code
    ? await db("coupons").findOne({
        code: code.parse(body.code),
        expires: { $gt: new Date() },
      })
    : null;
  if (body.code && !discount) throw new ApiError(400, "کد تخفیف معتبر نیست.");
  const firstPrice = firstMonthPrice({
    tier: String(offer.tier),
    amount: Number(offer.amount),
    days: Number(offer.days),
  });
  const intro =
    installments === 1 &&
    firstPrice !== null &&
    !(await db("orders").findOne({ student, paid: true }));
  const base = intro ? firstPrice! : offer.amount;
  return {
    offer,
    installments,
    discount,
    intro: !!intro,
    base,
    amount: Math.ceil(
      (base * (100 - (discount?.percent || 0))) / (100 * installments),
    ),
  };
}
billing.post(
  "/quote",
  handle(async (req: Req, res) => {
    const { offer, installments, discount, amount, intro, base } =
      await priceOffer(req.body, req.user!.id);
    res.json({
      tier: offer.tier,
      list: offer.amount,
      firstMonth: intro,
      base,
      days: offer.days / installments,
      installments,
      discount: discount?.percent || 0,
      amount,
    });
  }),
);
const purchase = z.object({
  acceptTerms: z.literal(true),
  termsVersion: z.literal(termsVersion),
  expectedAmount: z.number().int().positive(),
  field: z.enum(tracks).optional(),
  buyer: z.enum(["self", "guardian"]),
  buyerName: line.optional(),
  earlyStart: z.boolean().default(false),
});
billing.post(
  "/order",
  handle(async (req: Req, res) => {
    if (!checkoutOpen()) throw new ApiError(503, "درگاه فعال نیست.");
    if (req.body.acceptTerms !== true || req.body.termsVersion !== termsVersion)
      throw new ApiError(400, "پذیرش شرایط خرید لازم است.");
    const student = req.user!.id;
    const input = purchase.parse(req.body);
    // Ticking a box does not prove legal representation. The path opens only
    // after the owner approves how a guardian is verified.
    if (input.buyer === "guardian") {
      if (process.env.CONSULT_GUARDIAN_PURCHASE !== "true")
        throw new ApiError(
          409,
          "خرید توسط ولی یا نماینده هنوز آنلاین نیست. از صفحهٔ پشتیبانی درخواست بده.",
        );
      if (!input.buyerName)
        throw new ApiError(400, "نام ولی یا نماینده را بنویس.");
    }
    if (await db("coaches").findOne({ uid: student }))
      throw new ApiError(409, "حساب مشاور است.");
    const record = await db("cases").findOne({ student });
    if (record?.closed)
      throw new ApiError(409, "پرونده بایگانی شده. با پشتیبانی در میان بگذار.");
    const coach: string = record?.coach || "";
    const { offer, installments, discount, amount, intro, base } =
      await priceOffer(req.body, student);
    const field = input.field;
    if (!coach && !field) throw new ApiError(400, "رشته‌ات را انتخاب کن.");
    if (
      (await level(student)) ||
      (await db("orders").findOne({
        student,
        paid: true,
        until: { $exists: false },
        coach: "",
        duplicate: { $ne: true },
        "refund.status": { $ne: "paid" },
      }))
    )
      throw new ApiError(
        409,
        "تا پایان اشتراک فعلی امکان خرید دوباره وجود ندارد.",
      );
    if (input.expectedAmount !== amount)
      throw new ApiError(409, "مبلغ تغییر کرده است. دوباره مبلغ را بررسی کن.");
    const owner = coach
      ? await db("coaches").findOne({ uid: coach, active: true })
      : null;
    if (coach && !owner) throw new ApiError(409, "مشاور غیرفعال است.");
    const share = owner?.commission ?? offer.share,
      plan = offer.tier,
      days = offer.days / installments;
    const copy = plans[["base", "smart", "all"].indexOf(plan)];
    const number = randomUUID();
    const reserve = () => new Date(Date.now() + reservationMinutes * 60000);

    // Settle an older attempt first, so a cancelled visit never blocks a retry.
    const open = await db("orders").findOne({
      checkoutStudent: student,
      paid: false,
    });
    if (open && direct()) {
      const stale =
        open.returnedAt ||
        !open.checkoutUrl ||
        (open.reservedUntil && open.reservedUntil < new Date());
      if (stale) {
        const state = await check({
          number: open.number,
          authority: open.authority,
          amount: open.amount,
        });
        if (state === "paid")
          throw new ApiError(409, "پرداخت قبلی تأیید شد. صفحه را تازه کن.");
        if (!open.authority && +open.at < Date.now() - 60000)
          await closePending({ _id: open._id }, "expired");
      }
    }
    const create = async () => {
      if (!coach) {
        const own = await db("orders").findOne({
          checkoutStudent: student,
          paid: false,
        });
        await requireSeat(field!, own?.number);
      }
      await db("orders").insertOne({
        student,
        coach,
        ...(field ? { field } : {}),
        checkoutStudent: student,
        ...(intro ? { introStudent: student } : {}),
        ...(coach ? {} : { reservedUntil: reserve() }),
        terms: { version: termsVersion, acceptedAt: new Date() },
        // What the buyer saw. Later changes to plans or prices never touch it.
        contract: {
          plan: copy.name,
          features: copy.features,
          days,
          amount,
          renewal: offer.amount,
          buyer: input.buyer,
          ...(input.buyerName ? { buyerName: input.buyerName } : {}),
          earlyStart: input.earlyStart ? { requestedAt: new Date() } : null,
        },
        at: new Date(),
        tier: plan,
        pricing: {
          offer: String(offer._id),
          list: offer.amount,
          firstMonth: intro,
          base,
          days: offer.days,
          share,
          discount: discount?.percent || 0,
        },
        installments,
        coupon: discount?.code,
        days,
        amount,
        payout: coach ? Math.floor((amount * share) / 100) : 0,
        number,
        paid: false,
      });
    };
    try {
      await (coach ? create() : exclusive("seats", create));
    } catch (e) {
      if ((e as { code?: number }).code === 11000) {
        const existing = await db("orders").findOne({
          checkoutStudent: student,
          paid: false,
        });
        if (
          existing &&
          existing.tier === plan &&
          existing.amount === amount &&
          existing.installments === installments &&
          existing.coach === coach &&
          (existing.field || "") === (field || "") &&
          existing.days === days &&
          existing.checkoutUrl
        ) {
          if (!coach)
            await exclusive("seats", async () => {
              await requireSeat(field!, existing.number);
              await db("orders").updateOne(
                { _id: existing._id, paid: false },
                { $set: { reservedUntil: reserve() } },
              );
            });
          return res.json({ url: existing.checkoutUrl });
        }
        throw new ApiError(
          409,
          "سفارش قبلی در حال بررسی است. وضعیت همان سفارش را بررسی کن یا به پشتیبانی پیام بده.",
        );
      }
      throw e;
    }
    await track("order_created", number);
    if (direct()) {
      let url: string;
      try {
        url = await begin(number, amount);
      } catch (e) {
        // No payment page was issued, so nothing can be paid on this order.
        await closePending({ number, authority: { $exists: false } }, "failed");
        throw e;
      }
      await db("orders").updateOne(
        { number, paid: false },
        { $set: { checkoutUrl: url } },
      );
      return res.json({ url });
    }
    const target = new URL(process.env.CONSULT_CHECKOUT_URL!);
    target.searchParams.set("number", number);
    target.searchParams.set("amount", String(amount));
    target.searchParams.set(
      "signature",
      signature("order." + number + "." + amount),
    );
    await db("orders").updateOne(
      { number, paid: false },
      { $set: { checkoutUrl: target.href } },
    );
    res.json({ url: target.href });
  }),
);
billing.post(
  "/recheck",
  handle(async (req: Req, res) => {
    const order = await db("orders").findOne({
      _id: oid(req.body.order),
      student: req.user!.id,
    });
    if (!order) throw new ApiError(404, "سفارش پیدا نشد.");
    if (!order.paid && !order.duplicate)
      await check({
        number: order.number,
        authority: order.authority,
        amount: order.amount,
      });
    res.json({
      state: orderState((await db("orders").findOne({ _id: order._id }))!),
    });
  }),
);
billing.post(
  "/refund",
  handle(async (req: Req, res) => {
    const { order: key, reason } = z
      .object({ order: id, reason: text.min(3) })
      .strict()
      .parse(req.body);
    const at = new Date();
    const result = await db("orders").updateOne(
      {
        _id: oid(key),
        student: req.user!.id,
        paid: true,
        amount: { $gt: 0 },
        "refund.status": { $nin: ["requested", "approved", "paid"] },
      },
      { $set: { refund: { status: "requested", reason, at } } },
    );
    if (!result.modifiedCount)
      throw new ApiError(409, "برای این سفارش درخواست بازی وجود دارد.");
    res.json({ ok: true });
  }),
);
finance.post(
  "/refund",
  handle(async (req: Req, res) => {
    const data = z
      .object({
        order: id,
        status: z.enum(["approved", "rejected", "paid"]),
        amount: z.number().int().nonnegative(),
        result: line,
      })
      .strict()
      .parse(req.body);
    const order = await db("orders").findOne({ _id: oid(data.order) });
    if (!order?.paid || !order.refund || order.refund.status === "paid")
      throw new ApiError(409, "درخواست بازگشت وجهی برای این سفارش باز نیست.");
    if (
      data.amount > order.amount ||
      (data.status !== "rejected" && !data.amount)
    )
      throw new ApiError(400, "مبلغ بازگشت با سفارش سازگار نیست.");
    const now = new Date();
    await db("orders").updateOne(
      { _id: order._id, "refund.status": order.refund.status },
      {
        $set: {
          "refund.status": data.status,
          "refund.amount": data.status === "rejected" ? 0 : data.amount,
          "refund.result": data.result,
          "refund.decidedAt": now,
          "refund.by": req.user!.id,
          ...(data.status === "paid"
            ? {
                "refund.paid": data.amount,
                ...(order.until && order.until > now ? { until: now } : {}),
              }
            : {}),
        },
      },
    );
    res.json({ ok: true });
  }),
);
finance.get(
  "/",
  handle(async (req, res) => {
    const before = req.query.before ? oid(req.query.before) : undefined;
    const orders = await db("orders")
      .find(before ? { _id: { $lt: before } } : {}, { projection: { by: 0 } })
      .sort({ _id: -1 })
      .limit(501)
      .toArray();
    res.json({
      offers: await db("offers").find().toArray(),
      orders: orders.slice(0, 500),
      next: orders.length > 500 ? orders[499]._id : null,
    });
  }),
);
finance.post(
  "/offer",
  handle(async (req, res) => {
    const data = format.parse(req.body);
    await db("offers").updateOne(
      { tier: data.tier },
      { $set: data },
      { upsert: true },
    );
    res.json({ ok: true });
  }),
);
finance.post(
  "/grant",
  handle(async (req: Req, res) => {
    const {
      student,
      days,
      tier: t,
    } = z
      .object({ student: id, days: format.shape.days, tier })
      .parse(req.body);
    const record = await db("cases").findOne({ student });
    if (!record?.coach) throw new ApiError(400, "ابتدا مشاور تعیین شود.");
    await db("orders").insertOne({
      student,
      coach: record.coach,
      number: randomUUID(),
      by: req.user!.id,
      tier: t,
      days,
      paid: true,
      amount: 0,
      payout: 0,
      at: new Date(),
      until: new Date(Date.now() + days * 86400000),
    });
    res.json({ ok: true });
  }),
);
finance.post(
  "/settle",
  handle(async (req: Req, res) => {
    const { matchedCount } = await db("orders").updateOne(
      {
        _id: oid(req.body.order),
        paid: true,
        payout: { $gt: 0 },
        settled: { $exists: false },
      },
      {
        $set: {
          settled: new Date(),
          receipt: line.parse(req.body.receipt),
          by: req.user!.id,
        },
      },
    );
    if (!matchedCount) throw new ApiError(409, "وضعیت تسویه را بررسی کنید.");
    res.json({ ok: true });
  }),
);
