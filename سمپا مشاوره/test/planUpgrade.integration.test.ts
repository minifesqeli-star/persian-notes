import {test} from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {MongoMemoryReplSet} from "mongodb-memory-server";
import {randomUUID} from "node:crypto";
import request from "supertest";
import {db} from "../api/db";
import {createPurchaseFirstRuntime} from "../api/purchaseFirst";

test("immediate upgrade: actual legacy HTTP, strict bound confirmation, unchanged paid cycle, chained upgrade, late review and idempotent lock",async t=>{
 const replica=await MongoMemoryReplSet.create({replSet:{count:1}});await mongoose.connect(replica.getUri());
 t.after(async()=>{await mongoose.disconnect();await replica.stop()});
 const {app,init}=await import("../api/app");const {level}=await import("../api/billing");const {renewalFor}=await import("../api/renewalDue");const {clearUnsent}=await import("../api/zibal");
 await init();const api=request(app);
 let now=Date.now(),requests=0,track=300,uncertain=false;
 const records=new Map<string,{track:string;amount:number;paid:boolean}>();
 const runtime=createPurchaseFirstRuntime({now:()=>now,releaseEvidence:()=>undefined,tariffApproval:()=>undefined,newOrdersEnabled:()=>false,humanitiesCoach:()=>undefined,
 transactionReady:async()=>true,provider:()=>({async request(id,amount){requests++;const t=String(++track);records.set(id,{track:t,amount,paid:false});if(uncertain)throw Error("uncertain");return {trackId:t,url:"https://gateway.zibal.ir/start/"+t}},
 async verify(id,track,amount){const r=records.get(id);assert.ok(r&&r.track===track&&r.amount===amount);return r.paid?"fixture-upgrade-"+track:undefined}})});
 const original=app.locals.purchaseFirst;app.locals.purchaseFirst=runtime;t.after(()=>{app.locals.purchaseFirst=original});
 async function actor(){const {body}=await api.post("/api/auth/register").send({name:"کاربر نمونه",email:randomUUID()+"@example.org",password:randomUUID()}).expect(201);return {uid:body.user.id as string,auth:"Bearer "+body.token}}
 const coach=await actor(),s=await actor(),stranger=await actor(),late=await actor(),unknown=await actor();
 await db("coaches").insertOne({uid:coach.uid,active:true,commission:50,capacity:10});
 await db("offers").insertMany([{tier:"base",amount:1990000,days:30,share:40,enabled:true},{tier:"smart",amount:2490000,days:30,share:40,enabled:true},{tier:"all",amount:3490000,days:30,share:40,enabled:true}]);
 const DAY=86400000;
 async function base(student:string,endsAt:number){
  await db("cases").insertOne({student,coach:coach.uid});
  const result=await db("orders").insertOne({student,coach:coach.uid,number:randomUUID(),ref:"fixture-base-"+randomUUID(),tier:"base",amount:1190000,days:30,paid:true,payout:500000,at:new Date(now-25*DAY),until:new Date(endsAt)});
  return (await db("orders").findOne({_id:result.insertedId}))!;
 }
 const receipt=await base(s.uid,now+5*DAY),cycleId=String(receipt._id),receiptLate=await base(late.uid,now+DAY),receiptUnknown=await base(unknown.uid,now+DAY);
 const billing=(a:typeof s)=>api.get("/api/billing").set("Authorization",a.auth);
 const post=(a:typeof s,path:string,body:object)=>api.post("/api/billing/upgrade/"+path).send(body).set("Authorization",a.auth);
 const quote=async(a:typeof s,cycle:string,tier:string)=>(await post(a,"quote",{cycleId:cycle,tier}).expect(200)).body;
 const input=(q:any)=>({quoteId:q.id,amount:q.amount,termsDigest:q.termsDigest,termsVersion:q.termsVersion,confirmed:true});
 const first=(await billing(s).expect(200)).body;assert.equal(first.level,1);assert.deepEqual(first.upgrade.options,[{tier:"smart",amount:500000},{tier:"all",amount:1500000}]);
 assert.equal(first.renewalDue.tier,"base");const notice=await db("renewal_due").findOne({student:s.uid,cycleId});
 await post(stranger,"quote",{cycleId,tier:"smart"}).expect(409);await post(s,"quote",{cycleId,tier:"base"}).expect(409);
 const q=await quote(s,cycleId,"smart");assert.equal(q.amount,500000);assert.equal(q.sourcePrice,1990000);assert.equal(q.targetPrice,2490000);
 await post(stranger,"start",input(q)).expect(409);await post(s,"start",{...input(q),amount:1}).expect(409);await post(s,"start",{...input(q),termsDigest:"0".repeat(64)}).expect(409);
 await db("offers").updateOne({tier:"smart"},{$set:{amount:2590000}});await post(s,"start",input(q)).expect(409);assert.equal(requests,0);
 await db("offers").updateOne({tier:"smart"},{$set:{amount:2490000}});const fresh=await quote(s,cycleId,"smart"),other=await quote(s,cycleId,"all");
 const responses=await Promise.all([post(s,"start",input(fresh)),post(s,"start",input(fresh))]);assert(responses.every(r=>r.status===200));assert.equal(requests,1);
 const pending=(await billing(s).expect(200)).body.upgrade.pending;assert.equal(pending.amount,500000);assert.equal(pending.state,"tracked");assert.match(pending.url,/^https:\/\/gateway.zibal.ir\/start\//);
 await post(s,"start",input(other)).expect(409);await post(stranger,"check",{id:pending.id}).expect(404);
 await db("orders").updateOne({number:pending.id},{$set:{at:new Date(now-10*60000)}});await clearUnsent(s.uid);assert.equal((await db("orders").findOne({number:pending.id}))?.checkoutStudent,s.uid);
 await api.post("/api/billing/quote").set("Authorization",s.auth).send({tier:"all"}).expect(409);
 await api.get("/api/payments/zibal-v2").query({trackId:records.get(pending.id)!.track,success:"1"}).expect(302);assert.equal(await level(s.uid),1);
 records.get(pending.id)!.paid=true;await api.get("/api/payments/zibal-v2").query({trackId:records.get(pending.id)!.track,success:"0"}).expect(302);
 const applied=await db("orders").findOne({number:pending.id});assert.equal(applied?.paid,true);assert.equal(applied?.upgradeState,"applied");assert.equal(+applied!.until,+receipt.until);assert.equal(applied?.amount,500000);assert.equal(applied?.payout,250000);assert.equal(await level(s.uid),2);assert.deepEqual(await db("orders").findOne({_id:receipt._id}),receipt);
 await post(s,"check",{id:pending.id}).expect(200);assert.equal(requests,1);
 const next=(await billing(s).expect(200)).body;assert.equal(next.renewalDue.tier,"smart");assert.equal(next.renewalDue.amountToman,2490000);assert.deepEqual(await db("renewal_due").findOne({student:s.uid,cycleId}),notice);
 assert.equal(next.planChange.currentTier,"smart");assert.deepEqual(next.upgrade.options,[{tier:"all",amount:1000000}]);
 const q3=await quote(s,cycleId,"all"),third=(await post(s,"start",input(q3)).expect(200)).body;records.get(third.id)!.paid=true;
 await post(s,"check",{id:third.id}).expect(200);assert.equal(await level(s.uid),3);assert.equal(requests,2);assert.equal(await db("orders").countDocuments({student:s.uid}),3);assert.equal(+((await db("orders").findOne({number:third.id}))!.until),+receipt.until);
 assert.equal((await renewalFor(s.uid,3,true,false,runtime,now)).renewalDue?.tier,"all");
 // Paid after expiry is held for review/refund, never extends or grants a new cycle.
 const ql=await quote(late,String(receiptLate._id),"smart"),pl=(await post(late,"start",input(ql)).expect(200)).body;
 now+=DAY+1;records.get(pl.id)!.paid=true;const reviewed=(await post(late,"check",{id:pl.id}).expect(200)).body;
 assert.equal(reviewed.state,"review");assert.equal(reviewed.paid,true);
 const lateRow=await db("orders").findOne({number:pl.id});assert.equal(lateRow?.until,undefined);assert.equal(lateRow?.payout,0);assert.equal(lateRow?.refundPending,true);
 assert.equal(lateRow?.checkoutStudent,late.uid);assert.equal(await level(late.uid,now),0);
 // uncertain issuance: same quote never creates a second provider request.
 now=Date.now();uncertain=true;
 const qu=await quote(unknown,String(receiptUnknown._id),"smart");await post(unknown,"start",input(qu)).expect(409);
 const before=requests;const ambiguous=(await post(unknown,"start",input(qu)).expect(200)).body;assert.equal(ambiguous.state,"review");assert.equal(ambiguous.url,undefined);assert.equal(requests,before);
 await db("orders").updateOne({number:ambiguous.id},{$set:{at:new Date(now-10*60000)}});await clearUnsent(unknown.uid);assert.equal((await db("orders").findOne({number:ambiguous.id}))?.checkoutStudent,unknown.uid);
 assert.deepEqual(await db("orders").findOne({_id:receiptUnknown._id}),receiptUnknown);assert.equal(await level(unknown.uid),1);
});
