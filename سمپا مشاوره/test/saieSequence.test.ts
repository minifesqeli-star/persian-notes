import test from "node:test";
import assert from "node:assert/strict";
import { cell, newWeek, publishable, serial, times } from "../plan";
import { adaptivePlan } from "../saie/adaptive";
import { availableExams } from "../saie/studyPack";
import {
  validateStrategicBatch,
  type StrategicPlanningInput,
} from "../saie/strategicPlanning";
import { requestWindow } from "../saie/studyClock";
import { loadDay } from "../scheduling";

function fixture(): StrategicPlanningInput {
  const plan = newWeek();
  plan.startDate = { year: 1405, month: 10, day: 5 };
  return {
    plan,
    scope: { kind: "week", day: 0, part: 0 },
    fromDay: 0,
    dailyCapacityMinutes: 60,
    weeklyCapacityHours: 0,
    profile: {
      grade: 12,
      field: "experimental",
      level: "average",
      goal: "balanced",
    },
    topics: [],
  };
}
function run(
  b: StrategicPlanningInput,
  text = "",
  options: Partial<Parameters<typeof adaptivePlan>[1]> = {},
) {
  const before = structuredClone(b);
  const { input, result: r } = adaptivePlan(b, { text, weak: [], ...options });
  assert.deepEqual(b, before);
  assert.ok(r.items.length, r.warnings.join(" "));
  assert.deepEqual(validateStrategicBatch(input, r.items), r.plan);
  assert.equal(publishable(r.plan), "");
  for (let d = 0; d < 7; d++)
    assert.ok(loadDay(r.plan, d) <= b.dailyCapacityMinutes);
  return { r, input };
}
test("every Saturday through Friday slot is available individually and across an open week", () => {
  const b = fixture();
  const { r } = run(b);
  assert.equal(new Set(r.items.map((t) => t.key.split("_")[0])).size, 7);
  for (let d = 0; d < 7; d++)
    for (const kind of ["day", "part"] as const) {
      b.scope = { day: d, part: 0, kind };
      assert.ok(run(b).r.items.every((x) => x.key.startsWith(d + "_")));
    }
});
test("Friday exam with insufficient capacity defers analysis; prior days rotate study, testing and recall", () => {
  const b = fixture(),
    target = availableExams(
      12,
      "experimental",
      "maz",
      serial(b.plan.startDate),
    )[0];
  const { r, input } = run(b, "", { target, examAnalysis: true, examAnalysisStart: 840 });
  const fri = r.items.filter((t) => t.key.startsWith("6_"));
  assert.equal(fri.length, 0);
  assert.ok(r.warnings.some(w => w.includes("۱۸۰ دقیقه")));
  assert.ok(r.evidence.some((t) => t.action === "learn"));
  assert.ok(r.evidence.some((t) => t.effort!.tests > 0));
  const index = r.evidence.findIndex((t) => t.action === "review");
  assert.ok(index >= 0);
  const parent = r.evidence.findIndex(
    (t) => t.id === r.evidence[index].sequence?.after,
  );
  assert.ok(parent >= 0);
  assert.ok(
    Number(r.items[index].key.split("_")[0]) -
      Number(r.items[parent].key.split("_")[0]) >=
      2,
  );
  assert.throws(() => validateStrategicBatch(input, [r.items[index]]), /مرحله/);
  b.plan.blocked = [6];
  assert.ok(
    run(b, "", { target, examAnalysis: true, examAnalysisStart: 840 }).r.items.every(
      (t) => !t.key.startsWith("6_"),
    ),
  );
});
test("mixed Persian instructions preserve textbook, exact test total, then spaced retrieval", () => {
  const { r } = run(
    fixture(),
    "کتاب وزارتی، ۱۲ تست از مبحث مشتق و مرور از ساعت ۱۶ تا ۱۹",
  );
  assert.equal(r.evidence[0].action, "learn");
  assert.equal(r.evidence.at(-1)?.action, "review");
  assert.ok(r.evidence.every((t) => t.topic === "مشتق"));
  assert.equal(
    r.evidence.reduce((n, x) => n + x.effort!.tests, 0),
    12,
  );
  for (const x of r.items) {
    const [day, part] = x.key.split("_").map(Number),
      time = times(r.plan, day)[part];
    assert.ok(time.start >= 960 && time.end <= 1140);
  }
});
test("per-topic quantities and time-limited partial work are explicit", () => {
  const b = fixture();
  const { r } = run(b, "۱۰ تست مشتق، ۸ تست تابع");
  for (const [unit, n] of [
    ["مشتق", 10],
    ["تابع", 8],
  ] as const)
    assert.equal(
      r.evidence
        .filter((t) => t.topic === unit)
        .reduce((a, t) => a + t.effort!.tests, 0),
      n,
    );
  b.scope = { kind: "day", day: 6, part: 0 };
  const short = run(b, "۵۰ تست از مبحث مشتق").r;
  assert.ok(short.warnings.some((w) => w.includes("تست درخواستی")));
  assert.ok(short.evidence.reduce((a, t) => a + t.effort!.tests, 0) < 50);
});
test("finals include textbook, full answers and marking without multiple-choice tests", () => {
  const b = fixture();
  b.profile.goal = "finals";
  const { r } = run(b);
  const titles = r.evidence.map((t) => t.taskTopic).join(" ");
  for (const s of ["کتاب درسی", "نهایی", "نمره‌گذاری"])
    assert.ok(titles.includes(s));
  assert.ok(r.evidence.every((t) => !t.effort!.tests));
  const study = run(b, "فقط مطالعه کتاب وزارتی").r;
  assert.ok(study.evidence.every((t) => t.sequence?.category === "textbook"));
});
test("free intervals respect classes, locks, daily gaps, and a requested morning window", () => {
  const b = fixture();
  b.scope = { kind: "day", day: 0, part: 0 };
  b.plan.parts = [
    { id: "p1", duration: 30 },
    { id: "p2", duration: 30 },
    { id: "p3", duration: 30 },
  ];
  b.plan.cells["0_0"] = cell.parse({
    locked: true,
    subject: "فیزیک",
    topic: "تمرین ثبت‌شده",
    categoryId: "textbook",
  });
  b.plan.busy = [{ day: 0, start: "08:30", end: "10:10" }];
  const { r } = run(b, "فقط شیمی");
  assert.deepEqual(r.plan.cells["0_0"], b.plan.cells["0_0"]);
  const [d, i] = r.items[0].key.split("_").map(Number);
  assert.ok(times(r.plan, d)[i].start >= 610);
  const early = run(fixture(), "از ساعت ۶:۳۰ تا ۸:۰۰").r;
  assert.equal(times(early.plan, 0)[0].start, 390);
  assert.throws(() => requestWindow("از ۲۳ تا ۲۵"), /ساعت/);
});
test("completed history cannot turn the whole week into review or override a named topic", () => {
  const b = fixture();
  b.topics = Array.from({ length: 24 }, (_, j) => ({
    id: "old-" + j,
    subject: "ریاضی",
    topic: j ? "درس گذشته " + j : "مشتق",
    action: "review",
    source: { kind: "reported", ref: "گزارش" },
    effort: { source: "reported", minutes: 25, tests: 3 },
  }));
  const { r } = run(b);
  assert.ok(r.evidence.filter((x) => x.source.kind === "reported").length <= 4);
  assert.ok(r.evidence.some((x) => x.action === "learn"));
  const named = run(b, "۱۲ تست از مبحث مشتق").r;
  assert.ok(named.evidence.every((x) => x.topic === "مشتق"));
  assert.equal(
    named.evidence.reduce((n, x) => n + x.effort!.tests, 0),
    12,
  );
});
