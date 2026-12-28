import { test } from "node:test";
import assert from "node:assert/strict";
import {
  beginPublicOffers,
  failPublicOffers,
  finishPublicOffers,
  initialPublicOfferState,
  publicOfferAt,
  readPublicOffers,
} from "../src/publicOfferState";

const sample = { tier: "base", amount: 1990000, days: 30, firstMonth: 1190000 };

test("an initial request is loading, not an empty catalogue", () => {
  assert.equal(initialPublicOfferState.status, "loading");
  assert.equal(initialPublicOfferState.checkedAt, null);
  assert.equal(publicOfferAt(initialPublicOfferState, "base").canSelect, false);
});

test("a fresh valid monthly price is selectable; other tiers stay unavailable", () => {
  const state = finishPublicOffers([sample], 1234);
  assert.equal(state.checkedAt, 1234);
  assert.equal(publicOfferAt(state, "base").offer?.firstMonth, 1190000);
  assert.equal(publicOfferAt(state, "base").canSelect, true);
  assert.equal(publicOfferAt(state, "smart").canSelect, false);
});

test("failed or pending refresh retains the last valid list without permitting selection", () => {
  const ready = finishPublicOffers([sample], 1234);
  for (const state of [beginPublicOffers(ready), failPublicOffers(ready)]) {
    assert.equal(state.checkedAt, 1234);
    assert.equal(publicOfferAt(state, "base").offer?.amount, 1990000);
    assert.equal(publicOfferAt(state, "base").stale, true);
    assert.equal(publicOfferAt(state, "base").canSelect, false);
  }
});

test("successful empty response really clears stale prices", () => {
  const state = finishPublicOffers([], 4321);
  assert.equal(state.status, "ready");
  assert.deepEqual(state.offers, []);
  assert.equal(publicOfferAt(state, "base").canSelect, false);
});

test("invalid or ambiguous prices never become selectable", () => {
  for (const input of [
    null, {}, [{ ...sample, amount: 0 }], [{ ...sample, amount: "1990000" }],
    [{ ...sample, amount: Infinity }], [{ ...sample, days: 0 }],
    [{ ...sample, firstMonth: 0 }], [{ ...sample, firstMonth: 2000000 }],
    [sample, sample], [{ ...sample, tier: "unknown" }],
  ]) {
    assert.throws(() => readPublicOffers(input));
  }
});

test("regular prices allow a null or omitted first-month price", () => {
  assert.equal(readPublicOffers([{ ...sample, firstMonth: null }])[0].firstMonth, null);
  assert.equal(readPublicOffers([{ tier: "smart", amount: 2490000, days: 30 }])[0].amount, 2490000);
});
