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
  const records=await db("orders").find({student,paid:true,
    until:active?{$gt:new Date(now)}:{$lte:new Date(now)},
    $or:[{startsAt:{$exists:false}},{startsAt:{$lte:new Date(now)}}],
    ...(mode.mode==="v2"?{purchaseVersion:2,v2OrderId:currentV2!.id}:{purchaseVersion:{$ne:2}})
  }).sort({until:-1,_id:-1}).limit(2).toArray();
  const record=records[0];
  // Never infer a unique current subscription from overlapping/ambiguous paid cycles.
  if(!record||active&&records.length!==1||!active&&records[1]&&+records[1].until===+record.until||
    !isPlanKey(record.tier)||!(record.until instanceof Date)||!Number.isSafeInteger(+record.until)||
    typeof record.ref!=="string"||!record.ref.trim()||!Number.isSafeInteger(record.amount)||record.amount<=0||
    active&&planRanks[record.tier]!==active)return null;
  if(mode.mode==="v2"){
    if(currentV2!.tier!==record.tier||currentV2!.endsAt!==+record.until)return null;
    const verified=await db("purchase_v2_orders").findOne({studentId:student,id:record.v2OrderId,"payment.state":"verified","activation.endsAt":+record.until},{projection:{_id:1}});
    if(!verified)return null;
  }
  const cycleId=String(record._id);
  if(!orderId.safeParse(cycleId).success)return null;
  const offers=await db("offers").find({enabled:true}).toArray();
  const options=offers.flatMap(o=>isPlanKey(o.tier)&&o.tier!==record.tier&&knownRenewalOffer(o,o.tier,mode.mode==="v2")
    ?[{tier:o.tier as PlanKey,amountToman:o.amount as number,periodDays:o.days as number}]:[])
    .sort((a,b)=>planRanks[a.tier]-planRanks[b.tier]);
  const saved=await db("plan_change_preferences").findOne({student,cycleId});
  const selectedTier=isPlanKey(saved?.targetTier)&&saved.targetTier!==record.tier?saved.targetTier:null;
  if(!options.length&&!selectedTier)return null;
  return {cycleId,currentTier:record.tier,endsAt:+record.until,state,options,selectedTier};
}

export async function savePlanChange(student:string,input:z.infer<typeof planChangeInput>,active:number,eligible:boolean,pending:boolean,runtime:PurchaseFirstRuntime,now=Date.now()){
  const current=await planChangeFor(student,active,eligible,pending,runtime,now);
  if(!current||current.cycleId!==input.cycleId)throw new ApiError(409,"دوره یا وضعیت سفارش تغییر کرده است؛ دوباره بررسی کن.");
  const key={student,cycleId:current.cycleId};
  if(input.targetTier===null)await db("plan_change_preferences").deleteOne(key);
  else{
    if(!current.options.some(o=>o.tier===input.targetTier))throw new ApiError(409,"این طرح برای تمدید در دسترس نیست.");
    const update={$set:{targetTier:input.targetTier,updatedAt:now}};
    try{await db("plan_change_preferences").updateOne(key,update,{upsert:true});}
    catch(e){if((e as {code?:number}).code!==11000)throw e;await db("plan_change_preferences").updateOne(key,update);}
  }
  // Old-cycle preferences are never applied to a different cycle, even after a racing renewal.
  const projected=await planChangeFor(student,active,eligible,pending,runtime,now);
  return projected;
}
