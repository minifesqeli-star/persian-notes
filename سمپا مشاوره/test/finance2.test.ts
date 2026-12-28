import { test } from "node:test";
import assert from "node:assert/strict";
import {
  allocation,
  pricing,
  refundedVat,
  incomeTax,
  taxPolicy,
  scenario1405,
} from "../economy/taxEngine";
import { eligibleTasks } from "../api/economy/financeReports";
const policy = {
  ...taxPolicy.parse({
    ...scenario1405,
    evidence: "sample only",
    status: "liable",
    effective: "2026-03-21T00:00:00.000Z",
    vatStart: "2026-03-21T00:00:00.000Z",
  }),
  _id: "a",
};
const at = Date.UTC(2026, 6, 1);
test("20 discounted or list-price inclusive orders and largest remainders conserve every toman", () => {
  const s = pricing(2490000n, 2490000n, at, policy),
    paid = BigInt(s.total) * 20n;
  const vat = BigInt(s.vat) * 20n;
  const r = allocation(paid, vat, 0n, { a: 2000000n, b: 3000000n });
  assert.equal(paid, 49800000n);
  assert.equal(vat, 4527280n);
  assert.equal(r.management + r.operations + r.advisors + vat, paid);
  assert.equal(r.gross.a + r.gross.b, r.advisors);
  assert.equal(r.value?.numerator, String(r.advisors * 1000000n));
  assert.equal(r.value?.denominator, "5000000");
  for (const [x, n] of [
    [r.net, 45272727n],
    [r.management, 13581818n],
    [r.operations, 2263636n],
    [r.advisors, 29427273n],
  ])
    assert(x >= n - 10n && x <= n + 10n);
});
test("no automatic VAT until liability and effective date; price change never revises an old quote", () => {
  for (const status of ["undetermined", "exempt"] as const)
    assert.equal(pricing(1000n, 900n, at, { ...policy, status }).vat, "0");
  const next = {
    ...policy,
    year: "1406",
    effective: "2027-03-21T00:00:00.000Z",
    pricing: "exclusive" as const,
    vatBps: "1200",
    _id: "b",
  };
  assert.equal(pricing(1200n, 1000n, at, next).total, "1000");
  const a = pricing(1200n, 1000n, at, policy);
  assert.equal(pricing(1200n, 1000n, Date.UTC(2027, 6, 1), next).total, "1120");
  assert.equal(a.total, "1000");
  assert.equal(a.vat, "91");
  assert.equal(a.discount, "200");
  assert.equal(refundedVat(a, 400n), 36n);
  assert.equal(refundedVat(a, 1000n), 91n);
  assert.throws(() => refundedVat(a, 1001n));
});
test("only approved period units participate and an empty pool is carried once", () => {
  const units = eligibleTasks(
    ["settled", "approved", "submitted", "approved"].map((status, i) => ({
      _id: String(i),
      scm: { q: "300" },
      status,
      frozen: i === 1,
    })),
  );
  assert.deepEqual(units, { q: 300n });
  const a = allocation(1000n, 0n, 100n, {});
  assert.equal(a.unallocated, 585n);
  assert.equal(a.value, null);
  const next = allocation(1000n, 0n, -100n, units, a.unallocated);
  assert.equal(next.gross.q, 1300n);
  assert.equal(next.management, 330n);
});
test("annual tax uses documented expense and approved compensation once; no fabricated brackets", () => {
  const p = {
    exemption: "280000000",
    brackets: [
      { until: "100000000", bps: "1500" },
      { until: null, bps: "2000" },
    ],
  };
  assert.equal(incomeTax(p, 300000000n, 10000000n, 10000000n).estimate, 0n);
  assert.equal(
    incomeTax(p, 450000000n, 10000000n, 10000000n).estimate,
    25000000n,
  );
  assert.equal(incomeTax(policy, 450000000n, 0n, 0n).estimate, null);
});
