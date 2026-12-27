import test from "node:test";
import assert from "node:assert/strict";
import { cell, newWeek, publishable, serial, sessions, times } from "../plan";
import { loadDay } from "../scheduling";
import { adaptivePlan, requestMinutes } from "../saie/adaptive";
import { loadSummary, konkurRequest } from "../saie/konkurPlan";
import { library } from "../saie/library";
import { availableExams } from "../saie/studyPack";
import {
  validateStrategicBatch,
  type StrategicPlanningInput,
} from "../saie/strategicPlanning";

function fixture(minutes = 420): StrategicPlanningInput {
  const plan = newWeek();
  plan.startDate = { year: 1405, month: 10, day: 5 };
  return {
    plan,
    scope: { kind: "week", day: 0, part: 0 },
    fromDay: 0,
    dailyCapacityMinutes: minutes,
    weeklyCapacityHours: 0,
    profile: {
      grade: 12,
      field: "experimental",
      level: "average",
      goal: "konkur",
    },
    topics: [],
  };
}
const exams = (b: StrategicPlanningInput) =>
  availableExams(12, b.profile.field!, "maz", serial(b.plan.startDate));
function run(
  b: StrategicPlanningInput,
  options: Partial<Parameters<typeof adaptivePlan>[1]> = {},
) {
  const before = structuredClone(b);
  const { input, result } = adaptivePlan(b, { text: "", weak: [], ...options });
  assert.deepEqual(b, before);
  assert.ok(result.items.length, result.warnings.join(" "));
  assert.equal(publishable(result.plan), "");
  assert.deepEqual(validateStrategicBatch(input, result.items), result.plan);
  for (let d = 0; d < 7; d++)
    assert.ok(loadDay(result.plan, d) <= b.dailyCapacityMinutes);
  return {
    input,
    result,
    rows: sessions(result.plan),
    totals: input.konkur ? loadSummary(result.plan, input.konkur) : undefined,
  };
}
test("a full entrance week funds practice, corrections and finals in all three fields", () => {
  for (const field of ["experimental", "math", "humanities"] as const) {
    const b = fixture();
    b.profile.field = field;
    b.profile.goal="balanced";
    const { rows, totals, result } = run(b, {
      target: exams(b)[0],
      examAnalysis: true,
      examAnalysisStart: 840,
    });
    assert.ok(totals && totals.days.length === 6);
    assert.ok(
      totals.average >= 75 && totals.average <= 120,
      field + " " + totals.average,
    );
    assert.equal(totals.missing, totals.days.reduce((n,d)=>n+Math.max(0,(d.kind==="recap"?65:75)-d.tests),0));
    if(totals.missing)assert.ok(result.warnings.some(w=>w.includes("حداقل هدف")));
    for (const d of totals.days) {
      assert.ok(d.finals >= 60 && d.finals <= 120);
      assert.ok(d.tests <= 120);
      assert.equal(
        d.tests,
        rows.filter((t) => t.day === d.day).reduce((n, t) => n + t.tests, 0),
      );
    }
    assert.ok(rows.some((t) => t.categoryId === "edu_test"));
    assert.ok(rows.some((t) => t.categoryId === "timed_test"));
    assert.ok(rows.some((t) => t.day < 5 && t.categoryId === "review_test"));
    assert.ok(rows.every((t) => !t.tests || t.duration >= t.tests * 2));
    const eve = rows.filter((t) => t.day === 5);
    assert.ok(eve.some((t) => t.categoryId === "textbook"));
    assert.ok(eve.some((t) => t.tests > 0 && t.categoryId === "review_test"));
    assert.ok(eve.every((t) => /جمع‌بندی|مرور/.test(t.topic)));
    assert.ok(
      eve.every((t) =>
        rows.some(
          (r) =>
            r.day < 5 &&
            r.subject === t.subject &&
            r.topic.split(" · ").at(-1) === t.topic.split(" · ").at(-1),
        ),
      ),
    );
    const friday = rows.filter((t) => t.day === 6);
    assert.equal(friday.length, 1);
    assert.equal(friday[0].categoryId, "exam_analysis");
    assert.equal(friday[0].duration, 180);
    assert.ok(times(result.plan, 6)[friday[0].part].start >= 840);
  }
});
test("no exam or later exam leaves all seven days open with level-appropriate volume", () => {
  const b = fixture(600);
  b.profile.goal="balanced";
  for (const target of [undefined, exams(b)[1]]) {
    const { totals, rows, input, result } = run(b, { target });
    assert.ok(totals && totals.days.length === 7);
    assert.ok(totals.average>=75&&totals.average<=120);
    assert.ok(
      totals.days.every((d) => d.kind === "regular" && d.finals === 120),
    );
    assert.equal(new Set(rows.map(r=>r.day)).size,7);
    assert.ok(rows.length<=56);
    assert.throws(() =>
      validateStrategicBatch(input, [...result.items, result.items[0]]),
    );
    const first = result.items.find((x) => x.op === "add" && x.tests > 0)!;
    const next = validateStrategicBatch(
      input,
      result.items.filter((x) => x !== first),
    );
    assert.ok(loadSummary(next, input.konkur!).average < totals.average);
  }
});
test("the day before an actual Friday exam supports a mock and feedback, including single-day scope", () => {
  const b = fixture();
  b.scope = { kind: "day", day: 5, part: 0 };
  for (const level of ["weak", "average", "strong"] as const) {
    b.profile.level = level;
    const { rows } = run(b, {
      target: exams(b)[0],
      text: "پنجشنبه آزمون نمونه",
    });
    assert.ok(rows.every((t) => t.day === 5));
    assert.ok(rows.some((t) => t.tests && t.topic.includes("آزمون نمونه")));
    assert.ok(rows.every(t=>t.categoryId!=="exam_analysis"||t.duration>=180));
    assert.ok(rows.filter(t=>t.tests>0).every(t=>t.duration>=t.tests*2));
  }
});
test("a dated exam in the case record also reserves its actual eve", () => {
  const b = fixture();
  const { totals, rows } = run(b, { examDate: "2027-01-01" });
  assert.equal(totals?.days.at(-1)?.kind, "recap");
  assert.ok(!rows.some((t) => t.day === 6));
});
test("explicit reading/finals days count in the denominator, blocked and unavailable days do not", () => {
  const b = fixture(480);
  b.plan.blocked = [0];
  b.availability = [{ day: 4, windows: [] }];
  const { totals, rows, result } = run(b, {
    text: "دوشنبه فقط مطالعه، سه‌شنبه نهایی",
  });
  assert.deepEqual(
    totals?.days.map((x) => x.day),
    [1, 2, 3, 5, 6],
  );
  assert.equal(totals?.targetDays,3);
  if(totals?.missing)assert.ok(result.warnings.some(w=>w.includes("حداقل هدف")));
  for (const d of [2, 3]) {
    assert.ok(rows.some((t) => t.day === d));
    assert.ok(rows.filter((t) => t.day === d).every((t) => !t.tests));
  }
  assert.equal(totals.average, Math.round((totals.total * 10) / 5) / 10);
});
test("a weekly budget, class and existing locked practice are charged before suggestions", () => {
  const b = fixture();
  b.plan.parts = Array.from({ length: 8 }, (_, i) => ({
    id: "p" + i,
    duration: 30,
  }));
  b.plan.cells["0_0"] = cell.parse({
    locked: true,
    subject: "زیست",
    topic: "تست قبلی",
    testCount: 24,
    duration: 60,
    categoryId: "timed_test",
  });
  b.plan.cells["1_0"] = cell.parse({
    locked: true,
    subject: "عربی",
    topic: "نهایی",
    duration: 90,
    categoryId: "textbook",
  });
  b.plan.busy = [{ day: 0, start: "09:00", end: "10:30" }];
  b.weeklyCapacityHours = 28;
  const { result, totals, rows } = run(b);
  assert.deepEqual(result.plan.cells["0_0"], b.plan.cells["0_0"]);
  assert.equal(totals?.days[1].finals, 90);
  assert.equal(
    totals?.total,
    rows.reduce((n, t) => n + t.tests, 0),
  );
  assert.ok(rows.reduce((n, t) => n + t.duration, 0) <= 28 * 60);
  assert.ok(totals?.missing);
  assert.ok(
    rows
      .filter((t) => t.day === 0 && !t.locked)
      .every((t) => times(result.plan, 0)[t.part].start >= 630),
  );
});
test("short days and explicit windows show a shortfall instead of inventing study time", () => {
  const short = run(fixture(60));
  assert.ok(short.totals?.missing && short.totals.shortFinals === 0);
  assert.ok(short.totals.average > 0);
  const mixed=fixture();mixed.profile.goal="balanced";
  const { rows, result, totals } = run(mixed, { text: "از ساعت ۱۶ تا ۱۹" });
  assert.ok(totals?.missing && totals.shortFinals === 0);
  for (const t of rows) {
    const slot = times(result.plan, t.day)[t.part];
    assert.ok(slot.start >= 16 * 60 && slot.end <= 19 * 60);
  }
  assert.equal(result.unplaced.length, 0);
  const recovery = run(fixture(), { recovery: true });
  assert.ok(recovery.rows.every((t) => t.duration <= 20));
  assert.ok(recovery.totals?.missing);
});
test("exact topic volumes, limited sources, and the difference between weekly and daily targets survive", () => {
  const b = fixture(540);
  assert.equal(requestMinutes("روزی ۱ ساعت نهایی، روزانه ۷ ساعت مطالعه"), 420);
  assert.ok(konkurRequest(b.profile, "روزی ۷ ساعت مطالعه"));
  const req = konkurRequest(b.profile, "روزانه ۱۰۰ تا ۱۵۰ تست");
  assert.equal(req?.low, 100);
  assert.equal(req?.high, 150);
  assert.equal(
    konkurRequest(
      b.profile,
      "روزی میانگین واسه دانش آموز متوسط ۱۰۰ الی ۱۵۰ تا تست",
    )?.low,
    100,
  );
  const exact = run(b, { text: "۱۲ تست از مبحث مشتق" });
  assert.equal(exact.totals, undefined);
  assert.equal(
    exact.rows.reduce((s, t) => s + t.tests, 0),
    12,
  );
  const daily = run(b, { text: "روزی ۱۲۰ تست", target: exams(b)[0] });
  assert.ok(daily.totals?.days.every((d) => d.tests <= 120));
  assert.ok(daily.totals?.days.some(d=>d.tests===120));
  if(daily.totals?.missing)assert.ok(daily.result.warnings.some(w=>w.includes("حداقل هدف")));
  const book = library.find(
    (t) =>
      t.grade === 12 &&
      t.fields.includes("experimental") &&
      t.subject.startsWith("زیست"),
  )!;
  const unit = book.units[1];
  const limited = run(b, {
    restricted: true,
    picks: [
      { subject: book.subject, origin: "انتخاب مشاور", bookId: book.id, unit },
    ],
    target: exams(b)[0],
  });
  assert.ok(
    limited.rows.every(
      (t) => t.subject === book.subject && t.topic.includes(unit),
    ),
  );
  assert.equal(
    run(b, { text: "فقط مطالعه کتاب وزارتی" }).rows.some((t) => t.tests > 0),
    false,
  );
  b.profile.goal = "finals";
  assert.equal(run(b).totals, undefined);
});
test("unused weekly time from a reading day reaches practice on other days", () => {
  const b = fixture();
  b.weeklyCapacityHours = 42;
  const { totals, rows } = run(b, { text: "دوشنبه فقط مطالعه" });
  assert.equal(totals?.days[2].tests, 0);
  assert.equal(totals?.days[2].finals, 120);
  assert.ok(totals&&totals.targetDays===6&&totals.total/6>=75&&totals.total/6<=120);
  assert.ok(rows.reduce((n, t) => n + t.duration, 0) <= 42 * 60);
});
test("Thursday alone reuses a known unit from this week without inventing scope", () => {
  const b = fixture();
  b.scope = { day: 5, kind: "day", part: 0 };
  b.plan.parts = Array.from({ length: 8 }, (_, i) => ({
    id: "p" + i,
    duration: 30,
  }));
  const book = library.find(
    (t) =>
      t.grade === 12 &&
      t.fields.includes("experimental") &&
      t.subject.startsWith("زیست"),
  )!;
  b.plan.cells["3_0"] = cell.parse({
    subject: book.subject,
    topic: book.units[1],
    categoryId: "textbook",
    locked: true,
  });
  const { rows } = run(b, { target: exams(b)[0] });
  assert.ok(
    rows
      .filter((t) => t.day === 5)
      .every(
        (t) => t.subject === book.subject && t.topic.includes(book.units[1]),
      ),
  );
});
