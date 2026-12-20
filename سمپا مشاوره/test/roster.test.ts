import { test } from "node:test";
import assert from "node:assert/strict";
import {
  rosterGroups,
  filteredRoster,
  initialFilters,
  type Person,
} from "../src/rosterModel";
import type { Student } from "../src/types";
import type { Pulse } from "../src/Insights";

const students = ["بهرام", "آوا", "زهرا", "سیاوش"].map(
  (name, i) => ({ name, student: String(i) }) as Student,
);
const now = Date.parse("2026-12-20T21:40:00Z");
const states: Pulse[] = [
  {
    student: "0",
    name: "بهرام",
    assigned: true,
    remaining: 2,
    pending: 1,
    unanswered: true,
    latest: new Date(now - 2 * 86400000).toISOString(),
    meeting: "2026-12-21T11:00:00Z",
  },
  {
    student: "1",
    name: "آوا",
    assigned: true,
    remaining: null,
    pending: 0,
    unanswered: true,
    meeting: "2026-12-20T23:00:00Z",
  },
  {
    student: "2",
    name: "زهرا",
    assigned: true,
    remaining: 5,
    pending: 7,
    drop: true,
    review: true,
    latest: new Date(now - 1000).toISOString(),
  },
];
const ids = (rows: Person[]) => rows.map((r) => r.s.student);

test("roster keeps unloaded profiles distinct from those with no plan", () => {
  const [all, urgent, active, meetings] = rosterGroups(students, states, now);
  assert.deepEqual(ids(all), ["0", "1", "2", "3"]);
  assert.deepEqual(ids(urgent), ["0", "1"]);
  assert.deepEqual(ids(active), ["0", "2"]);
  assert.deepEqual(ids(meetings), ["0", "1"]);
  assert.deepEqual(all[3].flags, []);
  assert.deepEqual(all[2].flags, ["افت نمره", "منتظر تحلیل"]);
});
test("follow-up dates respect Tehran midnight and the 48 hour threshold", () => {
  const [all] = rosterGroups(students, states, now);
  assert.deepEqual(all[0].flags, [
    "پیام بی‌پاسخ",
    "۲ روز بدون گزارش",
    "جلسه امروز",
  ]);
  assert.deepEqual(
    ids(filteredRoster(all, { ...initialFilters, issue: "جلسه امروز" })),
    ["0", "1"],
  );
  assert.deepEqual(
    ids(filteredRoster(all, { ...initialFilters, issue: "۲ روز بدون گزارش" })),
    ["0"],
  );
});
test("combined roster filters sort only matches and leave the default order intact", () => {
  const [all] = rosterGroups(students, states, now);
  assert.deepEqual(
    ids(
      filteredRoster(all, { order: "نزدیک‌ترین جلسه", issue: "پیام بی‌پاسخ" }),
    ),
    ["1", "0"],
  );
  assert.deepEqual(
    ids(filteredRoster(all, { order: "بیشترین فعالیت باز", issue: "" })),
    ["2", "0", "1", "3"],
  );
  assert.deepEqual(
    ids(filteredRoster(all, { order: "پایان برنامه", issue: "" })),
    ["1", "0", "2", "3"],
  );
  assert.equal(
    filteredRoster(all, { order: "نام دانش‌آموز", issue: "" })[0].s.name,
    "آوا",
  );
  assert.deepEqual(ids(filteredRoster(all, initialFilters)), [
    "0",
    "1",
    "2",
    "3",
  ]);
});
