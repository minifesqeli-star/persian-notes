import test from "node:test";
import assert from "node:assert/strict";
import { createCapacityState } from "../capacityV2";
import { newPurchaseAggregate,beginPurchase,confirmPurchase,completePurchaseProfile } from "../purchaseAggregateV2";
import { joinPurchasePartitions,splitPurchasePartitions,purchasePartitionDelta } from "../purchasePartitions";
const now=1000;
const input={id:"order-fixture",studentId:"student-fixture",now,
  quote:{id:"quote-fixture",studentId:"student-fixture",field:"math" as const,tier:"base" as const,periodDays:30 as const,pricingVersion:"fixture-price",termsVersion:"fixture-terms",termsDigest:"a".repeat(64),listAmountToman:1000,discountToman:0,amountToman:1000,introductory:false,issuedAt:now-1,expiresAt:now+1000},
  expectedAmountToman:1000,terms:{version:"fixture-terms",contentDigest:"a".repeat(64),acceptedAt:now},buyerEligibilityDecisionId:"eligibility-fixture",reservation:{id:"hold-fixture",field:"math" as const,reservedUntil:now+1000}};
const empty=()=>newPurchaseAggregate(createCapacityState("policy-fixture",[{id:"coach-fixture",eligible:true,approvedFields:["math"],approvedLimit:1}]));
test("normalized partitions round-trip the aggregate and detect partial or mislinked records",()=>{
  const created=beginPurchase(empty(),input);
  const p=splitPurchasePartitions(created);
  assert.deepEqual(joinPurchasePartitions(p.header,p.orders,p.holds),created);
  assert.throws(()=>joinPurchasePartitions(p.header,p.orders,[]),/COUNT_MISMATCH/);
  assert.throws(()=>joinPurchasePartitions(p.header,p.orders,p.holds.map(h=>({...h,studentId:"other"}))),/LINK_MISMATCH/);
});
test("changes persist only changed normalized records, and history cannot be removed",()=>{
  const a=empty(),b=beginPurchase(a,input);
  const created=purchasePartitionDelta(a,b);assert.equal(created.orders.length,1);assert.equal(created.holds.length,1);
  const c=confirmPurchase(b,{orderId:input.id,quoteId:input.quote.id,amountToman:1000,verificationId:"pay-fixture",verifiedAt:now+10});
  const d=completePurchaseProfile(c,input.id,{studentId:input.studentId,revisionId:"profile-fixture",completedAt:now+20});
  const profile=purchasePartitionDelta(c,d);assert.equal(profile.orders.length,1);assert.equal(profile.holds.length,0);
  assert.throws(()=>purchasePartitionDelta(b,{...a,version:b.version+1,capacity:{...a.capacity,version:b.capacity.version+1}}),/HISTORY_REMOVAL/);
});
