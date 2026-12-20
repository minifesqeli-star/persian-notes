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
});
