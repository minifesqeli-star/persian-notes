import { sessions, serial, type Plan } from "../plan";
import { scopeSlots, calendarScopeWeeks } from "../plannerScope";
import { loadDay } from "../scheduling";
import { latinDigits } from "./studyClock";
import { normalize } from "./library";
import { studyIntent } from "./studySequence";
import { studyVolumeBands, questionRate, durationFor, floorFive, studyBlockMinimum, courseKey } from "./volumePolicy";
import type {
  StrategicPlanningInput,
  StrategicPlanningResult,
  StrategicTopic,
} from "./strategicPlanning";

export const KONKUR_DEFAULT_MINUTES = 420;
export const KONKUR_WEEK_LIMIT = 56;
type Kind = "regular" | "reading" | "finals" | "recap";
export type StudyDay = { day: number; kind: Kind };
export type KonkurPolicy = {
  days: StudyDay[];
  low: number;
  high: number;
  mock: boolean;
  explicit?: boolean;
  /** Hybrid includes dedicated finals; pure Konkur uses non-final study support instead. */
  includeFinals?: boolean;
};
type Profile = StrategicPlanningInput["profile"];
type Category = NonNullable<StrategicTopic["sequence"]>["category"];
const weekdays = [
  "شنبه",
  "یکشنبه",
  "دوشنبه",
  "سهشنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه",
];
const nameOf = (p: Plan, d: number) =>
  weekdays[(serial(p.startDate) + 2 + d) % 7];
export function beforeFridayExam(
  plan: Plan,
  day: number,
  examDay: number | null,
) {
  return (
    nameOf(plan, day) === "پنجشنبه" &&
    examDay === serial(plan.startDate) + day + 1
  );
}
const dayClause =
  /(?:^|[\s،؛,])(یکشنبه|دوشنبه|سه[ ‌]?شنبه|چهارشنبه|پنج[ ‌]?شنبه|جمعه|شنبه)\s+(?:فقط\s*)?(مطالعه(?:‌ی|ٔ)?(?:\s*خالی)?|کتاب\s*درسی|نهایی|تشریحی|جمع[ ‌]?بندی|آزمون\s*نمونه)/g;
const dailyAmount =
  /(?:روزی|روزانه|هر\s*روز|میانگین(?:\s*روزانه)?)\s*(?:میانگین\s*)?(?:(?:برای|واسه)\s*دانش[ ‌]*[اآ]موز\s*متوسط\s*)?(?:حداقل\s*|بین\s*)?(\d{1,3})(?:\s*(?:تا|الی|–|-)\s*(\d{1,3}))?\s*(?:تا\s*)?تست/;
export function konkurRequest(
  profile: Pick<Profile, "level" | "goal">,
  text: string,
  capacity = 0,
) {
  const value = latinDigits(text).replace(/ي/g, "ی").replace(/ك/g, "ک");
  const overrides = new Map<string, Kind>();
  const rest = value.replace(dayClause, (_, name, activity) => {
    overrides.set(
      normalize(name),
      /نهایی|تشریحی/.test(activity)
        ? "finals"
        : /جمع|آزمون/.test(activity)
          ? "recap"
          : "reading",
    );
    return " ";
  });
  const amount = rest.match(dailyAmount);
  const brief = rest.replace(dailyAmount, " ");
  const intent = studyIntent(
    brief.replace(/(ساعت|دقیقه)\s+مطالعه/g, "$1"),
    profile.goal,
  );
  // A per-unit or single total, or an explicit one-purpose assignment, wins.
  if (
    (profile.level === "unknown" && !amount) ||
    !(
      profile.goal === "konkur" ||
      /کنکور/.test(brief) ||
      ((amount || capacity >= 120) && profile.goal === "balanced")
    ) ||
    (intent.goal === "finals" &&
      !amount &&
      !/کنکور|روزی|ساعت|دقیقه/.test(brief)) ||
    intent.count ||
    intent.noTest ||
    intent.onlyWritten ||
    /فقط\s*(?:مرور|مطالعه|نهایی|تشریحی|کتاب|تست)/.test(brief) ||
    (intent.onlyBook && !amount) ||
    (intent.onlyReview && !/پنج[ ‌]?شنبه|آزمون/.test(brief))
  )
    return;
  const band=profile.level==="unknown"?undefined:studyVolumeBands[profile.level];
  const low = amount ? Number(amount[1]) : band?.[0] ?? 0;
  const high = amount ? Number(amount[2] || amount[1]) : band?.[1] ?? 0;
  if (!low || high < low || high > 500) return;
  return {
    low,
    high,
    overrides,
    brief,
    explicit: !!amount,
    includeFinals: profile.goal==="balanced"||intent.final,
    mock: /آزمون\s*(?:نمونه|شبیه)|نمونه\s*آزمون/.test(value),
  };
}
export function makePolicy(
  req: NonNullable<ReturnType<typeof konkurRequest>>,
  plan: Plan,
  days: number[],
  examDay: number | null,
): KonkurPolicy {
  return {
    low: req.low,
    high: req.high,
    mock: req.mock,
    explicit: req.explicit,
    includeFinals: req.includeFinals,
    days: days.map((day) => {
      const name = nameOf(plan, day);
      const eve = beforeFridayExam(plan, day, examDay);
      return {
        day,
        kind: req.overrides.get(name) ?? (eve ? "recap" : "regular"),
      };
    }),
  };
}
function dayTotals(p: Plan, day: number) {
  let tests = 0,
    finals = 0,
    study = 0;
  for (const t of sessions(p)) {
    if (t.day !== day || ["rest","exam_analysis"].includes(t.categoryId)) continue;
    tests += t.tests;
    if(!t.tests)study+=t.duration;
    if (
      !t.tests &&
      /نهایی|تشریحی|بارم|راهنمای نمره/.test(t.topic + " " + t.subject)
    )
      finals += t.duration;
  }
  return { tests, finals, study, minutes: loadDay(p, day) };
}
export function loadSummary(p: Plan, policy: KonkurPolicy) {
  const days = policy.days.map((d) => ({ ...d, ...dayTotals(p, d.day) }));
  const total = days.reduce((s, d) => s + d.tests, 0);
  const targetDays=days.filter(d=>d.kind==="regular"||d.kind==="recap");
  const targetFor=(d:StudyDay)=>d.kind==="recap"&&!policy.explicit?floorFive(policy.low*.9):policy.low;
  return {
    days,
    total,
    average: days.length ? Math.round((total / days.length) * 10) / 10 : 0,
    missing: targetDays.reduce((n,d)=>n+Math.max(0,targetFor(d)-d.tests),0),
    targetDays:targetDays.length,
    reached:targetDays.filter(d=>d.tests>=targetFor(d)).length,
    shortFinals: days.filter((d) => (policy.includeFinals!==false||d.kind==="reading"||d.kind==="finals")&&d.finals < 60).length,
  };
}
function fairMinutes(limits: number[], budget: number) {
  if (!Number.isFinite(budget)) return limits;
  const result = limits.map(() => 0);
  const ordered = limits
    .map((n, i) => ({ n, i }))
    .filter((x) => x.n > 0)
    .sort((a, b) => a.n - b.n);
  for (const [index, { n, i }] of ordered.entries()) {
    result[i] = Math.min(n, Math.floor(budget / (ordered.length - index)));
    budget -= result[i];
  }
  return result;
}
type DayConfig = {
  input: StrategicPlanningInput;
  first: StrategicPlanningResult;
  policy: KonkurPolicy;
  seeds: StrategicTopic[];
  finals: StrategicTopic[];
  weak: (s: string) => boolean;
  slow: boolean;
  forceCompact?:boolean;
};
export function buildKonkurTopics(config: DayConfig): StrategicTopic[] {
  const { first, policy } = config;
  if(config.forceCompact)return allocate(config,true);
  const preferred = allocate(config, false);
  const tests = (tasks: StrategicTopic[]) =>
    tasks.reduce((n, t) => n + (t.effort?.tests ?? 0), 0);
  // Try the real mix of subjects at their own solving and feedback rates.
  // If needed, use the lower end of the finals range on regular days, but
  // only when this actually buys more feasible practice.
  const deficit=(tasks:StrategicTopic[])=>policy.days.reduce((n,d)=>{
    if(d.kind==="reading"||d.kind==="finals")return n;
    const target=d.kind==="recap"&&!policy.explicit?floorFive(policy.low*.9):policy.low;
    const count=dayTotals(first.plan,d.day).tests+tasks.filter(t=>t.sequence?.onDay===d.day).reduce((a,t)=>a+(t.effort?.tests??0),0);
    return n+Math.max(0,target-count);
  },0);
  if(!deficit(preferred))return preferred;
  const compact = allocate(config, true);
  return deficit(compact)<deficit(preferred)||deficit(compact)===deficit(preferred)&&tests(compact)>tests(preferred)?compact:preferred;
}
function allocate(
  { input, first, policy, seeds, finals, weak, slow }: DayConfig,
  needsCatchUp: boolean,
) {
  if (!seeds.length || !policy.days.length) return [];
  const p = first.plan;
  const minStudy=studyBlockMinimum(input.dailyCapacityMinutes);
  const week = calendarScopeWeeks(p).find((w) =>
    w.days.includes(input.scope.day),
  );
  const fraction = 1 - first.adaptation.reserveRatio;
  const weekBudget =
    input.weeklyCapacityHours > 0
      ? Math.max(
          0,
          Math.floor(input.weeklyCapacityHours * 60 * fraction) -
            (week?.days || []).reduce((n, d) => n + loadDay(p, d), 0),
        )
      : Infinity;
  const free = scopeSlots(p, input.scope, input.fromDay);
  const spans = policy.days.map(({ day }) => {
    const dayCap = first.capacity.find((d) => d.day === day);
    const minutes = dayCap?.cap
      ? dayCap.cap - dayCap.reserved - loadDay(p, day)
      : 0;
    const slots = Math.min(8, free.filter((s) => s.day === day).length);
    const windows = input.availability?.find((a) => a.day === day)?.windows;
    const gap = p.days?.[day]?.gap ?? p.breakMinutes;
    const span = windows
      ? windows.reduce((n, w) => n + w.end - w.start, 0)
      : Infinity;
    return { span, gap, slots, minutes };
  });
  const prior = policy.days.map(({ day }) => dayTotals(p, day));
  const limits = spans.map(({ span, gap, slots, minutes }, index) => {
    const feasible = Math.max(
      0,
      ...Array.from({ length: slots }, (_, i) =>
        Math.min((i + 1) * (slow ? 20 : 150), span - i * gap),
      ),
    );
    // A book-only day cannot consume a full share of the weekly budget.
    // Allocate its unused hours to the other days before splitting the week.
    const kind = policy.days[index].kind;
    const finalsOnly =
      kind === "reading" ||
      kind === "finals";
    return Math.max(
      0,
      Math.min(
        minutes,
        feasible,
        finalsOnly ? 120 - prior[index].finals : Infinity,
      ),
    );
  });
  const budgets = fairMinutes(limits, weekBudget);
  const topics: StrategicTopic[] = [];
  const previous = new Map<number, StrategicTopic[]>();
  let cursor = 0;
  // A fixed count from the coach takes precedence over the lighter recap.
  const recapTarget =
    policy.low === policy.high ? policy.low : floorFive(policy.low * 0.9);
  for (const [i, { day, kind }] of policy.days.entries()) {
    let minutes = budgets[i],
      slots = spans[i].slots;
    const { span, gap } = spans[i];
    if (!slots || !minutes) continue;
    const recap = kind === "recap",
      light = kind === "reading" || kind === "finals";
    // Interleave days and favour the student's weaker subjects, instead
    // of reviewing only the first few units from Saturday.
    const pool = recap
      ? Array.from({ length: 8 }, (_, j) =>
          [...previous.values()].flatMap((list) => (list[j] ? [list[j]] : [])),
        ).flat()
      : [];
    if (recap) {
      // A one-day Thursday request can still use lessons already present
      // earlier in this calendar week, but only within the allowed sources.
      for (const row of sessions(p)) {
        if (
          row.day >= day ||
          !week?.days.includes(row.day) ||
          row.categoryId === "rest"
        )
          continue;
        const seed = seeds.find(
          (t) =>
            normalize(t.subject) === normalize(row.subject) &&
            normalize(t.topic) ===
              normalize(row.topic.split(" · ").at(-1) ?? ""),
        );
        if (seed && !pool.includes(seed)) pool.push(seed);
      }
      pool.sort((a, b) => Number(weak(b.subject)) - Number(weak(a.subject)));
    }
    const review: StrategicTopic[] = [];
    const subjects = new Set<string>();
    for (const seed of pool) {
      if (!subjects.has(seed.subject)) review.push(seed);
      subjects.add(seed.subject);
    }
    for (const seed of pool) if (!review.includes(seed)) review.push(seed);
    if (!review.length) review.push(...seeds);
    const used: StrategicTopic[] = [];
    const finalPool = recap ? review : finals.length ? finals : seeds;
    const existing = prior[i];
    const offset=topics.length;
    let order = 0;
    const add = (
      seed: StrategicTopic,
      title: string,
      category: Category,
      time: number,
      tests = 0,
      ref = "",
    ) => {
      if (!slots || !minutes || time < 1) return;
      const duration = floorFive(Math.min(time, minutes, slow ? 20 : 150));
      if(duration<5||(!tests&&duration<minStudy))return;
      const id = "konkur-" + day + "-" + order;
      const action = tests
        ? category === "edu_test"
          ? "test"
          : "timed"
        : category === "exam_analysis"
          ? "diagnostic"
          : category === "textbook"
            ? "learn"
            : "written";
      topics.push({
        ...seed,
        id,
        action,
        topic: seed.topic,
        taskTopic: (title + " · " + seed.topic).slice(0, 300),
        sequence: { onDay: day, order: ++order, gap: 0, category },
        effort: {
          source: "estimate",
          minutes: duration,
          tests,
          ref: ref || title,
        },
      });
      minutes -= duration;
      slots--;
    };
    const fillStudy=()=> {
    // The test band is a quantity target, not a reason to end the study
    // day early. Once practice is sized, spend real remaining minutes on
    // useful complementary learning/retrieval, never extra invented tests.
    // Avoid reordering historic/locked work, and keep each new course to
    // at most one support block and one practice block.
    if (!recap && !light && !slow && minutes >= 5) {
      const current = topics.slice(offset);
      const old = sessions(p).filter(t=>t.day===day && !["rest","exam_analysis"].includes(t.categoryId));
      const support = new Set([...old.map(t=>courseKey(t.subject)),...current.filter(t=>!t.effort?.tests).map(t=>courseKey(t.subject))]);
      const candidates = [...used, ...seeds];
      // The remaining time is limited by the actual clock window (including
      // breaks), as well as the daily/weekly study-minute cap.
      for (const seed of candidates) {
        const key=courseKey(seed.subject);
        if(support.has(key) || !slots || minutes<minStudy) continue;
        const wall=span-(budgets[i]-minutes)-(spans[i].slots-slots)*gap;
        const duration=floorFive(Math.min(150,minutes,wall));
        if(duration<minStudy)break;
        add(seed,"مرور مفاهیم کتاب و بازیابی نکات آموزشی","review_book",duration);
        support.add(key);
      }
      // A tiny remainder is not a separate activity. Extend a real newly
      // proposed study block within the remaining budget and its time window.
      // Never alter a pre-existing, reported or locked activity.
      const supportRows=topics.slice(offset).reverse().filter(t=>t.effort&&!t.effort.tests);
      for(const row of supportRows){
        const wall=span-(budgets[i]-minutes)-Math.max(0,spans[i].slots-slots-1)*gap;
        const extra=floorFive(Math.min(minutes,150-row.effort!.minutes,wall));
        if(extra<5)continue;
        row.effort!.minutes+=extra;
        minutes-=extra;
      }
    }
    };
    const wanted = light
      ? 0
      : Math.max(0, (recap ? recapTarget : policy.high) - existing.tests);
    // Protect the minimum daily finals block. Only lengthen it if there
    // is still room to reach the weekly test target on the regular days.
    const finalMode=light||policy.includeFinals!==false;
    const stepForFit=policy.explicit?Math.min(5,wanted):5;
    const microReview=!finalMode&&wanted>0&&minutes>=minStudy&&minutes<20&&
      !seeds.some(seed=>durationFor(stepForFit,questionRate(seed.subject,false,weak(seed.subject)))<=minutes);
    const targetFinal = light
      ? 120
      : !finalMode ? (microReview?floorFive(minutes):recap ? 45 : needsCatchUp?0:minutes>=420?45:0)
      : recap
        ? minutes < 150 || (needsCatchUp&&policy.explicit)
          ? 60
          : 90
        : needsCatchUp
          ? 60
          : minutes >= 540
            ? 120
            : minutes >= 420
              ? 90
              : 60;
    const finalsTime = Math.min(
      Math.max(0, targetFinal - (finalMode?existing.finals:existing.study)),
      light || !wanted || minutes >= 65 ? minutes : Math.floor(minutes * 0.5),
    );
    const finalTasks = Math.min(
      slots - (wanted > 0 && slots > 1 ? 1 : 0),
      Math.ceil(finalsTime / (slow ? 20 : 150)),
      Math.floor(finalsTime/minStudy),
    );
    if (
      finalTasks > 0 &&
      (slots > 1 ||
        !wanted ||
        recap || microReview ||
        (existing.finals < 60 && existing.tests > 0))
    ) {
      let left = finalsTime;
      for (let f = 0; f < finalTasks; f++) {
        const time = Math.ceil(left / (finalTasks - f));
        left -= time;
        const supportPool=finalMode?finalPool:(recap?review:seeds);
        const seed = supportPool[(i * 2 + f) % supportPool.length];
        const title = !finalMode ? (recap?"جمع‌بندی نکات کتاب و بازیابی پیش از آزمون":"مرور مفاهیم و نکات آموزش پیش از تست") : recap
          ? f === 0
            ? "جمع‌بندی نهایی از متن کتاب وزارتی و شکل‌ها"
            : "مرور پاسخ‌های تشریحی نهایی و نکات علامت‌دار"
          : kind === "reading"
            ? "مطالعهٔ متن و مثال‌های کتاب درسی برای نهایی"
            : f === 0
              ? "نهایی‌خوانی از کتاب وزارتی و حل سؤال تشریحی"
              : "تمرین نهایی و تصحیح با راهنمای نمره‌گذاری";
        add(seed, title, f === 0 ? "textbook" : "exam_time", time);
      }
    }
    if (light || !minutes) continue;
    if (!slots) {fillStudy();continue;}
    if (!wanted) { fillStudy(); continue; }
    const reserve =
      recap && policy.mock && slots >= 2 && minutes >= 60
        ? Math.min(40, Math.floor(minutes * 0.2))
        : 0;
    const capacity = minutes - reserve;
    const groups = Math.min(
      slots - Number(!!reserve),
      Math.max(1, Math.ceil(capacity / (slow ? 20 : 120))),
      wanted,
    );
    // A study window is wall-clock time. Daily limits only count work.
    const breaks =
      (spans[i].slots - slots + groups + Number(!!reserve) - 1) * gap;
    const budget = Math.min(
      capacity,
      span - breaks - (budgets[i] - minutes) - reserve,
    );
    if (budget <= 0) continue;
    const existingTestSubjects=new Set(sessions(p).filter(t=>t.day===day&&t.tests>0).map(t=>courseKey(t.subject)));
    const selected: {seed:StrategicTopic;rate:number;timed:boolean;retrain:number|boolean|undefined;tests:number}[]=[];
    for(let j=0;j<groups;j++) {
      const earlier = previous.get(day - 2);
      const retrain =
        !recap && j === 0 && groups >= 2 && earlier?.length;
      const candidates=recap?review:seeds;
      const preferred=retrain?earlier?.[0]:undefined;
      const timed = !!(recap || retrain || j % 3 !== 0);
      const packet=policy.explicit?Math.min(5,wanted):5;
      const fits=(candidate:StrategicTopic)=>durationFor(packet,questionRate(candidate.subject,timed,weak(candidate.subject)))<=Math.min(budget,slow?20:150);
      const available=(candidate:StrategicTopic)=>fits(candidate)&&!existingTestSubjects.has(courseKey(candidate.subject))&&!selected.some(x=>courseKey(x.seed.subject)===courseKey(candidate.subject));
      let seed=preferred&&available(preferred)?preferred:undefined;
      for(let attempt=0;!seed&&attempt<candidates.length;attempt++){const candidate=candidates[(recap?j+attempt:cursor++)%candidates.length];if(available(candidate))seed=candidate;}
      if(!seed)break;
      const rate = questionRate(seed.subject, timed, weak(seed.subject));
      selected.push({ seed, rate, timed, retrain:!!(preferred&&seed===preferred), tests: 0 });
    }
    // Round-robin allocation keeps a slow quantitative subject in the mix.
    let room = budget,
      left = policy.explicit ? wanted : floorFive(wanted);
    for (let round = 0; round < 100 && left; round++) {
      let changed = false;
      // Compact alternative favours a cheaper incremental packet only after every available course has a first packet.
      const step=policy.explicit?Math.min(5,left):5;
      const increment=(g:(typeof selected)[number])=>durationFor(g.tests+step,g.rate)-durationFor(g.tests,g.rate);
      const allocationOrder=needsCatchUp&&round>0?[...selected].filter(g=>durationFor(g.tests+step,g.rate)<=(slow?20:150)&&increment(g)<=room).sort((a,b)=>increment(a)-increment(b)||a.rate-b.rate||a.tests-b.tests).slice(0,1):selected;
      for (const g of allocationOrder) {
        const step=policy.explicit?Math.min(5,left):5;
        const dur = durationFor(g.tests + step,g.rate);
        const delta = dur - durationFor(g.tests,g.rate);
        if (left>=step && dur <= (slow ? 20 : 150) && delta <= room) {
          room -= delta;
          left-=step;
          g.tests+=step;
          changed = true;
        }
      }
      if (!changed) break;
    }
    const sets = new Map<string, number>();
    for (const { seed, timed, retrain, rate, tests } of selected) {
      if (!tests) continue;
      used.push(seed);
      const title = recap
        ? policy.mock
          ? "جمع‌بندی با آزمون نمونهٔ زمان‌دار"
          : "تست مروری و بررسی نکات علامت‌دار"
        : retrain
          ? "مرور فاصله‌دار با تست و بررسی پاسخ"
          : timed
            ? "تست زمان‌دار و تصحیح"
            : "تست آموزشی و تحلیل پاسخ";
      const category =
        recap && policy.mock
          ? "timed_test"
          : recap || retrain
            ? "review_test"
            : timed
              ? "timed_test"
              : "edu_test";
      const setNumber = (sets.get(seed.id) ?? 0) + 1;
      sets.set(seed.id, setNumber);
      const label =
        setNumber > 1
          ? title + "، سری " + setNumber.toLocaleString("fa-IR")
          : title;
      add(
        seed,
        label,
        category,
        durationFor(tests,rate),
        tests,
        "حل و بررسی هر تست حدود " + rate.toLocaleString("fa-IR") + " دقیقه",
      );
    }
    if (reserve && used.length)
      add(
        used[0],
        "مرور خطاهای تمرین نمونه و بازخوانی نکات کتاب",
        "review_book",
        reserve,
      );
    fillStudy();
    // Keep each day’s learning/test pair physically consecutive; the final solver also checks adjacency against existing cells.
    const dayTopics=topics.splice(offset);
    const orderKeys=[...new Set(dayTopics.map(t=>courseKey(t.subject)))];
    const priorSupport=sessions(p).filter(t=>t.day===day&&t.categoryId!=="rest"&&t.categoryId!=="exam_analysis").at(-1);
    if(priorSupport&&!priorSupport.tests){const k=courseKey(priorSupport.subject),i=orderKeys.indexOf(k);if(i>0)orderKeys.unshift(...orderKeys.splice(i,1));}
    dayTopics.sort((a,b)=>orderKeys.indexOf(courseKey(a.subject))-orderKeys.indexOf(courseKey(b.subject))||Number(!!a.effort?.tests)-Number(!!b.effort?.tests));
    dayTopics.forEach((t,j)=>{t.sequence!.order=j+1;topics.push(t)});
    previous.set(day, used);
  }
  return topics;
}
