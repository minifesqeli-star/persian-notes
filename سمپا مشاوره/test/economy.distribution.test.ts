import { test } from "node:test";
import assert from "node:assert/strict";
import { describeDistribution, shareLabel } from "../economy/distribution";

test("SCM rankings include ties, zero recipients and exact micro amounts", () => {
  const counts = new Map([
    ["a", 1000000n],
    ["b", 1000000n],
    ["c", 9007199254740993n],
    ["d", 0n],
  ]);
  const personal = describeDistribution(counts, "a", false);
  assert.deepEqual(personal, {
    mine: "1000000",
    members: 4,
    active: 3,
    ahead: 1,
    tied: 1,
    total: "9007199256740993",
  });
  assert.deepEqual(
    describeDistribution(counts, "a", true).rows?.map((r) => r.member),
    ["c", "a", "b", "d"],
  );
  const none = describeDistribution(new Map([["a", 0n]]), "a", false);
  assert.equal(none.total, "0");
  assert.equal(none.active, 0);
  assert.equal(shareLabel(1n, 3n), "۳۳٫۳۳٪");
  assert.equal(shareLabel(0n, 0n), "۰٪");
  assert.equal(shareLabel(1n, 10000000n), "کمتر از ۰٫۰۱٪");
  assert.equal(shareLabel(9999999n, 10000000n), "بیش از ۹۹٫۹۹٪");
});
test("a single other earner cannot be identified by subtracting my amount", () => {
  const amounts = new Map([
    ["a", 0n],
    ["b", 12345678n],
  ]);
  for (const mine of [0n, 1000000n]) {
    amounts.set("a", mine);
    const limited = describeDistribution(amounts, "a", false);
    assert.equal(limited.total, null);
    assert.equal(limited.rows, undefined);
    assert.equal(limited.ahead, 1);
    assert.equal(limited.mine, String(mine));
    assert.ok(!JSON.stringify(limited).includes("12345678"));
  }
});
