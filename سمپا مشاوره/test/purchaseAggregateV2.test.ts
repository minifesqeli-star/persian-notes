import { test } from "node:test";
import assert from "node:assert/strict";
import { createCapacityState } from "../capacityV2";
import { newPurchaseAggregate, beginPurchase, confirmPurchase, completePurchaseProfile, activatePurchase, requestPurchaseRefund, confirmPurchaseRefund, persistPurchaseTransition, type PurchaseAggregateV2, type PurchaseRepositoryV2 } from "../purchaseAggregateV2";
import { readServiceV2 } from "../orderServiceV2";
import { readStudentPurchase } from "../purchaseReadModel";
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
test("an expired hold does not authorize another purchase before verified resolution",()=>{
 const pending=beginPurchase(initial(),fixture());
 const newer={...fixture("student1","order2"),now:now+2000};
 newer.quote={...newer.quote,issuedAt:newer.now-1,expiresAt:newer.now+1000};
 newer.reservation={...newer.reservation,reservedUntil:newer.now+1000};
 newer.terms={...newer.terms,acceptedAt:newer.now};
 assert.throws(()=>beginPurchase(pending,newer),/STUDENT_PURCHASE_UNRESOLVED/);
 const confirmed=confirmPurchase(pending,paidEvidence);
 assert.throws(()=>beginPurchase(confirmed,newer),/STUDENT_PURCHASE_UNRESOLVED/);
});
test("confirmed refund permits a fresh order but unresolved refund does not",()=>{
 const paid=confirmPurchase(beginPurchase(initial(),fixture()),paidEvidence);
 const pendingRefund=requestPurchaseRefund(paid,{orderId:"order1",requestId:"refund-request",requestedAt:now+15});
 const refunded=confirmPurchaseRefund(pendingRefund,{orderId:"order1",requestId:"refund-request",refundId:"refund-proof",amountToman:1990000,confirmedAt:now+20});
 const newer={...fixture("student1","order2"),now:now+30};
 newer.quote={...newer.quote,issuedAt:newer.now-1,expiresAt:newer.now+1000};
 newer.reservation={...newer.reservation,reservedUntil:newer.now+1000};
 newer.terms={...newer.terms,acceptedAt:newer.now};
 assert.throws(()=>beginPurchase(pendingRefund,newer),/STUDENT_PURCHASE_UNRESOLVED/);
 assert.equal(beginPurchase(refunded,newer).orders.length,2);
});

test("purchase read model shows only scoped order and lifecycle, with explicit no-order state",()=>{
 const pending=beginPurchase(initial(),fixture());
 const own=readStudentPurchase(pending,"student1",now+1);
 assert.equal(own.newPurchaseAllowed,false);
 assert.equal(own.order?.id,"order1");
 assert.equal(own.journey?.state,"awaiting-payment");
 assert.deepEqual(Object.keys(own.order!).sort(),["id","state","tier"]);
 const other=readStudentPurchase(pending,"student2",now+1);
 assert.equal(other.order,null);
 assert.equal(other.newPurchaseAllowed,true);
 assert.equal(other.journey?.state,"registered");
});

test("an active service blocks new purchase until its recorded period ends",()=>{
 let s=confirmPurchase(beginPurchase(initial(),fixture()),paidEvidence);
 s=completePurchaseProfile(s,"order1",{studentId:"student1",revisionId:"profile-fixture",completedAt:now+20});
 s=activatePurchase(s,{orderId:"order1",selectedCoachId:"coach-fixture",assignmentId:"assignment-fixture",commitId:"commit-fixture",now:now+30});
 const expiry=s.orders[0].activation!.endsAt;
 assert.equal(readStudentPurchase(s,"student1",expiry-1).newPurchaseAllowed,false);
 assert.equal(readStudentPurchase(s,"student1",expiry).newPurchaseAllowed,true);
 const newer={...fixture("student1","order2"),now:expiry};
 newer.quote={...newer.quote,issuedAt:newer.now-1,expiresAt:newer.now+1000};
 newer.reservation={...newer.reservation,reservedUntil:newer.now+1000};
 newer.terms={...newer.terms,acceptedAt:newer.now};
 assert.equal(beginPurchase(s,newer).orders.length,2);
});
test("an ambiguous historical purchase read never chooses a charge or exposes an order",()=>{
 const a=beginPurchase(initial(),fixture());
 // Old imported state may contain two unfinished orders for a subject.
 const second=beginPurchase(initial(),fixture("student1","order2")).orders[0];
 const ambiguous={...a,orders:[...a.orders,second]};
 const view=readStudentPurchase(ambiguous,"student1",now+1);
 assert.equal(view.result,"conflict");
 assert.equal(view.newPurchaseAllowed,false);
 assert.equal(view.order,null);
 assert.equal(view.journey,null);
});
test("synthetic reconciliation maintains unique receipt references and exact-order idempotency",()=>{
 const seed=newPurchaseAggregate(createCapacityState("fixture-policy",[{id:"coach-fixture",eligible:true,approvedFields:["math"],approvedLimit:2}]));
 let state=beginPurchase(beginPurchase(seed,fixture()),fixture("student2","order2"));
 state=confirmPurchase(state,paidEvidence);
 assert.equal(confirmPurchase(state,paidEvidence),state);
 const second= {...paidEvidence,orderId:"order2",quoteId:"quote-order2",verificationId:"fixture-receipt-second"};
 assert.throws(()=>confirmPurchase(state,{...second,verificationId:paidEvidence.verificationId}),/PAYMENT_REFERENCE_ALREADY_RECORDED/);
 state=confirmPurchase(state,second);
 assert.equal(state.orders.length,2);
 assert.equal(new Set(state.orders.map(o=>"confirmation" in o.payment?o.payment.confirmation.verificationId:null)).size,2);
});
