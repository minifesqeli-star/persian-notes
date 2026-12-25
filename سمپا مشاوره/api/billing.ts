import { firstMonthPrice } from "./launchPricing";
import { purchaseFirstFor } from "./purchaseFirst";
import { simulate } from "./economy/simulation";
import { enabled } from "./bridge";
import { direct, begin } from "./zarin";
import { zibalEnabled, beginZibal } from "./zibal";
import { code } from "./office";
import { Router } from "express";
import { z } from "zod";
import { randomUUID, createHmac, timingSafeEqual } from "node:crypto";
import { db, access, oid, id, Req, handle, ApiError, line } from "./db";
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
  await db("orders").createIndex({ zibalTrackId: 1 }, { unique: true, sparse: true });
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
  const order = await db("orders").findOne({ number, amount, paymentProvider: { $ne: "zibal" } });
  if (!order) throw new ApiError(400, "مغایرت سفارش");
  if (!order.paid)
    await db("orders").updateOne(
      { number, paid: false, paymentProvider: { $ne: "zibal" } },
      {
        $set: {
          paid: true,
          at: new Date(),
          ref,
          until: new Date(Date.now() + order.days * 86400000),
        },
        $unset: { checkoutStudent: "" },
      },
    );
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
      .find({ student: uid }, { projection: { ref: 0, number: 0, pricing: 0 } })
      .sort({ at: -1 })
      .limit(100)
      .toArray();
    res.json({
      offers,
      orders,
      on: gateway() || direct() || zibalEnabled(),
      level: await level(uid),
    });
  }),
);
// New quotes and orders always cover the full selected term. Keep accepting
// omitted or literal 1 from older single-payment clients; never accept a
// fractional period. Historical order readers and callbacks use saved values.
function requireFullPayment(value: unknown) {
  if (value !== undefined && value !== 1)
    throw new ApiError(400, "هزینهٔ طرح فقط به‌صورت کامل و یکجا پرداخت می‌شود.");
}
async function priceOffer(body: any, student: string) {
  requireFullPayment(body?.installments);
  const offer = await db("offers").findOne({
    tier: tier.parse(body.tier),
    enabled: true,
  });
  if (!offer) throw new ApiError(400, "طرح فعال نیست.");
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
    firstPrice !== null &&
    !(await db("orders").findOne({ student, paid: true }));
  const base = intro ? firstPrice! : offer.amount;
  return {
    offer,
    discount,
    intro: !!intro,
    base,
    amount: Math.ceil((base * (100 - (discount?.percent || 0))) / 100),
  };
}
billing.post(
  "/quote",
  handle(async (req: Req, res) => {
    if((await purchaseFirstFor(req).state(req.user!.id)).mode==="v2")throw new ApiError(409,"از مسیر خرید جدید پنل استفاده کن.");
    const { offer, discount, amount, intro, base } =
      await priceOffer(req.body, req.user!.id);
    res.json({
      tier: offer.tier,
      list: offer.amount,
      firstMonth: intro,
      base,
      days: offer.days,
      installments: 1,
      discount: discount?.percent || 0,
      amount,
    });
  }),
);
billing.post(
  "/order",
  handle(async (req: Req, res) => {
    requireFullPayment(req.body?.installments);
    if((await purchaseFirstFor(req).state(req.user!.id)).mode==="v2")throw new ApiError(409,"از مسیر خرید جدید پنل استفاده کن.");
    const useZibal = zibalEnabled();
    if (!gateway() && !direct() && !useZibal) throw new ApiError(503, "درگاه فعال نیست.");
    if (
      req.body.acceptTerms !== true ||
      req.body.termsVersion !== "2026-12-21-v2"
    )
      throw new ApiError(400, "پذیرش شرایط خرید لازم است.");
    const student = req.user!.id,
      { coach } = await access(student, student, "student");
    const { offer, discount, amount, intro, base } =
      await priceOffer(req.body, req.user!.id);
    if (!coach) throw new ApiError(400, "ابتدا مشاور اختصاص داده شود.");
    if (await level(student))
      throw new ApiError(
        409,
        "تا پایان اشتراک فعلی امکان خرید دوباره وجود ندارد.",
      );
    if (req.body.expectedAmount !== amount)
      throw new ApiError(409, "مبلغ تغییر کرده است. دوباره مبلغ را بررسی کن.");
    const owner = await db("coaches").findOne({ uid: coach, active: true });
    if (!owner) throw new ApiError(409, "مشاور غیرفعال است.");
    const share = owner.commission ?? offer.share,
      plan = offer.tier,
      days = offer.days;
    const number = randomUUID();
    try {
      await db("orders").insertOne({
        student,
        coach,
        checkoutStudent: student,
        ...(useZibal ? { paymentProvider: "zibal" } : {}),
        ...(intro ? { introStudent: student } : {}),
        terms: { version: "2026-12-21-v2", acceptedAt: new Date() },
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
        installments: 1,
        coupon: discount?.code,
        days,
        amount,
        payout: Math.floor((amount * share) / 100),
        number,
        paid: false,
      });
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
          existing.installments === 1 &&
          existing.coach === coach &&
          existing.days === days &&
          existing.checkoutUrl
        )
          return res.json({ url: existing.checkoutUrl });
        throw new ApiError(
          409,
          "سفارش قبلی در حال بررسی است. برای پیگیری با پشتیبانی تماس بگیر.",
        );
      }
      throw e;
    }
    if (useZibal) return res.json({ url: await beginZibal(number, amount) });
    if (direct()) {
      const url = await begin(number, amount);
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
