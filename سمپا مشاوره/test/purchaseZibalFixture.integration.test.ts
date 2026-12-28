import { test } from "node:test";
import assert from "node:assert/strict";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createCapacityState } from "../capacityV2";
import { newPurchaseAggregate, persistPurchaseTransition, beginPurchase } from "../purchaseAggregateV2";
import { partitionFixtureRepository } from "../api/purchasePartitionFixture";
import { createPurchaseZibalFixture } from "../api/purchaseZibalFixture";
import {
  assertZibalFixtureMappingScope, zibalFixtureMappingRepository, type ZibalFixtureMappingDocument,
} from "../api/purchaseZibalMappingFixtureRepository";
import { nextZibalFixtureAttempt, type ZibalFixtureAttempt } from "../api/purchaseZibalMapping";

test("mapping storage scope excludes non-fixture database, collection or mode", () => {
  for (const args of [
    ["production", "sampa_consult_synthetic", "purchase_v2_zibal_fixture_attempts", "fixture-zibal"],
    ["test", "other", "purchase_v2_zibal_fixture_attempts", "fixture-zibal"],
    ["test", "sampa_consult_synthetic", "orders", "fixture-zibal"],
    ["test", "sampa_consult_synthetic", "purchase_v2_zibal_fixture_attempts", "live"],
  ] as const) assert.throws(() => assertZibalFixtureMappingScope(args[0], args[1], args[2], args[3]), /SYNTHETIC_ZIBAL_MAPPING_SCOPE_REQUIRED/);
});

test("synthetic provider mapping and independently verified evidence survive repository recreation", async t => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const client = new MongoClient(mongo.getUri());
  t.after(async () => { await client.close(); await mongo.stop(); });
  await client.connect();
  const fixture = "fixture-zibal-restart";
  const collection = client.db("sampa_consult_synthetic").collection<ZibalFixtureMappingDocument>("purchase_v2_zibal_fixture_attempts");
  const purchases = partitionFixtureRepository(client, fixture);
  const mappings = zibalFixtureMappingRepository(collection, fixture);
  await assert.rejects(mappings.byOrder("order-fixture"), /PREPARE_REQUIRED/);
  await mappings.prepare();
  await purchases.seed(newPurchaseAggregate(createCapacityState("fixture-policy", [
    { id: "coach-fixture", eligible: true, approvedFields: ["math"], approvedLimit: 2 },
  ])));
  let now = 1000;
  const id = "order-fixture", studentId = "student-fixture";
  await persistPurchaseTransition(purchases, 0, s => beginPurchase(s, {
    id, studentId, now,
    quote: { id: "quote-fixture", studentId, field: "math", tier: "base", periodDays: 30,
      pricingVersion: "fixture-price", termsVersion: "fixture-terms", termsDigest: "a".repeat(64),
      listAmountToman: 1990000, discountToman: 0, amountToman: 1990000, introductory: false,
      issuedAt: now - 1, expiresAt: now + 1000 },
    expectedAmountToman: 1990000, terms: { version: "fixture-terms", contentDigest: "a".repeat(64), acceptedAt: now },
    buyerEligibilityDecisionId: "fixture-approved", reservation: { id: "hold-fixture", field: "math", reservedUntil: now + 1000 },
  }));
  const replies = [
    { result: 100, trackId: 123456 },
    { result: 100, amount: 19900000, orderId: id, refNumber: 765432 },
  ];
  let calls = 0;
  const transport: typeof fetch = async () => {
    calls++;
    const value = replies.shift();
    if (!value) throw Error("unexpected fixture transport call");
    return new Response(JSON.stringify(value), { status: 200 });
  };
  const first = createPurchaseZibalFixture({ purchases, mappings, now: () => now, transport });
  await first.requestForStudent({ role: "student", studentId }, id);
  assert.equal(calls, 1);
  const restarted = zibalFixtureMappingRepository(collection, fixture);
  await restarted.prepare();
  assert.equal((await restarted.byTrack("123456"))?.orderId, id);
  assert.equal((await restarted.byOrder(id))?.phase, "tracked");
  now += 10;
  const adapter = createPurchaseZibalFixture({
    purchases: partitionFixtureRepository(client, fixture), mappings: restarted, now: () => now, transport,
  });
  await adapter.reconcileOrder(id);
  assert.equal((await purchases.read()).orders[0].payment.state, "verified");
  assert.equal((await restarted.byOrder(id))?.phase, "verified");
  assert.equal((await purchases.read()).orders[0].activation, undefined);
  await adapter.reconcileTrack("123456");
  assert.equal(calls, 2);

  // Duplicate provider identity cannot be attached to another fixture order.
  const second: ZibalFixtureAttempt = {
    version: 0, orderId: "order-second", quoteId: "quote-second", amountToman: 1990000,
    createdAt: now, updatedAt: now, phase: "requesting",
  };
  assert.equal(await restarted.claim(second), true);
  assert.equal(await restarted.claim(second), false);
  await assert.rejects(restarted.compareAndSet(second,
    nextZibalFixtureAttempt(second, { phase: "tracked", trackId: "123456", updatedAt: now })));
  assert.equal((await restarted.byOrder(second.orderId))?.phase, "requesting");
  assert.equal((await restarted.byOrder(id))?.phase, "verified");
  const next = nextZibalFixtureAttempt(second, { phase: "tracked", trackId: "654321", updatedAt: now });
  assert.equal(await restarted.compareAndSet(second, next), true);
  const verifying = nextZibalFixtureAttempt(next, { phase: "verifying", updatedAt: now });
  assert.equal(await restarted.compareAndSet(next, verifying), true);
  await assert.rejects(restarted.compareAndSet(verifying, nextZibalFixtureAttempt(verifying, {
    phase: "verified", updatedAt: now, evidence: { orderId: second.orderId, quoteId: second.quoteId,
      amountToman: 1990000, verificationId: "zb_765432", verifiedAt: now },
  })));
  assert.equal((await restarted.byOrder(second.orderId))?.phase, "verifying");
});
