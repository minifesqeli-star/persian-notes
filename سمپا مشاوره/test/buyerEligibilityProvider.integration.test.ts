import {test} from "node:test";
import assert from "node:assert/strict";
import {createHmac,randomUUID} from "node:crypto";
import mongoose from "mongoose";
import {MongoMemoryReplSet} from "mongodb-memory-server";
import request from "supertest";
import {createPurchaseFirstRuntime} from "../api/purchaseFirst";
import {createBuyerIdentityProvider,verifiedContactBinding,type BuyerIdentityConfig} from "../api/buyerEligibilityProvider";
import {publicSupplierRegistryUrl} from "../api/legalReleasePolicy";
import {reviewedCoachProfile} from "../coachPublicProfile";
import {db} from "../api/db";
test("synthetic auto buyer authority HTTP: verified adult only, manual fallback, idempotent and strictly bound payment",async t=>{
 const replica=await MongoMemoryReplSet.create({replSet:{count:1,args:["--nounixsocket","--setParameter","diagnosticDataCollectionEnabled=false"]}});t.after(async()=>{await mongoose.disconnect();await replica.stop();});await mongoose.connect(replica.getUri());
 const {app,init}=await import("../api/app"),{User}=await import("../../server/src/models/User.js");
 await init();const api=request(app);
 let now=Date.now(),identityCalls=0,requestCount=0,verifyCount=0;
 const settings:BuyerIdentityConfig={url:"https://identity.example.invalid/fixture",issuer:"fixture-provider",approvalRef:"fixture-approval",key:Buffer.alloc(32,7)};
 const responseMode=new Map<string,"adult"|"minor"|"guardian"|"outage"|"unverified">();
 const proofId=new Map<string,string>();
 const syntheticTransport=(async(_url:unknown,init?:RequestInit)=>{
  identityCalls++;
  const c=JSON.parse(String(init?.body));
  assert.doesNotMatch(String(init?.body),/0912000000[0-9]/);
  const mode=responseMode.get(c.studentId);
  if(mode==="outage")return new Response("",{status:503});
  const body=JSON.stringify({...c,status:"verified",proofId:proofId.get(c.studentId)||"fixture-"+c.studentId,kind:mode==="guardian"?"guardian":"self-adult",independentIdentityVerified:mode!=="unverified",identityBoundToAccountVerified:true,ageAtLeast18Verified:mode!=="minor",legalCapacityVerified:true,authorityForBeneficiaryVerified:mode==="guardian",verifiedAt:now,validUntil:now+86400000});
  return new Response(body,{status:200,headers:{"X-Sampa-Signature":createHmac("sha256",settings.key).update("response-v1\0"+body).digest("hex")}});
 }) as typeof fetch;
 async function actor(name:string,phone?:string,verified=true){
  const {body}=await api.post("/api/auth/register").send({name,email:"fixture-"+randomUUID()+"@example.org",password:randomUUID()}).expect(201);
  if(phone)await User.updateOne({_id:body.user.id},{$set:{phone,phoneVerified:verified}});
  return {id:body.user.id,auth:"Bearer "+body.token};
 }
 const explicitGuardian=await actor("fixture explicit guardian","09120000008");
 const adult=await actor("fixture adult","09120000001"),minor=await actor("fixture minor","09120000002"),guardian=await actor("fixture guardian","09120000003"),outage=await actor("fixture outage","09120000004"),unverified=await actor("fixture unverified","09120000005",false),duplicate=await actor("fixture duplicate","09120000006"),admin=await actor("fixture admin"),coach=await actor("fixture coach");
 await User.updateOne({_id:admin.id},{$set:{role:"admin"}});
 for(const [a,mode] of [[adult,"adult"],[minor,"minor"],[guardian,"guardian"],[outage,"outage"],[unverified,"unverified"],[duplicate,"adult"]] as const)responseMode.set(a.id,mode);
 proofId.set(adult.id,"fixture-same-proof");proofId.set(duplicate.id,"fixture-same-proof");
 await db("coaches").insertOne({uid:coach.id,name:"مشاور نمونه",active:true,capacity:10,commission:null,publicProfile:reviewedCoachProfile({fields:["تجربی"]},true,new Date(now).toISOString())});
 await db("offers").insertOne({tier:"base",amount:1990000,share:50,days:30,enabled:true});
 const supplier={name:"ارائه‌دهنده آزمایشی",publicBusinessAddress:"نشانی آزمایشی فقط برای fixture",publicContact:"contact@example.invalid",registryUrl:publicSupplierRegistryUrl};
 let issued:{id:string,amount:number,track:string}|undefined,paid=false;
 const paymentProvider={async request(id:string,amount:number){requestCount++;issued={id,amount,track:"10001"};return {trackId:issued.track,url:"https://gateway.zibal.ir/start/"+issued.track};},async verify(id:string,trackId:string,amount:number){verifyCount++;assert.ok(issued&&issued.id===id&&issued.amount===amount&&issued.track===trackId);return paid?"fixture-verification-10001":undefined;}};
 const saved=app.locals.purchaseFirst;
 app.locals.purchaseFirst=createPurchaseFirstRuntime({now:()=>now,releaseEvidence:()=>undefined,ownerPublication:()=>supplier,tariffApproval:()=>"fixture-tariff",newOrdersEnabled:()=>true,humanitiesCoach:()=>undefined,provider:()=>paymentProvider,transactionReady:async()=>true,buyerIdentity:()=>({verify:createBuyerIdentityProvider(settings,()=>now,syntheticTransport),issuer:settings.issuer,approvalRef:settings.approvalRef,binding:(studentId,phone)=>verifiedContactBinding(settings,studentId,phone)})});
 t.after(()=>{app.locals.purchaseFirst=saved});
 const get=(a:typeof adult,path:string)=>api.get("/api/purchase-v2/"+path).set("Authorization",a.auth);
 const post=(a:typeof adult,path:string,body:object)=>api.post("/api/purchase-v2/"+path).set("Authorization",a.auth).send(body);
 const quoteInput={tier:"base",field:"experimental",grade:"دوازدهم"};
 const checkout=(q:any)=>({quoteId:q.quote.id,displayedAmountToman:q.quote.amountToman,termsVersion:q.terms.version,termsDigest:q.terms.contentDigest,confirmed:true});
 await api.post("/api/purchase-v2/buyer/request").send({}).expect(401);
 await post(adult,"buyer/request",{studentId:minor.id}).expect(400);
 await post(coach,"buyer/request",{}).expect(404);
 assert.equal((await get(adult,"state").expect(200)).body.buyerAutoCheckAvailable,true);
 assert.equal((await get(unverified,"state").expect(200)).body.buyerAutoCheckAvailable,false);
 const explicit=(await post(explicitGuardian,"buyer/request",{buyerType:"guardian",autoCheckConsent:true}).expect(200)).body;
 assert.equal(explicit.buyerStatus,"pending");assert.equal(explicit.buyerAutoCheckAvailable,false);
 const preview=(await post(adult,"quote",quoteInput).expect(200)).body;assert.equal(preview.checkoutReady,false);
 await post(adult,"checkout",checkout(preview)).expect(409);
 const rejectedBefore=identityCalls;
 assert.equal((await post(unverified,"buyer/request",{autoCheckConsent:true}).expect(200)).body.buyerApproved,false);assert.equal(identityCalls,rejectedBefore);
 for(const a of [minor,guardian,outage]){
  const result=await post(a,"buyer/request",{autoCheckConsent:true}).expect(200);
  assert.equal(result.body.buyerStatus,"pending");assert.equal(result.body.buyerApproved,false);
  const before=identityCalls;
  await post(a,"buyer/request",{autoCheckConsent:true}).expect(200);assert.equal(identityCalls,before,"durable retry throttle");
  const pendingQuote=(await post(a,"quote",quoteInput).expect(200)).body;
  assert.equal(pendingQuote.checkoutReady,false);
  await post(a,"checkout",checkout(pendingQuote)).expect(409);
 }
 assert.equal(requestCount,0);assert.equal(await db("purchase_v2_orders").countDocuments(),0);
 const noConsentCalls=identityCalls;
 assert.equal((await post(adult,"buyer/request",{}).expect(200)).body.buyerApproved,false);assert.equal(identityCalls,noConsentCalls);
 const approved=await post(adult,"buyer/request",{autoCheckConsent:true}).expect(200);
 assert.equal(approved.body.buyerApproved,true);assert.equal(approved.body.buyerStatus,"approved");
 assert.equal((await db("purchase_v2_buyers").findOne({studentId:adult.id}))?.source,"independent-provider");
 const before=identityCalls;
 await post(adult,"buyer/request",{autoCheckConsent:true}).expect(200);assert.equal(identityCalls,before,"genuine decision reused");
 assert.equal(await db("purchase_v2_buyer_decisions").countDocuments({studentId:adult.id}),1);
 assert.equal((await post(duplicate,"buyer/request",{autoCheckConsent:true}).expect(200)).body.buyerApproved,false,"provider proof replay across users rejected");
 assert.equal((await post(outage,"buyer/request",{autoCheckConsent:true}).expect(200)).body.buyerApproved,false);
 await api.post("/api/admin/purchase-v2/buyer-decision").set("Authorization",admin.auth).send({studentId:outage.id,buyerType:"guardian",decision:"approved",reviewRef:"fixture-independent-review",confirmed:true,validUntil:now+86400000}).expect(200);
 const existingApprovalCalls=identityCalls;
 assert.equal((await post(outage,"buyer/request",{autoCheckConsent:true}).expect(200)).body.buyerApproved,true);assert.equal(identityCalls,existingApprovalCalls);
 // Approved eligibility does not authorize stale preview, wrong amount, another
 // account’s quote, payment prematurely, or a duplicate checkout.
 await post(adult,"checkout",checkout(preview)).expect(409);
 const q=(await post(adult,"quote",quoteInput).expect(200)).body;assert.equal(q.checkoutReady,true);
 await post(outage,"checkout",checkout(q)).expect(409);
 await post(adult,"checkout",{...checkout(q),displayedAmountToman:q.quote.amountToman+1}).expect(409);
 const order=(await post(adult,"checkout",checkout(q)).expect(200)).body.view.order.id;
 assert.equal((await post(adult,"checkout",checkout(q)).expect(200)).body.view.order.id,order);
 assert.equal(await db("purchase_v2_orders").countDocuments({studentId:adult.id}),1);assert.equal(requestCount,0);
 await post(duplicate,"payment/request",{orderId:order}).expect(404);
 const req=await post(adult,"payment/request",{orderId:order}).expect(200);
 assert.equal(req.body.url,"https://gateway.zibal.ir/start/10001");assert.equal(requestCount,1);assert.equal(issued?.id,order);assert.equal(issued?.amount,q.quote.amountToman);
 await post(adult,"payment/request",{orderId:order}).expect(200);assert.equal(requestCount,1);
 await post(adult,"payment/check",{orderId:order}).expect(200);
 assert.notEqual((await get(adult,"state").expect(200)).body.view.journey.state,"active");
 paid=true;await post(adult,"payment/check",{orderId:order}).expect(200);
 assert.equal((await get(adult,"state").expect(200)).body.view.journey.state,"profile-pending");
 assert.ok(verifyCount>0);assert.equal(await db("orders").countDocuments({student:adult.id}),0);
 // Current verified contact change invalidates auto authority, without
 // undoing independent payment evidence or granting a new order.
 await User.updateOne({_id:adult.id},{$set:{phone:"09120000007",phoneVerified:true}});
 const changed=(await get(adult,"state").expect(200)).body;
 assert.equal(changed.buyerApproved,false);assert.equal(changed.view.journey.state,"profile-pending");
});
