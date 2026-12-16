import { test } from "node:test";
import assert from "node:assert/strict";
import { csv, totals, normalize } from "../src/adminData";
test("ledger totals exclude unpaid and distinguish outstanding from settled", () => {
  const row = {
    student: "1",
    coach: "2",
    number: "1",
    tier: "base" as const,
    _id: "3",
    amount: 110,
    payout: 40,
    paid: true,
    at: "2026-01-02",
  };
  assert.deepEqual(
    totals([row, { ...row, settled: "2026-01-03" }, { ...row, paid: false }]),
    { income: 220, payout: 80, due: 40, net: 140 },
  );
  assert.equal(normalize("علي ۲"), normalize("علی2"));
  assert.ok(csv([["  =1", 'a"b']]).includes('"\'  =1","a""b"'));
});
