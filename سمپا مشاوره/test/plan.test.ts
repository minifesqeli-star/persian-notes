import { test } from "node:test";
import assert from "node:assert/strict";
import {
  blank,
  newWeek,
  setGoals,
  timingIssue,
  scheduleError,
  cell,
  parseDate,
  when,
  sessions,
  times,
  publishable,
  schema,
} from "../plan";
test("Jalali weekdays, leap dates and part limits", () => {
  assert.equal(when(parseDate("۱۴۰۵/۹/۲۴")).caption, "سه‌شنبه ۹/۲۴");
  assert.equal(when(parseDate("1403/12/30"), 1).year, 1404);
  assert.throws(() => parseDate("1405/12/30"));
  const p = blank();
  assert.equal(times(p)[5].start, 960);
  p.parts[9].duration = 360;
  assert.match(publishable(p), /نیمه/);
});
test("legacy import ignores hidden cells in computed totals", () => {
  const p = schema.parse({
    ...blank(),
    blocked: undefined,
    cells: {
      "0_0": { subject: "زیست", testCount: "۱۲ تست" },
      "9_2": { subject: "شیمی" },
    },
  });
  assert.equal(sessions(p)[0].tests, 12);
  p.weeksCount = 1;
  assert.equal(sessions(p).length, 1);
  p.blocked = [0];
  assert.equal(sessions(p).length, 0);
});
test("AI proposal is data, never overwrites a planned part or holiday", async () => {
  const { applyProposal } = await import("../api/advisor");
  const p = blank();
  p.days = {0:{start:"08:00",limit:8,capacity:240,gap:15}};
  const item = { day: 0, part: 0, subject: "زیست", topic: "مرور", tests: 15 };
  const src = JSON.stringify([item]);
  const q = applyProposal(p, src);
  assert.equal(q.cells["0_0"].testCount, "15");
  assert.deepEqual(p.cells, {});
  assert.throws(() => applyProposal(q, src));
  p.blocked = [0];
  assert.throws(() => applyProposal(p, src));
});
test("school hours prevent publishing and catch-up skips occupied times", async () => {
  const { catchUp } = await import("../plan");
  const p = blank();
  p.busy = [{ day: 0, start: "08:15", end: "09:15" }];
  const task = {
    subject: "شیمی",
    topic: "مرور",
    categoryId: "review_book",
    testCount: "0",
  };
  const q = catchUp(p, [task], 0);
  assert.equal(q.plan.cells["0_1"].subject, task.subject);
  assert.equal(publishable(q.plan), "");
  p.cells["0_0"] = task;
  assert.match(publishable(p), /تداخل/);
});
test("midnight is a valid end, never a start or a 27:30 clock", () => {
  const p = blank();
  p.parts = p.parts.slice(0, 1);
  p.morningStart = "23:00";
  p.cells["0_0"] = cell.parse({ subject: "زیست" });
  assert.equal(times(p)[0].range, "23:00 – 24:00");
  assert.equal(publishable(p), "");
  p.cells["0_0"].duration = 61;
  assert.match(scheduleError(p), /۲۴:۰۰/);
  p.cells["0_0"].duration = 270;
  assert.doesNotMatch(times(p, 0)[0].range, /27:30/);
  assert.match(publishable(p), /نیمه/);
  p.cells["0_0"].floating = true;
  assert.equal(scheduleError(p), "");
});
test("empty trailing parts, fixed times and custom day limits respect midnight", () => {
  const p = blank();
  p.cells["0_0"] = cell.parse({ subject: "زیست" });
  p.parts[9].duration = 360;
  assert.match(scheduleError(p), /عمومی/);
  p.parts[9].duration = 60;
  p.days = { 8: { start: "23:00", limit: 2, gap: 10, capacity: 120 } };
  assert.match(scheduleError(p), /نیمه/);
  p.days[8].limit = 1;
  assert.equal(scheduleError(p), "");
  p.cells["8_0"] = cell.parse({ subject: "ریاضی", fixed: "23:01" });
  assert.match(scheduleError(p), /نیمه/);
  p.blocked = [8];
  assert.equal(scheduleError(p), "");
});
test("timing hints point to the template, day or colliding part without flagging goals", () => {
  const p = newWeek();
  setGoals(p, 0, "زیست ۹۰ دقیقه");
  assert.equal(timingIssue(p), null);
  p.parts = blank().parts.slice(0, 6);
  p.eveningStart = "23:30";
  assert.deepEqual(timingIssue(p), {
    kind: "overflow",
    day: null,
    part: 5,
    message: scheduleError(p),
  });
  p.eveningStart = "23:00";
  assert.equal(timingIssue(p), null);
  p.days = { 2: { start: "23:00", limit: 2, gap: 10, capacity: 120 } };
  assert.deepEqual(timingIssue(p), {
    kind: "overflow",
    day: 2,
    part: 1,
    message: scheduleError(p),
  });
  p.days[2].start = "08:00";
  p.cells["2_1"] = cell.parse({ subject: "شیمی" });
  p.busy.push({ day: 2, start: "09:00", end: "10:00" });
  assert.deepEqual(timingIssue(p), {
    kind: "conflict",
    day: 2,
    part: 1,
    message: publishable(p),
  });
  p.cells["2_1"].fixed = "10:00";
  assert.equal(timingIssue(p), null);
  assert.equal(publishable(p), "");
});
