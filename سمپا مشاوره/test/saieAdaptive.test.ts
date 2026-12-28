import test from "node:test";
import assert from "node:assert/strict";
import { newWeek } from "../plan";
import { adaptivePlan, requestMinutes } from "../saie/adaptive";
import { library } from "../saie/library";
import {
  validateStrategicBatch,
  type StrategicPlanningInput,
} from "../saie/strategicPlanning";
const sample = (): StrategicPlanningInput => ({
  plan: newWeek(),
  scope: { kind: "week", day: 0, part: 0 },
  fromDay: 0,
  dailyCapacityMinutes: 60,
  weeklyCapacityHours: 0,
  profile: {
    grade: 12,
    field: "experimental",
    level: "weak",
    goal: "balanced",
  },
  topics: [],
});
test("empty week, no reports or calendar, import only after review", () => {
  const base = sample();
  const { result, input } = adaptivePlan(base, {
    text: "فقط زیست و شیمی، مرور، روزی ۶۰ دقیقه",
    weak: ["شیمی"],
  });
  assert.ok(result.items.length, JSON.stringify(result.unplaced.slice(0, 1)));
  assert.equal(result.evidence[0].subject, "شیمی");
  assert.ok(
    result.evidence.every(
      (t) =>
        /زیست|شیمی/.test(t.subject) &&
        t.action === "review" &&
        t.source.kind === "estimate",
    ),
  );
  assert.equal(base.plan.parts.length, 0);
  assert.deepEqual(validateStrategicBatch(input, result.items), result.plan);
  assert.equal(requestMinutes("روزی ۲ ساعت"), 120);
});
test("unknown profile, past and blocked days, weekly limit", () => {
  const b = sample();
  b.profile.grade = null;
  b.profile.field = null;
  b.plan.blocked = [2];
  b.fromDay = 2;
  b.weeklyCapacityHours = 1;
  const { result } = adaptivePlan(b, { text: "", weak: [] });
  assert.equal(result.items.length, 2);
  assert.ok(result.items.every((t) => Number(t.key.split("_")[0]) >= 3));
  b.plan.blocked = [2, 3, 4, 5, 6];
  assert.equal(adaptivePlan(b, { text: "", weak: [] }).result.items.length, 0);
});
test("all streams and grades have practice resources", () => {
  assert.equal(library.length, 78);
  for (const grade of [10, 11, 12] as const)
    for (const field of ["experimental", "math", "humanities"] as const) {
      const b = sample();
      Object.assign(b.profile, { grade, field });
      const { result } = adaptivePlan(b, { text: "تشریحی", weak: [] });
      assert.ok(result.items.length);
      assert.ok(
        result.evidence.every(
          (t) => t.action === "written" && t.effort?.tests === 0,
        ),
      );
    }
});
test("coach weekday, simulated low completion and no tests", () => {
  const b = sample();
  b.adaptation = {
    source: "test",
    sample: 10,
    completed: 3,
    plannedMinutes: 300,
    actualMinutes: 100,
  };
  const { input, result } = adaptivePlan(b, {
    text: "فقط شیمی تا سه‌شنبه، بدون تست",
    weak: [],
  });
  assert.ok(result.items.length);
  assert.ok(
    result.items.every(
      (t) =>
        t.op === "add" &&
        t.duration <= 20 &&
        !t.tests &&
        Number(t.key.split("_")[0]) <= 3,
    ),
  );
  assert.deepEqual(validateStrategicBatch(input, result.items), result.plan);
  assert.ok(result.warnings.some((w) => w.includes("برآورد ساده")));
});
