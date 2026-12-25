import { test } from "node:test";
import assert from "node:assert/strict";
import { createCapacityState } from "../capacityV2";
import { newPurchaseAggregate, beginPurchase, confirmPurchase, completePurchaseProfile, activatePurchase, requestPurchaseRefund, confirmPurchaseRefund, persistPurchaseTransition, type PurchaseAggregateV2, type PurchaseRepositoryV2 } from "../purchaseAggregateV2";
import { readServiceV2 } from "../orderServiceV2";
const now=1000;
const fixture=(student="student1",id="order1")=>({ id,studentId:student, now,
  quote:{id:"quote-"+id,studentId:student,field:"math" as const,tier:"base" as const,periodDays:30 as const,pricingVersion:"fixture-price",termsVersion:"fixture-terms",termsDigest:"a".repeat(64),listAmountToman:1990000,discountToman:0,amountToman:1990000,introductory:false,issuedAt:now-1,expiresAt:now+1000},
  expectedAmountToman:1990000,terms:{version:"fixture-terms",contentDigest:"a".repeat(64),acceptedAt:now},buyerEligibilityDecisionId:"eligibility-fixture",reservation:{id:"hold-"+id,field:"math" as const,reservedUntil:now+1000}});
const initial=()=>newPurchaseAggregate(createCapacityState("policy-fixture",[{id:"coach-fixture",eligible:true,approvedFields:["math"],approvedLimit:1}]));
const paidEvidence={orderId:"order1",quoteId:"quote-order1",amountToman:1990000,verificationId:"pay-fixture",verifiedAt:now+10};
class SyntheticRepository implements PurchaseRepositoryV2 {
 state=initial();
 async read(){return structuredClone(this.state)}
 async compareAndSet(expected:number,next:PurchaseAggregateV2){
   if(this.state.version!==expected)return false;
   this.state=structuredClone(next);
   return true;
 }
}
test("a synthetic CAS accepts only one concurrent purchase of the last available slot",async()=>{
 const repo=new SyntheticRepository();
 const outcomes=await Promise.allSettled([
  persistPurchaseTransition(repo,0,s=>beginPurchase(s,fixture())),
  persistPurchaseTransition(repo,0,s=>beginPurchase(s,fixture("student2","order2"))),
 ]);
 assert.equal(outcomes.filter(o=>o.status==="fulfilled").length,1);
 assert.equal(repo.state.orders.length,1);
 assert.equal(repo.state.capacity.holds.length,1);
 assert.throws(()=>beginPurchase(repo.state,fixture("student2","order2")),/CAPACITY_UNAVAILABLE/);
});
test("invalid service transition does not persist capacity or order independently",async()=>{
 const repo=new SyntheticRepository();
 await persistPurchaseTransition(repo,0,s=>beginPurchase(s,fixture()));
 await persistPurchaseTransition(repo,1,s=>confirmPurchase(s,paidEvidence));
 await assert.rejects(persistPurchaseTransition(repo,2,s=>activatePurchase(s,{orderId:"order1",selectedCoachId:"coach-fixture",assignmentId:"assignment-fixture",commitId:"commit-fixture",now:now+20})),/PROFILE_REQUIRED/);
 assert.equal(repo.state.version,2);
 assert.equal(repo.state.capacity.holds[0].status,"paid");
 await persistPurchaseTransition(repo,2,s=>completePurchaseProfile(s,"order1",{studentId:"student1",revisionId:"profile-fixture",completedAt:now+20}));
 const assigned=await persistPurchaseTransition(repo,3,s=>activatePurchase(s,{orderId:"order1",selectedCoachId:"coach-fixture",assignmentId:"assignment-fixture",commitId:"commit-fixture",now:now+30}));
 assert.equal(readServiceV2(assigned.orders[0],now+30).entitled,true);
 assert.equal(assigned.orders[0].activation?.endsAt,assigned.capacity.holds[0].endsAt);
});
test("unstarted full refund releases capacity only after matching confirmed refund",()=>{
 let s=confirmPurchase(beginPurchase(initial(),fixture()),paidEvidence);
 s=requestPurchaseRefund(s,{orderId:"order1",requestId:"refund-request",requestedAt:now+15});
 assert.equal(s.capacity.holds[0].status,"paid");
 s=confirmPurchaseRefund(s,{orderId:"order1",requestId:"refund-request",refundId:"refund-proof",amountToman:1990000,confirmedAt:now+20});
 assert.equal(s.capacity.holds[0].status,"released");
 assert.equal(readServiceV2(s.orders[0],now+21).entitled,false);
 assert.equal(confirmPurchaseRefund(s,{orderId:"order1",requestId:"refund-request",refundId:"refund-proof",amountToman:1990000,confirmedAt:now+20}),s);
});
