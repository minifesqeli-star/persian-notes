import { test } from "node:test";
import assert from "node:assert/strict";
import { createPurchaseStageService } from "../api/purchaseStageService";
import { createCapacityState } from "../capacityV2";
import { newPurchaseAggregate, type PurchaseAggregateV2, type PurchaseRepositoryV2 } from "../purchaseAggregateV2";
import type { ServerQuote, VerifiedPaymentEvidence } from "../orderServiceV2";

function fixture() {
  let state=newPurchaseAggregate(createCapacityState("fixture-policy",[{id:"fixture-coach",eligible:true,approvedFields:["math"],approvedLimit:2}]));
  const repository:PurchaseRepositoryV2={
    async read(){return structuredClone(state);},
    async compareAndSet(version,next){if(state.version!==version)return false;state=structuredClone(next);return true;},
  };
  let now=1000, sequence=0;
  let outcome:VerifiedPaymentEvidence|undefined;
  let refund:undefined|{orderId:string;requestId:string;refundId:string;amountToman:number;confirmedAt:number};
  let completed=false;
  const quote:ServerQuote={id:"fixture-quote",studentId:"fixture-student",field:"math",tier:"smart",
    periodDays:30,pricingVersion:"fixture-pricing",termsVersion:"fixture-terms",termsDigest:"a".repeat(64),
    listAmountToman:2490000,discountToman:0,amountToman:2490000,introductory:false,issuedAt:999,expiresAt:2000};
  const acceptance={quoteId:quote.id,displayedAmountToman:quote.amountToman,termsVersion:quote.termsVersion,termsDigest:quote.termsDigest,confirmed:true};
  const service=createPurchaseStageService({repository,now:()=>now,nextId:kind=>"fixture-"+kind+"-"+(++sequence),
    async quoteFor(student,id){return student===quote.studentId&&id===quote.id?quote:undefined;},
    async eligibilityFor(student){return student===quote.studentId?"fixture-eligibility":undefined;},
    async profileFor(student){return completed?{studentId:student,revisionId:"fixture-profile",completedAt:now}:undefined;},
    async verifiedOutcomeFor(){return outcome?{kind:"verified",evidence:outcome}:undefined;},
    async verifiedRefundFor(){return refund;},
  });
  return {repository,service,acceptance,quote,
    student:service.student({role:"student",studentId:quote.studentId}),
    other:service.student({role:"student",studentId:"fixture-other"}),
    tick(){now+=20;}, markProfile(){completed=true;},
    verify(orderId:string){outcome={orderId,quoteId:quote.id,amountToman:quote.amountToman,verificationId:"fixture-receipt",verifiedAt:now};},
    markRefund(orderId:string,requestId:string){refund={orderId,requestId,refundId:"fixture-refund",amountToman:quote.amountToman,confirmedAt:now};},
  };
}
test("staged student journey uses verified server sources and starts the period only at assignment",async()=>{
  const f=fixture();
  assert.equal((await f.student.read()).journey?.state,"registered");
  const pending=await f.student.begin(f.acceptance),orderId=pending.order!.id;
  assert.equal(pending.journey?.state,"awaiting-payment");
  assert.equal(pending.journey?.profileUnlocked,false);
  assert.equal((await f.other.read()).order,null);
  await assert.rejects(f.service.reconcileFixtureOutcome(orderId),/VERIFIED_OUTCOME_REQUIRED/);
  f.tick();f.verify(orderId);
  await f.service.reconcileFixtureOutcome(orderId);
  assert.equal((await f.student.read()).journey?.state,"profile-pending");
  await assert.rejects(f.student.completeProfile(orderId),/PROFILE_EVIDENCE_REQUIRED/);
  f.tick();f.markProfile();
  const profile=await f.student.completeProfile(orderId);
  assert.equal(profile.journey?.state,"advisor-pending");
  assert.equal(profile.journey?.counselorUnlocked,true);
  f.tick();
  const active=await f.student.selectCoach(orderId,"fixture-coach");
  assert.equal(active.journey?.state,"active");
  assert.equal(active.order!.endsAt!-active.order!.startsAt!,30*86400000);
  f.tick();
  const repeat=await f.student.selectCoach(orderId,"fixture-coach");
  assert.equal(repeat.order?.endsAt,active.order?.endsAt);
  assert.equal((await f.repository.read()).orders.length,1);
});
test("checkout requires displayed server quote and explicit terms; no order is committed on ordinary rejected input",async()=>{
  const f=fixture();
  await assert.rejects(f.student.begin({...f.acceptance,confirmed:false}),/TERMS_REQUIRED/);
  await assert.rejects(f.student.begin({...f.acceptance,quoteId:"fixture-missing-quote"}),/QUOTE_UNAVAILABLE/);
  await assert.rejects(f.student.begin({...f.acceptance,displayedAmountToman:1}),/PRICE_CHANGED/);
  await assert.rejects(f.student.begin({...f.acceptance,termsVersion:"fixture-previous"}),/TERMS_REQUIRED/);
  assert.equal((await f.repository.read()).orders.length,0);
  assert.equal((await f.repository.read()).capacity.holds.length,0);
});

test("synthetic unstarted-service refund stays pending until independently confirmed; retry does not duplicate",async()=>{
 const f=fixture();
 const created=await f.student.begin(f.acceptance),orderId=created.order!.id;
 f.tick();f.verify(orderId);await f.service.reconcileFixtureOutcome(orderId);
 f.tick();
 const pending=await f.student.requestRefund(orderId);
 assert.equal(pending.journey?.state,"refund-pending");
 assert.equal(pending.newPurchaseAllowed,false);
 const saved=await f.repository.read();
 assert.equal(saved.capacity.holds[0].status,"paid");
 const p=saved.orders[0].payment;
 assert.equal(p.state,"refund-pending");if(p.state!=="refund-pending")throw Error("missing fixture refund");
 assert.equal((await f.student.requestRefund(orderId)).journey?.state,"refund-pending");
 assert.equal((await f.repository.read()).version,saved.version);
 await assert.rejects(f.service.reconcileFixtureRefund(orderId),/VERIFIED_REFUND_REQUIRED/);
 f.tick();f.markRefund(orderId,p.refundRequest.requestId);await f.service.reconcileFixtureRefund(orderId);
 const confirmed=await f.student.read();
 assert.equal(confirmed.journey?.state,"refunded");
 assert.equal(confirmed.newPurchaseAllowed,true);
 assert.equal((await f.repository.read()).capacity.holds[0].status,"released");
 const version=(await f.repository.read()).version;
 await f.service.reconcileFixtureRefund(orderId);
 assert.equal((await f.repository.read()).version,version);
});
