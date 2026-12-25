// Pure staging foundation; not an endpoint, authentication, or data store.
// All subject/actor references and dates must come from trusted server adapters.
// Do not attach this model to production until support roles, privacy retention,
// response targets, independent safeguarding, and persistence are approved.
export const SUPPORT_TICKET_VERSION = 2 as const;
export type TicketCategory = "technical" | "billing" | "counseling" | "privacy" | "conduct";
export type TicketStatus = "received" | "reviewing" | "waiting" | "resolved" | "appealed";
export type TicketActor = Readonly<{
  id: string;
  role: "support" | "independent";
}>;
export type TicketEvent = Readonly<{
  at: number;
  by: string;
  kind: "received" | "assigned" | "waiting" | "resolved" | "appealed";
}>;
export type SupportTicket = Readonly<{
  schemaVersion: typeof SUPPORT_TICKET_VERSION;
  id: string;
  subjectRef: string;
  category: TicketCategory;
  description: string;
  status: TicketStatus;
  createdAt: number;
  updatedAt: number;
  version: number;
  dueAt: number | null;
  owner?: TicketActor;
  publicResponse?: string;
  history: readonly TicketEvent[];
}>;
const categories: TicketCategory[] = ["technical", "billing", "counseling", "privacy", "conduct"];
const privateCategory = (c: TicketCategory) => c === "privacy" || c === "conduct";
const validRef = (x: unknown): x is string => typeof x === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(x);
const validTime = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
function need(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
const message = (x: unknown, max = 1200): x is string =>
  typeof x === "string" && x.trim().length > 0 && x.trim().length <= max;
export function receiveSupportTicket(input: {
  id: string; subjectRef: string; category: TicketCategory; description: string;
  now: number; approvedResponseTargetMs?: number;
}): SupportTicket {
  need(validRef(input.id) && validRef(input.subjectRef), "INVALID_SUBJECT_OR_REFERENCE");
  need(categories.includes(input.category) && message(input.description), "INVALID_REQUEST");
  need(validTime(input.now), "INVALID_TIME");
  const target = input.approvedResponseTargetMs;
  need(target === undefined || (validTime(target) && target > 0 && validTime(input.now + target)), "INVALID_TARGET");
  return Object.freeze({
    schemaVersion: SUPPORT_TICKET_VERSION, id: input.id, subjectRef: input.subjectRef,
    category: input.category, description: input.description.trim(), status: "received",
    createdAt: input.now, updatedAt: input.now, version: 0,
    dueAt: target === undefined ? null : input.now + target,
    history: Object.freeze([{ at: input.now, by: input.subjectRef, kind: "received" as const }]),
  });
}
function advance(ticket: SupportTicket, expectedVersion: number, now: number, event: TicketEvent,
  changes: Partial<Pick<SupportTicket, "status" | "owner" | "publicResponse">>,
): SupportTicket {
  need(expectedVersion === ticket.version, "STALE_VERSION");
  need(validTime(now) && now >= ticket.updatedAt, "INVALID_TIME");
  return Object.freeze({ ...ticket, ...changes, version: ticket.version + 1, updatedAt: now,
    history: Object.freeze([...ticket.history, Object.freeze(event)]) });
}
type TicketEligibility = Pick<SupportTicket,"category"> & {history:readonly Pick<TicketEvent,"kind">[]};
export type SubjectTicketProjection = Pick<SupportTicket,"id"|"subjectRef"|"category"|"status"|"updatedAt"|"publicResponse"|"version">;
export type OperatorTicketProjection = Pick<SupportTicket,"id"|"category"|"status"|"createdAt"|"updatedAt"|"dueAt"|"version"> & TicketEligibility & {owner?:unknown};
function eligible(ticket: TicketEligibility, actor: TicketActor) {
  const appealed = ticket.history.some((event) => event.kind === "appealed");
  const requiresIndependent = privateCategory(ticket.category) || appealed;
  return validRef(actor.id) && (actor.role === "independent" || (actor.role === "support" && !requiresIndependent));
}
export function assignSupportTicket(ticket: SupportTicket, actor: TicketActor, expectedVersion: number, now: number): SupportTicket {
  need(eligible(ticket, actor), "INDEPENDENT_REVIEW_REQUIRED");
  need(ticket.status === "received" || ticket.status === "appealed" || ticket.status === "reviewing" || ticket.status === "waiting", "REQUEST_CLOSED");
  if (ticket.history.some((event) => event.kind === "appealed")) {
    const lastResolution = [...ticket.history].reverse().find((event) => event.kind === "resolved");
    need(actor.role === "independent" && actor.id !== lastResolution?.by, "APPEAL_REQUIRES_INDEPENDENT_REVIEW");
  }
  return advance(ticket, expectedVersion, now, { at: now, by: actor.id, kind: "assigned" }, {
    owner: Object.freeze({ ...actor }), status: "reviewing",
  });
}
export function respondSupportTicket(ticket: SupportTicket, actor: TicketActor, expectedVersion: number, now: number,
  response: string, next: "waiting" | "resolved",
): SupportTicket {
  need(eligible(ticket, actor) && ticket.owner?.id === actor.id && ticket.owner.role === actor.role, "OWNER_REQUIRED");
  need(ticket.status === "reviewing" || ticket.status === "waiting", "REQUEST_NOT_IN_REVIEW");
  need((next === "waiting" || next === "resolved") && message(response), "RESPONSE_REQUIRED");
  return advance(ticket, expectedVersion, now, { at: now, by: actor.id, kind: next }, {
    publicResponse: response.trim(), status: next,
  });
}
export function appealSupportTicket(ticket: SupportTicket, subjectRef: string, expectedVersion: number, now: number): SupportTicket {
  need(subjectRef === ticket.subjectRef, "SUBJECT_REQUIRED");
  need(ticket.status === "resolved", "NOT_RESOLVED");
  return advance(ticket, expectedVersion, now, { at: now, by: subjectRef, kind: "appealed" }, {
    owner: undefined, status: "appealed",
  });
}
// Minimal subject view, never internal history, operator IDs, or raw descriptions.
export function subjectTicketSummary(ticket: SubjectTicketProjection, verifiedSubjectRef: string) {
  need(ticket.subjectRef === verifiedSubjectRef, "SUBJECT_REQUIRED");
  return { id: ticket.id, category: ticket.category, status: ticket.status, updatedAt: ticket.updatedAt,
    response: ticket.publicResponse ?? null };
}
// Operator queue summary never contains body, private response or subject identifier.
export function operatorTicketSummary(ticket: OperatorTicketProjection, actor: TicketActor, now: number) {
  need(eligible(ticket, actor), "INDEPENDENT_REVIEW_REQUIRED");
  need(validTime(now), "INVALID_TIME");
  return { id: ticket.id, category: ticket.category, status: ticket.status, createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt, assigned: Boolean(ticket.owner), dueAt: ticket.dueAt,
    overdue: ticket.dueAt !== null && now > ticket.dueAt && ticket.status !== "resolved" };
}
