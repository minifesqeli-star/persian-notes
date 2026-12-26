import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { purchaseJourney } from "../purchaseJourney";
import { PurchaseJourney } from "../src/PurchaseJourney";
import { openOrderV2, confirmPaymentV2, recordProfileCompletionV2, assignAndActivateV2 } from "../orderServiceV2";
const now = 1000;
const order = () => openOrderV2({ id:"fixture-order", studentId:"fixture-student", now,
  quote:{id:"fixture-quote",studentId:"fixture-student",field:"math",tier:"base",periodDays:30,pricingVersion:"rate-fixture",termsVersion:"terms-fixture",termsDigest:"a".repeat(64),listAmountToman:1990000,discountToman:0,amountToman:1990000,introductory:false,issuedAt:now-1,expiresAt:now+1000},
  expectedAmountToman:1990000,terms:{version:"terms-fixture",contentDigest:"a".repeat(64),acceptedAt:now},buyerEligibilityDecisionId:"eligibility-fixture",reservation:{id:"hold-fixture",field:"math",reservedUntil:now+1000} });
test("registration and pending payment never unlock complete profile or counselor selection", () => {
  const initial = purchaseJourney(undefined,now);
  assert.equal(initial.action,"browse-plans");
  assert.equal(initial.profileUnlocked,false);
  const pending = purchaseJourney(order(),now);
  assert.equal(pending.action,"check-payment");
  assert.equal(pending.counselorUnlocked,false);
  const html = renderToStaticMarkup(React.createElement(PurchaseJourney,{view:pending,onAction:()=>{}}));
  assert.match(html,/aria-current="step"/);
  assert.match(html,/بررسی وضعیت پرداخت/);
  assert.doesNotMatch(html,/انتخاب مشاور<\/button>/);
});
test("verified purchase opens profile before counselor choice and 30-day entitlement", () => {
  const paid = confirmPaymentV2(order(),{orderId:"fixture-order",quoteId:"fixture-quote",amountToman:1990000,verificationId:"payment-fixture",verifiedAt:now+10});
  const profile = purchaseJourney(paid,now+11);
  assert.equal(profile.profileUnlocked,true);
  assert.equal(profile.counselorUnlocked,false);
  const complete = recordProfileCompletionV2(paid,{studentId:"fixture-student",revisionId:"profile-fixture",completedAt:now+20});
  assert.equal(purchaseJourney(complete,now+21).action,"choose-counselor");
  const active = assignAndActivateV2(complete,{orderId:"fixture-order",studentId:"fixture-student",field:"math",assignmentId:"assign-fixture",coachId:"coach-fixture",reservationId:"hold-fixture",capacityCommitId:"commit-fixture",assignedAt:now+30,coachEligibilityConfirmed:true,capacityCommitted:true});
  assert.equal(purchaseJourney(active,now+31).action,"open-dashboard");
  assert.equal(purchaseJourney(active,now+30+30*86400000).action,"browse-plans");
});
