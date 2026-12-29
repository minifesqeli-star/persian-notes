// Pure domain foundation for the proposed purchase-first lifecycle.
// NOT wired into the current billing routes. Do not treat these types as
// payment verification, authorization, capacity locking, or a database schema.
export const ORDER_SERVICE_VERSION = 2 as const;
const DAY_MS = 86_400_000;
export type StudyField = "experimental" | "math" | "humanities";
export type ServiceTier = "base" | "smart" | "all";

export type ServerQuote = Readonly<{
  id: string;
  studentId: string;
  tier: ServiceTier;
  field: StudyField;
  grade?: import("./studentIntake").IntakeGrade;
  coupon?: {code:string;percent:number; complimentaryId?:string};
  periodDays: 30;
  pricingVersion: string;
  termsVersion: string;
  termsDigest: string;
  fiscal?: import("./economy/taxEngine").Price;
  listAmountToman: number;
  discountToman: number;
  amountToman: number;
  introductory: boolean;
  issuedAt: number;
  expiresAt: number;
}>;
export type TermsAcceptance = Readonly<{ version: string; contentDigest: string; acceptedAt: number }>;
export type CapacityReservation = Readonly<{
  id: string;
  field: StudyField;
  reservedUntil: number;
}>;

type Confirmation = Readonly<{ verificationId: string; amountToman: number; verifiedAt: number }>;
type RefundRequest = Readonly<{ requestId: string; requestedAt: number }>;
type RefundConfirmation = Readonly<{ refundId: string; amountToman: number; confirmedAt: number }>;
export type ComplimentaryEvidence = Readonly<{grantId:string; redeemedAt:number}>;
type Payment = Readonly<
  | { state: "pending" }
  | { state: "complimentary"; grant: ComplimentaryEvidence }
  | { state: "complimentary-cancelled"; grant: ComplimentaryEvidence; cancelledAt:number }
  | { state: "failed" | "cancelled"; decisionId: string; confirmedAt: number }
  | { state: "verified"; confirmation: Confirmation }
  | { state: "refund-pending"; confirmation: Confirmation; refundRequest: RefundRequest }
  | { state: "refunded"; confirmation: Confirmation; refundRequest: RefundRequest; refund: RefundConfirmation }
>;
type ProfileEvidence = Readonly<{ revisionId: string; completedAt: number }>;
type Activation = Readonly<{
  assignmentId: string;
  coachId: string;
  reservationId: string;
  capacityCommitId: string;
  startsAt: number;
  endsAt: number;
}>;

export type OrderServiceV2 = Readonly<{
  schemaVersion: typeof ORDER_SERVICE_VERSION;
  id: string;
  studentId: string;
  createdAt: number;
  quote: ServerQuote;
  terms: TermsAcceptance;
  buyerEligibilityDecisionId: string;
  reservation: CapacityReservation;
  payment: Payment;
  checkoutReleasedAt?:number;
  checkoutReleaseReason?:"unpaid"|"failed"|"cancelled"|"superseded";
  duplicatePaymentOf?:string;
  profile?: ProfileEvidence;
  activation?: Activation;
}>;

export type LifecycleErrorCode =
  | "INVALID_QUOTE" | "QUOTE_EXPIRED" | "PRICE_CHANGED"
  | "TERMS_REQUIRED" | "BUYER_NOT_CONFIRMED" | "CAPACITY_UNAVAILABLE"
  | "INVALID_EVIDENCE" | "PAYMENT_CONFLICT" | "PAYMENT_REQUIRED"
  | "PROFILE_REQUIRED" | "ASSIGNMENT_CONFLICT" | "REFUND_CONFLICT";

export class OrderLifecycleError extends Error {
  readonly code: LifecycleErrorCode;
  constructor(code: LifecycleErrorCode) {
    super(code);
    this.code = code;
    this.name = "OrderLifecycleError";
  }
}

function requireEvidence(condition: unknown, code: LifecycleErrorCode): asserts condition {
  if (!condition) throw new OrderLifecycleError(code);
}
const validId = (v: unknown): v is string =>
  typeof v === "string" && v.trim().length > 0 && v.length <= 160;
const validTime = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const validMoney = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= 1_000_000_000;

export function hasV2OrderMarker(value: unknown): boolean {
  return !!value && typeof value === "object" &&
    (value as Record<string, unknown>).schemaVersion === ORDER_SERVICE_VERSION;
}

export function openOrderV2(input: {
  id: string;
  studentId: string;
  quote: ServerQuote;
  expectedAmountToman: number;
  terms: TermsAcceptance;
  buyerEligibilityDecisionId: string;
  reservation: CapacityReservation;
  now: number;
}): OrderServiceV2 {
  const { id, studentId, quote, terms, reservation, now } = input;
  requireEvidence(
    validId(id) && validId(studentId) && validTime(now) &&
    quote.studentId === studentId && validId(quote.id) &&
    ["base", "smart", "all"].includes(quote.tier) &&
    ["experimental", "math", "humanities"].includes(quote.field) &&
    quote.periodDays === 30 &&
    validId(quote.pricingVersion) && validId(quote.termsVersion) &&
    /^[0-9a-f]{64}$/.test(quote.termsDigest) &&
    typeof quote.introductory === "boolean" &&
    validMoney(quote.listAmountToman) && validMoney(quote.discountToman) &&
    validMoney(quote.amountToman) && (quote.amountToman > 0 && !quote.coupon?.complimentaryId && quote.coupon?.percent!==100 || quote.amountToman===0 && quote.listAmountToman>0 && quote.coupon?.percent===100 && validId(quote.coupon.complimentaryId) && /^[a-f0-9]{64}$/.test(quote.coupon.code) && !quote.fiscal) &&
    (!quote.fiscal || (quote.fiscal.total===String(quote.amountToman) && quote.fiscal.discount===String(quote.discountToman) && quote.fiscal.list===String(quote.listAmountToman) && quote.fiscal.base===String(quote.listAmountToman-quote.discountToman) && validMoney(Number(quote.fiscal.vat)))) &&
    quote.amountToman + quote.discountToman === quote.listAmountToman+(quote.fiscal?.mode==="exclusive"?Number(quote.fiscal.vat):0) &&
    validTime(quote.issuedAt) && validTime(quote.expiresAt) &&
    quote.issuedAt <= now && quote.expiresAt > quote.issuedAt,
    "INVALID_QUOTE",
  );
  requireEvidence(now < quote.expiresAt, "QUOTE_EXPIRED");
  requireEvidence(input.expectedAmountToman === quote.amountToman, "PRICE_CHANGED");
  requireEvidence(
    terms.version === quote.termsVersion && terms.contentDigest === quote.termsDigest &&
    validTime(terms.acceptedAt) &&
    terms.acceptedAt >= quote.issuedAt && terms.acceptedAt <= now,
    "TERMS_REQUIRED",
  );
  requireEvidence(validId(input.buyerEligibilityDecisionId), "BUYER_NOT_CONFIRMED");
  requireEvidence(
    validId(reservation.id) && reservation.field === quote.field &&
    validTime(reservation.reservedUntil) && reservation.reservedUntil > now,
    "CAPACITY_UNAVAILABLE",
  );
  return Object.freeze({
    schemaVersion: ORDER_SERVICE_VERSION, id, studentId, createdAt: now,
    quote: Object.freeze({ ...quote }),
    terms: Object.freeze({ ...terms }),
    buyerEligibilityDecisionId: input.buyerEligibilityDecisionId,
    reservation: Object.freeze({ ...reservation }),
    payment: Object.freeze({ state: "pending" as const }),
  });
}

function evolve(order: OrderServiceV2, values: Partial<Pick<OrderServiceV2, "payment" | "profile" | "activation">>): OrderServiceV2 {
  return Object.freeze({ ...order, ...values });
}
function isConfirmed(payment: Payment): payment is Extract<Payment, { confirmation: Confirmation }> {
  return payment.state === "verified" || payment.state === "refund-pending" || payment.state === "refunded";
}
export function serviceAuthorized(order:OrderServiceV2|undefined):order is OrderServiceV2 & {payment: Extract<Payment,{state:"verified"|"complimentary"}>}{return !!order&&!order.duplicatePaymentOf&&(order.payment.state==="verified"||order.payment.state==="complimentary");}
export function serviceAuthorizedAt(order:OrderServiceV2):number|undefined{return "confirmation" in order.payment?order.payment.confirmation.verifiedAt:"grant" in order.payment?order.payment.grant.redeemedAt:undefined;}
function requireCurrentPayment(order: OrderServiceV2): asserts order is OrderServiceV2 & {payment: Extract<Payment,{state:"verified"|"complimentary"}>} {
  requireEvidence(serviceAuthorized(order), "PAYMENT_REQUIRED");
}
export function redeemComplimentaryV2(order:OrderServiceV2,evidence:ComplimentaryEvidence):OrderServiceV2{
 requireEvidence(order.payment.state==="pending"&&order.quote.amountToman===0&&order.quote.coupon?.percent===100&&order.quote.coupon.complimentaryId===evidence.grantId&&validId(evidence.grantId)&&validTime(evidence.redeemedAt)&&evidence.redeemedAt>=order.createdAt&&evidence.redeemedAt<order.quote.expiresAt,"INVALID_EVIDENCE");
 return evolve(order,{payment:Object.freeze({state:"complimentary",grant:Object.freeze({...evidence})})});
}
export function cancelComplimentaryV2(order:OrderServiceV2,now:number):OrderServiceV2{
 if(order.payment.state==="complimentary-cancelled")return order;
 requireEvidence(order.payment.state==="complimentary"&&!order.activation&&validTime(now)&&now>=order.payment.grant.redeemedAt,"REFUND_CONFLICT");
 return evolve(order,{payment:Object.freeze({state:"complimentary-cancelled",grant:order.payment.grant,cancelledAt:now})});
}

export type VerifiedPaymentEvidence = Readonly<{
  orderId: string; quoteId: string; amountToman: number; verificationId: string; verifiedAt: number;
}>;

// The adapter must supply this ONLY after trusted, independent verification.
// A browser return or callback request alone is not such evidence.
export function confirmPaymentV2(order: OrderServiceV2, evidence: VerifiedPaymentEvidence): OrderServiceV2 {
  requireEvidence(
    evidence.orderId === order.id && evidence.quoteId === order.quote.id &&
    validId(evidence.verificationId) && validTime(evidence.verifiedAt) &&
    evidence.verifiedAt >= order.createdAt,
    "INVALID_EVIDENCE",
  );
  requireEvidence(order.quote.amountToman>0 && evidence.amountToman === order.quote.amountToman, "PRICE_CHANGED");
  if (isConfirmed(order.payment)) {
    requireEvidence(order.payment.confirmation.verificationId === evidence.verificationId, "PAYMENT_CONFLICT");
    return order; // retries cannot restart access or undo a refund
  }
  requireEvidence(order.payment.state === "pending", "PAYMENT_CONFLICT");
  const confirmation = Object.freeze({
    verificationId: evidence.verificationId,
    amountToman: evidence.amountToman,
    verifiedAt: evidence.verifiedAt,
  });
  return evolve(order, { payment: Object.freeze({ state: "verified", confirmation }) });
}

export function confirmUnsuccessfulPaymentV2(order: OrderServiceV2, evidence: {
  orderId: string; quoteId: string; outcome: "failed" | "cancelled"; decisionId: string; confirmedAt: number;
}): OrderServiceV2 {
  requireEvidence(
    evidence.orderId === order.id && evidence.quoteId === order.quote.id &&
    (evidence.outcome === "failed" || evidence.outcome === "cancelled") &&
    validId(evidence.decisionId) && validTime(evidence.confirmedAt) &&
    evidence.confirmedAt >= order.createdAt,
    "INVALID_EVIDENCE",
  );
  if (order.payment.state === evidence.outcome && order.payment.decisionId === evidence.decisionId) return order;
  requireEvidence(order.payment.state === "pending", "PAYMENT_CONFLICT");
  return evolve(order, { payment: Object.freeze({ state: evidence.outcome, decisionId: evidence.decisionId, confirmedAt: evidence.confirmedAt }) });
}

export function recordProfileCompletionV2(order: OrderServiceV2, evidence: {
  studentId: string; revisionId: string; completedAt: number;
}): OrderServiceV2 {
  requireCurrentPayment(order);
  requireEvidence(
    evidence.studentId === order.studentId && validId(evidence.revisionId) &&
    validTime(evidence.completedAt) && evidence.completedAt >= serviceAuthorizedAt(order)!,
    "INVALID_EVIDENCE",
  );
  if (order.profile) {
    requireEvidence(order.profile.revisionId === evidence.revisionId, "INVALID_EVIDENCE");
    return order;
  }
  return evolve(order, { profile: Object.freeze({ revisionId: evidence.revisionId, completedAt: evidence.completedAt }) });
}

export type CommittedAssignmentEvidence = Readonly<{
  orderId: string; studentId: string; field: StudyField; assignmentId: string; coachId: string;
  reservationId: string; capacityCommitId: string; coachEligibilityConfirmed: boolean;
  capacityCommitted: boolean; assignedAt: number;
}>;

// A server transaction must claim the actual capacity before calling this
// transition. A public list or the initial reservation alone cannot activate.
export function assignAndActivateV2(order: OrderServiceV2, evidence: CommittedAssignmentEvidence): OrderServiceV2 {
  requireCurrentPayment(order);
  requireEvidence(order.profile, "PROFILE_REQUIRED");
  requireEvidence(
    evidence.orderId === order.id && evidence.studentId === order.studentId &&
    evidence.field === order.quote.field && validId(evidence.assignmentId) &&
    validId(evidence.coachId) && validId(evidence.reservationId) &&
    validId(evidence.capacityCommitId) && validTime(evidence.assignedAt) &&
    evidence.assignedAt >= order.profile.completedAt,
    "INVALID_EVIDENCE",
  );
  if (order.activation) {
    const current = order.activation;
    requireEvidence(
      current.assignmentId === evidence.assignmentId && current.coachId === evidence.coachId &&
      current.reservationId === evidence.reservationId && current.capacityCommitId === evidence.capacityCommitId,
      "ASSIGNMENT_CONFLICT",
    );
    return order; // do not extend service on retry
  }
  requireEvidence(evidence.coachEligibilityConfirmed === true && evidence.capacityCommitted === true, "CAPACITY_UNAVAILABLE");
  const endsAt = evidence.assignedAt + order.quote.periodDays * DAY_MS;
  requireEvidence(validTime(endsAt), "INVALID_EVIDENCE");
  return evolve(order, { activation: Object.freeze({
    assignmentId: evidence.assignmentId, coachId: evidence.coachId,
    reservationId: evidence.reservationId, capacityCommitId: evidence.capacityCommitId,
    startsAt: evidence.assignedAt, endsAt,
  }) });
}

export function requestFullRefundV2(order: OrderServiceV2, evidence: { orderId: string; requestId: string; requestedAt: number }): OrderServiceV2 {
  requireEvidence(evidence.orderId === order.id && validId(evidence.requestId) && validTime(evidence.requestedAt), "INVALID_EVIDENCE");
  if (order.payment.state === "refund-pending" || order.payment.state === "refunded") {
    requireEvidence(order.payment.refundRequest.requestId === evidence.requestId, "REFUND_CONFLICT");
    return order;
  }
  requireEvidence(order.payment.state==="verified"&&!order.duplicatePaymentOf,"PAYMENT_REQUIRED");
  requireEvidence(evidence.requestedAt >= order.payment.confirmation.verifiedAt, "INVALID_EVIDENCE");
  return evolve(order, { payment: Object.freeze({
    state: "refund-pending", confirmation: order.payment.confirmation,
    refundRequest: Object.freeze({ requestId: evidence.requestId, requestedAt: evidence.requestedAt }),
  }) });
}

// Partial refunds and service-change policy are intentionally outside this
// foundation. Never infer a refund from settlement, navigation, or timeout.
export function confirmFullRefundV2(order: OrderServiceV2, evidence: {
  orderId: string; requestId: string; refundId: string; amountToman: number; confirmedAt: number;
}): OrderServiceV2 {
  requireEvidence(
    evidence.orderId === order.id && validId(evidence.refundId) && validTime(evidence.confirmedAt),
    "INVALID_EVIDENCE",
  );
  requireEvidence(evidence.amountToman === order.quote.amountToman, "REFUND_CONFLICT");
  if (order.payment.state === "refunded") {
    requireEvidence(order.payment.refundRequest.requestId === evidence.requestId &&
      order.payment.refund.refundId === evidence.refundId, "REFUND_CONFLICT");
    return order;
  }
  requireEvidence(order.payment.state === "refund-pending" &&
    order.payment.refundRequest.requestId === evidence.requestId, "REFUND_CONFLICT");
  requireEvidence(evidence.confirmedAt >= order.payment.refundRequest.requestedAt, "INVALID_EVIDENCE");
  return evolve(order, { payment: Object.freeze({
    state: "refunded", confirmation: order.payment.confirmation,
    refundRequest: order.payment.refundRequest,
    refund: Object.freeze({ refundId: evidence.refundId, amountToman: evidence.amountToman, confirmedAt: evidence.confirmedAt }),
  }) });
}

export function readServiceV2(order: OrderServiceV2, now: number) {
  requireEvidence(validTime(now), "INVALID_EVIDENCE");
  const { payment, activation } = order;
  const state = order.duplicatePaymentOf ? "duplicate-review"
    : payment.state === "pending" ? order.checkoutReleasedAt!==undefined ? order.checkoutReleaseReason==="failed"?"failed":order.checkoutReleaseReason==="cancelled"?"cancelled":"payment-expired" : "awaiting-payment"
    : payment.state === "complimentary-cancelled" ? "cancelled" : payment.state === "failed" || payment.state === "cancelled" || payment.state === "refunded" ? payment.state
      : payment.state === "refund-pending" && !activation ? "refund-pending"
      : !order.profile ? "profile-pending"
        : !activation || now < activation.startsAt ? "advisor-pending"
          : now >= activation.endsAt ? "expired" : "active";
  return { state, payment: payment.state, entitled: state === "active" } as const;
}

// This is only a review boundary, NOT permission to generate or pay money.
// Delivery validation, contract, SCM and accounting approvals remain external.
export function canReviewServiceSettlementV2(order: OrderServiceV2, now: number, deliveryApproved: boolean): boolean {
  return validTime(now) && order.payment.state === "verified" &&
    !!order.profile && !!order.activation && now >= order.activation.startsAt &&
    deliveryApproved === true;
}
