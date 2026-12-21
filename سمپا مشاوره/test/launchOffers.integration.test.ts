import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { applyLaunchOffers } from "../api/launchOffers";

test("launch prices update together and preserve commission and availability", async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  t.after(async () => {
    await mongoose.disconnect();
    await replica.stop();
  });
  await mongoose.connect(replica.getUri());
  const offers = mongoose.connection.collection("consult_offers");
  await offers.insertMany([
    { tier: "base", amount: 100, days: 15, share: 42, enabled: true },
    { tier: "smart", amount: 200, days: 15, share: 55, enabled: false },
  ]);
  await assert.rejects(applyLaunchOffers());
  assert.equal((await offers.findOne({ tier: "base" }))?.amount, 100);
  await offers.insertOne({
    tier: "all",
    amount: 300,
    days: 15,
    share: 60,
    enabled: true,
  });
  await applyLaunchOffers();
  for (const [tier, amount, share, enabled] of [
    ["base", 1990000, 42, true],
    ["smart", 2490000, 55, false],
    ["all", 3490000, 60, true],
  ] as const) {
    const o = await offers.findOne({ tier });
    assert.deepEqual(
      [o?.amount, o?.days, o?.share, o?.enabled],
      [amount, 30, share, enabled],
    );
  }
});
