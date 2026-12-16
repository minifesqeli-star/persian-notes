import { test } from "node:test";
import assert from "node:assert/strict";
import { blank } from "../plan";
import { gridPages } from "../src/planPdf";
test("every visible part appears once per week in balanced PDF pages", () => {
  for (const weeksCount of [1, 2] as const)
    for (let n = 1; n <= 14; n++) {
      const p = {
        ...blank(),
        weeksCount,
        parts: Array.from({ length: n }, (_, i) => ({
          duration: 45,
          id: "p" + i,
        })),
      };
      const pages = gridPages(p);
      assert.equal(pages.length, weeksCount * Math.ceil(n / 7));
      for (let i = 0; i < weeksCount; i++) {
        const parts = pages
          .filter((page) => page.week === i)
          .flatMap(({ from, to }) =>
            Array.from({ length: to - from }, (_, j) => j + from),
          );
        assert.deepEqual(
          parts,
          p.parts.map((_, j) => j),
        );
      }
      assert.ok(pages.every((v) => v.to - v.from <= 7));
    }
});
