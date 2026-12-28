import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import { createCapacityState } from "../capacityV2";
import { newPurchaseAggregate, type PurchaseRepositoryV2 } from "../purchaseAggregateV2";
import type { ServerQuote } from "../orderServiceV2";
import { createPurchaseStageService } from "../api/purchaseStageService";
import { createPurchaseStageRouter } from "../api/purchaseStageRouter";
import { createPurchaseStageClient } from "../src/purchaseStageClient";
import { createPurchaseZibalFixture } from "../api/purchaseZibalFixture";
import {
  assertZibalFixtureTransition, type ZibalFixtureAttempt, type ZibalFixtureMappingRepository,
} from "../api/purchaseZibalMapping";

function memoryMapping() {
  const records = new Map<string, ZibalFixtureAttempt>();
  const copy = (a: ZibalFixtureAttempt | undefined) => a && structuredClone(a);
  const repo: ZibalFixtureMappingRepository = {
    async byOrder(id) { return copy(records.get(id)); },
    async byTrack(track) { return copy([...records.values()].find(x => x.trackId === track)); },
    async claim(initial) {
      if (records.has(initial.orderId)) return false;
      records.set(initial.orderId, structuredClone(initial)); return true;
    },
    async compareAndSet(before, next) {
      assertZibalFixtureTransition(before, next);
      const stored = records.get(before.orderId);
      if (stored?.version !== before.version) return false;
      if ([...records.values()].some(x => x.orderId !== next.orderId &&
        ((next.trackId && x.trackId === next.trackId) ||
         (next.evidence && x.evidence?.verificationId === next.evidence.verificationId))))
        throw Error("duplicate fixture provider identity");
      records.set(next.orderId, structuredClone(next)); return true;
    },
  };
  return repo;
}
function fixture() {
  const studentId = "fixture-student", otherId = "fixture-other";
  let state = newPurchaseAggregate(createCapacityState("fixture-policy", [
    { id: "fixture-coach", eligible: true, approvedFields: ["math"], approvedLimit: 2 },
  ]));
  let failedWrites = 0;
  const repository: PurchaseRepositoryV2 = {
    async read() { return structuredClone(state); },
    async compareAndSet(version, next) {
      if (failedWrites > 0) { failedWrites--; return false; }
      if (state.version !== version) return false;
      state = structuredClone(next); return true;
    },
  };
  const mappings = memoryMapping();
  let now = 1000, sequence = 0, completed = false;
  const quote: ServerQuote = {
    id: "fixture-quote", studentId, field: "math", tier: "smart", periodDays: 30,
    pricingVersion: "fixture-pricing", termsVersion: "fixture-terms", termsDigest: "a".repeat(64),
    listAmountToman: 2490000, discountToman: 0, amountToman: 2490000, introductory: false,
    issuedAt: now - 1, expiresAt: now + 60000,
  };
  const acceptance = {
    quoteId: quote.id, displayedAmountToman: quote.amountToman, termsVersion: quote.termsVersion,
    termsDigest: quote.termsDigest, confirmed: true,
  };
  const stage = createPurchaseStageService({
    repository, now: () => now, nextId: kind => "fixture-" + kind + "-" + (++sequence),
    async quoteFor(student, id) { return student === studentId && id === quote.id ? quote : undefined; },
    async eligibilityFor(student) { return student === studentId ? "fixture-approved" : undefined; },
    async profileFor(student) { return completed ? { studentId: student, revisionId: "fixture-profile", completedAt: now } : undefined; },
    async verifiedOutcomeFor() { return undefined; },
  });
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const replies: unknown[] = [];
  const transport: typeof fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    if (!replies.length) throw Error("Unexpected fixture transport request");
    const reply = replies.shift();
    if (reply instanceof Error) throw reply;
    return new Response(JSON.stringify(reply), { status: 200 });
  };
  const makeAdapter = () => createPurchaseZibalFixture({ purchases: repository, mappings, now: () => now, transport });
  const adapter = makeAdapter();
  const app = express(); app.use(express.json());
  app.use("/fixture", createPurchaseStageRouter(stage, async req => {
    const owner = req.header("x-fixture-student");
    return owner === studentId || owner === otherId ? { role: "student", studentId: owner } : undefined;
  }, adapter.requestForStudent));
  const api = request(app);
  const client = (owner = studentId) => createPurchaseStageClient(async ({ method, path, body }) => {
    const response = method === "GET"
      ? await api.get("/fixture" + path).set("x-fixture-student", owner)
      : await api.post("/fixture" + path).set("x-fixture-student", owner).type("json").send(JSON.stringify(body));
    return { status: response.status, body: response.body };
  });
  return {
    api, client, student: client(), other: client(otherId), studentId, quote, acceptance, adapter, makeAdapter,
    repository, mappings, calls, replies,
    tick(ms = 20) { now += ms; },
    markProfile() { completed = true; },
    failNextWrites(count: number) { failedWrites = count; },
  };
}

test("synthetic student checkout, persisted Zibal request and independently verified activation through the HTTP contract", async () => {
  const f = fixture();
  const initial = await f.student.checkout(f.acceptance), id = initial.order!.id;
  assert.equal(initial.journey?.state, "awaiting-payment");
  f.replies.push({ result: 100, trackId: 123456 });
  const requests = await Promise.allSettled([f.student.requestPayment(id), f.student.requestPayment(id)]);
  assert.ok(requests.some(x => x.status === "fulfilled"));
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].body.amount, f.quote.amountToman * 10);
  assert.equal(f.calls[0].body.orderId, id);
  assert.equal((await f.mappings.byOrder(id))?.trackId, "123456");
  assert.equal((await f.student.read()).journey?.profileUnlocked, false);
  assert.equal(await f.student.requestPayment(id).then(x => x.journey?.state), "awaiting-payment");
  assert.equal(f.calls.length, 1);
  f.tick();
  f.replies.push({ result: 100, amount: f.quote.amountToman * 10, orderId: id, refNumber: 765432 });
  await f.makeAdapter().reconcileTrack("123456");
  assert.equal((await f.student.read()).journey?.state, "profile-pending");
  assert.equal((await f.mappings.byOrder(id))?.phase, "verified");
  assert.equal(f.calls.length, 2);
  const version = (await f.repository.read()).version;
  await f.makeAdapter().reconcileOrder(id);
  assert.equal((await f.repository.read()).version, version);
  assert.equal(f.calls.length, 2);
  f.tick(); f.markProfile();
  assert.equal((await f.student.completeProfile(id)).journey?.state, "advisor-pending");
  f.tick(); const active = await f.student.selectCoach(id, "fixture-coach");
  assert.equal(active.journey?.state, "active");
  assert.equal(active.order!.endsAt! - active.order!.startsAt!, 30 * 86400000);
});

test("student cannot request another account's order or submit provider outcome, amount or verification data", async () => {
  const f = fixture();
  const orderId = (await f.student.checkout(f.acceptance)).order!.id;
  await assert.rejects(f.other.requestPayment(orderId), /سفارش/);
  await f.api.post("/fixture/payment/request").set("x-fixture-student", f.studentId)
    .send({ orderId, amountToman: 1, outcome: "verified" }).expect(400);
  await f.api.post("/fixture/payment/verify").set("x-fixture-student", f.studentId)
    .send({ orderId, success: true }).expect(404);
  await f.api.post("/fixture/payment/request").send({ orderId }).expect(401);
  assert.equal(f.calls.length, 0);
  assert.equal(await f.mappings.byOrder(orderId), undefined);
  assert.equal((await f.student.read()).journey?.state, "awaiting-payment");
});

test("missing/mismatched order identity, amount and result never become V2 payment evidence", async () => {
  for (const response of [
    (id: string) => ({ result: 100, amount: 24900000, refNumber: 1 }),
    (id: string) => ({ result: 100, amount: 24900000, refNumber: 2, orderId: "another-order" }),
    (id: string) => ({ result: 100, amount: 1, refNumber: 3, orderId: id }),
    (id: string) => ({ result: 201, amount: 24900000, refNumber: 4, orderId: id }),
  ]) {
    const f = fixture();
    const id = (await f.student.checkout(f.acceptance)).order!.id;
    f.replies.push({ result: 100, trackId: 123456 }, response(id));
    await f.student.requestPayment(id); f.tick();
    await assert.rejects(f.adapter.reconcileOrder(id), /ZIBAL_FIXTURE_REVIEW_REQUIRED/);
    assert.equal((await f.mappings.byOrder(id))?.phase, "review");
    assert.equal((await f.student.read()).journey?.state, "awaiting-payment");
    await assert.rejects(f.adapter.reconcileOrder(id), /ZIBAL_FIXTURE_REVIEW_REQUIRED/);
    await assert.rejects(f.student.requestPayment(id));
    assert.equal(f.calls.length, 2);
  }
});

test("unknown request outcome remains unresolved and blocks duplicate provider requests", async () => {
  const f = fixture(), id = (await f.student.checkout(f.acceptance)).order!.id;
  f.replies.push(Error("fixture timeout"));
  await assert.rejects(f.student.requestPayment(id));
  assert.equal((await f.mappings.byOrder(id))?.phase, "review");
  await assert.rejects(f.makeAdapter().requestForStudent({ role: "student", studentId: f.studentId }, id), /ZIBAL_FIXTURE_REVIEW_REQUIRED/);
  assert.equal(f.calls.length, 1);
  assert.equal((await f.student.read()).journey?.state, "awaiting-payment");
});

test("durably recorded verification survives aggregate write conflict without a second provider verification", async () => {
  const f = fixture(), id = (await f.student.checkout(f.acceptance)).order!.id;
  f.replies.push({ result: 100, trackId: 123456 }, { result: 100, amount: 24900000, orderId: id, refNumber: 765432 });
  await f.student.requestPayment(id); f.tick(); f.failNextWrites(3);
  await assert.rejects(f.adapter.reconcileOrder(id), /STALE_PURCHASE_VERSION/);
  assert.equal((await f.mappings.byOrder(id))?.phase, "verified");
  assert.equal((await f.student.read()).journey?.state, "awaiting-payment");
  await f.makeAdapter().reconcileOrder(id);
  assert.equal((await f.student.read()).journey?.state, "profile-pending");
  assert.equal(f.calls.length, 2);
});

test("expired quote/hold cannot start new payment, but expiry alone is not a failed payment", async () => {
  const f = fixture(), id = (await f.student.checkout(f.acceptance)).order!.id;
  f.tick(60001);
  await assert.rejects(f.student.requestPayment(id));
  assert.equal(f.calls.length, 0);
  assert.equal((await f.student.read()).journey?.state, "awaiting-payment");
  assert.equal((await f.student.read()).newPurchaseAllowed, false);
});

test("late independent verification of an already requested payment is recorded, not discarded as expired", async () => {
  const f = fixture(), id = (await f.student.checkout(f.acceptance)).order!.id;
  f.replies.push({ result: 100, trackId: 123456 }, { result: 100, amount: 24900000, orderId: id, refNumber: 765432 });
  await f.student.requestPayment(id); f.tick(60001);
  await f.makeAdapter().reconcileOrder(id);
  assert.equal((await f.student.read()).journey?.state, "profile-pending");
  assert.equal((await f.repository.read()).orders[0].payment.state, "verified");
  assert.equal((await f.repository.read()).orders[0].activation, undefined);
  assert.equal(f.calls.length, 2);
});
