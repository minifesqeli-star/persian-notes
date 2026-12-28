import { normalize } from "./library";
import { latinDigits } from "./studyClock";
import { questionRate, quantityFor, durationFor, floorFive, studyBlockMinimum } from "./volumePolicy";
import type {
  StrategicPlanningInput,
  StrategicTopic,
} from "./strategicPlanning";

type Form =
  | "read"
  | "example"
  | "practice"
  | "timed"
  | "recall"
  | "written"
  | "paper"
  | "correct"
  | "retry";
type Goal = StrategicPlanningInput["profile"]["goal"];
const labels: Record<Form, string> = {
  read: "مطالعهٔ کتاب درسی (وزارتی) و نکته‌برداری",
  example: "حل مثال‌ها و تمرین‌های کتاب درسی",
  practice: "تست آموزشی و بررسی پاسخ",
  timed: "تست زمان‌دار و تصحیح",
  recall: "مرور فاصله‌دار و بازیابی بدون کتاب",
  retry: "حل دوبارهٔ تست‌های نشان‌دار",
  written: "پاسخ تشریحی به سؤالات نهایی",
  paper: "تمرین زمان‌دار نهایی با پاسخ کامل",
  correct: "تصحیح با راهنمای نمره‌گذاری و بازنویسی پاسخ",
};
const categories: Record<
  Form,
  NonNullable<StrategicTopic["sequence"]>["category"]
> = {
  read: "textbook",
  example: "textbook",
  practice: "edu_test",
  timed: "timed_test",
  recall: "review_book",
  retry: "review_test",
  written: "exam_time",
  paper: "exam_time",
  correct: "review_book",
};
export function studyIntent(text: string, goal: Goal) {
  const value = latinDigits(text).replace(/ي/g, "ی").replace(/ك/g, "ک");
  const noTest =
    /بدون\s*تست|تست\s*(?:نمی|نزن|نباش|نداشته)|(?:^|\s)0\s*تست/.test(value);
  const test = !noTest && /تست|چهارگزینه|کنکور/.test(value);
  const final = /نهایی|تشریحی|بارم|نمره‌گذاری/.test(value);
  const book =
    /کتاب\s*درسی|کتاب\s*وزارتی|وزارتی|متن کتاب|مطالعه|خوندن|خواندن|آموزش(?!ی)/.test(
      value,
    );
  const review = /مرور|جمع[ ‌]?بندی|بازیابی/.test(value);
  const count = Number(
    value.match(/(?:^|[^\d])(\d+)\s*(?:تا\s*)?تست/)?.[1] ??
      value.match(/تعداد\s*تست\s*[:：]?\s*(\d+)/)?.[1] ??
      0,
  );
  if (count > 500) throw Error("برای هر مبحث حداکثر ۵۰۰ تست درخواست کن.");
  return {
    book,
    review,
    final,
    test,
    noTest,
    count: noTest ? 0 : count,
    perUnit: /هر\s*(?:مبحث|درس|فصل|موضوع)/.test(value),
    timed: /زمان[ ‌]?دار|سرعتی/.test(value),
    onlyReview: review && !book && !test && !final,
    onlyWritten:
      final &&
      !book &&
      !test &&
      !review &&
      /تشریحی/.test(value) &&
      !/نهایی/.test(value),
    onlyBook: book && !test && !final && !review,
    onlyTest: test && !book && !final && !review && /تست/.test(value),
    goal:
      final && !test
        ? "finals"
        : test && !final
          ? "konkur"
          : final && test
            ? "balanced"
            : goal,
  } as const;
}
type Intent = ReturnType<typeof studyIntent>;
type Config = {
  intent: Intent;
  minutes: number;
  maxMinutes: number;
  days: number;
  slots: number;
  level: StrategicPlanningInput["profile"]["level"];
  weak: (s: string) => boolean;
  near: boolean;
  slow: boolean;
  competitive: boolean;
  quotas?: Map<string, number>;
};
function stages(topic: StrategicTopic, index: number, c: Config): Form[] {
  const i = c.intent,
    weak = c.weak(topic.subject) || c.level === "weak",
    strong = !weak && c.level === "strong";
  const timed = i.timed || strong || (c.competitive && !weak);
  if (i.onlyReview) return ["recall"];
  if (i.onlyWritten) return ["written"];
  if (i.onlyBook) return ["read", "example"];
  if (i.onlyTest) return [timed ? "timed" : "practice"];
  if (i.test || i.book || i.final || i.review) {
    const list: Form[] = [];
    if (i.book || (i.final && !i.test)) list.push("read");
    if (i.test) list.push(timed ? "timed" : "practice");
    if (i.final) list.push(i.timed ? "paper" : "written");
    if (i.review) list.push("recall");
    if (i.final) list.push("correct");
    return list;
  }
  if (i.goal === "finals")
    return c.slots === 1
      ? ["written"]
      : index % 2 === 0
        ? ["read", "written", "correct", "recall"]
        : ["paper", "correct", "recall"];
  if (i.noTest) return ["read", "example", "recall"];
  if (i.goal === "konkur") {
    if (c.slots === 1 || (c.days === 1 && c.near))
      return [timed ? "timed" : "practice"];
    if (weak || (index % 3 === 0 && !strong))
      return ["read", "practice", "recall"];
    return timed || c.near
      ? ["timed", "retry", "recall"]
      : ["practice", "recall", "timed"];
  }
  if (c.near && c.days === 1)
    return index % 2 === 0 ? ["recall"] : ["practice"];
  if (weak)
    return index % 2 === 0
      ? ["read", "practice", "recall"]
      : ["example", "written", "recall"];
  switch (index % 3) {
    case 0:
      return ["read", timed ? "timed" : "practice", "recall"];
    case 1:
      return ["written", "correct", "recall"];
    default:
      return [timed || c.near ? "timed" : "practice", "recall", "retry"];
  }
}
// Estimates include solving and checking. Explicit quantities are split into
// bounded sets, never copied to every course or replaced by an inferred total.
export function studySequence(seeds: StrategicTopic[], c: Config) {
  const { intent: i } = c;
  const result: StrategicTopic[] = [];
  const widths = seeds.length;
  let remaining = i.count;
  for (const [index, seed] of seeds.entries()) {
    const weak = c.weak(seed.subject) || c.level === "weak";
    const calculation = /ریاضی|حسابان|هندسه|فیزیک|شیمی|آمار|گسسته|اقتصاد/.test(
      seed.subject,
    );
    const forms = stages(seed, index, c);
    let parent: string | undefined,
      order = 0;
    let quota = c.quotas?.size
      ? (c.quotas.get(seed.id) ?? 0)
      : i.count
        ? i.perUnit
          ? i.count
          : Math.ceil(remaining / (widths - index))
        : 0;
    if (!i.perUnit) remaining -= quota;
    for (let form of forms) {
      let testing = ["practice", "timed", "retry"].includes(form);
      if (testing && i.count && !quota) continue;
      if (form === "recall" && parent && c.days < 3) continue;
      const perQuestion=questionRate(seed.subject,form==="timed",weak);
      const base = c.minutes;
      const target =
        form === "recall"
          ? Math.min(20, Math.ceil(base * 0.55))
          : form === "correct" || form === "retry"
            ? Math.ceil(base * 0.7)
            : form === "read" || form === "example"
              ? Math.min(45, base)
              : form === "paper" || form === "written"
                ? Math.min(60, base + 5)
                : Math.min(55, base + (calculation ? 5 : 0));
      const generic=normalize(seed.subject)==="مطالعه";
      const testWindow=generic?Math.min(c.minutes,c.maxMinutes):c.maxMinutes;
      let minutes = floorFive(Math.min(c.maxMinutes,c.slow?20:testing?150:60,Math.max(1,testing?testWindow:target)));
      if(!testing)minutes=floorFive(Math.min(c.maxMinutes,Math.max(minutes,studyBlockMinimum(c.maxMinutes))));
      if(minutes<5)continue;
      let batchSize=testing?(i.count?Math.floor(minutes/perQuestion):quantityFor(minutes,perQuestion)):0;
      if(testing&&batchSize<1){if(i.count)continue;form="recall";testing=false;batchSize=0;}
      if(generic&&testing&&!i.count){form="recall";testing=false;batchSize=0;minutes=floorFive(Math.min(c.minutes,minutes));}
      if(!testing)minutes=floorFive(Math.min(c.maxMinutes,Math.max(minutes,studyBlockMinimum(c.maxMinutes))));
      let left = testing && quota ? quota : 0;
      let batch = 0;
      do {
        const n = testing ? (left ? Math.min(batchSize, left) : batchSize) : 0;
        const duration = testing ? durationFor(n,perQuestion) : minutes;
        const id = order === 0 ? seed.id : seed.id + "-step-" + order;
        const action: StrategicTopic["action"] =
          form === "timed"
            ? "timed"
            : testing
              ? "test"
              : form === "recall"
                ? "review"
                : form === "written" || form === "paper" || form === "correct"
                  ? "written"
                  : "learn";
        const title =
          form === "recall" && !parent
            ? [
                "بازیابی نکات بدون کتاب",
                "مرور مثال‌های دشوار",
                "مرور نکات و خودسنجی",
              ][index % 3]
            : labels[form];
        const taskTopic =
          title +
          (batch || left > n
            ? " (بخش " + (batch + 1).toLocaleString("fa-IR") + ")"
            : "") +
          " · " +
          seed.topic;
        result.push({
          ...seed,
          id,
          action,
          taskTopic,
          sequence: {
            order,
            after: parent,
            gap:
              parent && form === "recall"
                ? 2
                : parent && c.days > 1 && form !== "correct" && !batch
                  ? 1
                  : 0,
            category: categories[form],
          },
          effort: {
            source: "estimate",
            minutes: duration,
            tests: n,
            ref: testing
              ? "زمان تخمینی حل و بررسی هر تست " +
                perQuestion.toLocaleString("fa-IR") +
                " دقیقه"
              : title,
          },
        });
        parent = id;
        order++;
        batch++;
        left -= n;
      } while (left > 0 && order < 30);
      if (order >= 30) break;
    }
  }
  return result.sort((a, b) => a.sequence!.order - b.sequence!.order);
}
export function explicitlyNamed(seeds: StrategicTopic[], text: string) {
  const named = seeds.filter((x) =>
    normalize(text).includes(normalize(x.topic)),
  );
  // Prefer the full topic when a title is contained in another (e.g. مشتق).
  return named.filter(
    (x) =>
      !named.some(
        (other) =>
          other !== x &&
          other.subject === x.subject &&
          other.topic.length > x.topic.length &&
          normalize(other.topic).includes(normalize(x.topic)),
      ),
  );
}

// Separate explicit per-topic quantities from a single total or "each".
export function topicQuotas(
  seeds: StrategicTopic[],
  text: string,
  intent: Intent,
) {
  const quotas = new Map<string, number>();
  if (!intent.count || intent.perUnit) return quotas;
  const parts = latinDigits(text)
    .split(/[،,؛\n]|\s+و\s+/)
    .filter((x) => /\d+\s*(?:تا\s*)?تست/.test(x));
  if (parts.length < 2) return quotas;
  for (const clause of parts) {
    const hits = explicitlyNamed(seeds, clause);
    const n = studyIntent(clause, intent.goal).count;
    if (hits.length !== 1 || !n || quotas.has(hits[0].id))
      throw Error(
        "تعداد هر مبحث را جدا بنویس، مثل «۱۰ تست مشتق، ۸ تست تابع» یا یک تعداد کل مشخص کن.",
      );
    quotas.set(hits[0].id, n);
  }
  return quotas;
}
