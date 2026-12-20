import { work } from "../api/economy/work";
import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { distribute, supply } from "../economy/math";
import { rates } from "../economy/rates";
import { migrate, rollback, table, transact } from "../api/economy/store";
import { setup } from "../api/economy/setup";

test("rates and exact allocation", () => {
  assert.equal(rates.length, 77);
  assert(!rates.some((r) => ["G07", "M06"].includes(r.code)));
  assert.equal(rates.find((r) => r.code === "T02")?.unit, "pending");
  assert.deepEqual(distribute(160n, { a: 80n, b: 20n }), { a: 128n, b: 32n });
  assert.deepEqual(distribute(1n, { b: 1n, a: 1n }), { a: 1n, b: 0n });
});
test("replica set migration, rollback, idempotency and independent approval", async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  t.after(async () => {
    await mongoose.disconnect();
    await replica.stop();
  });
  await mongoose.connect(replica.getUri());
  await migrate();
  await migrate();
  assert.equal(await table("treasury").countDocuments(), 0);
  await assert.rejects(
    table("treasury").insertOne({
      _id: "SCM",
      frozen: supply + 1n,
      active: 0n,
      reserved: 0n,
      locked: 0n,
    }),
  );
  await rollback();
  await migrate();
  const a = "a".repeat(24),
    b = "b".repeat(24);
  process.env.ECONOMY_ROLES = JSON.stringify({
    [a]: ["owner"],
    [b]: ["owner"],
  });
  process.env.economy_v1_enabled = "true";
  const run = (uid: string, op: string, nonce: string, body: unknown) =>
    transact(uid, op, nonce, "دلیل مصوب", body, (x) => setup(x, body));
  const input = {
    effective: new Date().toISOString(),
    changes: [
      {
        code: "T02",
        cp: "160",
        unit: "hour",
        rule: "گواهی ساعت",
        exclusion: "یک بار",
      },
    ],
  };
  const [x, y] = await Promise.all([
    run(a, "rate.propose", "first", input),
    run(a, "rate.propose", "first", input),
  ]);
  assert.deepEqual(x, y);
  await assert.rejects(run(a, "rate.publish", "second", x));
  await run(b, "rate.publish", "second", y);
  assert.equal(await table("audit").countDocuments(), 2);
  await assert.rejects(run(a, "rate.propose", "first", {}));
  assert.equal(await table("rates").countDocuments(), 1);

  process.env.contribution_engine_enabled = "true";
  await table("periods").insertOne({ _id: "p", status: "open" });
  const call = (uid: string, op: string, input: object) =>
    transact(uid, op, "work-" + op, "ثبت تخصصی", input, (x) => work(x, input));
  const task = {
    title: "خدمت فنی",
    description: "آزمون عملکرد زمان",
    period: "p",
    output: "ticket-77",
    quantity: 1,
    estimated: 90,
    due: new Date().toISOString(),
    shares: { [a]: 10000 },
    code: "T02",
  };
  const taskId = (await call(a, "task.create", task)) as { id: string };
  await call(b, "task.assign", taskId);
  await call(a, "task.start", taskId);
  await call(a, "task.submit", {
    ...taskId,
    actual: 30,
    evidence: "تست زمان",
    deliverable: "سند نهایی",
  });
  await assert.rejects(call(a, "task.review", taskId));
  await call(b, "task.review", taskId);
  await call(b, "task.approve", taskId);
  assert.equal(
    (await table("tasks").findOne({ _id: taskId.id }))?.allocated[a],
    "80000000",
  );
});
import { split, elapsedRevenue } from "../economy/math";
test("thirty day recognition, fixed payroll, reimbursements, losses and unallocated balances", () => {
  const d = new Date(0);
  assert.equal(
    elapsedRevenue(890000n, 30, d, new Date(15 * 86400000)),
    445000n,
  );
  const input = {
    recognized: 1500n,
    expenses: 100n,
    obligations: 100n,
    reimbursements: 200n,
    operatingReserve: 100n,
    reserveBps: 0n,
  };
  const a = split(input, { a: 1n, b: 2n }),
    b = split({ ...input, reserveBps: 3000n }, { a: 1n, b: 2n });
  assert.equal(a.payroll, 700n);
  assert.equal(b.manager + b.reserve, 300n);
  assert.deepEqual(a.shares, b.shares);
  assert.equal(a.shares.a + a.shares.b, 700n);
  const empty = split(input, {});
  assert.equal(empty.cpPrice, null);
  assert.equal(empty.unallocated, 700n);
  const loss = split({ ...input, recognized: 200n }, { a: 1n });
  assert.equal(loss.deficit, 300n);
  assert.equal(loss.payroll, 0n);
});
import {
  genesis,
  move,
  valid,
  valuation,
  quoteRelease,
  quoteRedemption,
} from "../economy/coin";
test("fixed SCM, segregated reserve and redemption value", () => {
  let v = genesis();
  assert.equal(v.frozen, 10000000000n);
  assert.equal(valuation(v), null);
  v = move(v, "inject", 0n, 800n);
  assert.equal(v.unallocated, 800n);
  assert.throws(() => move(v, "reserve", supply + 1n));
  v = move(move(v, "reserve", 1000000000n), "release", 1000000000n, 1000000n);
  assert.equal(valuation(v)?.value, "1000");
  v = move(v, "inject", 0n, 4000000n);
  assert.equal(valuation(v)?.value, "5000");
  const { amount, tokens } = quoteRelease(v, 500000n, 0n);
  assert.equal(tokens, 100000000n);
  v = move(v, "reserve", tokens);
  assert.equal(valuation(v)?.value, "5000");
  assert.throws(() => move(v, "release", tokens, amount - 1n));
  v = move(v, "release", tokens, amount);
  v = move(v, "lock", tokens);
  assert.equal(valuation(v)?.value, "5000");
  const payout = quoteRedemption(v, tokens);
  assert.equal(payout, 500000n);
  v = move(v, "recycle", tokens, payout);
  assert.equal(valuation(v)?.value, "5000");
  assert(valid(v));
});
