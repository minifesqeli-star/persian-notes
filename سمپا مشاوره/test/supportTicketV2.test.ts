import { test } from "node:test";
import assert from "node:assert/strict";
import { receiveSupportTicket, assignSupportTicket, respondSupportTicket, appealSupportTicket, subjectTicketSummary, operatorTicketSummary } from "../supportTicketV2";
const base = { id: "sample_ticket01", subjectRef: "sample_subject01", category: "technical" as const, description: "Synthetic request only", now: 1000 };
const agent = { id: "operator_01", role: "support" as const };
const independent = { id: "operator_02", role: "independent" as const };
test("receiving creates a stable received ID without inventing a response target", () => {
  const t = receiveSupportTicket(base);
  assert.equal(t.status, "received");
  assert.equal(t.dueAt, null);
  assert.equal(t.version, 0);
  assert.throws(() => receiveSupportTicket({ ...base, description: "" }));
  assert.throws(() => receiveSupportTicket({ ...base, approvedResponseTargetMs: -1 }));
});
test("assigned operator can respond or resolve; version prevents stale state transitions", () => {
  const t = assignSupportTicket(receiveSupportTicket(base), agent, 0, 2000);
  assert.equal(t.status, "reviewing");
  assert.throws(() => respondSupportTicket(t, agent, 0, 3000, "answer", "resolved"));
  assert.throws(() => respondSupportTicket(t, independent, 1, 3000, "answer", "resolved"));
  const waiting = respondSupportTicket(t, agent, 1, 3000, "Please clarify", "waiting");
  const resolved = respondSupportTicket(waiting, agent, 2, 4000, "Confirmed", "resolved");
  assert.equal(resolved.status, "resolved");
  assert.equal(resolved.history.length, 4);
});
test("privacy and conduct requests require independent operator, never normal support", () => {
  for (const category of ["privacy", "conduct"] as const) {
    const t = receiveSupportTicket({ ...base, category });
    assert.throws(() => assignSupportTicket(t, agent, 0, 2000));
    assert.throws(() => operatorTicketSummary(t, agent, 2000));
    assert.equal(assignSupportTicket(t, independent, 0, 2000).owner?.role, "independent");
  }
});
test("subject may appeal resolution; independent review is required", () => {
  const assigned = assignSupportTicket(receiveSupportTicket(base), agent, 0, 2000);
  const closed = respondSupportTicket(assigned, agent, 1, 3000, "Confirmed", "resolved");
  assert.throws(() => appealSupportTicket(closed, "unrelated_subject", 2, 4000));
  const appeal = appealSupportTicket(closed, base.subjectRef, 2, 4000);
  assert.equal(appeal.owner, undefined);
  assert.throws(() => assignSupportTicket(appeal, agent, 3, 5000));
  const review = assignSupportTicket(appeal, independent, 3, 5000);
  assert.equal(review.status, "reviewing");
  assert.throws(() => assignSupportTicket(review, agent, 4, 6000));
});
test("queue and subject status expose only minimal allowed data; due date is optional", () => {
  const t = receiveSupportTicket({ ...base, approvedResponseTargetMs: 400 });
  const q = operatorTicketSummary(t, agent, 1500);
  assert.equal(q.overdue, true);
  assert.equal("description" in q, false);
  assert.equal("subjectRef" in q, false);
  const s = subjectTicketSummary(t, base.subjectRef);
  assert.equal("history" in s, false);
  assert.equal("description" in s, false);
  assert.throws(() => subjectTicketSummary(t, "unrelated_subject"));
});


test("an independent review of an appeal cannot be assigned to the previous resolver", () => {
  const received = receiveSupportTicket({ ...base, category: "privacy" });
  const assigned = assignSupportTicket(received, independent, 0, 2000);
  const closed = respondSupportTicket(assigned, independent, 1, 3000, "Closed", "resolved");
  const appealed = appealSupportTicket(closed, base.subjectRef, 2, 4000);
  assert.throws(() => assignSupportTicket(appealed, independent, 3, 5000));
  assert.equal(assignSupportTicket(appealed, { id: "operator_03", role: "independent" }, 3, 5000).status, "reviewing");
});
