import {randomUUID} from "node:crypto";
import mongoose from "mongoose";
// Standalone worker must not import the consulting HTTP/auth initialization.
const db=(key:string)=>mongoose.connection.collection("consult_"+key);
import {telegramActivityType,telegramActivityTypes,type TelegramActivityType,type TelegramConfig,type TelegramTransport,type TelegramDigest} from "./telegramActivityProvider";
import {defaultTelegramPolicy,digestWindow,quietAt,telegramRoute} from "./telegramActivityPolicy";

const DAY=86_400_000, maxAge=DAY, retention=30*DAY, workerLease=30_000,messageLease=60_000,rateFloor=1_250,maxAttempts=4;
const date=(v:unknown):v is Date=>v instanceof Date&&Number.isFinite(v.getTime());
const future=(now:Date,ms:number)=>new Date(now.getTime()+ms);
const older=(now:Date,ms:number)=>new Date(now.getTime()-ms);
const duplicate=(e:unknown)=>typeof e==="object"&&e!==null&&"code" in e&&e.code===11000;
const deliveries=()=>db("telegram_activity_delivery"),control=()=>db("telegram_activity_control"),ledger=()=>db("admin_activity");
const durable={writeConcern:{w:"majority" as const}};
export type TelegramWorkerResult="unbound"|"recipient-unavailable"|"busy"|"idle"|"delivered"|"retry"|"uncertain"|"dead";
export async function telegramActivityIndexes(){
 await deliveries().createIndex({eventId:1},{unique:true});
 await deliveries().createIndex({binding:1,state:1,nextAt:1,recordedAt:1});
 await deliveries().createIndex({binding:1,state:1,leaseUntil:1});
 await deliveries().createIndex({binding:1,state:1,digestClose:1,recordedAt:1});
 await deliveries().createIndex({binding:1,deliveryKind:1,digestClose:1,sourcesMarked:1});
 await deliveries().createIndex({expiresAt:1},{expireAfterSeconds:0});
 await control().createIndex({key:1},{unique:true});
}

/** Called only by the explicit owner-operated private challenge flow, not HTTP. */
export async function bindTelegramActivity(config:TelegramConfig,transport:TelegramTransport,challenge:string,issuedAt:Date,now=new Date()):Promise<boolean>{
 if(!await transport.verifyChallenge(challenge,issuedAt,now))return false;
 // A rotation invalidates recipients for prior pending rows. They are never
 // re-addressed to another account. Re-binding always starts forward-only.
 const owner=randomUUID();if(!await acquire(owner,now))return false;
 try{await control().updateOne({key:"binding"},{$set:{binding:config.binding,boundAt:now},$setOnInsert:{key:"binding"}},{upsert:true,...durable});return true;}
 finally{await release(owner,now);}
}
async function readBinding(config:TelegramConfig){
 const row=await control().findOne({key:"binding",binding:config.binding},{projection:{boundAt:1}});
 return row&&date(row.boundAt)?new Date(Math.max(row.boundAt.getTime(),config.activatedAt.getTime())):null;
}

async function acquire(owner:string,now:Date){
 try{
  const r=await control().updateOne({key:"dispatch",$or:[{leaseUntil:{$lte:now}},{leaseUntil:{$exists:false}}]},{$set:{owner,leaseUntil:future(now,workerLease)},$setOnInsert:{key:"dispatch",nextAllowedAt:new Date(0)}},{upsert:true,...durable});
  return r.modifiedCount===1||r.upsertedCount===1;
 }catch(e){if(duplicate(e))return false;throw e;}
}
async function release(owner:string,now:Date){await control().updateOne({key:"dispatch",owner},{$set:{leaseUntil:now}},durable);}
async function reserveRate(owner:string,now:Date){
 const r=await control().updateOne({key:"dispatch",owner,leaseUntil:{$gt:now},nextAllowedAt:{$lte:now}},{$set:{nextAllowedAt:future(now,rateFloor),leaseUntil:future(now,workerLease)}},durable);
 return r.modifiedCount===1;
}

/** Project only type and dates. Upsert-before-mark survives interruption and
 * late/concurrent event creation; no lossy timestamp cursor. The ledger row's
 * optional marker is transport metadata only, not a change to the event. */
async function enqueue(config:TelegramConfig,cutoff:Date,now:Date){
 const earliest=new Date(Math.max(cutoff.getTime(),older(now,maxAge).getTime()));
 const events=await ledger().find({telegramOutboxAt:{$exists:false},type:{$in:telegramActivityTypes},recordedAt:{$gte:earliest,$lte:now},occurredAt:{$gte:earliest,$lte:now}},{projection:{_id:1,type:1,occurredAt:1,recordedAt:1}}).sort({recordedAt:1,_id:1}).limit(100).toArray();
 for(const row of events){
  if(!telegramActivityType(row.type)||!date(row.occurredAt)||!date(row.recordedAt))continue;
  const eventId=String(row._id);if(!/^[a-f0-9]{24}$/.test(eventId))continue;
  const route=telegramRoute(row.type,config.policy??defaultTelegramPolicy);let window=digestWindow(row.recordedAt),late=row.occurredAt<window.from;
  if(route==="digest"&&await deliveries().findOne({binding:config.binding,deliveryKind:"digest",digestClose:window.to},{projection:{_id:1}})){window=digestWindow(now);late=true;}
  const digestFields=route==="digest"?{digestClose:window.to,digestFrom:new Date(Math.max(+window.from,+cutoff)),late,deliverBy:future(window.to,maxAge)}:{deliverBy:future(row.recordedAt,maxAge)};
  try{await deliveries().updateOne({eventId},{$setOnInsert:{eventId,binding:config.binding,type:row.type,occurredAt:row.occurredAt,recordedAt:row.recordedAt,deliveryKind:"event",route,state:route==="digest"?"digest-pending":"pending",attempts:0,nextAt:now,...digestFields,createdAt:now,expiresAt:future(now,retention)}},{upsert:true,...durable});}
  catch(e){if(!duplicate(e))throw e;}
  // If the process crashes here, the next scan finds the same event; its
  // unique delivery key prevents a second notification row.
  await ledger().updateOne({_id:row._id,telegramOutboxAt:{$exists:false}},{$set:{telegramOutboxAt:now}},durable);
 }
}
async function expire(config:TelegramConfig,now:Date){
 // A crash between Telegram accepting and the durable sent write cannot be
 // disambiguated by Bot API. Quarantine it, never auto-replay.
 await deliveries().updateMany({binding:config.binding,state:"leased",leaseUntil:{$lte:now}},{$set:{state:"uncertain",reason:"interrupted-delivery",finishedAt:now},$unset:{leaseId:1,leaseUntil:1}},durable);
 await deliveries().updateMany({binding:config.binding,state:{$in:["pending","digest-pending"]},deliverBy:{$lte:now}},{$set:{state:"dead",reason:"expired",finishedAt:now}},durable);
}

// A digest is a durable immutable outbox job with bounded membership. We
// persist before marking sources, always reconcile a partially marked job
// before sealing another. Late sources are queued into the next daily bucket;
// if a very large bucket has >1000 entries we deliberately split it into parts.
const batchLimit=1000;
async function markDigestSources(config:TelegramConfig,job:Record<string,any>,now:Date){
 const ids=job.members;
 if(!Array.isArray(ids)||ids.length===0||ids.length>batchLimit||ids.some((v:unknown)=>typeof v!=="string"||!/^[a-f0-9]{24}$/.test(v))||new Set(ids).size!==ids.length){
  await deliveries().updateOne({_id:job._id,binding:config.binding,state:"pending",sourcesMarked:false},{$set:{state:"dead",reason:"invalid-digest-membership",finishedAt:now}},durable);return;
 }
 const own={binding:config.binding,eventId:{$in:ids},state:"digest-covered",digestJobId:job.eventId};
 const available={binding:config.binding,eventId:{$in:ids},state:"digest-pending",digestClose:job.digestClose};
 const eligible=await deliveries().countDocuments({$or:[own,available]});
 if(eligible===ids.length)await deliveries().updateMany(available,{$set:{state:"digest-covered",digestJobId:job.eventId}},durable);
 const count=await deliveries().countDocuments(own);
 if(count===ids.length){await deliveries().updateOne({_id:job._id,binding:config.binding,state:"pending",sourcesMarked:false},{$set:{sourcesMarked:true}},durable);return;}
 // No send may occur until sourcesMarked is true. Roll back exclusively
 // our own marks on conflict; never steal sources of an already sealed job.
 const rejected=await deliveries().updateOne({_id:job._id,binding:config.binding,state:"pending",sourcesMarked:false},{$set:{state:"dead",reason:"digest-membership-conflict",finishedAt:now}},durable);
 if(rejected.modifiedCount)await deliveries().updateMany(own,{$set:{state:"digest-pending"},$unset:{digestJobId:1}},durable);
}
async function sealDueDigest(config:TelegramConfig,cutoff:Date,now:Date){
 const abandoned=await deliveries().find({binding:config.binding,state:"pending",deliveryKind:"digest",sourcesMarked:false}).sort({digestClose:1,createdAt:1}).limit(20).toArray();
 for(const row of abandoned)await markDigestSources(config,row,now);
 const first=await deliveries().findOne({binding:config.binding,state:"digest-pending",digestClose:{$lte:now},deliverBy:{$gt:now},recordedAt:{$gte:cutoff},occurredAt:{$gte:cutoff}},{sort:{digestClose:1,recordedAt:1,_id:1}});
 if(!first||!date(first.digestClose))return;
 const close=first.digestClose;
 const rows=await deliveries().find({binding:config.binding,state:"digest-pending",digestClose:close,deliverBy:{$gt:now},recordedAt:{$gte:cutoff},occurredAt:{$gte:cutoff}},{projection:{eventId:1,type:1,digestFrom:1,occurredAt:1,recordedAt:1,late:1}}).sort({recordedAt:1,_id:1}).limit(batchLimit).toArray();
 const eligible=rows.filter(r=>telegramActivityType(r.type)&&date(r.digestFrom)&&date(r.occurredAt)&&date(r.recordedAt)&&typeof r.eventId==="string"&&/^[a-f0-9]{24}$/.test(r.eventId));
 if(!eligible.length){await deliveries().updateOne({_id:first._id,binding:config.binding,state:"digest-pending"},{$set:{state:"dead",reason:"invalid-digest-source",finishedAt:now}},durable);return;}
 const latest=await deliveries().findOne({binding:config.binding,deliveryKind:"digest",digestClose:close},{sort:{digestPart:-1},projection:{digestPart:1}});
 const part=Number(latest?.digestPart??0)+1;
 const key=`digest:${config.binding}:${close.toISOString()}:${part}`;
 const counts:Partial<Record<TelegramActivityType,number>>={};let lateCount=0;
 for(const r of eligible){const kind=r.type as TelegramActivityType;counts[kind]=(counts[kind]??0)+1;if(r.late===true)lateCount++;}
 const summary:TelegramDigest={from:new Date(Math.max(+cutoff,Math.min(...eligible.map(r=>+r.digestFrom)))),to:close,counts,lateCount,part};
 const recordedAt=new Date(Math.max(...eligible.map(r=>+r.recordedAt)));
 try{await deliveries().updateOne({eventId:key},{$setOnInsert:{eventId:key,binding:config.binding,deliveryKind:"digest",digestClose:close,digestPart:part,summary,members:eligible.map(r=>r.eventId),sourcesMarked:false,occurredAt:close,recordedAt,state:"pending",attempts:0,nextAt:close,deliverBy:future(close,maxAge),createdAt:now,expiresAt:future(now,retention)}},{upsert:true,...durable});}catch(e){if(!duplicate(e))throw e;}
 const job=await deliveries().findOne({eventId:key,binding:config.binding,state:"pending",sourcesMarked:false});if(job)await markDigestSources(config,job,now);
}

export function createTelegramActivityWorker(config:TelegramConfig,transport:TelegramTransport,clock:()=>Date=()=>new Date()){
 const owner=randomUUID();let busy=false,verifiedUntil=0,verifyAfter=0,recipientUnavailable=false;
 async function tick():Promise<TelegramWorkerResult>{
  if(busy)return "busy";busy=true;
  let locked=false;
  try{
   if(recipientUnavailable)return "recipient-unavailable";
   const start=clock(),cutoff=await readBinding(config);
   if(!cutoff||cutoff>start)return "unbound";
   if(!await acquire(owner,start))return "busy";locked=true;
   // Re-check the verified private chat periodically and at process restart.
   // A negative response pauses delivery without touching queued records.
   if(start.getTime()>=verifiedUntil){
    if(start.getTime()<verifyAfter)return "recipient-unavailable";
    if(!await transport.verifyPrivate()){verifyAfter=clock().getTime()+60_000;return "recipient-unavailable";}
    verifiedUntil=clock().getTime()+5*60_000;verifyAfter=0;
   }
   await enqueue(config,cutoff,clock());await expire(config,clock());
   const sealAt=clock(),sealLease=await control().updateOne({key:"dispatch",owner,leaseUntil:{$gt:sealAt}},{$set:{leaseUntil:future(sealAt,workerLease)}},durable);
   if(sealLease.matchedCount!==1)return "busy";
   await sealDueDigest(config,cutoff,sealAt);
   // Confirm binding remains current; a re-bind while a previous worker
   // runs must not send pending events to the old recipient.
   const liveCutoff=await readBinding(config),now=clock();if(!liveCutoff||liveCutoff>now)return "unbound";
   if(!await reserveRate(owner,now))return "idle";
   const leaseId=randomUUID();
   const job=await deliveries().findOneAndUpdate({binding:config.binding,state:"pending",nextAt:{$lte:now},deliverBy:{$gt:now},recordedAt:{$gte:liveCutoff},occurredAt:{$gte:liveCutoff},attempts:{$lt:maxAttempts},$or:[{deliveryKind:{$ne:"digest"}},{sourcesMarked:true}]},{$set:{state:"leased",leaseId,leaseUntil:future(now,messageLease)},$inc:{attempts:1}},{returnDocument:"after",sort:{nextAt:1,recordedAt:1,_id:1},...durable});
   if(!job)return "idle";
   const selector={_id:job._id,leaseId,state:"leased",binding:config.binding};
   async function finish(state:"sent"|"dead"|"uncertain",reason?:string){await deliveries().updateOne(selector,{$set:{state,finishedAt:clock(),...(reason?{reason}:{})},$unset:{leaseId:1,leaseUntil:1}},durable);}
   if(job.deliveryKind!=="digest"&&(!telegramActivityType(job.type)||!date(job.occurredAt))){await finish("dead","invalid-event");return "dead";}
   // A slow DB read must not leave the sender outside its distributed lease.
   // No provider call occurred yet, so this reservation can safely return to
   // pending rather than becoming an ambiguous delivery.
   const beforeSend=clock(),guard=await control().updateOne({key:"dispatch",owner,leaseUntil:{$gt:beforeSend}},{$set:{leaseUntil:future(beforeSend,workerLease)},$max:{nextAllowedAt:future(beforeSend,rateFloor)}},durable);
   if(guard.matchedCount!==1){await deliveries().updateOne(selector,{$set:{state:"pending",nextAt:beforeSend},$inc:{attempts:-1},$unset:{leaseId:1,leaseUntil:1}},durable);return "busy";}
   // The transport can only take the strict event kind and timestamp. No
   // object, event id, binding, actor or student attributes can reach it.
   let result:Awaited<ReturnType<TelegramTransport["send"]>>;
   try{
    const silent=quietAt(clock(),config.policy??defaultTelegramPolicy);
    // Never pass the durable membership array, event ids, binding or other
    // fields through the provider. Summary formatter strictly validates keys.
    if(job.deliveryKind==="digest"){
     const x=job.summary as TelegramDigest;result=await transport.sendDigest({from:x.from,to:x.to,counts:x.counts,lateCount:x.lateCount,part:x.part},silent);
    }else result=await transport.send(job.type as TelegramActivityType,job.occurredAt,silent);
   }catch{result={status:"uncertain",reason:"ambiguous-delivery"};}
   const done=clock();
   await control().updateOne({key:"dispatch",owner},{$max:{nextAllowedAt:future(done,rateFloor)}},durable);
   if(result.status==="sent"){await finish("sent");return "delivered";}
   if(result.status==="uncertain"){await finish("uncertain",result.reason);return "uncertain";}
   if(result.status==="dead"){await finish("dead",result.reason);if(result.reason==="recipient-unavailable"){recipientUnavailable=true;verifiedUntil=0;}return "dead";}
   // Known negative Telegram API acknowledgement. Respect retry_after and
   // apply bounded exponential backoff; persist both per-row and global rate.
   const wait=Math.max(result.delayMs,30_000*2**Math.max(0,Number(job.attempts)-1)),nextAt=future(done,wait);
   await control().updateOne({key:"dispatch",owner},{$max:{nextAllowedAt:nextAt}},durable);
   if(Number(job.attempts)>=maxAttempts||!date(job.deliverBy)||nextAt>=job.deliverBy){await finish("dead","retry-exhausted");return "dead";}
   await deliveries().updateOne(selector,{$set:{state:"pending",nextAt},$unset:{leaseId:1,leaseUntil:1}},durable);
   return "retry";
  }finally{try{if(locked)await release(owner,clock());}finally{busy=false;}}
 }
 return {tick};
}
