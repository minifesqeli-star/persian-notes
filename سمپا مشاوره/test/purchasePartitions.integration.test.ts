import { test } from "node:test";
import assert from "node:assert/strict";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createCapacityState } from "../capacityV2";
import { newPurchaseAggregate, beginPurchase, confirmPurchase, completePurchaseProfile, activatePurchase, persistPurchaseTransition } from "../purchaseAggregateV2";
import { partitionFixtureRepository } from "../api/purchasePartitionFixture";
import { readServiceV2 } from "../orderServiceV2";
const now=1000;
const fixture=(student:string,id:string)=>({id,studentId:student,now,
  quote:{id:"quote-"+id,studentId:student,field:"math" as const,tier:"base" as const,periodDays:30 as const,pricingVersion:"fixture-price",termsVersion:"fixture-terms",termsDigest:"a".repeat(64),listAmountToman:1990000,discountToman:0,amountToman:1990000,introductory:false,issuedAt:now-1,expiresAt:now+1000},
  expectedAmountToman:1990000,terms:{version:"fixture-terms",contentDigest:"a".repeat(64),acceptedAt:now},buyerEligibilityDecisionId:"eligibility-fixture",reservation:{id:"hold-"+id,field:"math" as const,reservedUntil:now+1000}});
test("normalized replica-set fixture transaction rejects simultaneous last-slot checkout and persists service atomically",async(t)=>{
  const mongo=await MongoMemoryReplSet.create({replSet:{count:1}});
  const client=new MongoClient(mongo.getUri());
  t.after(async()=>{ await client.close(); await mongo.stop(); });
  await client.connect();
  const repository=partitionFixtureRepository(client,"fixture-normalized-last-slot");
  await repository.seed(newPurchaseAggregate(createCapacityState("policy-test",[{id:"coach-fixture",eligible:true,approvedFields:["math"],approvedLimit:1}])));
  const attempts=await Promise.allSettled([
    persistPurchaseTransition(repository,0,s=>beginPurchase(s,fixture("student1","order1"))),
    persistPurchaseTransition(repository,0,s=>beginPurchase(s,fixture("student2","order2"))),
  ]);
  assert.equal(attempts.filter(a=>a.status==="fulfilled").length,1);
  let snapshot=await repository.read();
  assert.equal(snapshot.orders.length,1);
  assert.equal(snapshot.capacity.holds.length,1);
  const order=snapshot.orders[0];
  // Hold expiry alone does not establish a final payment outcome.
  const newer={...fixture(order.studentId,"order-retry"),now:now+2000};
  newer.quote={...newer.quote,issuedAt:newer.now-1,expiresAt:newer.now+1000};
  newer.reservation={...newer.reservation,reservedUntil:newer.now+1000};
  newer.terms={...newer.terms,acceptedAt:newer.now};
  await assert.rejects(persistPurchaseTransition(repository,1,s=>beginPurchase(s,newer)),/STUDENT_PURCHASE_UNRESOLVED/);
  assert.equal((await repository.read()).version,1);
  snapshot=await persistPurchaseTransition(repository,1,s=>confirmPurchase(s,{orderId:order.id,quoteId:order.quote.id,amountToman:order.quote.amountToman,verificationId:"fixture-pay",verifiedAt:now+10}));
  await assert.rejects(persistPurchaseTransition(repository,2,s=>activatePurchase(s,{orderId:order.id,selectedCoachId:"coach-fixture",assignmentId:"assignment-fixture",commitId:"commit-fixture",now:now+20})));
  assert.equal((await repository.read()).capacity.holds[0].status,"paid");
  snapshot=await persistPurchaseTransition(repository,2,s=>completePurchaseProfile(s,order.id,{studentId:order.studentId,revisionId:"profile-fixture",completedAt:now+20}));
  snapshot=await persistPurchaseTransition(repository,3,s=>activatePurchase(s,{orderId:order.id,selectedCoachId:"coach-fixture",assignmentId:"assignment-fixture",commitId:"commit-fixture",now:now+30}));
  assert.equal(readServiceV2(snapshot.orders[0],now+30).entitled,true);
  assert.equal(snapshot.orders[0].activation?.endsAt,snapshot.capacity.holds[0].endsAt);
});
test("purchase stage service persists the sample checkout-to-assignment journey in a replica-set fixture",async(t)=>{
  const {createPurchaseStageService}=await import("../api/purchaseStageService");
  const mongo=await MongoMemoryReplSet.create({replSet:{count:1}});
  const client=new MongoClient(mongo.getUri());
  t.after(async()=>{ await client.close(); await mongo.stop(); });
  await client.connect();
  const repository=partitionFixtureRepository(client,"fixture-application-service");
  await repository.seed(newPurchaseAggregate(createCapacityState("policy-stage",[{id:"coach-stage",eligible:true,approvedFields:["math"],approvedLimit:1}])));
  const input=fixture("student-stage","order-stage"),quote=input.quote;
  let clock=now,sequence=0, payment:undefined|{orderId:string;quoteId:string;amountToman:number;verificationId:string;verifiedAt:number},ready=false;
  const stage=createPurchaseStageService({
    repository,now:()=>clock,nextId:kind=>"fixture-"+kind+"-"+(++sequence),
    async quoteFor(student,id){return student===quote.studentId&&id===quote.id?quote:undefined;},
    async eligibilityFor(){return "fixture-eligibility";},
    async profileFor(student){return ready?{studentId:student,revisionId:"fixture-study-profile",completedAt:clock}:undefined;},
    async verifiedOutcomeFor(){return payment?{kind:"verified",evidence:payment}:undefined;},
  });
  const {createPurchaseStageRouter}=await import("../api/purchaseStageRouter");
  const {createPurchaseStageClient}=await import("../src/purchaseStageClient");
  const express=(await import("express")).default;
  const request=(await import("supertest")).default;
  // This app exists only inside this synthetic test. Session scope is
  // resolved from the fixture, not from student-submitted form fields.
  const app=express();app.use(express.json());
  app.use("/fixture",createPurchaseStageRouter(stage,async()=>({role:"student",studentId:quote.studentId})));
  const api=request(app);
  const student=createPurchaseStageClient(async({method,path,body})=>{
    const response=method==="GET"?await api.get("/fixture"+path):await api.post("/fixture"+path).type("json").send(JSON.stringify(body));
    return {status:response.status,body:response.body};
  });
  const pending=await student.checkout({quoteId:quote.id,displayedAmountToman:quote.amountToman,termsVersion:quote.termsVersion,termsDigest:quote.termsDigest,confirmed:true});
  assert.equal(pending.journey?.state,"awaiting-payment");
  const orderId=pending.order!.id;
  clock+=10;payment={orderId,quoteId:quote.id,amountToman:quote.amountToman,verificationId:"fixture-paid-stage",verifiedAt:clock};
  await stage.reconcileFixtureOutcome(orderId);
  assert.equal((await student.read()).journey?.state,"profile-pending");
  clock+=10;ready=true;
  assert.equal((await student.completeProfile(orderId)).journey?.state,"advisor-pending");
  clock+=10;
  const active=await student.selectCoach(orderId,"coach-stage");
  assert.equal(active.journey?.state,"active");
  assert.equal(active.order!.endsAt!-active.order!.startsAt!,30*86400000);
  const state=await repository.read();
  assert.equal(state.orders[0].activation?.endsAt,state.capacity.holds[0].endsAt);
});
test("purchase stage HTTP refund review releases capacity only after synthetic verified outcome",async(t)=>{
  const {createPurchaseStageService}=await import("../api/purchaseStageService");
  const {createPurchaseStageRouter}=await import("../api/purchaseStageRouter");
  const {createPurchaseStageClient}=await import("../src/purchaseStageClient");
  const express=(await import("express")).default;
  const request=(await import("supertest")).default;
  const mongo=await MongoMemoryReplSet.create({replSet:{count:1}});
  const client=new MongoClient(mongo.getUri());
  t.after(async()=>{ await client.close(); await mongo.stop(); });
  await client.connect();
  const repository=partitionFixtureRepository(client,"fixture-application-refund");
  await repository.seed(newPurchaseAggregate(createCapacityState("policy-stage",[{id:"coach-stage",eligible:true,approvedFields:["math"],approvedLimit:1}])));
  const input=fixture("student-stage","order-refund"),quote=input.quote;
  let clock=now,sequence=0;
  let payment:undefined|{orderId:string;quoteId:string;amountToman:number;verificationId:string;verifiedAt:number};
  let refund:undefined|{orderId:string;requestId:string;refundId:string;amountToman:number;confirmedAt:number};
  const stage=createPurchaseStageService({
    repository,now:()=>clock,nextId:kind=>"fixture-"+kind+"-"+(++sequence),
    async quoteFor(student,id){return student===quote.studentId&&id===quote.id?quote:undefined;},
    async eligibilityFor(){return "fixture-eligibility";},
    async profileFor(){return undefined;},
    async verifiedOutcomeFor(){return payment?{kind:"verified",evidence:payment}:undefined;},
    async verifiedRefundFor(){return refund;},
  });
  const app=express();app.use(express.json());
  app.use("/fixture",createPurchaseStageRouter(stage,async()=>({role:"student",studentId:quote.studentId})));
  const api=request(app);
  const student=createPurchaseStageClient(async({method,path,body})=>{
    const response=method==="GET"?await api.get("/fixture"+path):await api.post("/fixture"+path).type("json").send(JSON.stringify(body));
    return {status:response.status,body:response.body};
  });
  const pending=await student.checkout({quoteId:quote.id,displayedAmountToman:quote.amountToman,termsVersion:quote.termsVersion,termsDigest:quote.termsDigest,confirmed:true});
  const orderId=pending.order!.id;
  clock+=10;payment={orderId,quoteId:quote.id,amountToman:quote.amountToman,verificationId:"fixture-refund-pay",verifiedAt:clock};
  await stage.reconcileFixtureOutcome(orderId);
  clock+=10;
  assert.equal((await student.requestRefund(orderId)).journey?.state,"refund-pending");
  const snapshot=await repository.read(),p=snapshot.orders[0].payment;
  assert.equal(snapshot.capacity.holds[0].status,"paid");
  assert.equal(p.state,"refund-pending");if(p.state!=="refund-pending")throw Error("missing fixture refund");
  clock+=10;refund={orderId,requestId:p.refundRequest.requestId,refundId:"fixture-confirmed-refund",amountToman:quote.amountToman,confirmedAt:clock};
  await stage.reconcileFixtureRefund(orderId);
  assert.equal((await student.read()).journey?.state,"refunded");
  assert.equal((await repository.read()).capacity.holds[0].status,"released");
});
test("synthetic approved quote and exact terms persist across store recreation without overwrite",async(t)=>{
  const {createHash}=await import("node:crypto");
  const {createPurchaseQuoteFixtureStore}=await import("../api/purchaseQuoteFixture");
  const mongo=await MongoMemoryReplSet.create({replSet:{count:1}});
  const client=new MongoClient(mongo.getUri());
  t.after(async()=>{ await client.close(); await mongo.stop(); });
  await client.connect();
  const termsText="قرارداد مصنوعی تست";
  const input=fixture("student-quote","order-quote");
  const quote={...input.quote,termsDigest:createHash("sha256").update(termsText).digest("hex")};
  const store=createPurchaseQuoteFixtureStore(client,"fixture-quote-archive");
  await store.save(quote,termsText);
  await store.save(quote,termsText);
  const reopened=createPurchaseQuoteFixtureStore(client,"fixture-quote-archive");
  assert.deepEqual(await reopened.readForStudent(quote.studentId,quote.id),{quote,termsText});
  assert.equal(await reopened.readForStudent("other-fixture-student",quote.id),undefined);
  await assert.rejects(reopened.save({...quote,termsVersion:"fixture-different-terms"},termsText),/QUOTE_SNAPSHOT_CONFLICT/);
  assert.deepEqual(await reopened.readForStudent(quote.studentId,quote.id),{quote,termsText});
});
test("synthetic coexistence preflight projects counts and leaves old orders unchanged when V2 storage is added",async(t)=>{
  const {inspectLegacyPurchaseFixture}=await import("../api/legacyPurchaseFixturePreflight");
  const mongo=await MongoMemoryReplSet.create({replSet:{count:1}});
  const client=new MongoClient(mongo.getUri());
  t.after(async()=>{ await client.close(); await mongo.stop(); });
  await client.connect();
  const legacy=client.db("sampa_consult_synthetic").collection("legacy_purchase_fixture-preflight");
  const originals=[
    {student:"synthetic-A",tier:"smart",paid:true,amount:2490000,until:new Date(now+100),note:"synthetic private data"},
    {student:"synthetic-B",tier:"base",paid:false,amount:1990000,until:new Date(now+100)},
    {student:"synthetic-C",tier:"base",paid:true,amount:0,until:new Date(now-1)},
  ];
  await legacy.insertMany(originals);
  const originalCount=await legacy.countDocuments();
  const originalSnapshot=await legacy.find({}).sort({_id:1}).toArray();
  const pre=await inspectLegacyPurchaseFixture(client,"fixture-preflight",now);
  assert.equal(pre.total,3);assert.equal(pre.count["legacy-paid-active"],1);
  assert.equal(pre.count["legacy-unconfirmed"],1);assert.equal(pre.count["legacy-grant-expired"],1);
  assert.equal(pre.automaticConversions,0);
  assert.equal(JSON.stringify(pre).includes("synthetic-A"),false);
  const repository=partitionFixtureRepository(client,"fixture-preflight");
  await repository.seed(newPurchaseAggregate(createCapacityState("fixture-policy",[{id:"fixture-coach",eligible:true,approvedFields:["math"],approvedLimit:1}])));
  await persistPurchaseTransition(repository,0,s=>beginPurchase(s,fixture("student-new","order-new")));
  assert.deepEqual(await inspectLegacyPurchaseFixture(client,"fixture-preflight",now),pre);
  assert.equal(await legacy.countDocuments(),originalCount);
  assert.deepEqual(await legacy.find({}).sort({_id:1}).toArray(),originalSnapshot);
});
