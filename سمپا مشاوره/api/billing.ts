import {recordActivity} from "./adminActivity";
import {enqueueNative} from "./nativePush";
import {push} from "./live";
import {finance2} from "./economy/store";
import {orderPrice,displayedOffers} from "./economy/pricing";
import {paymentLinkExpiry,paymentLinkLive} from "../paymentRecovery";
import {upgradeIndexes,upgradeFor,quoteUpgrade,startUpgrade,checkUpgrade,upgradeQuoteInput,upgradeStartInput,upgradeCheckInput} from "./planUpgrade";
import {effectiveCycleTier} from "./upgradeCycle";
import {planChangeFor,planChangeIndexes,planChangeInput,savePlanChange} from "./planChange";
import { firstMonthPrice } from "./launchPricing";
import { purchaseFirstFor, type PurchaseFirstRuntime } from "./purchaseFirst";
import { renewalFor, renewalIndexes } from "./renewalDue";
import { DAY_MS, RENEWAL_LEAD_DAYS } from "../subscriptionRenewal";
import { simulate } from "./economy/simulation";
import { enabled } from "./bridge";
import {
  direct,
  begin,
  clearUnsent,
  expireZibalCheckout,
  paymentLink,
  rialsFor,
  reconcile,
  canReconcileZibal,
  historicalZibalOrder,
  release,
} from "./zibal";
import { zibalEnabled } from "./zibalPurchase";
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
  await renewalIndexes();
  await planChangeIndexes();
  await upgradeIndexes();
  await db("offers").createIndex({ tier: 1 }, { unique: true });
  await db("orders").createIndex({ number: 1 }, { unique: true });
  await db("orders").createIndex({ ref: 1 }, { unique: true, sparse: true });
  await db("orders").createIndex({ nextCheck: 1 }, { sparse: true });
  await db("orders").createIndex(
    { trackId: 1 },
    {
      unique: true,
      partialFilterExpression: {
        provider: "zibal",
        trackId: { $type: "string" },
      },
    },
  );
  await db("orders").createIndex({ zibalTrackId: 1 }, { unique: true, sparse: true });
  await db("orders").createIndex({ student: 1, paid: 1, until: -1 });
  await db("orders").createIndex({zibalSettlementStudent:1},{unique:true,partialFilterExpression:{zibalSettlementStudent:{$type:"string"}}});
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
// Finance and checkout reflect purchased consultation only. A linked Note
// entitlement still contributes to feature access, never to a paid receipt.
async function paidLevel(student:string,now=Date.now(),includeFuture=false){
  const live=await db("orders").find({student,paid:true,until:{$gt:new Date(now)},...(includeFuture?{}:{$or:[{startsAt:{$exists:false}},{startsAt:{$lte:new Date(now)}}]})}).toArray();
  const tiers=live.filter(o=>o.kind!=="upgrade").map(o=>effectiveCycleTier(o,live));
  return tiers.includes("all")?3:tiers.includes("smart")?2:tiers.length?1:0;
}
export async function level(student:string,now=Date.now()){
  const paid=await paidLevel(student,now,true);
  return paid>=2?paid:enabled()&&await db("links").findOne({uid:student,until:{$gt:new Date(now)}})?2:paid;
}
export async function feature(student: string, n: number) {
  if ((await level(student)) < n)
    throw new ApiError(403, "اشتراک مناسب این قابلیت فعال نیست.");
}
const signature = (s: string) =>
  createHmac("sha256", process.env.CONSULT_PAYMENT_SECRET!)
    .update(s)
    .digest("hex");
// Keep the signed adapter opt-in. Missing or unreachable Zibal must
// never silently select another payment route.
function gateway() {
  if (process.env.CONSULT_PAYMENT_PROVIDER !== "signed") return false;
  if (direct() || (process.env.CONSULT_PAYMENT_SECRET?.trim().length || 0) < 32)
    return false;
  try {
    const target = new URL(process.env.CONSULT_CHECKOUT_URL || "");
    return target.protocol === "https:" && !target.username && !target.password;
  } catch {
    return false;
  }
}

function zibalExpiry(order:Record<string,unknown>){
  return order.provider==="zibal"||order.paymentProvider==="zibal"?paymentLinkExpiry(order.paymentLinkStartedAt??order.at):undefined;
}
function checkoutFor(order: Record<string, unknown>) {
  if ((order.provider==="zibal"||order.paymentProvider==="zibal")&&!paymentLinkLive(zibalExpiry(order)))return null;
  if (typeof order.checkoutUrl !== "string" || !order.checkoutUrl) return null;
  if (
    order.provider === "zibal" &&
    typeof order.trackId === "string" &&
    direct()
  )
    return paymentLink(order.trackId);
  if (order.paymentProvider === "zibal" && typeof order.zibalTrackId === "string" && zibalEnabled())
    return paymentLink(order.zibalTrackId);
  if (
    gateway() &&
    (!order.provider || order.provider === "signed") &&
    !order.trackId &&
    !order.authority && !order.zibalTrackId && order.paymentProvider!=="zibal" && order.paymentProvider!=="zibal-v2"
  )
    return order.checkoutUrl;
  return null;
}

async function readiness(student: string) {
  const record = await db("cases").findOne({ student });
  if (!record) return "profile";
  if (record.closed) return "closed";
  if (
    !record.coach ||
    !(await db("coaches").findOne({ uid: record.coach, active: true }))
  )
    return "coach";
  return "ready";
}

let renewalSweepRunning=false;
export async function collectRenewalDues(runtime:PurchaseFirstRuntime, now=Date.now()){
  if(renewalSweepRunning)return;
  renewalSweepRunning=true;
  try{
    const students=db("orders").aggregate([
      {$match:{paid:true,until:{$gt:new Date(now),$lte:new Date(now+RENEWAL_LEAD_DAYS*DAY_MS)}}},
      {$group:{_id:"$student"}},
    ]);
    for await(const row of students){
      const student=String(row._id);
      try{
        const [active,eligibility,pending]=await Promise.all([paidLevel(student,now),readiness(student),db("orders").findOne({checkoutStudent:student})]);
        const projection=await renewalFor(student,active,eligibility==="ready",!!pending,runtime,now);
        const due=projection.renewalDue;
        if(due?.status==="upcoming")await enqueueNative("renewal:"+student+":"+due.cycleId,student,"renewals",new Date(due.dueAt));
        if(due?.status==="upcoming"&&process.env.CONSULT_PUSH_PRIVATE&&await db("push").findOne({uid:student},{projection:{_id:1}})){
          const claimed=await db("renewal_due").updateOne({student,cycleId:due.cycleId,pushAttemptedAt:{$exists:false}},{$set:{pushAttemptedAt:now}});
          if(claimed.modifiedCount)await push(student,"renewals").catch(()=>console.warn("Renewal push unavailable"));
        }
      }catch{console.warn("Renewal notice temporarily unavailable");}
    }
  }finally{renewalSweepRunning=false;}
}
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
  const signedOrder = {
    number,
    amount,
    authority: { $exists: false },
    paymentState: { $ne: "failed" },
    trackId: { $exists: false },
    provider: { $in: ["signed", null] },
    paymentProvider:{ $nin:["zibal","zibal-v2"] },
    zibalTrackId:{ $exists:false },
  };
  const order=await db("orders").findOne(signedOrder);
  if (!order) throw new ApiError(400, "مغایرت سفارش");
  let changed=false;
  if (!order.paid)
    changed=!!(await db("orders").updateOne(
      { ...signedOrder, paid: false },
      {
        $set: {
          paid: true,
          paymentState: "paid",
          at: new Date(),
          ref,
          until: new Date(Date.now() + order.days * 86400000),
        },
        $unset: { checkoutStudent: "", checkoutUrl: "" },
      },
    )).modifiedCount;
  if (!(await db("orders").findOne({ number, ref, paid: true })))
    throw new ApiError(409, "سفارش قبلاً پردازش شده است.");
  if(changed)await recordActivity({type:"payment-verified",actorRole:"student",actorId:String(order.student),resourceId:String(order._id),key:String(order._id)});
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
        { coach, paid: true, paymentState:{$ne:"duplicate-review"}, ...(before ? { _id: { $lt: oid(before) } } : {}) },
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
            kind:1,upgradeState:1,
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
    await clearUnsent(uid);
    await expireZibalCheckout(uid);
    const [offers, orders, hasPaid, eligibility, active, pending] =
      await Promise.all([
        db("offers")
          .find(
            { enabled: true },
            { projection: { tier: 1, days: 1, amount: 1, enabled: 1 } },
          )
          .toArray(),
        db("orders")
          .find(
            { student: uid },
            {
              projection: {
                tier: 1,
                amount: 1,
                at: 1,
                days: 1,
                paid: 1,
                payout: 1,
                until: 1,
                coupon: 1,
                ref: 1,
                bankRef: 1,
                installments: 1,
                student: 1,
                coach: 1,
                paymentState: 1,
                retryExpiredAt:1,
                v2OrderId:1,
                purchaseVersion:1,
                startsAt:1,
                kind:1,
                upgradeState:1,
                upgradeCycleId:1,
              },
            },
          )
          .sort({ at: -1 })
          .limit(100)
          .toArray(),
        db("orders").findOne(
          { student: uid, paid: true,kind:{$ne:"upgrade"} },
          { projection: { _id: 1 } },
        ),
        readiness(uid),
        paidLevel(uid),
        db("orders").findOne({ checkoutStudent: uid }),
      ]);
    // A notice failure must not make an otherwise valid billing page unavailable.
    const cycle=await renewalFor(uid,active,eligibility==="ready",!!pending,purchaseFirstFor(req)).catch(()=>undefined);
    const planChange=req.user?.role==="user"?await planChangeFor(uid,active,eligibility==="ready",!!pending,purchaseFirstFor(req)).catch(()=>null):null;
    const upgrade=req.user?.role==="user"?await upgradeFor(uid,purchaseFirstFor(req)).catch(()=>null):null;
    res.json({
      ...(cycle||{}),
      upgrade,
      planChange,
      offers: await displayedOffers(offers.map((o) => ({
        ...o,
        firstMonth: hasPaid
          ? null
          : firstMonthPrice({ tier: o.tier, days: o.days, amount: o.amount }),
      }))),
      orders,
      eligibility,
      pending: pending && pending.kind!=="upgrade" ? {
        id: pending._id,
        tier: pending.tier,
        amount: pending.amount,
        days: pending.days,
        state: pending.paymentState || "ready",
        canCheck: canReconcileZibal(pending),
        linkExpiresAt:zibalExpiry(pending),
        canResume: !!(
          checkoutFor(pending) &&
          (!pending.paymentState || pending.paymentState === "ready") &&
          !active &&
          eligibility === "ready" &&
          pending.terms?.version === "2026-12-21-v2" &&
          (await db("cases").findOne({ student: uid, coach: pending.coach }))
        ),
      } : null,
      on: gateway() || direct(),
      provider: direct() ? "zibal" : gateway() ? "signed" : null,
      level: active,
    });
  }),
);
const studentUpgrade=(run:(req:Req)=>Promise<unknown>)=>handle(async(req:Req,res)=>{
  if(req.user!.role!=="user")throw new ApiError(403,"این گزینه برای حساب دانش‌آموز است.");
  res.json(await run(req));
});
billing.post("/upgrade/quote",studentUpgrade(req=>quoteUpgrade(req.user!.id,upgradeQuoteInput.parse(req.body),purchaseFirstFor(req))));
billing.post("/upgrade/start",studentUpgrade(req=>startUpgrade(req.user!.id,upgradeStartInput.parse(req.body),purchaseFirstFor(req))));
billing.post("/upgrade/check",studentUpgrade(req=>checkUpgrade(req.user!.id,upgradeCheckInput.parse(req.body).id,purchaseFirstFor(req))));
billing.post("/plan-change",handle(async(req:Req,res)=>{
  if(req.user!.role!=="user")throw new ApiError(403,"این گزینه برای حساب دانش‌آموز است.");
  const student=req.user!.id,input=planChangeInput.parse(req.body);
  const [active,eligibility,pending]=await Promise.all([paidLevel(student),readiness(student),db("orders").findOne({checkoutStudent:student})]);
  res.json({planChange:await savePlanChange(student,input,active,eligibility==="ready",!!pending,purchaseFirstFor(req))});
}));
billing.post(
  "/recheck",
  handle(async (req: Req, res) => {
    await expireZibalCheckout(req.user!.id);
    const pending = await db("orders").findOne({
      _id: oid(req.body.id),
      student: req.user!.id,
      kind:{$ne:"upgrade"},
    });
    if (!pending) throw new ApiError(404, "سفارش پیدا نشد.");
    if (pending.paid) return res.json({ status: pending.paymentState==="duplicate-review"?"review":"verified" });
    if (pending.paymentState === "failed")
      return res.json({ status: "failed" });
    if (
      canReconcileZibal(pending) &&
      (!pending.lastInquiry || +pending.lastInquiry < Date.now() - 10_000)
    ) {
      const lock = await db("orders").updateOne(
        {
          _id: pending._id,
          paid: false,
          $or: [
            { lastInquiry: { $exists: false } },
            { lastInquiry: { $lt: new Date(Date.now() - 10_000) } },
          ],
        },
        { $set: { lastInquiry: new Date() } },
      );
      if (lock.matchedCount)
        return res.json({ status: await reconcile(pending.number,false,historicalZibalOrder(pending)) });
    }
    res.json({ status: "pending" });
  }),
);
billing.post(
  "/resume",
  handle(async (req: Req, res) => {
    const student = req.user!.id;
    const order = await db("orders").findOne({
      _id: oid(req.body.id),
      checkoutStudent: student,
      kind:{$ne:"upgrade"},
      paid: false,
    });
    const url = order && checkoutFor(order);
    if (
      !order ||
      !url ||
      (order.paymentState && order.paymentState !== "ready") ||
      order.terms?.version !== "2026-12-21-v2" ||
      order.amount !== req.body.expectedAmount ||
      (await paidLevel(student,Date.now(),true)) ||
      (await readiness(student)) !== "ready" ||
      !(await db("cases").findOne({ student, coach: order.coach }))
    )
      throw new ApiError(409, "وضعیت سفارش تغییر کرده است. دوباره بررسی کن.");
    const expiry=zibalExpiry(order);
    if(expiry!==undefined&&!paymentLinkLive(expiry))throw new ApiError(409,"اعتبار لینک پایان یافته است. وضعیت پرداخت را بررسی کن.");
    res.set("Cache-Control","no-store").json({ url, orderId:String(order._id),linkExpiresAt:expiry });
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
  if (body.code && !code.safeParse(body.code).success)
    throw new ApiError(
      400,
      "کد تخفیف باید ۳ تا ۳۰ حرف یا رقم انگلیسی، خط تیره یا زیرخط باشد.",
    );
  const discount = body.code
    ? await db("coupons").findOne({
        code: code.parse(body.code),
        percent:{$gte:1,$lte:95},
        expires: { $gt: new Date() },
      })
    : null;
  if (body.code && (!discount||!Number.isInteger(discount.percent))) throw new ApiError(400, "کد تخفیف معتبر نیست.");
  const firstPrice = firstMonthPrice({
    tier: String(offer.tier),
    amount: Number(offer.amount),
    days: Number(offer.days),
  });
  const intro =
    firstPrice !== null &&
    !(await db("orders").findOne({ student, paid: true,kind:{$ne:"upgrade"} }));
  const base = intro ? firstPrice! : offer.amount;
  const discounted = Number((BigInt(base)*BigInt(100-(discount?.percent||0))+99n)/100n);
  const fiscal = await orderPrice(offer.amount,discounted);
  const amount = fiscal ? Number(fiscal.total) : discounted;
  if (direct()) rialsFor(amount);
  return {
    offer,
    discount,
    fiscal, intro: !!intro,
    base,
    amount,
  };
}
billing.post(
  "/quote",
  handle(async (req: Req, res) => {
    if(await db("orders").findOne({student:req.user!.id,kind:"upgrade",checkoutStudent:req.user!.id}))throw new ApiError(409,"ابتدا وضعیت سفارش ارتقا را بررسی کن.");
    if((await purchaseFirstFor(req).state(req.user!.id)).mode==="v2")throw new ApiError(409,"از مسیر خرید جدید پنل استفاده کن.");
    const { offer, discount, amount, intro, base, fiscal } =
      await priceOffer(req.body, req.user!.id);
    res.json({
      ...(fiscal ? {vat:Number(fiscal.vat),policy:fiscal.policy}:{}),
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
    if(await db("orders").findOne({student:req.user!.id,kind:"upgrade",checkoutStudent:req.user!.id}))throw new ApiError(409,"ابتدا وضعیت سفارش ارتقا را بررسی کن.");
    if((await purchaseFirstFor(req).state(req.user!.id)).mode==="v2")throw new ApiError(409,"از مسیر خرید جدید پنل استفاده کن.");
    if (!gateway() && !direct()) throw new ApiError(503, "درگاه فعال نیست.");
    if (
      req.body.acceptTerms !== true ||
      req.body.termsVersion !== "2026-12-21-v2"
    )
      throw new ApiError(400, "پذیرش شرایط خرید لازم است.");
    const student = req.user!.id,
      { coach, closed } = await access(student, student, "student");
    if (closed) throw new ApiError(409, "پرونده بایگانی شده است.");
    await clearUnsent(student);
    await expireZibalCheckout(student);
    const { offer, discount, amount, intro, base, fiscal } =
      await priceOffer(req.body, req.user!.id);
    if (!coach) throw new ApiError(400, "ابتدا مشاور اختصاص داده شود.");
    if (await paidLevel(student,Date.now(),true))
      throw new ApiError(
        409,
        "تا پایان اشتراک فعلی امکان خرید دوباره وجود ندارد.",
      );
    if (
      req.body.expectedAmount !== amount ||
      (fiscal && req.body.expectedPolicy!==undefined && req.body.expectedPolicy!==fiscal.policy) ||
      (req.body.expectedDays !== undefined &&
        req.body.expectedDays !== offer.days)
    )
      throw new ApiError(409, "مبلغ تغییر کرده است. دوباره مبلغ را بررسی کن.");
    const owner = await db("coaches").findOne({ uid: coach, active: true });
    if (!owner) throw new ApiError(409, "مشاور غیرفعال است.");
    const share = owner.commission ?? offer.share,
      plan = offer.tier,
      days = offer.days;
    const number = randomUUID();
    let issuedOrderId:string;
    try {
      const created=await db("orders").insertOne({
        student,
        coach,
        checkoutStudent: student,
        paymentState: "starting",
        provider: direct() ? "zibal" : "signed",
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
        ...(fiscal ? {fiscal}:{}),
        payout: fiscal ? 0 : Math.floor((amount * share) / 100),
        number,
        paid: false,
      });
      issuedOrderId=String(created.insertedId);
    } catch (e) {
      if ((e as { code?: number }).code === 11000) {
        const existing = await db("orders").findOne({
          checkoutStudent: student,
          paid: false,
        });
        const url = existing && checkoutFor(existing);
        if (
          existing &&
          url &&
          existing.tier === plan &&
          existing.amount === amount &&
          existing.installments === 1 &&
          existing.coach === coach &&
          existing.days === days &&
          (existing.paymentState === undefined ||
            existing.paymentState === "ready") &&
          (existing.coupon || "") === (discount?.code || "") &&
          existing.terms?.version === "2026-12-21-v2"
        )
          return res.set("Cache-Control","no-store").json({ url, orderId:String(existing._id),linkExpiresAt:zibalExpiry(existing) });
        throw new ApiError(
          409,
          "سفارش دیگری باز است. وضعیت آن را در همین صفحه بررسی کن.",
        );
      }
      throw e;
    }
    const reservation = { number, paid: false, paymentState: "starting" };
    try {
      // A previous callback may have settled between pricing and reservation.
      if (
        (await paidLevel(student,Date.now(),true)) ||
        (intro && (await db("orders").findOne({ student, paid: true,kind:{$ne:"upgrade"} })))
      )
        throw new ApiError(409, "اشتراک تغییر کرد. وضعیت حسابت را بررسی کن.");
      const paymentLinkStartedAt=new Date();
      const link = direct()
        ? {
            ...(await begin(number, amount)),
            paymentLinkStartedAt,
            nextCheck: new Date(Date.now() + 120_000),
          }
        : { checkoutUrl: signedUrl(number, amount) };
      const ready = await db("orders").updateOne(reservation, {
        $set: { ...link, paymentState: "ready" },
      });
      if (!ready.matchedCount)
        throw new ApiError(409, "وضعیت سفارش تغییر کرده است. دوباره بررسی کن.");
      if ("paymentLinkStartedAt" in link&&await paidLevel(student,Date.now(),true)){
        await db("orders").updateOne({number,paid:false,checkoutStudent:student},{$set:{paymentState:"expired",retryExpiredAt:new Date(),expiryRechecks:0,nextCheck:new Date()},$unset:{checkoutStudent:"",introStudent:"",checkoutUrl:""}});
        throw new ApiError(409,"اشتراک تأیید شد. نیازی به پرداخت دوباره نیست.");
      }
      const expiry="paymentLinkStartedAt" in link?paymentLinkExpiry(paymentLinkStartedAt):undefined;
      res.set("Cache-Control","no-store").json({ ...(expiry===undefined||paymentLinkLive(expiry)?{url:link.checkoutUrl}:{}),orderId:issuedOrderId,linkExpiresAt:expiry });
    } catch (error) {
      // No payment URL has left the server in the starting state.
      await db("orders").updateOne(reservation, release);
      throw error;
    }
  }),
);
function signedUrl(number: string, amount: number) {
  const target = new URL(process.env.CONSULT_CHECKOUT_URL!);
  target.searchParams.set("number", number);
  target.searchParams.set("amount", String(amount));
  target.searchParams.set(
    "signature",
    signature("order." + number + "." + amount),
  );
  return target.href;
}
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
    if(finance2())throw new ApiError(409,"تعرفه را در امور مالی نسخه دو ثبت کنید.");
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
    const grant=await db("orders").insertOne({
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
    await recordActivity({type:"complimentary-granted",actorRole:"admin",actorId:req.user!.id,subjectId:student,resourceId:String(grant.insertedId),key:String(grant.insertedId)});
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
