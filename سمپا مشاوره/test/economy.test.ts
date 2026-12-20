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
