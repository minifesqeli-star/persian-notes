import {test} from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {MongoMemoryReplSet} from "mongodb-memory-server";
import {randomUUID} from "node:crypto";
import request from "supertest";
import {createPurchaseFirstRuntime} from "../api/purchaseFirst";
import {assembleV2Contract,ownerPolicyV2Digest,type LegalReleaseEvidence} from "../api/legalReleasePolicy";
import {reviewedCoachProfile} from "../coachPublicProfile";
import {db} from "../api/db";
test("actual purchase-first HTTP journey with independent mock provider, replica transactions and legacy coexistence",async t=>{
 const replica=await MongoMemoryReplSet.create({replSet:{count:1}});t.after(async()=>{await mongoose.disconnect();await replica.stop();});await mongoose.connect(replica.getUri());
 const {app,init}=await import("../api/app");const {User}=await import("../../server/src/models/User.js");const {level,collectRenewalDues}=await import("../api/billing");const {renewalFor}=await import("../api/renewalDue");
 await init();const api=request(app);
 assert.equal((await api.get("/api/purchase-v2/public").expect(200)).body.available,false);
 let now=Date.now(),gate=true,requestCount=0,verifyCount=0,nextTrack=100;
 const supplier={name:"ارائه‌دهنده آزمایشی",publicBusinessAddress:"نشانی آزمایشی فقط برای fixture",publicContact:"contact@example.invalid"};
 const contract=assembleV2Contract(supplier);
 const evidence:LegalReleaseEvidence={policyDigest:ownerPolicyV2Digest,supplier,approvedPublicAddressRef:"fixture-address-review",legalReview:{ref:"fixture-legal-review",reviewedDigest:contract.contentDigest,approvedAt:now-1000},operationalReadiness:{ref:"fixture-ops-review",policyDigest:ownerPolicyV2Digest,verifiedAt:now-1000},effectiveAt:now-1000,expiresAt:now+86400000};
 const providerRecords=new Map<string,{id:string,amount:number,paid:boolean,trackId:string}>();
 const provider={async request(id:string,amount:number){requestCount++;const trackId=String(++nextTrack);providerRecords.set(id,{id,amount,paid:false,trackId});return {trackId,url:"https://gateway.zibal.ir/start/"+trackId};},async verify(id:string,trackId:string,amount:number){verifyCount++;const r=providerRecords.get(id);assert.ok(r&&r.id===id&&r.trackId===trackId&&r.amount===amount);return r.paid?"fixture-verified-"+trackId:undefined;}};
 async function actor(name:string){const {body}=await api.post("/api/auth/register").send({name,email:"fixture-"+randomUUID()+"@example.org",password:randomUUID()}).expect(201);return {id:body.user.id,auth:"Bearer "+body.token};}
 const admin=await actor("مدیر آزمایشی"),student=await actor("دانش‌آموز اول"),second=await actor("دانش‌آموز دوم"),legacy=await actor("دانش‌آموز قدیمی");await User.updateOne({_id:admin.id},{$set:{role:"admin"}});
 const mc=await actor("مشاور نمونه"),hc=await actor("مشاور انسانی نمونه");
 await db("coaches").insertMany([
  {uid:mc.id,name:"مشاور نمونه",active:true,capacity:1,commission:null,publicProfile:reviewedCoachProfile({fields:["تجربی","ریاضی"]},true,new Date(now).toISOString())},
  {uid:hc.id,name:"مشاور انسانی نمونه",active:true,capacity:1,commission:null,publicProfile:reviewedCoachProfile({fields:["انسانی"]},true,new Date(now).toISOString())},
 ]);
 await db("offers").insertMany([{tier:"base",amount:1990000,share:50,days:30,enabled:true},{tier:"smart",amount:2490000,share:50,days:30,enabled:true}]);
 const savedRuntime=app.locals.purchaseFirst;app.locals.purchaseFirst=createPurchaseFirstRuntime({now:()=>now,releaseEvidence:()=>evidence,tariffApproval:()=>"fixture-tariff-approval",newOrdersEnabled:()=>gate,humanitiesCoach:()=>hc.id,provider:()=>provider,transactionReady:async()=>true});t.after(()=>{app.locals.purchaseFirst=savedRuntime});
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
 const publicGate=await api.get("/api/purchase-v2/public").expect(200);assert.equal(publicGate.body.available,true);
 const publicTerms=await api.get("/terms.html").expect(200);assert.match(publicTerms.text,/data-terms-version=/);assert.doesNotMatch(publicTerms.text,/ارائه‌دهنده آزمایشی|contact@example.invalid/);
 const initial=await get(student,"state").expect(200);assert.equal(initial.body.mode,"v2");assert.equal(initial.body.view.journey.state,"registered");assert.equal(initial.body.buyerApproved,false);
 assert.equal((await api.get("/api/desk").set("Authorization",student.auth).expect(200)).body.purchaseV2.mode,"v2");
 await profile(student).expect(409);await post(student,"quote",{tier:"base",field:"experimental"}).expect(409);
 await approve(student);
 const q=(await post(student,"quote",{tier:"base",field:"experimental"}).expect(200)).body;
 assert.equal(q.quote.amountToman,1190000);assert.equal(q.quote.periodDays,30);assert.equal(q.terms.contentDigest,q.quote.termsDigest);assert.equal(q.quote.studentId,undefined);
 const accept={quoteId:q.quote.id,displayedAmountToman:q.quote.amountToman,termsVersion:q.terms.version,termsDigest:q.terms.contentDigest,confirmed:true};
 await post(student,"checkout",{...accept,displayedAmountToman:1}).expect(409);assert.equal(requestCount,0);
 const started=(await post(student,"checkout",accept).expect(200)).body,orderId=started.view.order.id;assert.equal(started.view.journey.state,"awaiting-payment");
 assert.equal((await post(student,"checkout",accept).expect(200)).body.view.order.id,orderId);
 await post(second,"payment/request",{orderId}).expect(404);
 const issued=(await post(student,"payment/request",{orderId}).expect(200)).body;
 assert.equal(requestCount,1);assert.ok(issued.url.startsWith("https://gateway.zibal.ir/start/"));
 assert.equal((await post(student,"payment/request",{orderId}).expect(200)).body.url,issued.url);assert.equal(requestCount,1);
 await post(student,"payment/cancel",{orderId}).expect(409);
 assert.equal((await post(student,"payment/check",{orderId}).expect(200)).body.view.journey.state,"awaiting-payment");assert.equal(verifyCount,1);
 await approve(second);
 await post(second,"quote",{tier:"base",field:"math"}).expect(409);
 const pay=providerRecords.get(orderId)!;pay.paid=true;
 await api.get("/api/payments/zibal-v2").query({trackId:pay.trackId,success:"0"}).expect(302);
 const paid=(await get(student,"state").expect(200)).body;assert.equal(paid.view.journey.state,"profile-pending");assert.equal(await level(student.id),0);assert.equal(await db("orders").countDocuments({student:student.id}),0);
 await api.get("/api/payments/zibal-v2").query({trackId:pay.trackId,success:"1"}).expect(302);assert.equal(verifyCount,2);
 await get(student,"coaches").expect(409);await profile(student,"دوازدهم انسانی").expect(409);
 await profile(student).expect(200);assert.equal((await post(student,"profile/complete",{orderId}).expect(200)).body.view.journey.state,"advisor-pending");
 const allowed=(await get(student,"coaches").expect(200)).body.coaches;assert.deepEqual(allowed.map((x:any)=>x.uid),[mc.id]);
 await post(student,"coach/select",{orderId,coachId:hc.id,startServiceConfirmed:true}).expect(409);
 await post(student,"coach/select",{orderId,coachId:mc.id}).expect(400);
 const assigned=(await post(student,"coach/select",{orderId,coachId:mc.id,startServiceConfirmed:true}).expect(200)).body;
 assert.equal(assigned.view.journey.state,"active");assert.equal(assigned.view.order.endsAt-assigned.view.order.startsAt,30*DAY);assert.equal(await level(student.id),1);
 assert.equal((await db("cases").findOne({student:student.id}))?.coach,mc.id);assert.equal(await db("orders").countDocuments({student:student.id}),1);assert.equal((await db("orders").findOne({student:student.id}))?.v2OrderId,orderId);
 // Both HTTP paths use a cycle-specific preference, never a second paid order.
 const planEndpoint="/api/billing/plan-change";
 const billingRead=(a:typeof student)=>api.get("/api/billing").set("Authorization",a.auth);
 const change=(a:typeof student,body:object)=>api.post(planEndpoint).set("Authorization",a.auth).send(body);
 const oldReceipt=await db("orders").findOne({student:student.id});
 const initialChoice=(await billingRead(student).expect(200)).body.planChange;
 assert.equal(initialChoice.currentTier,"base");assert.equal(initialChoice.cycleId,String(oldReceipt!._id));
 assert.deepEqual(initialChoice.options,[{tier:"smart",amountToman:2490000,periodDays:30}]);
 await change(second,{cycleId:initialChoice.cycleId,targetTier:"smart"}).expect(409);
 const changed=(await change(student,{cycleId:initialChoice.cycleId,targetTier:"smart"}).expect(200)).body.planChange;
 assert.equal(changed.selectedTier,"smart");assert.equal(changed.state,"active");
 assert.equal((await billingRead(student).expect(200)).body.planChange.selectedTier,"smart");
 await change(student,{cycleId:initialChoice.cycleId,targetTier:"smart"}).expect(200);
 assert.equal(await db("plan_change_preferences").countDocuments({student:student.id}),1);
 assert.deepEqual(await db("orders").findOne({student:student.id}),oldReceipt);
 assert.equal(await level(student.id),1);assert.equal(requestCount,1);
 await change(student,{cycleId:initialChoice.cycleId,targetTier:"all"}).expect(409);
 await db("offers").updateOne({tier:"smart"},{$set:{enabled:false}});
 const unavailable=(await billingRead(student).expect(200)).body.planChange;
 assert.equal(unavailable.selectedTier,"smart");assert.deepEqual(unavailable.options,[]);
 await change(student,{cycleId:initialChoice.cycleId,targetTier:null}).expect(200);
 await db("offers").updateOne({tier:"smart"},{$set:{enabled:true}});
 await change(student,{cycleId:initialChoice.cycleId,targetTier:"smart"}).expect(200);
 const again=(await post(student,"coach/select",{orderId,coachId:mc.id,startServiceConfirmed:true}).expect(200)).body;assert.equal(again.view.order.startsAt,assigned.view.order.startsAt);assert.equal(again.view.order.endsAt,assigned.view.order.endsAt);
 // Late independently confirmed payment after the original field seat becomes unavailable.
 const q2=(await post(second,"quote",{tier:"base",field:"humanities"}).expect(200)).body;
 const o2=(await post(second,"checkout",{quoteId:q2.quote.id,displayedAmountToman:q2.quote.amountToman,termsVersion:q2.terms.version,termsDigest:q2.terms.contentDigest,confirmed:true}).expect(200)).body.view.order.id;
 await post(second,"payment/request",{orderId:o2}).expect(200);now+=11*60000;
 await db("coaches").updateOne({uid:hc.id},{$set:{active:false}});providerRecords.get(o2)!.paid=true;
 gate=false;assert.equal((await api.get("/api/purchase-v2/public").expect(200)).body.available,false);assert.doesNotMatch((await api.get("/terms.html").expect(200)).text,/data-terms-version=/);assert.equal((await get(second,"state").expect(200)).body.mode,"v2");assert.equal((await get(second,"state").expect(200)).body.newOrdersEnabled,false);
 await post(second,"payment/check",{orderId:o2}).expect(200);
 assert.equal((await get(second,"state").expect(200)).body.view.journey.state,"profile-pending");assert.equal(await level(second.id),0);
 await profile(second,"دوازدهم انسانی").expect(200);assert.deepEqual((await get(second,"coaches").expect(200)).body.coaches,[]);
 await post(second,"coach/select",{orderId:o2,coachId:hc.id,startServiceConfirmed:true}).expect(409);
 const refund=(await post(second,"refund/request",{orderId:o2}).expect(200)).body;assert.equal(refund.view.journey.state,"refund-pending");assert.equal(await db("orders").countDocuments({student:second.id}),0);
 const management=await api.get("/api/admin/purchase-v2/review").set("Authorization",admin.auth).expect(200);assert.equal(management.body.orders.find((o:any)=>o.orderId===o2).state,"refund-pending");assert.equal(management.body.requests.find((r:any)=>r.studentId===student.id).status,"approved");
 // Existing legacy active entitlement remains exactly unchanged.
 const until=new Date(Date.now()+DAY);await db("orders").insertOne({number:randomUUID(),student:legacy.id,coach:mc.id,paid:true,tier:"base",until,amount:1190000,payout:0,days:30,at:new Date()});await db("cases").insertOne({student:legacy.id,coach:mc.id,slot:5,grade:"دوازدهم تجربی",goal:"نمونه",consent:true});
 gate=true;assert.equal((await get(legacy,"state").expect(200)).body.mode,"legacy");assert.equal(await level(legacy.id),1);assert.equal((await db("orders").findOne({student:legacy.id}))?.until.getTime(),until.getTime());assert.equal((await api.get("/api/desk").set("Authorization",legacy.auth).expect(200)).body.purchaseV2,undefined);

 // Renewal notice uses the verified activation and server clock; no new
 // checkout or provider request is made while the current term is active.
 const renewalAt=assigned.view.order.endsAt-5*DAY;
 now=renewalAt-1;
 evidence.expiresAt=renewalAt+DAY;
 await db("purchase_v2_buyers").updateOne({studentId:student.id},{$set:{validUntil:renewalAt+DAY}});
 const requestsBefore=requestCount;
 await collectRenewalDues(app.locals.purchaseFirst,now);
 assert.equal(await db("renewal_due").countDocuments({student:student.id}),0);
 now=renewalAt;
 await collectRenewalDues(app.locals.purchaseFirst,now);
 const renewal=await renewalFor(student.id,1,true,false,app.locals.purchaseFirst,now);
 assert.equal(renewal.subscription?.remainingDays,5);
 assert.equal(renewal.renewalDue?.amountToman,1990000);
 assert.equal(renewal.renewalDue?.dueAt,assigned.view.order.endsAt);
 assert.equal(renewal.renewalDue?.status,"upcoming");
 await collectRenewalDues(app.locals.purchaseFirst,now+1);
 assert.equal(await db("renewal_due").countDocuments({student:student.id}),1);
 assert.equal(await db("purchase_v2_orders").countDocuments({studentId:student.id}),1);
 assert.equal(await db("orders").countDocuments({student:student.id}),1);
 assert.equal(requestCount,requestsBefore);
 await post(student,"quote",{tier:"base",field:"experimental"}).expect(409);
 assert.equal((await db("orders").findOne({student:student.id}))?.until.getTime(),assigned.view.order.endsAt);
});
