import { test } from "node:test";
import assert from "node:assert/strict";
import { firstMonthPrice, savedOfferPricing } from "../api/launchPricing";

test("published first month prices require matching monthly renewal prices", () => {
  assert.equal(
    firstMonthPrice({ tier: "base", amount: 1990000, days: 30 }),
    1190000,
  );
  assert.equal(
    firstMonthPrice({ tier: "smart", amount: 2490000, days: 30 }),
    1790000,
  );
  assert.equal(
    firstMonthPrice({ tier: "all", amount: 3490000, days: 30 }),
    2690000,
  );
  assert.equal(
    firstMonthPrice({ tier: "base", amount: 1990001, days: 30 }),
    null,
  );
  assert.equal(
    firstMonthPrice({ tier: "base", amount: 1990000, days: 15 }),
    null,
  );
  assert.equal(
    firstMonthPrice({ tier: "other", amount: 1990000, days: 30 }),
    null,
  );
});


test("admin shows saved renewal and applicable introductory amount separately", () => {
  const offer = { tier: "base", amount: 1990000, days: 30, enabled: true };
  assert.deepEqual(savedOfferPricing(offer), { status: "enabled", regular: 1990000, first: 1190000 });
  assert.deepEqual(savedOfferPricing({ ...offer, amount: 2100000 }), { status: "enabled", regular: 2100000, first: null });
  assert.deepEqual(savedOfferPricing({ ...offer, enabled: false }), { status: "disabled", regular: 1990000, first: null });
  assert.deepEqual(savedOfferPricing(undefined), { status: "unavailable", regular: null, first: null });
  assert.deepEqual(savedOfferPricing({ ...offer, amount: NaN }), { status: "unavailable", regular: null, first: null });
});
