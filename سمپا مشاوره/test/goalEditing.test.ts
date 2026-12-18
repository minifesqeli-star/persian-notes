import { test } from "node:test";
import assert from "node:assert/strict";
import { newWeek, tasksFor, cell } from "../plan";
import {
  copyGoals,
  moveGoal,
  insertGoals,
  duplicateWeek,
} from "../goalEditing";
test("moving and sorting preserve identities, copying appends independent goals", () => {
  const p = newWeek();
  insertGoals(p, 0, ["شیمی", "ریاضی"]);
  const [a, b] = p.goals![0];
  moveGoal(p, 0, b.id, 0, a.id);
  assert.deepEqual(p.goals![0], [b, a]);
  moveGoal(p, 0, b.id, 1);
  copyGoals(p, 0, 1);
  assert.equal(p.goals![1][0].id, b.id);
  assert.notEqual(p.goals![1][1].id, a.id);
  assert.equal(tasksFor(p).length, 3);
});
test("full and blocked days reject transfers without losing source data", () => {
  const p = newWeek();
  insertGoals(p, 0, ["فیزیک"]);
  insertGoals(p, 1, Array(30).fill("زیست"));
  p.blocked = [2];
  const prev = structuredClone(p);
  for (const d of [1, 2, 7])
    assert.throws(() => moveGoal(p, 0, p.goals![0][0].id, d));
  assert.deepEqual(p, prev);
});
test("second week includes independent copies of both goals and timed work", () => {
  const p = newWeek();
  p.parts = [{ id: "1", duration: 30 }];
  p.cells["0_0"] = cell.parse({ subject: "شیمی" });
  insertGoals(p, 0, ["تست"]);
  duplicateWeek(p);
  assert.equal(p.weeksCount, 2);
  assert.notEqual(p.goals![7][0].id, p.goals![0][0].id);
  assert.deepEqual(p.cells["7_0"], p.cells["0_0"]);
  assert.throws(() => duplicateWeek(structuredClone(p)));
});
