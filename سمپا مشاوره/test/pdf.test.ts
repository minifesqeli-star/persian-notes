import { test } from "node:test";
import assert from "node:assert/strict";
import { printDays } from "../src/planPdf";
import { newWeek, blank, setGoals, cell } from "../plan";
test("single-sheet model includes goals and 196 distinct tasks in day order without empty placeholders", () => {
  const p = newWeek();
  setGoals(p, 0, "اول\nدوم");
  assert.deepEqual(printDays(p)[0].entries, ["□  اول", "□  دوم"]);
  assert.equal(printDays(p)[1].entries.length, 0);
  p.parts = Array.from({ length: 14 }, (_, i) => ({
    id: String(i),
    duration: 35,
  }));
  p.weeksCount = 2;
  for (let d = 0; d < 14; d++)
    for (let j = 0; j < 14; j++)
      p.cells[d + "_" + j] = cell.parse({
        subject: "زیست",
        topic: "درس " + d + "-" + j,
      });
  const days = printDays(p);
  assert.equal(days.length, 14);
  assert.equal(days.flatMap((d) => d.entries).length, 198);
  assert.equal(new Set(days.flatMap((d) => d.entries)).size, 198);
});
