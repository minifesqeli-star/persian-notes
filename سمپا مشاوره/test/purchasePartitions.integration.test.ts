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
