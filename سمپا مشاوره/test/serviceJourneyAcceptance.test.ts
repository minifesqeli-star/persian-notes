import test from "node:test";
import assert from "node:assert/strict";
import {createCapacityState} from "../capacityV2";
import {newPurchaseAggregate,beginPurchase,confirmPurchase,completePurchaseProfile,activatePurchase} from "../purchaseAggregateV2";
import {purchaseJourney} from "../purchaseJourney";
import {serviceDeliveryEvidence} from "../serviceDeliveryEvidence";
import {studentHomeState} from "../studentHomeState";
import {newWeek,setGoals,tasksFor} from "../plan";
import {analyzeExamEvidence} from "../examEvidence";
import {receiveSupportTicket,subjectTicketSummary} from "../supportTicketV2";
import {readScmApproval} from "../economy/scmReadiness";
const now=Date.parse("2026-12-25T10:00:00Z");
const student="student-fixture",coach="coach-fixture",orderId="order-fixture";
const quoteId="quote-fixture",holdId="hold-fixture";
const initial=()=>newPurchaseAggregate(createCapacityState("policy-fixture",[{id:coach,eligible:true,approvedFields:["math"],approvedLimit:1}]));
test("cross-model synthetic purchase-to-first-program-to-expiry journey preserves observed evidence",()=>{
  assert.equal(purchaseJourney(undefined,now).action,"browse-plans");
  let s=beginPurchase(initial(),{id:orderId,studentId:student,now,
    quote:{id:quoteId,studentId:student,field:"math",tier:"base",periodDays:30,
      pricingVersion:"fixture-pricing",termsVersion:"fixture-terms",termsDigest:"a".repeat(64),listAmountToman:100,discountToman:0,
      amountToman:100,introductory:false,issuedAt:now-1,expiresAt:now+1000},
    expectedAmountToman:100,terms:{version:"fixture-terms",contentDigest:"a".repeat(64),acceptedAt:now},
    buyerEligibilityDecisionId:"eligibility-fixture",reservation:{id:holdId,field:"math",reservedUntil:now+1000}});
  assert.equal(purchaseJourney(s.orders[0],now).profileUnlocked,false);
  s=confirmPurchase(s,{orderId,quoteId,amountToman:100,verificationId:"fixture-confirmation",verifiedAt:now+10});
  assert.equal(purchaseJourney(s.orders[0],now+11).action,"complete-profile");
  s=completePurchaseProfile(s,orderId,{studentId:student,revisionId:"profile-fixture",completedAt:now+20});
  assert.equal(purchaseJourney(s.orders[0],now+21).action,"choose-counselor");
  s=activatePurchase(s,{orderId,selectedCoachId:coach,assignmentId:"assignment-fixture",commitId:"commit-fixture",now:now+30});
  const order=s.orders[0];
  assert.equal(purchaseJourney(order,now+31).action,"open-dashboard");
  assert.equal(order.activation?.startsAt,now+30);
  assert.equal(studentHomeState({current:null,reports:[],planStatus:"writing"}).target,"plan");
  const plan=newWeek();setGoals(plan,0,"مرور");
  const at=new Date(now+40).toISOString();
  const version={_id:"version-fixture",at,plan};
  assert.equal(studentHomeState({current:version,reports:[]},plan.startDate).action,"فعالیت بعدی امروز");
  const report={version:version._id,key:tasksFor(plan)[0].key,at,subject:"",topic:"",note:"",done:true,minutes:20,tests:0};
  assert.equal(studentHomeState({current:version,reports:[report]},plan.startDate).action,"مرور فعالیت‌های امروز");
  const rows=["درست","غلط","درست","نزده","غلط"].map((status,i)=>({number:i+1,subject:"درس نمونه",topic:"مبحث نمونه",status}));
  assert.equal(analyzeExamEvidence({rows,correct:2,wrong:2,blank:1,percent:26.7}).status,"ready");
  const events=[{_id:"analysis-fixture",author:coach,at,kind:"analysis",body:"نمونه"} ,
    {_id:"meeting-fixture",author:coach,at,kind:"meeting",body:"",date:new Date(now+90).toISOString()}];
  const service=serviceDeliveryEvidence({current:version,planStatus:"published",events},coach,now+100);
  assert.equal(service.publishedAt,at);
  assert.equal(service.latestAnalysisAt,at);
  assert.equal("completedCalls" in service,false);
  assert.equal(purchaseJourney(order,order.activation!.endsAt).action,"browse-plans");
  assert.equal(order.activation!.endsAt-order.activation!.startsAt,30*86400000);
});
test("support and SCM require separate evidence and cannot be inferred from service",()=>{
  const ticket=receiveSupportTicket({id:"ticket-fixture",subjectRef:student,category:"counseling",description:"نمونه مصنوعی",now});
  assert.equal(subjectTicketSummary(ticket,student).status,"received");
  assert.equal(ticket.dueAt,null);
  assert.equal(readScmApproval(undefined,"test"),null);
});
