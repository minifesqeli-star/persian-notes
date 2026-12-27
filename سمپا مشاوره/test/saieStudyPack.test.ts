import test from "node:test";
import assert from "node:assert/strict";
import { newWeek, serial } from "../plan";
import { adaptivePlan } from "../saie/adaptive";
import {
  availableExams,
  examBooks,
  schoolBooks,
  requestedExam,
  identifyProvider,
} from "../saie/studyPack";
import {
  validateStrategicBatch,
  type StrategicPlanningInput,
} from "../saie/strategicPlanning";

const fields = ["experimental", "math", "humanities"] as const;
const grades = [10, 11, 12] as const;
const sample = (): StrategicPlanningInput => {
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
};
const empty = { text: "", weak: [] };
test("local pack separates school and entrance exam editions, calendar and numerical ranges", () => {
  const exams = fields.flatMap((field) =>
    grades.flatMap((grade) =>
      (["maz", "kanoon"] as const).flatMap((provider) =>
        availableExams(grade, field, provider, 0),
      ),
    ),
  );
  assert.equal(new Set(exams.map((e) => e.id)).size, 365);
  assert.equal(exams.filter((e) => e.references.length).length, 36);
  assert.equal(
    new Set(
      fields
        .flatMap((field) => schoolBooks("graduate", field))
        .map((b) => b.id),
    ).size,
    78,
  );
  assert.equal(
    new Set(
      fields
        .flatMap((field) => examBooks("graduate", field))
        .map((b) => b.bookCode),
    ).size,
    46,
  );
  assert.equal(availableExams("graduate", "math", "maz", 0).length, 0);
  assert.equal(identifyProvider("قلم چی"), "kanoon");
  assert.equal(identifyProvider("بدون ماز"), "");
  assert.equal(identifyProvider("ماز و کانون"), "");
});
test("date alone constrains all work, but does not insert an unconfirmed range", () => {
  const b = sample(),
    start = serial(b.plan.startDate);
  const [target, next] = availableExams(12, "experimental", "maz", start);
  assert.equal(target.day - start, 6);
  assert.equal(target.references.length, 0);
  assert.equal(
    availableExams(12, "experimental", "maz", target.day)[0].id,
    next.id,
  );
  const { input, result } = adaptivePlan(b, { ...empty, target });
  assert.ok(result.items.length);
  assert.ok(result.items.every((x) => Number(x.key.split("_")[0]) < 6));
  assert.deepEqual(validateStrategicBatch(input, result.items), result.plan);
  const without = adaptivePlan(b, { ...empty, target: next });
  assert.ok(without.result.evidence.every((t) => !t.id.startsWith("pick-")));
  const confirmed = adaptivePlan(b, {
    ...empty,
    target: next,
    picks: next.references,
    restricted: true,
  });
  assert.ok(confirmed.result.items.length);
  assert.ok(
    confirmed.result.evidence.every((t) =>
      next.references.some(
        (x) => x.subject === t.subject && x.unit === t.topic,
      ),
    ),
  );
  assert.deepEqual(
    validateStrategicBatch(confirmed.input, confirmed.result.items),
    confirmed.result.plan,
  );
  assert.equal(b.plan.parts.length, 0);
  b.profile.field = "humanities";
  assert.throws(
    () => adaptivePlan(b, { ...empty, picks: next.references }),
    /سازگار نیست/,
  );
});
test("all 54 grade, field, level and goal combinations fit in a single constrained part", () => {
  for (const grade of grades)
    for (const field of fields)
      for (const level of ["weak", "average", "strong"] as const)
        for (const goal of ["konkur", "finals"] as const) {
          const b = sample();
          b.profile = { grade, field, level, goal };
          b.scope = { kind: "part", day: 1, part: 0 };
          b.dailyCapacityMinutes = 16;
          const { input, result } = adaptivePlan(b, empty);
          assert.equal(result.items.length, 1, JSON.stringify(b.profile));
          const item = result.items[0];
          assert.ok(
            item.op === "add" && item.key === "1_0" && item.duration <= 16,
          );
          if(goal==="finals")assert.equal(item.tests,0);
          else if(item.tests)assert.equal(item.tests%5,0);
          else assert.equal(result.evidence[0].action,"review");
          assert.deepEqual(
            validateStrategicBatch(input, result.items),
            result.plan,
          );
        }
});
test("graduate, manual recovery, closed windows and weekly capacity", () => {
  const b = sample();
  b.profile.grade = "graduate";
  b.weeklyCapacityHours = 1;
  b.availability = [{ day: 0, windows: [] }];
  const { input, result } = adaptivePlan(b, { ...empty, recovery: true });
  assert.ok(result.items.length);
  assert.ok(
    result.items.every(
      (t) => !t.key.startsWith("0_") && t.op === "add" && t.duration <= 20,
    ),
  );
  assert.ok(
    result.items.reduce((n, t) => n + (t.op === "add" ? t.duration : 0), 0) <=
      60,
  );
  assert.deepEqual(validateStrategicBatch(input, result.items), result.plan);
  b.dailyCapacityMinutes = 0;
  assert.throws(() => adaptivePlan(b, empty), /سقف روزانه/);
});
test("Persian dates in coach briefs resolve only to that provider and day", () => {
  const exams = availableExams(
    12,
    "experimental",
    "maz",
    serial(sample().plan.startDate),
  );
  assert.equal(identifyProvider("ماز، مرور بدون تست"), "maz");
  assert.equal(requestedExam(exams, "ماز ۲۵ دی بدون تست")?.id, exams[1].id);
  assert.equal(requestedExam(exams, "ماز ١٤٠٥/١٠/٢٥")?.id, exams[1].id);
  assert.equal(requestedExam(exams, "ماز ۲۵ دی ۱۴۰۴"), null);
  assert.equal(requestedExam(exams, "آزمون ماز ۱۵ دی"), null);
  assert.equal(requestedExam(exams, "مرور روزی ۳۰ دقیقه"), undefined);
  const b = sample();
  b.profile.field = "humanities";
  assert.throws(
    () => adaptivePlan(b, { text: "فقط زیست", weak: [] }),
    /تطبیق ندارد/,
  );
});
test("each of the 36 provider/date/profile combinations can produce a restricted draft", () => {
  let combinations = 0;
  for (const grade of grades)
    for (const field of fields)
      for (const provider of ["maz", "kanoon"] as const) {
        const b = sample();
        b.profile = { ...b.profile, grade, field };
        for (const target of availableExams(
          grade,
          field,
          provider,
          serial(b.plan.startDate),
        ).filter((e) => e.references.length)) {
          const { input, result } = adaptivePlan(b, {
            ...empty,
            target,
            picks: target.references,
            restricted: true,
          });
          assert.ok(result.items.length);
          assert.ok(
            result.evidence.every((t) =>
              target.references.some(
                (r) =>
                  r.subject === t.subject &&
                  r.unit === t.topic &&
                  r.origin === t.source.ref,
              ),
            ),
          );
          assert.deepEqual(
            validateStrategicBatch(input, result.items),
            result.plan,
          );
          combinations++;
        }
      }
  assert.equal(combinations, 36);
});
