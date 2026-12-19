import { test } from "node:test";
import assert from "node:assert/strict";
import { newWeek, tasksFor } from "../plan";
import { insertGoals } from "../goalEditing";
import {
  batchGoals,
  interpret,
  overview,
  studySequence,
  convert,
} from "../coaching";
const line = "زیست دوازدهم فصل ۳ گفتار ۲، خیلی سبز، تست ۱۲۰ تا ۱۵۰، ۹۰ دقیقه";
test("natural goals and timed conversion count once", () => {
  const p = newWeek();
  insertGoals(p, 0, [line, "مرور شیمی"]);
  const c = interpret(line)!;
  assert.deepEqual(
    [c.subject, c.topic, c.source, c.duration, c.testCount],
    ["زیست", "گفتار 2", "خیلی سبز", 90, "31"],
  );
  const before = overview(p, 0, 60);
  assert.equal(before.unknown, 1);
  assert.equal(before.minutes, 90);
  assert.equal(before.tests, 31);
  convert(p, 0, p.goals![0][0].id, c);
  assert.deepEqual(overview(p, 0, 60), before);
  assert.equal(tasksFor(p).length, 2);
  assert.throws(() => convert(p, 0, p.goals![0][0].id, c));
});
test("batch copy, move and delete preserve original and unrelated rows", () => {
  const p = newWeek();
  insertGoals(p, 0, ["شیمی", "ریاضی", "زیست"]);
  const keys = p.goals![0].slice(0, 2).map((g) => "0:" + g.id);
  batchGoals(p, keys, "copy", 1);
  assert.notEqual(p.goals![0][0].id, p.goals![1][0].id);
  batchGoals(p, keys, "move", 2);
  assert.equal(p.goals![0].length, 1);
  batchGoals(
    p,
    keys.map((k) => "2" + k.slice(1)),
    "delete",
  );
  assert.equal(p.goals![2].length, 0);
  assert.equal(tasksFor(p).length, 3);
});
test("exam follow-up excludes holidays and full days", () => {
  const p = newWeek();
  p.blocked = [1];
  insertGoals(p, 2, Array(30).fill("a"));
  assert.deepEqual(
    studySequence(p, 0, "ریاضی").map((t) => t.day),
    [0, 3, 4],
  );
  assert.throws(() => studySequence(p, 5, "ریاضی"));
});
