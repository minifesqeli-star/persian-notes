import { test } from "node:test";
import assert from "node:assert/strict";
import { blank, cell, sessions } from "../plan";
import {
  advance,
  rectangle,
  shift,
  lockedChange,
  splitMerge,
} from "../editing";
test("rectangle, locked moves, ranges and split totals", () => {
  const p = blank();
  p.cells["0_0"] = cell.parse({
    subject: "زیست",
    testsRange: "1 تا 30",
    locked: true,
    testCount: 31,
  });
  assert.equal(advance(p.cells["0_0"], 1).testsRange, "31 تا 60");
  assert.equal(rectangle("0_0", "2_2", p).length, 9);
  const next = structuredClone(p);
  shift(next, ["0_0"], "1_0", true);
  assert.ok(lockedChange(p, next));
  splitMerge(next, ["1_0", "1_1"], true);
  assert.equal(
    sessions(next).reduce((n, t) => n + t.tests, 0),
    31,
  );
});
import { times, conflicts } from "../plan";
test("per-day limits, fixed collisions and floating tasks", () => {
  const p = blank();
  p.days = { 0: { start: "09:00", limit: 2, gap: 5, capacity: 180 } };
  p.cells["0_0"] = cell.parse({ duration: 90, subject: "a" });
  p.cells["0_1"] = cell.parse({ fixed: "10:00", subject: "b" });
  assert.equal(times(p, 0)[0].end, 630);
  assert.ok(conflicts(p, 0, 1) && conflicts(p, 0, 2));
  p.cells["0_1"].floating = true;
  assert.ok(!conflicts(p, 0, 1));
});
import { quick } from "../quick";
test("Persian dictation preserves inclusive ranges and topic", () => {
  const c = quick(
    "زیست دوازدهم فصل ۲ گفتار ۳ خیلی سبز تست ۱۲۰ تا ۱۵۰ ۹۰ دقیقه",
    [],
  );
  assert.equal(c.testCount, "31");
  assert.equal(c.duration, 90);
  assert.equal(c.topic, "گفتار 3");
});
import { distribute, volume } from "../scheduling";
test("volume keeps inclusive ranges, skips holidays and reports missing minutes", () => {
  const p = blank();
  p.blocked = [0];
  const items = volume(cell.parse({ subject: "a", duration: 60 }), 65, 30, 7);
  assert.equal(items[2].testsRange, "67 تا 71");
  const r = distribute(p, items, 0, 3, 60, "balanced");
  assert.equal(r.missing, 60);
  assert.equal(sessions(r.p).length, 2);
  assert.equal(sessions(p).length, 0);
});
import { scheduleReviews, reviewQueue } from "../scheduling";
test("review links are idempotent and out-of-range reminders stay pending", () => {
  const p = blank();
  p.cells["0_0"] = cell.parse({
    subject: "a",
    chain: "id",
    offsets: [1, 3, 14],
  });
  const q = scheduleReviews(p, 100);
  assert.equal(reviewQueue(q).length, 1);
  assert.equal(sessions(scheduleReviews(q, 100)).length, 3);
});
import { warnings } from "../quality";
test("capacity, heavy blocks and overlapping ranges", () => {
  const p = blank();
  for (let i = 0; i < 3; i++)
    p.cells["0_" + i] = cell.parse({
      subject: "ریاضی",
      testsRange: i ? "۲ تا ۸" : "1 تا 4",
    });
  assert.equal(warnings(p, 100, []).length, 4);
});
import { diff, remaining } from "../revisions";
test("partial catch-up and revision comparison", () => {
  const p = blank();
  p.cells["0_0"] = cell.parse({
    subject: "a",
    duration: 60,
    testsRange: "۱ تا ۵۰",
    testCount: 50,
  });
  const q = structuredClone(p);
  q.cells["0_0"] = remaining(q.cells["0_0"], {
    tests: 32,
    minutes: 40,
  } as import("../src/types").Report);
  assert.equal(q.cells["0_0"].testsRange, "33 تا 50");
  assert.equal(diff(p, q).length, 1);
});
import { propose } from "../suggestions";
test("assistant cannot move locked work or exceed daily limits", () => {
  const p = blank();
  p.cells["0_0"] = cell.parse({ subject: "a", locked: true });
  assert.throws(() => propose(p, [{ op: "move", key: "0_0", to: "1_0" }], 180));
  const item = {
    op: "add" as const,
    key: "1_0",
    subject: "زیست",
    topic: "b",
    duration: 90,
    tests: 10,
  };
  assert.throws(() => propose(p, [item], 60));
  assert.equal(sessions(propose(p, [item], 100)).length, 2);
});
import { calendar } from "../calendar";
import { parseDate } from "../plan";
test("calendar uses Tehran local time and floating dates without sensitive identifiers", () => {
  const p = blank("private");
  p.startDate = parseDate("1404/1/1");
  p.cells["0_0"] = cell.parse({ subject: "a", topic: "b\nc" });
  p.cells["1_0"] = cell.parse({ subject: "d", floating: true });
  const ics = calendar(p);
  assert.match(ics, /DTSTART:20250321T043000Z/);
  assert.match(ics, /VALUE=DATE:20250322/);
  assert.ok(!ics.includes("private"));
});
test("fixed end follows its own start", () => {
  const p = blank();
  p.cells["0_0"] = cell.parse({ fixed: "16:00", duration: 45, subject: "a" });
  assert.equal(times(p, 0)[0].end, 1005);
});
import {
  newWeek,
  setGoals,
  saturday,
  when,
  tasksFor,
  schema,
  publishable,
} from "../plan";
test("goals need no periods and preserve existing identifiers across edits", () => {
  const p = newWeek();
  assert.equal(p.parts.length, 0);
  for (let d = 0; d < 7; d++)
    assert.deepEqual(saturday(when(p.startDate, d)), p.startDate);
  assert.ok(when(p.startDate).caption.startsWith("شنبه"));
  assert.ok(when(p.startDate, 6).caption.startsWith("جمعه"));
  setGoals(p, 1, "درس اول\nدرس دوم");
  const key = tasksFor(p)[1].key;
  setGoals(p, 1, "درس دوم\nدرس سوم");
  assert.equal(tasksFor(schema.parse(p))[0].key, key);
  assert.equal(publishable(p), "");
});
