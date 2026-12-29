// Versioned capacity aggregate for synthetic/staging validation only.
// A production store must make the compare-and-set and order transitions atomic.
// No legacy records, real capacity, or payment providers are modified here.
import type { CommittedAssignmentEvidence, StudyField } from "./orderServiceV2";
const fields = ["experimental", "math", "humanities"] as const;
const DAY = 86_400_000;
export type CapacityCoachV2 = Readonly<{
  id: string; eligible: boolean; approvedFields: readonly StudyField[]; approvedLimit: number;
}>;
type ReservationState = "held" | "paid" | "paid-waiting" | "assigned" | "released";
export type CapacityHold = Readonly<{
  id: string; orderId: string; studentId: string; field: StudyField; coachId?: string;
  status: ReservationState; expiresAt: number; updatedAt: number; paidEvidence?: string; complimentaryEvidence?:string;
  assignmentId?: string; commitId?: string; startsAt?: number; endsAt?: number; releaseEvidence?: string;
}>;
export type CapacityState = Readonly<{
  version: number; policyVersion: string; coaches: readonly CapacityCoachV2[]; holds: readonly CapacityHold[];
}>;
const validId = (x: unknown): x is string => typeof x === "string" && x.trim().length > 0 && x.length <= 160;
const time = (x: number) => Number.isSafeInteger(x) && x >= 0;
function need(value: unknown, message: string): asserts value { if (!value) throw Error(message); }
function assertVersion(state: CapacityState, expected: number, now: number) {
  need(state.version === expected, "STALE_CAPACITY_VERSION");
  need(time(now), "INVALID_TIME");
}
export function createCapacityState(policyVersion: string, coaches: readonly CapacityCoachV2[]): CapacityState {
  need(validId(policyVersion), "POLICY_REQUIRED");
  const ids = new Set<string>();
  for (const c of coaches) {
    need(validId(c.id) && !ids.has(c.id) && Number.isSafeInteger(c.approvedLimit) &&
      c.approvedLimit >= 0 && c.approvedLimit <= 500 && c.approvedFields.every((f) => fields.includes(f)), "INVALID_COACH_POLICY");
    ids.add(c.id);
  }
  return { version: 0, policyVersion, coaches: coaches.map((c) => ({ ...c, approvedFields: [...c.approvedFields] })), holds: [] };
}
const consumes = (h: CapacityHold, now: number) =>
  h.status === "paid" || (h.status === "held" && h.expiresAt > now) ||
  (h.status === "assigned" && h.endsAt !== undefined && h.endsAt > now);
function freeSlots(state: CapacityState, coach: CapacityCoachV2, now: number, own?: string) {
  return coach.approvedLimit - state.holds.filter((h) => h.id !== own && h.coachId === coach.id && consumes(h, now)).length;
}
function candidates(state: CapacityState, field: StudyField, now: number, own?: string) {
  return state.coaches.filter((c) => c.eligible && c.approvedFields.includes(field) && freeSlots(state,c,now,own) > 0)
    .sort((a,b) => freeSlots(state,b,now,own) - freeSlots(state,a,now,own) || a.id.localeCompare(b.id));
}
export function availableForField(state: CapacityState, field: StudyField, now: number) {
  need(fields.includes(field) && time(now), "INVALID_INPUT");
  // The same coach slots can serve either approved field, not both simultaneously.
  // Field totals are alternatives and must not be summed.
  return candidates(state, field, now).reduce((n,c) => n + freeSlots(state,c,now), 0);
}
function replaceHold(state: CapacityState, h: CapacityHold): CapacityState {
  const found = state.holds.some((r) => r.id === h.id);
  return { ...state, version: state.version + 1, holds: found ? state.holds.map((r) => r.id === h.id ? h : r) : [...state.holds,h] };
}
export function holdCapacity(state: CapacityState, expected: number, input: {
  id: string; orderId: string; studentId: string; field: StudyField; now: number; expiresAt: number;
}) {
  assertVersion(state,expected,input.now);
  need(validId(input.id) && validId(input.orderId) && validId(input.studentId) && fields.includes(input.field) &&
    time(input.expiresAt) && input.expiresAt > input.now, "INVALID_HOLD");
  const existing = state.holds.find((h) => h.orderId === input.orderId || h.id === input.id);
  need(!existing, "DUPLICATE_HOLD");
  need(!state.holds.some((h) => h.studentId === input.studentId &&
    (consumes(h,input.now) || h.status === "paid-waiting")), "STUDENT_HAS_EXISTING_HOLD");
  const coach = candidates(state,input.field,input.now)[0];
  need(coach, "CAPACITY_UNAVAILABLE");
  return replaceHold(state,{ id:input.id, orderId:input.orderId, studentId:input.studentId,
    field:input.field, coachId:coach.id, status:"held", expiresAt:input.expiresAt, updatedAt:input.now });
}
export function expireUnpaidHold(state:CapacityState,expected:number,id:string,now:number){
  assertVersion(state,expected,now);
  const hold=state.holds.find(h=>h.id===id);
  need(hold&&hold.status==="held"&&now>=hold.updatedAt,"INVALID_HOLD");
  return replaceHold(state,{...hold,expiresAt:Math.min(hold.expiresAt,now),updatedAt:now});
}
export function recordPaidHold(state: CapacityState, expected: number, id: string, verifiedPaymentRef: string, now: number) {
  assertVersion(state,expected,now);
  const hold = state.holds.find((h) => h.id === id);
  need(hold && validId(verifiedPaymentRef) && now >= hold.updatedAt, "INVALID_PAYMENT_EVIDENCE");
  if (hold.paidEvidence === verifiedPaymentRef && ["paid","paid-waiting","assigned"].includes(hold.status)) return state;
  need(hold.status === "held", "PAYMENT_STATE_CONFLICT");
  // A delayed confirmation may arrive after expiry; never silently drop the paid case.
  const duplicate = state.holds.some((h) => h.id !== hold.id && h.studentId === hold.studentId &&
    (consumes(h,now) || h.status === "paid-waiting"));
  const pool = duplicate ? [] : candidates(state,hold.field,now,hold.id);
  const coach = pool.find((c) => c.id === hold.coachId) || pool[0];
  return replaceHold(state,{ ...hold, coachId: coach?.id, paidEvidence:verifiedPaymentRef, updatedAt:now,
    status: coach ? "paid" : "paid-waiting" });
}
export function recordComplimentaryHold(state:CapacityState,expected:number,id:string,grantId:string,now:number){
 assertVersion(state,expected,now);
 const hold=state.holds.find(h=>h.id===id);
 need(hold&&hold.status==="held"&&hold.expiresAt>now&&validId(grantId),"INVALID_HOLD");
 return replaceHold(state,{...hold,status:"paid",complimentaryEvidence:grantId,updatedAt:now});
}
export function releaseComplimentaryHold(state:CapacityState,expected:number,id:string,grantId:string,now:number){
 assertVersion(state,expected,now);
 const hold=state.holds.find(h=>h.id===id);
 need(hold&&(hold.status==="paid"||hold.status==="paid-waiting")&&hold.complimentaryEvidence===grantId,"INVALID_HOLD");
 return replaceHold(state,{...hold,status:"released",releaseEvidence:grantId,updatedAt:now});
}
export function commitPaidAssignment(state: CapacityState, expected: number, input: {
  id: string; selectedCoachId: string; assignmentId: string; commitId: string; now: number;
}) {
  assertVersion(state,expected,input.now);
  const hold = state.holds.find((h) => h.id === input.id);
  need(hold && (hold.status === "paid" || hold.status === "paid-waiting") && (hold.paidEvidence||hold.complimentaryEvidence) &&
    validId(input.assignmentId) && validId(input.commitId) && input.now >= hold.updatedAt, "PAID_HOLD_REQUIRED");
  need(!state.holds.some((h) => h.id !== hold.id && h.studentId === hold.studentId &&
    (consumes(h,input.now) || h.status === "paid-waiting")), "STUDENT_HAS_EXISTING_HOLD");
  const coach = candidates(state,hold.field,input.now,hold.id).find((c) => c.id === input.selectedCoachId);
  need(coach, "SELECTED_COACH_UNAVAILABLE");
  const end = input.now + 30*DAY;
  need(time(end), "INVALID_PERIOD");
  const next = replaceHold(state,{ ...hold, coachId:coach.id, status:"assigned", assignmentId:input.assignmentId,
    commitId:input.commitId, startsAt:input.now, endsAt:end, updatedAt:input.now });
  const evidence: CommittedAssignmentEvidence = {
    orderId:hold.orderId, studentId:hold.studentId, field:hold.field, coachId:coach.id,
    assignmentId:input.assignmentId, reservationId:hold.id, capacityCommitId:input.commitId,
    assignedAt:input.now, coachEligibilityConfirmed:true, capacityCommitted:true,
  };
  return { next, evidence };
}
export function releaseFailedOrRefundedHold(state: CapacityState, expected: number, input: {
  id: string; verifiedOutcome: "failed" | "cancelled" | "refunded"; evidenceRef: string; now: number;
}) {
  assertVersion(state,expected,input.now);
  const hold = state.holds.find((h) => h.id === input.id);
  need(hold && validId(input.evidenceRef) && input.now >= hold.updatedAt, "OUTCOME_EVIDENCE_REQUIRED");
  need(
    ((hold.status === "held") && (input.verifiedOutcome === "failed" || input.verifiedOutcome === "cancelled")) ||
    ((hold.status === "paid" || hold.status === "paid-waiting") && input.verifiedOutcome === "refunded"),
    "RELEASE_REQUIRES_MATCHING_OUTCOME",
  );
  return replaceHold(state,{ ...hold, status:"released", releaseEvidence:input.evidenceRef, updatedAt:input.now });
}
