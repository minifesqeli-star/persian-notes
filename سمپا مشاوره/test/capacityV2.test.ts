import { test } from "node:test";
import assert from "node:assert/strict";
import { createCapacityState, availableForField, holdCapacity, recordPaidHold, commitPaidAssignment, releaseFailedOrRefundedHold } from "../capacityV2";
const now = 1000;
const coach = { id: "coach-fixture", eligible: true, approvedFields: ["math","experimental"] as const, approvedLimit: 1 };
const base = (limit = 1) => createCapacityState("approved-fixture-v1", [{ ...coach, approvedLimit: limit }]);
const req = { id: "hold1", orderId: "order1", studentId: "student1", field: "math" as const, now, expiresAt: now+100 };
const second = { ...req, id:"hold2", orderId:"order2", studentId:"student2", field:"experimental" as const };
test("one shared last slot cannot be double counted across fields or stale state", () => {
  const initial = base();
  assert.equal(availableForField(initial,"math",now),1);
  assert.equal(availableForField(initial,"humanities",now),0);
  const first = holdCapacity(initial,0,req);
  assert.equal(availableForField(first,"experimental",now),0);
  assert.throws(() => holdCapacity(first,0,second),/STALE_CAPACITY_VERSION/);
  assert.throws(() => holdCapacity(first,1,second),/CAPACITY_UNAVAILABLE/);
});
test("late payment after an expired hold does not displace the next reservation or lose the paid queue entry", () => {
  const first = holdCapacity(base(),0,req);
  const secondHeld = holdCapacity(first,1,{...second,now:now+101,expiresAt:now+200});
  const paidLate = recordPaidHold(secondHeld,2,req.id,"verified-payment-1",now+102);
  assert.equal(paidLate.holds[0].status,"paid-waiting");
  assert.equal(availableForField(paidLate,"experimental",now+102),0);
  assert.throws(() => commitPaidAssignment(paidLate,3,{id:req.id,selectedCoachId:coach.id,assignmentId:"assignment1",commitId:"commit1",now:now+103}));
  const free = releaseFailedOrRefundedHold(paidLate,3,{id:second.id,verifiedOutcome:"cancelled",evidenceRef:"verified-cancel",now:now+104});
  const activated = commitPaidAssignment(free,4,{id:req.id,selectedCoachId:coach.id,assignmentId:"assignment1",commitId:"commit1",now:now+105});
  assert.equal(activated.next.holds[0].endsAt,now+105+30*86400000);
  assert.equal(activated.evidence.capacityCommitted,true);
});
test("paid holds remain reserved after checkout expiry; only matching verified outcome releases", () => {
  const first = holdCapacity(base(),0,req);
  const paid = recordPaidHold(first,1,req.id,"verified-payment-1",now+10);
  assert.equal(availableForField(paid,"math",now+10000),0);
  assert.throws(() => releaseFailedOrRefundedHold(paid,2,{id:req.id,verifiedOutcome:"failed",evidenceRef:"bad",now:now+11}));
  assert.equal(recordPaidHold(paid,2,req.id,"verified-payment-1",now+11),paid);
  const released = releaseFailedOrRefundedHold(paid,2,{id:req.id,verifiedOutcome:"refunded",evidenceRef:"verified-refund",now:now+12});
  assert.equal(availableForField(released,"math",now+13),1);
});
test("advisor selection can rebind the paid capacity only to a genuinely available eligible slot", () => {
  const s = createCapacityState("fixture-v1",[coach,{ ...coach,id:"second-coach",approvedLimit:1 }]);
  const paid = recordPaidHold(holdCapacity(s,0,req),1,req.id,"payment-ref",now+10);
  const assigned = commitPaidAssignment(paid,2,{id:req.id,selectedCoachId:"second-coach",assignmentId:"assignment1",commitId:"commit1",now:now+20});
  assert.equal(assigned.evidence.coachId,"second-coach");
  assert.equal(availableForField(assigned.next,"math",now+21),1);
});


test("delayed payment for an older expired order cannot allocate a second service for the same student", () => {
  const expired = holdCapacity(base(2),0,req);
  const fresh = holdCapacity(expired,1,{...second,studentId:req.studentId,now:now+101,expiresAt:now+200});
  const late = recordPaidHold(fresh,2,req.id,"payment-old",now+102);
  assert.equal(late.holds[0].status,"paid-waiting");
  assert.throws(() => commitPaidAssignment(late,3,{id:req.id,selectedCoachId:coach.id,assignmentId:"a1",commitId:"c1",now:now+103}), /STUDENT_HAS_EXISTING_HOLD/);
});


import { openOrderV2, confirmPaymentV2, recordProfileCompletionV2, assignAndActivateV2, readServiceV2 } from "../orderServiceV2";
test("synthetic service path holds capacity, verifies payment, completes profile, then activates at assignment", () => {
  const held = holdCapacity(base(),0,req);
  const quote = { id:"quote-fixture", studentId:req.studentId, field:req.field, tier:"base" as const,
    periodDays:30 as const, pricingVersion:"price-fixture", termsVersion:"terms-fixture", termsDigest:"a".repeat(64),
    listAmountToman:1990000, discountToman:800000, amountToman:1190000, introductory:true, issuedAt:now-10, expiresAt:now+100 };
  const order = openOrderV2({ id:req.orderId, studentId:req.studentId, quote, expectedAmountToman:quote.amountToman,
    terms:{version:quote.termsVersion,contentDigest:quote.termsDigest,acceptedAt:now},buyerEligibilityDecisionId:"eligibility-fixture",
    reservation:{id:req.id,field:req.field,reservedUntil:req.expiresAt},now });
  const verified = confirmPaymentV2(order,{orderId:req.orderId,quoteId:quote.id,amountToman:quote.amountToman,verificationId:"payment-fixture",verifiedAt:now+10});
  assert.equal(readServiceV2(verified,now+10).entitled,false);
  const paid = recordPaidHold(held,1,req.id,"payment-fixture",now+10);
  const completed = recordProfileCompletionV2(verified,{studentId:req.studentId,revisionId:"profile-fixture",completedAt:now+20});
  assert.equal(readServiceV2(completed,now+21).entitled,false);
  const assignment = commitPaidAssignment(paid,2,{id:req.id,selectedCoachId:coach.id,assignmentId:"assign-fixture",commitId:"commit-fixture",now:now+25});
  const active = assignAndActivateV2(completed,assignment.evidence);
  assert.equal(readServiceV2(active,now+25).entitled,true);
  assert.equal(active.activation?.endsAt,assignment.next.holds[0].endsAt);
});
