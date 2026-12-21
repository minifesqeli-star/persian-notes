import { test } from "node:test";
import assert from "node:assert/strict";
import { firstMonthPrice } from "../api/launchPricing";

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
