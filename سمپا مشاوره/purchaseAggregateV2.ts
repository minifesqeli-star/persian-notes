// Atomic boundary for the synthetic purchase-first flow. No live repository,
// provider, user account, or production endpoint is configured by this module.
import {
  type CapacityState, holdCapacity, recordPaidHold, commitPaidAssignment,
  releaseFailedOrRefundedHold, expireUnpaidHold,recordComplimentaryHold,releaseComplimentaryHold,
} from "./capacityV2";
import {
  type OrderServiceV2, type VerifiedPaymentEvidence, openOrderV2, confirmPaymentV2,
  confirmUnsuccessfulPaymentV2, recordProfileCompletionV2, assignAndActivateV2,
  requestFullRefundV2, confirmFullRefundV2, readServiceV2,redeemComplimentaryV2,cancelComplimentaryV2,type ComplimentaryEvidence,serviceAuthorizedAt,
} from "./orderServiceV2";

export type PurchaseAggregateV2 = Readonly<{
  version: number; capacity: CapacityState; orders: readonly OrderServiceV2[];
}>;
export interface PurchaseRepositoryV2 {
  read(): Promise<PurchaseAggregateV2>;
  // Must be one atomic compare-and-set. A false result means no mutation.
  compareAndSet(expectedVersion: number, next: PurchaseAggregateV2): Promise<boolean>;
}
const need = (condition: unknown, code: string): void => { if (!condition) throw Error(code); };
export function newPurchaseAggregate(capacity: CapacityState): PurchaseAggregateV2 {
  return { version: 0, capacity, orders: [] };
}
function find(state: PurchaseAggregateV2, id: string) {
  const order = state.orders.find((o) => o.id === id);
  if (!order) throw Error("ORDER_NOT_FOUND");
  return order;
}
function replace(state: PurchaseAggregateV2, order: OrderServiceV2, capacity = state.capacity): PurchaseAggregateV2 {
  const before = state.orders.find((o) => o.id === order.id);
  if (before === order && capacity === state.capacity) return state;
  return { version: state.version + 1, capacity, orders: before
    ? state.orders.map((o) => o.id === order.id ? order : o) : [...state.orders, order] };
}
// Expiry of a capacity hold is not a verified payment outcome. A pending
// order or refund still needs resolution before another charge is initiated.
export function blocksNewPurchase(order: OrderServiceV2, now:number) {
  const view=readServiceV2(order,now);
  return !order.duplicatePaymentOf&&(order.payment.state==="refund-pending" ||
    !["failed","cancelled","refunded","expired","payment-expired","duplicate-review"].includes(view.state));
}
export function beginPurchase(state: PurchaseAggregateV2, input: Parameters<typeof openOrderV2>[0]) {
  need(!state.orders.some((o) => o.id === input.id || o.quote.id === input.quote.id), "DUPLICATE_ORDER_OR_QUOTE");
  const order = openOrderV2(input);
  need(!state.orders.some(o=>o.studentId===order.studentId && blocksNewPurchase(o,order.createdAt)),
    "STUDENT_PURCHASE_UNRESOLVED");
  const capacity = holdCapacity(state.capacity,state.capacity.version,{
    id:order.reservation.id,orderId:order.id,studentId:order.studentId,field:order.quote.field,
    now:order.createdAt,expiresAt:order.reservation.reservedUntil,
  });
  return replace(state,order,capacity);
}
/** Expire only checkout authority, not the underlying payment outcome. */
export function releaseCheckout(state:PurchaseAggregateV2,id:string,now:number,reason:"unpaid"|"failed"|"cancelled"|"superseded"){
  const order=find(state,id);
  need(order.payment.state==="pending"&&Number.isSafeInteger(now)&&now>=order.createdAt,"ORDER_NOT_AWAITING_PAYMENT");
  if(order.checkoutReleasedAt!==undefined)return state;
  return replace(state,{...order,checkoutReleasedAt:now,checkoutReleaseReason:reason},expireUnpaidHold(state.capacity,state.capacity.version,order.reservation.id,now));
}
/** A second independently confirmed debit is recorded, never a second service. */
export function recordDuplicatePurchase(state:PurchaseAggregateV2,evidence:VerifiedPaymentEvidence,canonicalId:string){
  const row=find(state,evidence.orderId),canonical=find(state,canonicalId);
  need(canonical.id!==row.id&&canonical.studentId===row.studentId&&!canonical.duplicatePaymentOf&&serviceAuthorizedAt(canonical)!==undefined,"PAYMENT_CONFLICT");
  need(!state.orders.some(o=>o.id!==row.id&&"confirmation" in o.payment&&o.payment.confirmation.verificationId===evidence.verificationId),"PAYMENT_REFERENCE_ALREADY_RECORDED");
  if(row.duplicatePaymentOf===canonicalId&&"confirmation" in row.payment&&row.payment.confirmation.verificationId===evidence.verificationId)return state;
  const released=row.checkoutReleasedAt!==undefined?state:releaseCheckout(state,row.id,evidence.verifiedAt,"superseded");
  const order=confirmPaymentV2(find(released,row.id),evidence);
  return replace(released,{...order,duplicatePaymentOf:canonicalId});
}
export function confirmComplimentaryPurchase(state:PurchaseAggregateV2,orderId:string,evidence:ComplimentaryEvidence){
 const before=find(state,orderId),order=redeemComplimentaryV2(before,evidence);
 return replace(state,order,recordComplimentaryHold(state.capacity,state.capacity.version,order.reservation.id,evidence.grantId,evidence.redeemedAt));
}
export function cancelComplimentaryPurchase(state:PurchaseAggregateV2,orderId:string,now:number){
 const before=find(state,orderId),order=cancelComplimentaryV2(before,now);
 if(before===order)return state;
 if(order.payment.state!=="complimentary-cancelled")throw Error("REFUND_CONFLICT");
 return replace(state,order,releaseComplimentaryHold(state.capacity,state.capacity.version,order.reservation.id,order.payment.grant.grantId,now));
}
export function confirmPurchase(state: PurchaseAggregateV2, evidence: VerifiedPaymentEvidence) {
  const before = find(state,evidence.orderId);
  need(!state.orders.some(o=>o.id!==before.id&&"confirmation" in o.payment&&
    o.payment.confirmation.verificationId===evidence.verificationId),"PAYMENT_REFERENCE_ALREADY_RECORDED");
  const order = confirmPaymentV2(before,evidence);
  // A retry after activation or refund cannot reopen a released hold.
  if (order === before) return state;
  const capacity = recordPaidHold(state.capacity,state.capacity.version,order.reservation.id,
    evidence.verificationId,evidence.verifiedAt);
  return replace(state,order,capacity);
}
export function failPurchase(state: PurchaseAggregateV2, evidence: Parameters<typeof confirmUnsuccessfulPaymentV2>[1]) {
  const before = find(state,evidence.orderId);
  const order = confirmUnsuccessfulPaymentV2(before,evidence);
  if (order === before) return state;
  const capacity = releaseFailedOrRefundedHold(state.capacity,state.capacity.version,{
    id:order.reservation.id,verifiedOutcome:evidence.outcome,evidenceRef:evidence.decisionId,now:evidence.confirmedAt,
  });
  return replace(state,order,capacity);
}
export function completePurchaseProfile(state: PurchaseAggregateV2, orderId: string,
  evidence: Parameters<typeof recordProfileCompletionV2>[1]) {
  return replace(state,recordProfileCompletionV2(find(state,orderId),evidence));
}
export function activatePurchase(state: PurchaseAggregateV2, input: {
  orderId: string; selectedCoachId: string; assignmentId: string; commitId: string; now: number;
}) {
  const before = find(state,input.orderId);
  if (before.activation) {
    // Preserve the original start time on exact retries only.
    need(before.activation.assignmentId === input.assignmentId &&
      before.activation.capacityCommitId === input.commitId &&
      before.activation.coachId === input.selectedCoachId, "ASSIGNMENT_CONFLICT");
    return state;
  }
  const assignment = commitPaidAssignment(state.capacity,state.capacity.version,{
    id:before.reservation.id,selectedCoachId:input.selectedCoachId,assignmentId:input.assignmentId,commitId:input.commitId,now:input.now,
  });
  const activated = assignAndActivateV2(before,assignment.evidence);
  return replace(state,activated,assignment.next);
}
export function requestPurchaseRefund(state: PurchaseAggregateV2, evidence: Parameters<typeof requestFullRefundV2>[1]) {
  const order = find(state,evidence.orderId);
  need(!order.activation,"ACTIVE_SERVICE_REFUND_REQUIRES_APPROVED_POLICY");
  return replace(state,requestFullRefundV2(order,evidence));
}
export function confirmPurchaseRefund(state: PurchaseAggregateV2, evidence: Parameters<typeof confirmFullRefundV2>[1]) {
  const before = find(state,evidence.orderId);
  need(!before.activation,"ACTIVE_SERVICE_REFUND_REQUIRES_APPROVED_POLICY");
  need(!state.orders.some(o=>o.id!==before.id&&o.payment.state==="refunded"&&
    o.payment.refund.refundId===evidence.refundId),"REFUND_REFERENCE_ALREADY_RECORDED");
  const order = confirmFullRefundV2(before,evidence);
  if (order === before) return state;
  const capacity = releaseFailedOrRefundedHold(state.capacity,state.capacity.version,{
    id:order.reservation.id,verifiedOutcome:"refunded",evidenceRef:evidence.refundId,now:evidence.confirmedAt,
  });
  return replace(state,order,capacity);
}
export async function persistPurchaseTransition(
  repository: PurchaseRepositoryV2, expectedVersion: number,
  transition: (snapshot: PurchaseAggregateV2) => PurchaseAggregateV2,
) {
  const before = await repository.read();
  need(before.version === expectedVersion,"STALE_PURCHASE_VERSION");
  const after = transition(before);
  if (after === before) return before;
  need(after.version === before.version + 1,"INVALID_AGGREGATE_VERSION");
  if (!await repository.compareAndSet(expectedVersion,after)) throw Error("STALE_PURCHASE_VERSION");
  return after;
}
