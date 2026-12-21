import { importCleared } from "../api/economy/bank";
import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { db } from "../api/db";
import { migrate, table } from "../api/economy/store";
import { app, init } from "../api/app";
import { newWeek, setGoals } from "../plan";

test("HTTP → real Mongo transaction → payroll, partial settlements, voluntary release, redemption and failure recovery", async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  t.after(async () => {
    await mongoose.disconnect();
    await replica.stop();
  });
  await mongoose.connect(replica.getUri());
  await init();
  await migrate();
  const api = request(app);
  async function actor(name: string) {
    const { body } = await api
      .post("/api/auth/register")
      .send({ name, email: name + "@example.org", password: randomUUID() })
      .expect(201);
    const auth = "Bearer " + body.token;
    return {
      id: body.user.id as string,
      watch: (after?: number) =>
        api
          .get("/api/economy/market/watch")
          .set("Authorization", auth)
          .query(after === undefined ? {} : { after }),
      get: () => api.get("/api/economy").set("Authorization", auth),
      post: (op: string, input: object, nonce = randomUUID()) =>
        api
          .post("/api/economy/" + op)
          .set("Authorization", auth)
          .send(
            op.startsWith("quote/")
              ? input
              : { input, nonce, reason: "آزمون تراکنش مستقل" },
          ),
    };
  }
  const a = await actor("alpha"),
    b = await actor("beta"),
    c = await actor("gamma"),
    m = await actor("mentor"),
    student = await actor("student");
  process.env.ECONOMY_ROLES = JSON.stringify({
    [a.id]: ["owner"],
    [b.id]: ["owner"],
    [c.id]: ["finance"],
    [m.id]: ["advisor"],
  });
  for (const f of [
    "economy_v1",
    "contribution_engine",
    "payroll_engine",
    "scm_v2",
    "scm_wallet",
    "scm_conversion",
    "scm_redemption",
    "scm_reserve_contribution",
  ])
    process.env[f + "_enabled"] = "true";
  await student.get().expect(403);
  await student.watch().expect(403);
  await m.watch(-1).expect(400);
  await m.get().query({ member: b.id }).expect(400);
  await m.post("scm.genesisPropose", {}).expect(403);
  await a.post("scm.genesisPropose", {}).expect(403);
  const mandate = "test document";
  process.env.SCM_AUTHORIZATION = JSON.stringify({
    legal: mandate,
    accounting: mandate,
    ownerApproval: mandate,
    genesisAuthorization: mandate,
    reserveOwnership: mandate,
    redemptionTerms: mandate,
    unallocated: "segregated",
    valuation: "onProcessing",
    initialToman: "1000",
    environment: process.env.NODE_ENV === "test" ? "test" : "staging",
  });
  async function ok(actor: typeof a, op: string, input: object) {
    const r = await actor.post(op, input);
    assert.equal(r.status, 200, op + " " + JSON.stringify(r.body));
    return r.body;
  }
  const genesis = await ok(a, "scm.genesisPropose", {});
  await ok(b, "scm.genesisApprove", genesis);
  await b.post("scm.genesisApprove", genesis).expect(409);
  const policy = await ok(a, "policy.propose", {
    manager: a.id,
    reserveBps: "1000",
    recognition: "elapsedDays",
    commission: "deductContractualPayout",
    refundDays: 1,
    calls: "pending",
    mandate,
  });
  await ok(b, "policy.publish", policy);
  const draft = await ok(a, "rate.propose", {
    effective: new Date().toISOString(),
    changes: [
      {
        code: "T02",
        cp: "160",
        unit: "item",
        rule: "کار کامل",
        exclusion: "یک بار",
      },
    ],
  });
  await ok(b, "rate.publish", draft);
  const period = await ok(a, "period.open", {
    title: "دوره آزمون",
    start: new Date(Date.now() - 31 * 86400000).toISOString(),
    end: new Date(Date.now() + 3600).toISOString(),
    operatingReserve: "0",
  });
  const studentId = student.id,
    coach = m.id;
  const order = {
    student: studentId,
    coach,
    paid: true,
    amount: 1130000,
    pricing: { list: 2260000, discount: 50 },
    payout: 0,
    ref: "bankdoc1",
    tier: "smart",
    at: new Date(Date.now() - 30 * 86400000),
    until: new Date(),
    days: 30,
    number: randomUUID(),
  };
  await db("orders").insertOne(order);
  const plan = newWeek();
  setGoals(plan, 0, "هدف امروز");
  await db("versions").insertOne({
    student: studentId,
    coach,
    at: new Date(),
    plan,
    changes: [],
  });
  await ok(a, "activity.sync", period);
  await ok(a, "activity.sync", period);
  const dashboard = await m.get().expect(200);
  assert.equal(dashboard.body.tasks.length, 1);
  const task = { id: dashboard.body.tasks[0]._id };
  await ok(b, "task.review", task);
  await ok(b, "task.approve", task);
  const expense = {
    period: period.id,
    amount: "100000",
    kind: "reimbursement",
    category: "printing",
    date: new Date().toISOString(),
    evidence: mandate,
    title: "چاپ آموزشی",
    document: "invoice77",
  };
  const cost = await ok(m, "cost.create", expense);
  await a.post("cost.create", { ...expense, kind: "expense" }).expect(409);
  await ok(m, "cost.submit", cost);
  await ok(a, "cost.verify", cost);
  await ok(b, "cost.approve", cost);
  async function otherCost(kind: string, amount: string) {
    const row = await ok(c, "cost.create", {
      ...expense,
      kind,
      amount,
      document: "invoice-" + kind,
    });
    await ok(c, "cost.submit", row);
    await ok(a, "cost.verify", row);
    await ok(b, "cost.approve", row);
    return row;
  }
  await otherCost("expense", "10000");
  const obligation = await otherCost("obligation", "20000");
  await new Promise((resolve) => setTimeout(resolve, 3600));
  await ok(a, "period.review", period);
  await ok(a, "period.lock", period);
  await a.post("period.approve", period).expect(403);
  await m
    .post("cost.create", { ...expense, document: "invoice88" })
    .expect(409);
  await ok(b, "period.approve", period);
  await ok(a, "period.payable", period);
  const manager = (await a.get().expect(200)).body;
  assert.equal(manager.summary.gross, "2260000");
  assert.equal(manager.summary.collected, "1130000");
  assert.equal(manager.settlement.count, 4);
  assert.equal(manager.settlement.outstanding, "1000000");
  const { body } = await m.get().expect(200);
  assert.equal(body.statements.length, 1);
  const st = body.statements[0];
  assert.equal(st.due, "800000");
  assert.equal(st.activity, "700000");
  assert.equal(body.summary, undefined);
  const id = st._id;
  const req = { id, percent: "5000", consent: true };
  const quote = await ok(m, "quote/conversion", req);
  assert.equal(quote.tokens, "350000000");
  const release = await ok(m, "scm.conversion", { ...req, quote: quote.quote });
  const reserved = (await m.get().expect(200)).body.scm.distribution;
  assert.equal(reserved.all.mine, "0");
  assert.equal(reserved.period.total, "0");
  await c
    .post("payment.record", { id, amount: "800000", receipt: "tooMuch" })
    .expect(409);
  async function processRequest(req: object) {
    await ok(b, "scm.approve", req);
    await ok(b, "scm.process", req);
  }
  await processRequest(release);
  const bank = (
    receipt: string,
    kind: string,
    target: string,
    amount = "450000",
  ) =>
    importCleared([
      {
        receipt,
        kind,
        target,
        amount,
        unit: "TOMAN",
        status: "cleared",
        posted: new Date().toISOString(),
        verifiedBy: a.id,
        sourceDocument: "test bank statement",
      },
    ]);
  await c
    .post("scm.confirm", {
      ...release,
      amount: quote.amount,
      receipt: "deposit22",
      evidence: mandate,
    })
    .expect(409);
  await bank("deposit22", "conversion", release.id, quote.amount);

  await c.post("scm.fail", release).expect(409);
  await assert.rejects(
    bank("deposit23", "conversion", release.id, quote.amount),
  );
  const seen = (await m.watch().expect(200)).body.revision;
  const tick = m
    .watch(seen)
    .expect(200)
    .then((r) => r.body);
  await ok(c, "scm.confirm", {
    ...release,
    amount: quote.amount,
    receipt: "deposit22",
    evidence: mandate,
  });
  const updated = await tick;
  assert.equal(updated.revision, seen + 1);
  assert.ok(Number.isFinite(Date.parse(updated.asOf)));
  const snapshot = (await a.get().expect(200)).body;
  assert.equal(snapshot.marketRevision, updated.revision);
  assert.equal(snapshot.scm.price.value, "1000");
  const issued = snapshot.scm.distribution;
  assert.deepEqual(issued.period.rows[0], {
    member: m.id,
    amount: quote.tokens,
  });
  assert.equal(issued.period.total, quote.tokens);
  assert.deepEqual(issued.all, issued.period);
  const coachSnapshot = (await m.get().expect(200)).body;
  assert.equal(coachSnapshot.scm.wallet.active, quote.tokens);
  assert.equal(coachSnapshot.scm.wallet.received, quote.tokens);
  assert.equal(coachSnapshot.scm.wallet.locked, "0");
  assert.equal(coachSnapshot.marketRevision, updated.revision);
  const ownReport = coachSnapshot.scm.distribution;
  assert.equal(ownReport.all.rows, undefined);
  assert.equal(ownReport.all.mine, quote.tokens);
  assert.equal(ownReport.period.ahead, 0);
  assert.equal(ownReport.all.members, 4);
  assert.ok(!JSON.stringify(ownReport).includes(a.id));
  await bank("obligate", "cost.pay", obligation.id, "20000");
  await ok(c, "cost.pay", { ...obligation, receipt: "obligate" });
  await bank("receipt1", "payment.record", id);
  await bank("receipt2", "payment.record", id);
  const pay = await Promise.all(
    ["receipt1", "receipt2"].map((receipt) =>
      c.post("payment.record", { id, amount: "450000", receipt }),
    ),
  );
  assert.deepEqual(pay.map((x) => x.status).sort(), [200, 409]);
  const paid = (await m.get()).body.payments[0];
  await bank("reversed1", "payment.reverse", paid._id);
  await bank("settled1", "payment.record", id);
  await ok(c, "payment.reverse", { id: paid._id, receipt: "reversed1" });
  await ok(c, "payment.record", { id, amount: "450000", receipt: "settled1" });
  const withdraw = { tokens: "350000000", consent: true };
  const old = await ok(m, "quote/redemption", withdraw);
  assert.equal(old.amount, "350000");
  const reserve = await ok(a, "scm.reserve", period);
  await processRequest(reserve);
  await bank("deposit33", "reserve", reserve.id, "100000");
  await ok(c, "scm.confirm", {
    ...reserve,
    amount: "100000",
    receipt: "deposit33",
    evidence: mandate,
  });
  const metrics = (await a.get().expect(200)).body.scm.flow;
  assert.equal(metrics.liability, "450000");
  assert.equal(metrics.coverage, "100");
  assert.equal((await m.get()).body.scm.flow, undefined);
  await m.post("scm.redemption", { ...withdraw, quote: old.quote }).expect(409);
  assert.equal((await m.get()).body.scm.wallet.locked, "0");
  const ask = await ok(m, "quote/redemption", withdraw);
  assert.equal(ask.amount, "450000");
  const params = { ...withdraw, quote: ask.quote };
  const pair = await Promise.all([
    m.post("scm.redemption", params),
    m.post("scm.redemption", params),
  ]);
  assert.deepEqual(pair.map((x) => x.status).sort(), [200, 409]);
  assert.equal((await ok(c, "reconcile", {})).ok, true);
  const redemption = pair.find((x) => x.status === 200)!.body;
  await processRequest(redemption);
  await ok(c, "scm.fail", redemption);
  assert.equal((await m.get()).body.scm.wallet.active, withdraw.tokens);
  const retry = await ok(m, "scm.redemption", params);
  await processRequest(retry);
  await bank("redeemed", "redemption", retry.id);
  await c
    .post("scm.confirm", {
      ...retry,
      amount: ask.amount,
      receipt: "deposit33",
      evidence: mandate,
    })
    .expect(409);
  assert.equal((await m.get()).body.scm.wallet.locked, withdraw.tokens);
  await c.post("scm.fail", retry).expect(409);
  await ok(c, "scm.confirm", {
    ...retry,
    amount: ask.amount,
    receipt: "redeemed",
    evidence: mandate,
  });
  const done = (await m.get()).body.scm;
  assert.equal(done.v.frozen, "10000000000");
  assert.equal(done.price, null);
  assert.equal(done.wallet.realized, "100000");
  assert.equal(done.wallet.active, "0");
  assert.deepEqual(done.distribution, ownReport);
  process.env.scm_wallet_enabled = "false";
  assert.equal((await m.get().expect(200)).body.scm.distribution, undefined);
  process.env.scm_wallet_enabled = "true";
  assert.equal(await table("treasury").countDocuments(), 1);
  await m.post("scm.balance", { amount: "500" }).expect(404);

  const good = await ok(c, "reconcile", {});
  assert.deepEqual(good.issues, []);
  assert.equal(good.bankPending, 1);
  const w = await table("wallets").findOne({ _id: m.id });
  assert(w);
  await table("wallets").updateOne({ _id: m.id }, { $set: { active: "1" } });
  const failure = await ok(c, "reconcile", {});
  assert.equal(failure.ok, false);
  await a.post("period.open", {}).expect(423);
  await table("wallets").updateOne(
    { _id: m.id },
    { $set: { active: w.active } },
  );
  const incident = { id: (await c.get()).body.incident };
  await c.post("reconcile.clear", incident).expect(403);
  await ok(a, "reconcile.clear", incident);
  assert.equal((await a.get()).body.halt, false);
});
