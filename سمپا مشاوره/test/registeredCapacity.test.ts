import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeRegisteredCapacity } from "../registeredCapacity";
const coach = { uid: "a", active: true, capacity: 3, publicEligible: true };
test("legacy capacity excludes internal/unverified and inactive records", () => {
  assert.deepEqual(summarizeRegisteredCapacity([
    coach, { ...coach, uid: "b", publicEligible: false },
    { ...coach, uid: "c", publicEligible: undefined },
    { ...coach, uid: "d", active: false },
  ], [{ coach: "a", student: "one" }]), {
    eligibleRecordedCoaches: 1, nominalRemaining: 2,
    unverifiedActiveCoaches: 2, readyForSale: false,
  });
});
test("estimates count legacy assignments conservatively and never go negative", () => {
  assert.equal(summarizeRegisteredCapacity([coach], [
    { coach: "a", student: "one" }, { coach: "a", student: "one" },
    { coach: "a", student: "two" }, { coach: "a", student: "three" },
    { coach: "a", student: "four" },
  ]).nominalRemaining, 0);
});
test("duplicate or invalid coach ceilings are excluded, not sold", () => {
  assert.deepEqual(summarizeRegisteredCapacity([coach, coach, {
    ...coach, uid: "b", capacity: NaN,
  }], []), { eligibleRecordedCoaches: 0, nominalRemaining: 0,
    unverifiedActiveCoaches: 3, readyForSale: false });
});
