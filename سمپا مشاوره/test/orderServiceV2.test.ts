import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ORDER_SERVICE_VERSION, openOrderV2, confirmPaymentV2, confirmUnsuccessfulPaymentV2,
  recordProfileCompletionV2, assignAndActivateV2, requestFullRefundV2, confirmFullRefundV2,
  readServiceV2, canReviewServiceSettlementV2, hasV2OrderMarker,
  type VerifiedPaymentEvidence, type CommittedAssignmentEvidence,
} from "../orderServiceV2";

const now = Date.parse("2026-12-25T00:00:00Z");
const day = 86_400_000;
const input = (): Parameters<typeof openOrderV2>[0] => ({
  id: "order-v2-fixture", studentId: "student-fixture", now,
  quote: {
    id: "quote-fixture", studentId: "student-fixture", tier: "base", field: "math",
    periodDays: 30, pricingVersion: "rates-fixture-v1", termsVersion: "terms-fixture-v1", termsDigest: "a".repeat(64),
    listAmountToman: 1990000, discountToman: 800000, amountToman: 1190000,
    introductory: true, issuedAt: now - 1000, expiresAt: now + 60_000,
  },
  expectedAmountToman: 1190000,
  terms: { version: "terms-fixture-v1", contentDigest: "a".repeat(64), acceptedAt: now },
  buyerEligibilityDecisionId: "eligibility-fixture",
  reservation: { id: "reservation-fixture", field: "math", reservedUntil: now + 60_000 },
});
const payment: VerifiedPaymentEvidence = {
  orderId: "order-v2-fixture", quoteId: "quote-fixture",
  amountToman: 1190000, verificationId: "verification-fixture", verifiedAt: now + 30_000,
};
const profile = { studentId: "student-fixture", revisionId: "profile-revision-1", completedAt: now + day };
const assignment: CommittedAssignmentEvidence = {
  orderId: "order-v2-fixture", studentId: "student-fixture", field: "math",
  assignmentId: "assignment-fixture", coachId: "coach-fixture",
  reservationId: "new-committed-reservation", capacityCommitId: "slot-commit-fixture",
  assignedAt: now + 3 * day, coachEligibilityConfirmed: true, capacityCommitted: true,
};
const paid = () => confirmPaymentV2(openOrderV2(input()), payment);
const complete = () => recordProfileCompletionV2(paid(), profile);
const active = () => assignAndActivateV2(complete(), assignment);

test("only a current server quote, matching amount, terms and capacity can open a v2 order", () => {
  assert.throws(() => openOrderV2({ ...input(), expectedAmountToman: 1 }), /PRICE_CHANGED/);
  const current = input();
  assert.throws(() => openOrderV2({ ...current, now: current.quote.expiresAt }), /QUOTE_EXPIRED/);
  assert.throws(() => openOrderV2({ ...current, terms: { ...current.terms, version: "old" } }), /TERMS_REQUIRED/);
  assert.throws(() => openOrderV2({ ...current, terms: { ...current.terms, contentDigest: "b".repeat(64) } }), /TERMS_REQUIRED/);
  assert.throws(() => openOrderV2({ ...current, buyerEligibilityDecisionId: "" }), /BUYER_NOT_CONFIRMED/);
  assert.throws(() => openOrderV2({ ...current, reservation: { ...current.reservation, field: "humanities" } }), /CAPACITY_UNAVAILABLE/);
  assert.throws(() => openOrderV2({ ...current, reservation: { ...current.reservation, reservedUntil: now } }), /CAPACITY_UNAVAILABLE/);
  assert.throws(() => openOrderV2({ ...current, quote: { ...current.quote, studentId: "other-fixture" } }), /INVALID_QUOTE/);
  assert.throws(() => openOrderV2({ ...current, quote: { ...current.quote, amountToman: 10 }, expectedAmountToman: 10 }), /INVALID_QUOTE/);
});
test("accepted pricing and terms are copied and frozen, and legacy rows are not v2", () => {
  const quote = { ...input().quote };
  const terms = { ...input().terms };
  const order = openOrderV2({ ...input(), quote, terms });
  quote.amountToman = 100;
  terms.version = "changed";
  terms.contentDigest = "b".repeat(64);
  assert.equal(order.quote.amountToman, 1190000);
  assert.equal(order.terms.version, "terms-fixture-v1");
  assert.equal(order.terms.contentDigest, "a".repeat(64));
  assert.equal(Object.isFrozen(order.quote), true);
  assert.equal(Object.isFrozen(order.terms), true);
  assert.equal(order.schemaVersion, ORDER_SERVICE_VERSION);
  assert.equal(hasV2OrderMarker(order), true);
  assert.equal(hasV2OrderMarker({ paid: false }), false);
  assert.equal(hasV2OrderMarker({ paid: true, until: "2027-01-01" }), false);
});
test("payment confirmation matches order, quote and amount and is idempotent", () => {
  const order = openOrderV2(input());
  assert.throws(() => confirmPaymentV2(order, { ...payment, orderId: "another" }), /INVALID_EVIDENCE/);
  assert.throws(() => confirmPaymentV2(order, { ...payment, quoteId: "another" }), /INVALID_EVIDENCE/);
  assert.throws(() => confirmPaymentV2(order, { ...payment, amountToman: 1 }), /PRICE_CHANGED/);
  const verified = confirmPaymentV2(order, payment);
  assert.equal(confirmPaymentV2(verified, { ...payment, verifiedAt: now + day }), verified);
  assert.throws(() => confirmPaymentV2(verified, { ...payment, verificationId: "different" }), /PAYMENT_CONFLICT/);
  assert.equal(readServiceV2(verified, now + day).state, "profile-pending");
  assert.equal(readServiceV2(verified, now + day).entitled, false);
  assert.equal(canReviewServiceSettlementV2(verified, now + day, true), false);
  assert.equal(verified.activation, undefined);
});
test("failed or cancelled state requires explicit final outcome evidence", () => {
  const order = openOrderV2(input());
  assert.equal(readServiceV2(order, now + day).state, "awaiting-payment");
  for (const outcome of ["failed", "cancelled"] as const) {
    const evidence = { orderId: order.id, quoteId: order.quote.id, outcome, decisionId: "final-fixture", confirmedAt: now + 1000 };
    const stopped = confirmUnsuccessfulPaymentV2(order, evidence);
    assert.equal(readServiceV2(stopped, now + day).state, outcome);
    assert.equal(readServiceV2(stopped, now + day).entitled, false);
    assert.equal(confirmUnsuccessfulPaymentV2(stopped, evidence), stopped);
    assert.throws(() => confirmPaymentV2(stopped, payment), /PAYMENT_CONFLICT/);
  }
});
test("verified payment must precede profile, and profile must precede assignment", () => {
  assert.throws(() => recordProfileCompletionV2(openOrderV2(input()), profile), /PAYMENT_REQUIRED/);
  assert.throws(() => recordProfileCompletionV2(paid(), { ...profile, studentId: "other" }), /INVALID_EVIDENCE/);
  assert.throws(() => assignAndActivateV2(paid(), assignment), /PROFILE_REQUIRED/);
  const ready = complete();
  assert.equal(recordProfileCompletionV2(ready, profile), ready);
  assert.equal(readServiceV2(ready, now + day).state, "advisor-pending");
  assert.equal(readServiceV2(ready, now + day).entitled, false);
  assert.equal(canReviewServiceSettlementV2(ready, now + day, true), false);
});
test("capacity and eligibility must be committed before service, not inferred from original reservation", () => {
  const ready = complete();
  assert.throws(() => assignAndActivateV2(ready, { ...assignment, capacityCommitted: false }), /CAPACITY_UNAVAILABLE/);
  assert.throws(() => assignAndActivateV2(ready, { ...assignment, coachEligibilityConfirmed: false }), /CAPACITY_UNAVAILABLE/);
  assert.throws(() => assignAndActivateV2(ready, { ...assignment, field: "experimental" }), /INVALID_EVIDENCE/);
  const activated = assignAndActivateV2(ready, assignment);
  assert.equal(activated.activation?.startsAt, assignment.assignedAt);
  assert.equal(activated.activation?.endsAt, assignment.assignedAt + 30 * day);
  assert.equal(activated.activation?.reservationId, "new-committed-reservation");
  assert.equal(assignAndActivateV2(activated, { ...assignment, assignedAt: assignment.assignedAt + day }), activated);
  assert.throws(() => assignAndActivateV2(activated, { ...assignment, coachId: "another" }), /ASSIGNMENT_CONFLICT/);
  assert.equal(confirmPaymentV2(activated, payment), activated);
});
test("entitlement duration is exactly 30 days from assignment, never payment", () => {
  const order = active();
  const start = assignment.assignedAt;
  const end = start + 30 * day;
  assert.equal(readServiceV2(order, start - 1).entitled, false);
  assert.equal(readServiceV2(order, start).entitled, true);
  assert.equal(readServiceV2(order, end - 1).entitled, true);
  assert.equal(readServiceV2(order, end).state, "expired");
  assert.equal(readServiceV2(order, end).entitled, false);
  assert.equal(canReviewServiceSettlementV2(order, start - 1, true), false);
  assert.equal(canReviewServiceSettlementV2(order, start, false), false);
  assert.equal(canReviewServiceSettlementV2(order, start, true), true);
});
test("explicit full refund is idempotent; pending is not a confirmed refund", () => {
  const order = active();
  const request = { orderId: order.id, requestId: "refund-request-fixture", requestedAt: now + 5 * day };
  const refund = { orderId: order.id, requestId: request.requestId, refundId: "refund-confirmation-fixture", amountToman: 1190000, confirmedAt: now + 6 * day };
  assert.throws(() => confirmFullRefundV2(order, refund), /REFUND_CONFLICT/);
  const pending = requestFullRefundV2(order, request);
  assert.equal(requestFullRefundV2(pending, request), pending);
  assert.equal(readServiceV2(pending, refund.confirmedAt).payment, "refund-pending");
  assert.equal(readServiceV2(pending, refund.confirmedAt).entitled, true);
  assert.equal(canReviewServiceSettlementV2(pending, refund.confirmedAt, true), false);
  assert.throws(() => confirmFullRefundV2(pending, { ...refund, amountToman: 1 }), /REFUND_CONFLICT/);
  const refunded = confirmFullRefundV2(pending, refund);
  assert.equal(confirmFullRefundV2(refunded, refund), refunded);
  assert.equal(readServiceV2(refunded, refund.confirmedAt).entitled, false);
  assert.equal(readServiceV2(refunded, refund.confirmedAt).state, "refunded");
  assert.equal(confirmPaymentV2(refunded, payment), refunded);
  assert.equal(canReviewServiceSettlementV2(refunded, refund.confirmedAt, true), false);
});
