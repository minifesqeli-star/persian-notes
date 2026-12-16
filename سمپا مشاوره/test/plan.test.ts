import { test } from "node:test";
import assert from "node:assert/strict";
import {
  blank,
  parseDate,
  when,
  sessions,
  times,
  publishable,
  schema,
} from "../plan";
test("Jalali weekdays, leap dates and part limits", () => {
  assert.equal(when(parseDate("۱۴۰۵/۹/۲۴")).caption, "سه‌شنبه 9/24");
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
  const item = { day: 0, part: 0, subject: "زیست", topic: "مرور", tests: 15 };
  const src = JSON.stringify([item]);
  const q = applyProposal(p, src);
  assert.equal(q.cells["0_0"].testCount, "15");
  assert.deepEqual(p.cells, {});
  assert.throws(() => applyProposal(q, src));
  p.blocked = [0];
  assert.throws(() => applyProposal(p, src));
});
