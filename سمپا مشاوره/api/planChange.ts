import {recordActivity} from "./adminActivity";
import {randomUUID} from "node:crypto";
import {displayedOffers} from "./economy/pricing";
import {latestBaseCycle} from "./upgradeCycle";
import {z} from "zod";
import {ApiError,db} from "./db";
import {knownRenewalOffer} from "../subscriptionRenewal";
import {isPlanKey,planRanks,type PlanChangeProjection} from "../planChange";
import type {PurchaseFirstRuntime} from "./purchaseFirst";
import type {PlanKey} from "../planIdentity";

const orderId=z.string().regex(/^[a-f0-9]{24}$/);
export const planChangeInput=z.object({cycleId:orderId,targetTier:z.enum(["base","smart","all"]).nullable()}).strict();

export async function planChangeIndexes(){
  await db("plan_change_preferences").createIndex({student:1,cycleId:1},{unique:true});
}

// Preferences are deliberately cycle-scoped, not entitlements or payment orders.
export async function planChangeFor(student:string,active:number,eligible:boolean,pending:boolean,runtime:PurchaseFirstRuntime,now=Date.now()):Promise<PlanChangeProjection|null>{
  if(!orderId.safeParse(student).success||!eligible||pending||!Number.isSafeInteger(now)||now<0)return null;
  const mode=await runtime.state(student);
  const state=active?"active":"expired";
  const currentV2=mode.view?.order;
  if(mode.mode==="v2"&&(mode.view?.result!=="ready"||mode.view?.journey?.state!==state||!currentV2))return null;
  const cycle=await latestBaseCycle(student,!!active,now);
  const record=cycle?.base,effective=cycle?.tier;
  if(!record||!effective||typeof record.ref!=="string"||!record.ref.trim()||!Number.isSafeInteger(record.amount)||record.amount<=0||
    active&&planRanks[effective]!==active)return null;
  if((mode.mode==="v2")!==(record.purchaseVersion===2))return null;
  if(mode.mode==="v2"){
    if(currentV2!.tier!==record.tier||currentV2!.endsAt!==+record.until)return null;
    const verified=await db("purchase_v2_orders").findOne({studentId:student,id:record.v2OrderId,"payment.state":"verified","activation.endsAt":+record.until},{projection:{_id:1}});
    if(!verified)return null;
  }
  const cycleId=String(record._id);
  if(!orderId.safeParse(cycleId).success)return null;
  const offers=await displayedOffers((await db("offers").find({enabled:true}).toArray()).map(o=>({...o,tier:o.tier,days:o.days,amount:o.amount})));
  const options=offers.flatMap(o=>isPlanKey(o.tier)&&o.tier!==effective&&knownRenewalOffer(o,o.tier,mode.mode==="v2")
    ?[{tier:o.tier as PlanKey,amountToman:o.amount as number,periodDays:o.days as number}]:[])
    .sort((a,b)=>planRanks[a.tier]-planRanks[b.tier]);
  const saved=await db("plan_change_preferences").findOne({student,cycleId});
  const selectedTier=isPlanKey(saved?.targetTier)&&saved.targetTier!==effective?saved.targetTier:null;
  if(!options.length&&!selectedTier)return null;
  return {cycleId,currentTier:effective,endsAt:+record.until,state,options,selectedTier};
}

export async function savePlanChange(student:string,input:z.infer<typeof planChangeInput>,active:number,eligible:boolean,pending:boolean,runtime:PurchaseFirstRuntime,now=Date.now()){
  const current=await planChangeFor(student,active,eligible,pending,runtime,now);
  if(!current||current.cycleId!==input.cycleId)throw new ApiError(409,"دوره یا وضعیت سفارش تغییر کرده است؛ دوباره بررسی کن.");
  const key={student,cycleId:current.cycleId};
  let changed=false;
  if(input.targetTier===null)changed=!!(await db("plan_change_preferences").deleteOne(key)).deletedCount;
  else{
    if(!current.options.some(o=>o.tier===input.targetTier))throw new ApiError(409,"این طرح برای تمدید در دسترس نیست.");
    const update={$set:{targetTier:input.targetTier,updatedAt:now}};
    try{const result=await db("plan_change_preferences").updateOne(key,update,{upsert:true});changed=!!(result.modifiedCount||result.upsertedCount);}
    catch(e){if((e as {code?:number}).code!==11000)throw e;changed=!!(await db("plan_change_preferences").updateOne(key,update)).modifiedCount;}
  }
  if(changed)await recordActivity({type:"plan-change",actorRole:"student",actorId:student,resourceId:current.cycleId,key:randomUUID()});
  // Old-cycle preferences are never applied to a different cycle, even after a racing renewal.
  const projected=await planChangeFor(student,active,eligible,pending,runtime,now);
  return projected;
}
