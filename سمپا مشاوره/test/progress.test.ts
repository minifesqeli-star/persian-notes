import test from "node:test";
import assert from "node:assert/strict";
import { metrics } from "../src/studyMetrics";
import { cell } from "../plan";
test("Tehran day boundaries and report edits do not inflate study streak", () => {
  const now = Date.parse("2026-03-03T20:31:00Z");
  const rows = [0, 1, 7, 30].map((d) => ({
    recorded: new Date(now - d * 86400000).toISOString(),
    at: new Date(now).toISOString(),
    minutes: 20,
    key: "",
    topic: "",
    subject: "",
    tests: 0,
    version: "",
    note: "",
    done: true,
  }));
  const stats = metrics(rows, now);
  assert.deepEqual(
    [stats.week, stats.before, stats.month, stats.previous, stats.streak],
    [40, 20, 60, 20, 2],
  );
});
test("lesson links only target Sampa Note editor pages", () => {
  assert.ok(
    cell.safeParse({ noteUrl: "https://sampanote.ir/editor/" + "a".repeat(24) })
      .success,
  );
  assert.equal(
    cell.safeParse({ noteUrl: "https://example.org/" }).success,
    false,
  );
});
test("missing and reported-zero days retain different evidence", () => {
  const now = Date.parse("2026-03-03T20:31:00Z");
  const report = {at: new Date(now).toISOString(), minutes: 0, key: "", topic: "", subject: "", tests: 0, version: "", note: "", done: false};
  const stats = metrics([report, {...report,at: new Date(now-2*86400000).toISOString(),minutes: 35}],now);
  assert.deepEqual(stats.reported.slice(0,4),[true,false,true,false]);
  assert.deepEqual(stats.totals.slice(0,4),[0,0,35,0]);
  assert.equal(stats.reportedWeek,2);
  assert.equal(stats.week,35);
  assert.equal(stats.streak,0);
});
