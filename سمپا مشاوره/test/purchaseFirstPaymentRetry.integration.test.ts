import {test} from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {MongoMemoryReplSet} from "mongodb-memory-server";
import {randomUUID} from "node:crypto";
import request from "supertest";
import {createPurchaseFirstRuntime} from "../api/purchaseFirst";
import {assembleV2Contract,ownerPolicyV2Digest,ownerPublishedV2Terms,publicSupplierRegistryUrl,type LegalReleaseEvidence} from "../api/legalReleasePolicy";
import {reviewedCoachProfile} from "../coachPublicProfile";
import type {ZibalSettlement} from "../api/zibalPurchase";
import {db} from "../api/db";
import {emptyIntake,intakeSubjects} from "../studentIntake";
test("V2 expiry, worker reconciliation and exactly one service with late duplicate debit",async t=>{
 const replica=await MongoMemoryReplSet.create({replSet:{count:1,args:["--nounixsocket","--setParameter","diagnosticDataCollectionEnabled=false"]}});t.after(async()=>{await mongoose.disconnect();await replica.stop();});await mongoose.connect(replica.getUri());
 const {app,init}=await import("../api/app");const {User}=await import("../../server/src/models/User.js");const {level,collectRenewalDues}=await import("../api/billing");const {renewalFor}=await import("../api/renewalDue");
 await init();const api=request(app);
 assert.equal((await api.get("/api/purchase-v2/public").expect(200)).body.available,false);
 let now=Date.now()-6*60_000,gate=true,requestCount=0,verifyCount=0,nextTrack=100;
 const supplier={name:"ارائه‌دهنده آزمایشی",publicBusinessAddress:"نشانی آزمایشی فقط برای fixture",publicContact:"contact@example.invalid"};
 const contract=assembleV2Contract(supplier);
 const evidence:LegalReleaseEvidence={policyDigest:ownerPolicyV2Digest,supplier,approvedPublicAddressRef:"fixture-address-review",legalReview:{ref:"fixture-legal-review",reviewedDigest:contract.contentDigest,approvedAt:now-1000},operationalReadiness:{ref:"fixture-ops-review",policyDigest:ownerPolicyV2Digest,verifiedAt:now-1000},effectiveAt:now-1000,expiresAt:now+86400000};
 const providerRecords=new Map<string,{id:string,amount:number,paid:boolean,trackId:string}>();
 const outcomes=new Map<string,ZibalSettlement>();let requestUnavailable=false;
 const provider={async inspect(id:string,trackId:string,amount:number):Promise<ZibalSettlement>{const r=providerRecords.get(id);assert.ok(r&&r.trackId===trackId&&r.amount===amount);return outcomes.get(id)||{kind:"unpaid",status:-1};},async request(id:string,amount:number){requestCount++;if(requestUnavailable)throw Error("fixture unavailable");const trackId=String(++nextTrack);providerRecords.set(id,{id,amount,paid:false,trackId});return {trackId,url:"https://gateway.zibal.ir/start/"+trackId};},async verify(id:string,trackId:string,amount:number){verifyCount++;const r=providerRecords.get(id);assert.ok(r&&r.id===id&&r.trackId===trackId&&r.amount===amount);return r.paid?"fixture-verified-"+trackId:undefined;}};
 async function actor(name:string){const {body}=await api.post("/api/auth/register").send({name,email:"fixture-"+randomUUID()+"@example.org",password:randomUUID()}).expect(201);return {id:body.user.id,auth:"Bearer "+body.token};}
 const admin=await actor("مدیر آزمایشی"),student=await actor("دانش‌آموز اول"),second=await actor("دانش‌آموز دوم"),legacy=await actor("دانش‌آموز قدیمی");await User.updateOne({_id:admin.id},{$set:{role:"admin"}});
 const mc=await actor("مشاور نمونه"),hc=await actor("مشاور انسانی نمونه");
 await db("coaches").insertMany([
  {uid:mc.id,name:"مشاور نمونه",active:true,capacity:1,commission:null,publicProfile:reviewedCoachProfile({fields:["تجربی","ریاضی"]},true,new Date(now).toISOString())},
  {uid:hc.id,name:"مشاور انسانی نمونه",active:true,capacity:1,commission:null,publicProfile:reviewedCoachProfile({fields:["انسانی"]},true,new Date(now).toISOString())},
 ]);
 await db("offers").insertMany([{tier:"base",amount:1990000,share:50,days:30,enabled:true},{tier:"smart",amount:2490000,share:50,days:30,enabled:true}]);
 const ownerPublication={...supplier,registryUrl:publicSupplierRegistryUrl};
 const savedRuntime=app.locals.purchaseFirst;app.locals.purchaseFirst=createPurchaseFirstRuntime({now:()=>now,releaseEvidence:()=>undefined,ownerPublication:()=>ownerPublication,tariffApproval:()=>"fixture-tariff-approval",newOrdersEnabled:()=>gate,humanitiesCoach:()=>hc.id,provider:()=>provider,transactionReady:async()=>true,selfDeclaration:()=>true});t.after(()=>{app.locals.purchaseFirst=savedRuntime});
 const diagnosticPath="/api/admin/purchase-v2/release-diagnostics";
 await api.get(diagnosticPath).expect(401);
 await api.get(diagnosticPath).set("Authorization",student.auth).expect(403);
 gate=false;
 const diagnostic=await api.get(diagnosticPath).set("Authorization",admin.auth).expect(200);
 assert.equal(diagnostic.headers["cache-control"],"no-store");
 assert.deepEqual(diagnostic.body,{available:false,blockers:[{code:"NEW_ORDERS_DISABLED",label:"پرچم انتشار سفارش‌های جدید فعال نیست"}]});
 assert.deepEqual((await api.get("/api/purchase-v2/public").expect(200)).body,{available:false});
 gate=true;
 assert.deepEqual((await api.get(diagnosticPath).set("Authorization",admin.auth).expect(200)).body,{available:true,blockers:[]});
 assert.deepEqual((await api.get("/api/purchase-v2/public").expect(200)).body,{available:true});
 const get=(a:typeof student,path:string)=>api.get("/api/purchase-v2/"+path).set("Authorization",a.auth);
 const post=(a:typeof student,path:string,body:object)=>api.post("/api/purchase-v2/"+path).set("Authorization",a.auth).send(body);
 const profile=(a:typeof student,grade="دوازدهم تجربی")=>api.post("/api/profile").set("Authorization",a.auth).send({grade,goal:"هدف آزمایشی",dailyMinutes:180,resources:"منبع نمونه",availability:"عصر",level:"متوسط",preferred:"",consent:true});
 async function approve(a:typeof student,type:"self-adult"|"guardian"="guardian"){
   const pending=await post(a,"buyer/request",{buyerType:type}).expect(200);assert.equal(pending.body.buyerStatus,"pending");const saved=await db("purchase_v2_buyers").findOne({studentId:a.id});
   await post(a,"buyer/request",{buyerType:type}).expect(200);assert.equal((await db("purchase_v2_buyers").findOne({studentId:a.id}))?.requestedAt,saved?.requestedAt);
   await api.post("/api/admin/purchase-v2/buyer-decision").set("Authorization",a.auth).send({studentId:a.id,decision:"approved",reviewRef:"fixture-review",confirmed:true,validUntil:now+DAY}).expect(403);
   const review=await api.post("/api/admin/purchase-v2/buyer-decision").set("Authorization",admin.auth).send({studentId:a.id,decision:"approved",reviewRef:"fixture-review",confirmed:true,validUntil:now+DAY}).expect(200);assert.equal(review.body.ok,true);
 }
 const DAY=86400000;
 const form=(field:"experimental"|"humanities")=>({...emptyIntake(),firstName:"آزمایشی",lastName:"نمونه",goal:"کنکور و نهایی",levels:Object.fromEntries(intakeSubjects[field].map(x=>[x,"متوسط"])),capacity:[120,150,180,210,240,270,300],fixed:"yes",blocks:[{title:"مدرسه",days:[0,1,2,3,4],start:"07:30",end:"14:00"}],exam:"ماز",challenges:["تمرکز","مرور"]});
 const publicGate=await api.get("/api/purchase-v2/public").expect(200);assert.equal(publicGate.body.available,true);
 const {env}=await import("../../server/src/config/env.js");
 const jwt=(await import("jsonwebtoken")).default, priorDebug=env.sms.debug;
 env.sms.debug=true;
 try{
  assert.equal((await api.get("/api/auth/features").expect(200)).body.consultDeferredName,true);
  await api.post("/api/auth/register").send({deferName:true,phone:"09120000000",password:"Fixture-pass123",acceptTerms:true}).expect(400);
  const proof=jwt.sign({purpose:"phone-proof",phone:"09120000000"},env.jwtSecret,{algorithm:"HS256",expiresIn:"30m"});
  const deferred=(await api.post("/api/auth/register").send({deferName:true,phone:"09120000000",phoneProof:proof,password:"Fixture-pass123",acceptTerms:true}).expect(201)).body;
  assert.equal(deferred.user.name,"کاربر سمپا");
  assert.equal(await db("cases").countDocuments({student:deferred.user.id}),0);
 }finally{env.sms.debug=priorDebug;}

 async function order(a:typeof student,field:"experimental"|"humanities"){
  const q=(await post(a,"quote",{tier:"base",field,grade:"دوازدهم"}).expect(200)).body;
  const checkout=(await post(a,"checkout",{quoteId:q.quote.id,displayedAmountToman:q.quote.amountToman,termsVersion:q.terms.version,termsDigest:q.terms.contentDigest,confirmed:true,buyerAuthorityConfirmed:true}).expect(200)).body;
  const id=checkout.view.order.id;
  const link=(await post(a,"payment/request",{orderId:id}).expect(200)).body;assert.ok(link.url);
  return {id,track:providerRecords.get(id)!.trackId,deadline:link.linkExpiresAt};
 }
 const first=await order(student,"experimental");const initialRequests=requestCount;
 now=first.deadline-1;
 assert.equal((await post(student,"payment/check",{orderId:first.id}).expect(200)).body.view.journey.state,"awaiting-payment");
 await post(student,"quote",{tier:"base",field:"experimental",grade:"دوازدهم"}).expect(409);
 now=first.deadline;
 await post(student,"payment/check",{orderId:first.id}).expect(200);
 const expired=(await get(student,"state").expect(200)).body;
 assert.equal(expired.view.journey.state,"payment-expired");assert.equal(expired.view.newPurchaseAllowed,true);
 assert.equal((await db("purchase_v2_orders").findOne({id:first.id}))?.payment.state,"pending");
 assert.equal((await db("purchase_v2_attempts").findOne({orderId:first.id}))?.trackId,first.track);
 await post(student,"payment/request",{orderId:first.id}).expect(409);
 assert.equal(requestCount,initialRequests);
 const secondOrder=await order(student,"experimental");
 assert.notEqual(secondOrder.track,first.track);
 // Original charge arrives after replacement was initiated; old order wins,
 // replacement link is closed, late debit goes to refund review.
 outcomes.set(first.id,{kind:"verified",ref:"fixture-original-"+first.track});
 await api.get("/api/payments/zibal-v2").query({trackId:first.track,success:"1"}).expect(302);
 const paid=(await get(student,"state").expect(200)).body;
 assert.equal(paid.view.order.id,first.id);assert.equal(paid.view.journey.state,"profile-pending");
 await post(student,"payment/request",{orderId:secondOrder.id}).expect(409);
 outcomes.set(secondOrder.id,{kind:"verified",ref:"fixture-duplicate-"+secondOrder.track});
 await api.get("/api/payments/zibal-v2").query({trackId:secondOrder.track,success:"1"}).expect(302);
 const afterDuplicate=(await get(student,"state").expect(200)).body;
 assert.equal(afterDuplicate.view.order.id,first.id);
 assert.equal(afterDuplicate.view.duplicatePayments.length,1);
 assert.equal((await db("purchase_v2_orders").findOne({id:secondOrder.id}))?.duplicatePaymentOf,first.id);
 assert.equal(await db("orders").countDocuments({student:student.id,paid:true}),0);
 await post(student,"profile/intake",{orderId:secondOrder.id,draft:form("experimental"),consent:true}).expect(409);
 await post(student,"profile/intake",{orderId:first.id,draft:form("experimental"),consent:true}).expect(200);
 await post(student,"coach/select",{orderId:first.id,coachId:mc.id,startServiceConfirmed:true}).expect(200);
 assert.equal(await level(student.id),1);
 assert.equal(await db("orders").countDocuments({student:student.id,paid:true}),1);
 assert.equal((await get(student,"state").expect(200)).body.view.journey.state,"active");
 // Polling server without an open client or callback catches a paid order.
 const third=await order(second,"humanities");
 now=third.deadline+1;await app.locals.purchaseFirst.checkDuePayments();
 assert.equal((await get(second,"state").expect(200)).body.view.journey.state,"payment-expired");
 const thirdRetry=await order(second,"humanities");
 outcomes.set(thirdRetry.id,{kind:"verified",ref:"fixture-worker-"+thirdRetry.track});
 now=thirdRetry.deadline+1;await app.locals.purchaseFirst.checkDuePayments();
 assert.equal((await get(second,"state").expect(200)).body.view.journey.state,"profile-pending");
 assert.equal((await get(second,"state").expect(200)).body.view.order.id,thirdRetry.id);
 outcomes.set(third.id,{kind:"verified",ref:"fixture-late-"+third.track});
 await api.get("/api/payments/zibal-v2").query({trackId:third.track,success:"1"}).expect(302);
 assert.equal((await get(second,"state").expect(200)).body.view.order.id,thirdRetry.id);
 assert.equal((await db("purchase_v2_orders").findOne({id:third.id}))?.duplicatePaymentOf,thirdRetry.id);
 assert.equal(await level(second.id),0);
 // A genuinely unknown response must not be relabeled unpaid.
 const another=await actor("دانش‌آموز سوم");
 await db("coaches").updateOne({uid:mc.id},{$set:{capacity:2}});
 const fourth=await order(another,"experimental");
 outcomes.set(fourth.id,{kind:"pending"});
 now=fourth.deadline+1;
 assert.equal((await post(another,"payment/check",{orderId:fourth.id}).expect(200)).body.view.newPurchaseAllowed,false);
 outcomes.set(fourth.id,{kind:"terminal",status:3});
 assert.equal((await post(another,"payment/check",{orderId:fourth.id}).expect(200)).body.view.journey.state,"cancelled");
 assert.equal((await get(another,"state").expect(200)).body.view.newPurchaseAllowed,true);
 // If the provider request failed before a durable track was delivered, the
 // user never got a payable URL. Clear the checkout after the same five minutes.
 const q=(await post(another,"quote",{tier:"base",field:"experimental",grade:"دوازدهم"}).expect(200)).body;
 const req=(await post(another,"checkout",{quoteId:q.quote.id,displayedAmountToman:q.quote.amountToman,termsVersion:q.terms.version,termsDigest:q.terms.contentDigest,confirmed:true,buyerAuthorityConfirmed:true}).expect(200)).body;
 const unsent=req.view.order.id;requestUnavailable=true;
 await post(another,"payment/request",{orderId:unsent}).expect(409);
 const a=await db("purchase_v2_attempts").findOne({orderId:unsent});assert.equal(a?.trackId,undefined);
 now=Number(a?.createdAt)+300_000;requestUnavailable=false;
 await app.locals.purchaseFirst.checkDuePayments();
 assert.equal((await get(another,"state").expect(200)).body.view.journey.state,"payment-expired");
 assert.equal((await get(another,"state").expect(200)).body.view.newPurchaseAllowed,true);
 assert.equal((await db("purchase_v2_attempts").findOne({orderId:unsent}))?.noTrackReleasedAt,now);
});

