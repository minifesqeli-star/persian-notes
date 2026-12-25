import { test } from "node:test";
import assert from "node:assert/strict";
import { describeCoachService, isWorkingCoachCase } from "../coachServiceState";
import { rosterGroups } from "../src/rosterModel";
import type { Student } from "../src/types";
const current = { accountPresent: true, accountBlocked: false, profileComplete: true, currentTiers: ["base"], linkedEntitlement: false };
test("active paid and linked entitlements remain in active working queue", () => {
  assert.equal(describeCoachService(current), "active");
  assert.equal(describeCoachService({ ...current, currentTiers: [], linkedEntitlement: true }), "active");
  assert.equal(describeCoachService({ ...current, currentTiers: [] }), "limited");
  assert.equal(describeCoachService({ ...current, closed: true }), "archived");
  assert.equal(describeCoachService({ ...current, profileComplete: false }), "review");
  assert.equal(describeCoachService({ ...current, accountBlocked: true }), "review");
  assert.equal(describeCoachService({ ...current, currentTiers: ["unknown"] }), "review");
});
test("working and historical cohorts are separate with old API compatibility", () => {
  const students = [
    { student: "s1", name: "sample active", serviceState: "active" },
    { student: "s2", name: "sample limited", serviceState: "limited" },
    { student: "s3", name: "sample historic", serviceState: "archived" },
    { student: "s4", name: "sample review", serviceState: "review" },
    { student: "s5", name: "sample older API" },
  ] as Student[];
  const groups = rosterGroups(students, []);
  assert.deepEqual(groups[0].map((p) => p.s.student), ["s1", "s5"]);
  assert.deepEqual(groups[4].map((p) => p.s.student), ["s2", "s3", "s4"]);
  assert.equal(isWorkingCoachCase(undefined), true);
});
