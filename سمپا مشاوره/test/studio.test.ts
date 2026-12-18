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
