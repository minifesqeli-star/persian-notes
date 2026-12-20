import { test } from "node:test";
import assert from "node:assert/strict";
import { cell, newWeek, setGoals, tasksFor, when } from "../plan";
import { studyTrack, todayTrack } from "../studyTrack";
import type { Report, Version } from "../src/types";

function reported(key: string, done: boolean, version = "new"): Report {
  return {
    key,
    done,
    version,
    minutes: 20,
    tests: 3,
    note: "",
    subject: "",
    topic: "",
    at: "2026-12-19T13:00:00Z",
  };
}

test("daily track combines goals, breaks and timed activity without counting a break as study", () => {
  const plan = newWeek();
  plan.parts = [
    { id: "a", duration: 15 },
    { id: "b", duration: 40 },
  ];
  plan.cells["0_0"] = cell.parse({ categoryId: "rest" });
  plan.cells["0_1"] = cell.parse({ subject: "شیمی", testCount: 10 });
  setGoals(plan, 0, "مرور");
  const goal = tasksFor(plan)[0].key;
  const v: Version = { _id: "new", plan, at: "", inherited: { [goal]: "old" } };
  const reports = [
    reported(goal, true, "old"),
    reported("0_0", true),
    reported("0_1", false),
  ];
  const [day] = studyTrack(v, reports);
  assert.equal(day.count, 2);
  assert.equal(day.done, 1);
  assert.equal(day.minutes, 40);
  assert.equal(day.tests, 6);
  assert.equal(day.left, 7);
  assert.equal(day.next, "0_1");
  assert.equal(day.finished, false);
  assert.deepEqual(
    day.steps.map((s) => s.number),
    [1, 0, 2],
  );
  assert.equal(day.steps[2].range, "08:30 – 09:10");
  reports[2].done = true;
  assert.equal(studyTrack(v, reports)[0].finished, true);
  assert.equal(studyTrack(v, reports)[0].next, undefined);
  reports.push(reported(goal, false));
  assert.equal(studyTrack(v, reports)[0].next, goal);
});
test("empty, blocked and second-week days have independent status", () => {
  const plan = newWeek();
  plan.weeksCount = 2;
  setGoals(plan, 0, "مرور");
  setGoals(plan, 7, "مرور");
  plan.blocked = [0];
  const v = { _id: "new", plan, at: "" };
  const key = tasksFor(plan)[0].key;
  const days = studyTrack(v, [reported(key, true, "unrelated")]);
  assert.equal(days.length, 14);
  assert.equal(days[0].blocked, true);
  assert.equal(days[0].count, 0);
  assert.equal(days[1].finished, false);
  assert.equal(days[7].next, key);
  assert.equal(days[7].minutes, 0);
  assert.equal(days[7].done, 0);
});

test("today's path never falls back to another day, even across a week boundary", () => {
  const plan = newWeek();
  plan.weeksCount = 2;
  setGoals(plan, 0, "روز اول");
  setGoals(plan, 7, "هفته دوم");
  setGoals(plan, 13, "روز آخر");
  plan.blocked = [6];
  const version = { _id: "v", plan, at: "" };
  const path = (offset: number) =>
    todayTrack(version, [], when(plan.startDate, offset));
  assert.equal(path(-1), undefined);
  assert.equal(path(14), undefined);
  assert.equal(path(1)?.steps.length, 0);
  assert.equal(path(6)?.blocked, true);
  assert.equal(path(7)?.steps[0].task.topic, "هفته دوم");
  studyTrack(version, []).forEach((day, i) => assert.deepEqual(path(i), day));
});
