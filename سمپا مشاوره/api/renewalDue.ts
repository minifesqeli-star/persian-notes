import {orderPrice} from "./economy/pricing";
import {effectiveCycleTier} from "./upgradeCycle";

import {db} from "./db";
import {knownRenewalOffer,remainingDays,renewalWindow,type RenewalDue,type SubscriptionSummary} from "../subscriptionRenewal";
import type {PlanKey} from "../planIdentity";
import type {PurchaseFirstRuntime} from "./purchaseFirst";
import {User} from "../../server/src/models/User.js";
const levelTier:Record<number,PlanKey>={1:"base",2:"smart",3:"all"};
const validTier=(v:unknown):v is PlanKey=>v==="base"||v==="smart"||v==="all";
export type RenewalProjection={subscription:SubscriptionSummary|null;renewalDue:RenewalDue|null};
const empty:RenewalProjection={subscription:null,renewalDue:null};
export async function renewalIndexes(){
  // This is a notice ledger, not the orders collection. No gateway or entitlement writes.
  await db("renewal_due").createIndex({student:1,cycleId:1},{unique:true});
  await db("orders").createIndex({paid:1,until:1,student:1});
}
export async function renewalFor(student:string,active:number,eligible:boolean,pending:boolean,runtime:PurchaseFirstRuntime,now=Date.now()):Promise<RenewalProjection>{
  if(!/^[a-f0-9]{24}$/.test(student)||!Number.isSafeInteger(now)||now<0)return empty;
  const t=levelTier[active];
  if(active&&!t)return empty;
  // Match the exact server entitlement tier. Linked-only access is not a paid expiry.
  // Historical same-tier overlaps retain the latest matching expiry for read-only
  // renewal notices. Actual upgrade admission still requires a single base cycle.
  const receipts=await db("orders").find({student,paid:true,
    until:active?{$gt:new Date(now)}:{$lte:new Date(now)},
    $or:[{startsAt:{$exists:false}},{startsAt:{$lte:new Date(now)}}]
  }).sort({until:-1,_id:-1}).toArray();
  const current=receipts.filter(o=>o.kind!=="upgrade"&&o.until instanceof Date&&Number.isSafeInteger(+o.until))
    .map(base=>({base,tier:effectiveCycleTier(base,receipts)})).find(c=>c.tier&&(!t||c.tier===t));
  const order=current?.base,effective=current?.tier;
  if(!order||!effective||t&&effective!==t)return empty;
  const endsAt=+order.until,days=remainingDays(endsAt,now);
  if(days===null||active&&days===0)return empty;
  const mode=await runtime.state(student);
  const isV2=order.purchaseVersion===2;
  if(mode.mode==="v2"){
    // V2 expiry must agree with the verified activation and current scoped journey.
    const expected=active?"active":"expired";
    const current=mode.view?.order;
    if(!isV2||mode.view?.result!=="ready"||mode.view?.journey?.state!==expected||
      !current||current.id!==order.v2OrderId||current.endsAt!==endsAt||current.tier!==order.tier)return empty;
  }else if(isV2)return empty;
  const subscription=active?{endsAt,remainingDays:days}:null;
  const noDue={subscription,renewalDue:null};
  if(!eligible||pending||!Number.isSafeInteger(order.amount)||order.amount<=0||typeof order.ref!=="string"||!order.ref.trim())return noDue;
  // Never create a notice for closed, blocked, non-student accounts, or a V2 buyer
  // whose authority/released tariff is not valid. No provider request is made.
  const account=await User.findOne({_id:student,blocked:{$ne:true},$or:[{role:"user"},{role:{$exists:false}}]}).select("_id").lean();
  if(!account)return noDue;
  if(isV2&&(!mode.newOrdersEnabled||!(mode.buyerApproved||mode.buyerAuthorityAttested)||!await db("purchase_v2_orders").findOne({studentId:student,id:order.v2OrderId,"payment.state":"verified","activation.endsAt":endsAt},{projection:{_id:1}})))return noDue;
  const offer=await db("offers").findOne({tier:effective,enabled:true});
  if(!knownRenewalOffer(offer,effective,isV2))return noDue;
  const fiscal=await orderPrice(offer!.amount,offer!.amount,now);
  const renewalAmount=fiscal?Number(fiscal.total):offer!.amount;
  const cycleId=String(order._id);
  const key={student,cycleId};
  if(active&&renewalWindow(endsAt,now)){
    // Concurrent first reads/sweeps share a unique compound key. Snapshot the initial
    // regular tariff, never use an introductory discount for the renewal notice.
    await db("renewal_due").updateOne(key,{$setOnInsert:{...key,tier:effective,issuedAt:now,dueAt:endsAt,amountToman:renewalAmount,periodDays:offer!.days}},{upsert:true}).catch(async e=>{
      if((e as {code?:number}).code!==11000||!await db("renewal_due").findOne(key))throw e;
    });
  }
  if(active&&!renewalWindow(endsAt,now))return noDue;
  const due=await db("renewal_due").findOne(key);
  if(!due||due.dueAt!==endsAt||!validTier(due.tier)||!Number.isSafeInteger(due.amountToman)||due.amountToman<=0||
    !Number.isSafeInteger(due.periodDays)||!Number.isSafeInteger(due.issuedAt))return noDue;
  return {subscription,renewalDue:{cycleId,tier:effective,issuedAt:due.issuedAt,dueAt:endsAt,amountToman:due.tier===effective?due.amountToman:renewalAmount,periodDays:due.tier===effective?due.periodDays:offer!.days,status:active?"upcoming":"available",priceChanged:due.tier!==effective||renewalAmount!==due.amountToman||offer!.days!==due.periodDays}};
}
