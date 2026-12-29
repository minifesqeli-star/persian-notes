import {recordActivity} from "./adminActivity";
import { z } from "zod";
import { PAYMENT_LINK_MS } from "../paymentRecovery";
import { handle, ApiError, db } from "./db";

// https://help.zibal.ir/ipg/ (standard, non-lazy IPG)
const origin = "https://gateway.zibal.ir";
const merchant = () =>
  process.env.CONSULT_ZIBAL_MERCHANT?.trim() ||
  process.env.ZIBAL_MERCHANT?.trim();
export const isTestMerchant = () => merchant()?.toLowerCase() === "zibal";
export const direct = () =>
  !!merchant() && !(process.env.NODE_ENV === "production" && isTestMerchant());
export const callbackUrl = "https://sampastudy.ir/api/payments/zibal";

const positiveId = z
  .union([
    z.number().int().positive().safe(),
    z.string().regex(/^[1-9]\d{0,18}$/),
  ])
  .transform(String);

type Action = "request" | "verify" | "inquiry";
const reply = z.object({
  result: z.number().int(),
  status: z.number().int().nullish(),
  trackId: positiveId.nullish(),
  amount: z.number().int().safe().nullish(),
  orderId: z.string().nullish(),
  refNumber: positiveId.nullish(),
});
type Reply = z.infer<typeof reply>;

async function post(action: Action, data: object): Promise<Reply> {
  if (!direct()) throw Error("Zibal is not configured");
  const response = await fetch(origin + "/v1/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ merchant: merchant(), ...data }),
    signal: AbortSignal.timeout(10_000),
    redirect: "error",
  });
  const result = reply.safeParse(await response.json().catch(() => null));
  if (
    !response.ok ||
    !result.success ||
    (result.data.result !== 100 &&
      !(action === "verify" && [201, 202].includes(result.data.result)))
  ) {
    console.warn(
      "Zibal",
      action,
      response.status,
      result.data?.result ?? "invalid response",
    );
    throw Error("Zibal request not confirmed");
  }
  return result.data;
}

export function paymentLink(trackId: string) {
  return origin + "/start/" + positiveId.parse(trackId);
}

export function rialsFor(amount: number) {
  const rials = amount * 10;
  if (!Number.isSafeInteger(rials) || rials < 1000 || rials > 4_000_000_000)
    throw new ApiError(400, "مبلغ سفارش خارج از محدودهٔ مجاز زیبال است.");
  return rials;
}

export async function begin(number: string, amount: number) {
  const rials = rialsFor(amount);
  try {
    const result = await post("request", {
      amount: rials,
      orderId: number,
      callbackUrl,
      description: "اشتراک سمپا مشاوره",
    });
    if (!result.trackId) throw Error("Missing trackId");
    return {
      trackId: result.trackId,
      checkoutUrl: paymentLink(result.trackId),
    };
  } catch {
    throw new ApiError(
      502,
      "ارتباط با زیبال برقرار نشد. سبد خریدت محفوظ است. دوباره تلاش کن.",
    );
  }
}


// Same existing direct merchant and strict reconciliation contract, but no
// ordinary subscription callback/period mutation. Only a confirmed matching
// inquiry or verify can grant a supplemental upgrade.
export async function verifyLegacyUpgrade(number:string,trackId:string,amount:number,call:(action:"inquiry"|"verify",payload:object)=>Promise<Reply>){
  const track=positiveId.parse(trackId),payload={trackId:Number.isSafeInteger(+track)?+track:track};
  const expected=rialsFor(amount);
  const matches=(r:Reply)=>r.result===100&&r.orderId===number&&r.amount===expected&&(r.trackId==null||r.trackId===track);
  let result=await call("inquiry",payload);
  if(!matches(result))throw new ApiError(409,"تطابق سفارش ارتقا تأیید نشد.");
  if(result.status===2){
    result=await call("verify",payload);
    if(result.result!==100)result=await call("inquiry",payload);
  }
  if(!matches(result))throw new ApiError(409,"تطابق سفارش ارتقا تأیید نشد.");
  if(result.status!=null&&terminal.has(result.status))throw new ApiError(409,"درگاه وضعیت نهایی ناموفق گزارش کرد؛ سفارش ارتقا نیازمند بررسی است.");
  return result.status===1?"zibal_"+track:undefined;
}
export function legacyUpgradeProvider(){
  if(process.env.NODE_ENV!=="production"||!direct()||isTestMerchant())return;
  return {
    async request(number:string,amount:number){
      const result=await post("request",{amount:rialsFor(amount),orderId:number,callbackUrl:"https://sampastudy.ir/api/payments/zibal-v2",description:"ارتقای طرح سمپا مشاوره"});
      if(!result.trackId)throw new ApiError(502,"شناسهٔ درگاه صادر نشد.");
      return {trackId:result.trackId,url:paymentLink(result.trackId)};
    },
    verify:(number:string,trackId:string,amount:number)=>verifyLegacyUpgrade(number,trackId,amount,post),
  };
}

export const release = {
  $set: { paymentState: "failed" },
  $unset: {
    checkoutStudent: "",
    introStudent: "",
    checkoutUrl: "",
    nextCheck: "",
    checkingUntil: "",
  },
} as const;

// Reclaim only a reservation for which no URL or provider ID was issued.
// Keep legacy reservations with an authority until individually reconciled.
export async function clearUnsent(student: string) {
  await db("orders").updateOne(
    {
      checkoutStudent: student,
      kind: {$ne:"upgrade"},
      upgradeTrackId:{$exists:false},
      paid: false,
      trackId: { $exists: false },
      zibalTrackId: { $exists: false },
      authority: { $exists: false },
      checkoutUrl: { $exists: false },
      at: { $lt: new Date(Date.now() - 60_000) },
    },
    release,
  );
}

type Status = "verified" | "pending" | "failed" | "cancelled" | "unknown" | "review";
const terminal = new Set([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 18, 21]);

const historicalZibalFilter={paymentProvider:"zibal",trackId:null,zibalTrackId:{$type:"string"},authority:null,kind:{$ne:"upgrade"}};
const directZibalFilter={provider:"zibal",trackId:{$type:"string"},zibalTrackId:null,authority:null,kind:{$ne:"upgrade"}};
export function historicalZibalOrder(row:Record<string,unknown>){
  return row.paymentProvider==="zibal"&&row.trackId==null&&row.authority==null&&row.kind!=="upgrade"&&typeof row.zibalTrackId==="string"&&/^[1-9]\d{0,18}$/.test(row.zibalTrackId);
}
export function canReconcileZibal(row:Record<string,unknown>){
  return direct()&&(row.provider==="zibal"&&typeof row.trackId==="string"&&row.zibalTrackId==null&&row.authority==null&&row.kind!=="upgrade"||historicalZibalOrder(row));
}
// Expiration releases only the exclusive checkout/intro reservation. It is
// NOT a bank failure: the original track, amount, order and verification
// state remain available for independent callback and scheduled inquiry.
export async function expireZibalCheckout(student:string,now=Date.now()){
  const cutoff=now-PAYMENT_LINK_MS,at=new Date(now),expired={$lte:new Date(cutoff)};
  const filter={
    student,checkoutStudent:student,paid:false,
    $and:[
      {$or:[{...directZibalFilter,trackId:{$regex:/^[1-9]\d{0,18}$/}},{...historicalZibalFilter,zibalTrackId:{$regex:/^[1-9]\d{0,18}$/}}]},
      {$or:[{paymentLinkStartedAt:expired},{paymentLinkStartedAt:{$type:"number",$lte:cutoff}},
        {paymentLinkStartedAt:null,at:expired},{paymentLinkStartedAt:null,at:{$type:"number",$lte:cutoff}}]}
    ]
  };
  const existing=await db("orders").findOne(filter);
  if(!existing)return;
  const track=String(existing.trackId??existing.zibalTrackId);
  // A malformed/ambiguous provider mapping is not a normal expiry.
  if(await db("orders").findOne({_id:{$ne:existing._id},$or:[{trackId:track},{zibalTrackId:track},{upgradeTrackId:track}]})||await db("purchase_v2_attempts").findOne({trackId:track}))return;
  await db("orders").updateOne({...filter,_id:existing._id},{$set:{paymentState:"expired",retryExpiredAt:at,expiryRechecks:0,nextCheck:at},
    $unset:{checkoutStudent:"",introStudent:"",checkoutUrl:""}});

}
const paidResult=(row:Record<string,unknown>|null|undefined):Status=>row?.paid?row.paymentState==="duplicate-review"?"review":"verified":row?.paymentState==="failed"?"failed":"pending";

// A paid retry can arrive out of order. An exclusive, partial unique
// settlement key is set in the same update as the first paid cycle, not in
// a separate lock which could be left orphaned after a crash. A second
// verified debit stays in accounting history as a refund-review liability;
// it cannot create a second subscription or advisor payout.
async function settleZibal(order:Record<string,any>,match:Record<string,unknown>,result:Reply,trackId:string,historical:boolean):Promise<Status>{
  const student=String(order.student),now=new Date();
  const receipts=db("orders");
  await receipts.updateMany({zibalSettlementStudent:student,paid:true,until:{$lte:now}},{$unset:{zibalSettlementStudent:""}});
  const evidence={paid:true,ref:historical?"zb_"+result.refNumber:"zibal_"+trackId,...(result.refNumber?{bankRef:result.refNumber}:{}),at:now};
  const unset={checkoutStudent:"",checkoutUrl:"",checkingUntil:"",nextCheck:""};
  const current=await receipts.findOne({_id:order._id},{projection:{retryExpiredAt:1}});
  const expiredAt=current?.retryExpiredAt;
  const other=await receipts.findOne({student,_id:{$ne:order._id},kind:{$ne:"upgrade"},paid:true,paymentState:{$ne:"duplicate-review"},
    $or:[{until:{$gt:now}},...(expiredAt instanceof Date?[{at:{$gte:expiredAt}}]:[])]});
  const review=async()=>{
    const saved=await receipts.updateOne(match,{$set:{...evidence,paymentState:"duplicate-review",payout:0,refundReviewRequired:true},
      $unset:{...unset,introStudent:"",until:"",zibalSettlementStudent:""}});
    if(saved.modifiedCount)await recordActivity({type:"payment-review",actorRole:"student",actorId:student,resourceId:String(order._id),key:String(order._id),occurredAt:now});
    return saved.matchedCount?"review":"pending";
  };
  if(other)return review();
  try{
    const saved=await receipts.updateOne(match,{$set:{...evidence,paymentState:"paid",zibalSettlementStudent:student,until:new Date(+now+order.days*86400000)},$unset:unset});
    if(!saved.matchedCount)return "pending";
    if(saved.modifiedCount)await recordActivity({type:"payment-verified",actorRole:"student",actorId:student,resourceId:String(order._id),key:String(order._id),occurredAt:now});
    // A newer ready link might already have been handed to the buyer.
    // Hide it and continue independent verification; never mark it unpaid.
    await receipts.updateMany({student,checkoutStudent:student,paid:false,_id:{$ne:order._id},$or:[directZibalFilter,historicalZibalFilter]},
      {$set:{paymentState:"expired",retryExpiredAt:now,expiryRechecks:0,nextCheck:now},$unset:{checkoutStudent:"",introStudent:"",checkoutUrl:""}}).catch(()=>console.warn("Zibal retry cleanup pending"));
    return "verified";
  }catch(error){
    if((error as {code?:number}).code===11000&&await receipts.findOne({zibalSettlementStudent:student,_id:{$ne:order._id},paid:true,until:{$gt:now}}))return review();
    throw error; // a duplicate bank ref or other unique field is NOT proof
  }
}
export async function reconcile(
  number: string,
  fromBank = false,
  historical=false,
): Promise<Status> {
  if (!direct()) return "pending";
  const now = new Date(),trackField=historical?"zibalTrackId":"trackId";
  const format=historical?historicalZibalFilter:directZibalFilter;
  const order = await db("orders").findOneAndUpdate(
    {
      number,
      ...format,
      paid: false,
      paymentState: { $ne: "failed" },
      $or: [
        { checkingUntil: { $exists: false } },
        { checkingUntil: { $lte: now } },
      ],
    },
    {
      $set: {
        checkingUntil: new Date(+now + 45_000),
        nextCheck: new Date(+now + 60_000),
        ...(fromBank ? { paymentState: "verifying" } : {}),
      },
      $inc: { checks: 1,expiryRechecks:1 },
    },
    { returnDocument: "after", includeResultMetadata: false },
  );
  if (!order) {
    const row = await db("orders").findOne({ number,...format });
    return paidResult(row);
  }
  const match = {
    number,
    ...format,
    paid: false,
    [trackField]:order[trackField],
    checkingUntil: order.checkingUntil,
  };
  try {
    const trackId = positiveId.parse(order[trackField]);
    // Historical records cannot be reconciled if any other gateway mapping
    // owns this track or the old receipt has invalid period metadata.
    if(historical&&(!Number.isSafeInteger(order.days)||order.days<1||order.days>366))return "pending";
    if(await db("orders").findOne({_id:{$ne:order._id},$or:[{trackId},{zibalTrackId:trackId},{upgradeTrackId:trackId}]})||await db("purchase_v2_attempts").findOne({trackId}))return "pending";
    const payload = {
      trackId: Number.isSafeInteger(+trackId) ? +trackId : trackId,
    };
    const expectedAmount = rialsFor(order.amount);
    function matches(r: Reply) {
      return (
        r.result === 100 &&
        r.orderId === number &&
        r.amount === expectedAmount &&
        (r.trackId == null || r.trackId === trackId)
      );
    }
    // A redirect only tells us where to start. 201 (already verified) and
    // 202 (unpaid or failed) both need a matching server-side inquiry.
    let result = fromBank&&!historical ? await post("verify", payload) : undefined;
    if (!result || result.result !== 100) {
      result = await post("inquiry", payload);
      if (!matches(result)) return "pending";
      if (result.status != null && terminal.has(result.status)) {
        const closed = await db("orders").updateOne(match, release);
        return closed.matchedCount
          ? result.status === 3
            ? "cancelled"
            : "failed"
          : "pending";
      }
      if (result.status === 2) {
        const lock = await db("orders").updateOne(match, {
          $set: { paymentState: "verifying" },
        });
        if (!lock.matchedCount) return "pending";
        result = await post("verify", payload);
        if (result.result === 201 || historical&&result.status!==1) result = await post("inquiry", payload);
      }
    }
    // Only status 1 means paid AND confirmed. Do not book a transaction
    // from a callback, an unconfirmed status 2 or a bare result code.
    if (!matches(result) || result.status !== 1 || historical&&!result.refNumber) return "pending";
    // Zibal returns refNumber: null for successful sandbox payments.
    // The session trackId is the stable unique reference across retries.
    return await settleZibal(order,match,result,trackId,historical);
  } catch {
    console.warn("Zibal confirmation pending");
    return "pending";
  } finally {
    const checks=order.retryExpiredAt?order.expiryRechecks:order.checks;
    const delay = Math.min(60, 2 ** Math.min(6, checks - 1));
    await db("orders").updateOne(
      match,
      checks < 12
        ? {
            $unset: { checkingUntil: "" },
            $set: { nextCheck: new Date(Date.now() + delay * 60_000) },
          }
        : { $unset: { checkingUntil: "", nextCheck: "" } },
    );
  }
}

export async function checkDuePayments() {
  if (!direct()) return;
  const rows = await db("orders")
    .find(
      {
        $or:[directZibalFilter,historicalZibalFilter],
        paid: false, paymentState:{$ne:"failed"},
        nextCheck: { $lte: new Date() },
      },
      { projection: { number: 1,provider:1,paymentProvider:1,zibalTrackId:1,trackId:1,authority:1,kind:1 } },
    )
    .sort({ nextCheck: 1 })
    .limit(12)
    .toArray();
  for (let i = 0; i < rows.length; i += 3)
    await Promise.all(rows.slice(i, i + 3).map((row) => reconcile(row.number,false,historicalZibalOrder(row))));
}

export const verify = handle(async (req, res) => {
  const query = z
    .object({
      orderId: z.string().uuid(),
      trackId: positiveId,
      success: z.enum(["0", "1"]),
    })
    .safeParse(req.query);
  let status: Status = "unknown";
  if (query.success && direct()) {
    const { orderId: number, trackId, success } = query.data;
    try {
      const row = await db("orders").findOne({
        number,
        trackId,
        provider: "zibal",
      });
      if (row?.paid) status = paidResult(row);
      else if (row) status = await reconcile(number, success === "1");
    } catch {
      status = "pending";
    }
  }
  res.redirect("/?payment=" + status);
});

// Versioned purchase-first provider and callback for previously issued legacy-format orders.
export { zibalConfig, zibalEnabled, zibalClient, tomanToRial, boundZibalVerification, beginZibal, verifyZibal } from "./zibalPurchase";
