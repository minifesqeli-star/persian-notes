import type {ClientSession} from "mongoose";
import type {Document} from "mongodb";
import {db} from "./db";
import {isPlanKey,planRanks} from "../planChange";
import type {PlanKey} from "../planIdentity";

// The ordinary subscription receipt is immutable. A supplemental receipt can
// only raise its tier for that exact original cycle and never extend its end.
export function effectiveCycleTier(base:Document,rows:readonly Document[]):PlanKey|undefined {
  if(!isPlanKey(base.tier))return;
  let tier=base.tier;
  const supplements=rows.filter(o=>o.kind==="upgrade"&&o.upgradeState==="applied"&&o.paid===true&&o.paymentState==="paid"&&
    o.upgradeCycleId===String(base._id)&&o.student===base.student&&o.coach===base.coach&&+o.until===+base.until&&
    typeof o.ref==="string"&&!!o.ref&&Number.isSafeInteger(o.amount)&&o.amount>0)
    .sort((a,b)=>+a.at-+b.at||String(a._id).localeCompare(String(b._id)));
  for(const row of supplements)if(row.upgradeFrom===tier&&isPlanKey(row.tier)&&planRanks[row.tier]>planRanks[tier])tier=row.tier;
  return tier;
}
export async function cycleTier(base:Document,session?:ClientSession){
  const supplements=await db("orders").find({student:base.student,kind:"upgrade",upgradeCycleId:String(base._id),paid:true},session?{session}:{}).toArray();
  return effectiveCycleTier(base,supplements);
}
export async function latestBaseCycle(student:string,active:boolean,now:number,session?:ClientSession){
  const rows=await db("orders").find({student,kind:{$ne:"upgrade"},paid:true,until:active?{$gt:new Date(now)}:{$lte:new Date(now)},
    $or:[{startsAt:{$exists:false}},{startsAt:{$lte:new Date(now)}}]},session?{session}:{}).sort({until:-1,_id:-1}).limit(2).toArray();
  const base=rows[0];
  if(!base||!isPlanKey(base.tier)||!(base.until instanceof Date)||!Number.isSafeInteger(+base.until)||
     active&&rows.length!==1||!active&&rows[1]&&+rows[1].until===+base.until)return;
  const tier=await cycleTier(base,session);
  if(tier)return {base,tier};
}
