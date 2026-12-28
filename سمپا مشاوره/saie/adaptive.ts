import {
  beforeFridayExam,
  konkurRequest,
  makePolicy,
  buildKonkurTopics,
  loadSummary,
} from "./konkurPlan";
import {
  topicQuotas,
  studyIntent,
  studySequence,
  explicitlyNamed,
} from "./studySequence";
import {
  clockText,
  intersectWindows,
  requestWindow,
  type StudyWindow,
} from "./studyClock";
import { library, normalize } from "./library";
import { questionRate, quantityFor, durationFor, floorFive, studyVolumeBands, studyBlockMinimum } from "./volumePolicy";
import type { LocalExam, ResourcePick } from "./studyPack";
import { scopeDays, scopeSlots, calendarScopeWeeks } from "../plannerScope";
import { serial, today, tasksFor, scheduleError } from "../plan";
import { loadDay } from "../scheduling";
import {
  buildStrategicPlan,
  type StrategicPlanningInput,
  type StrategicTopic,
} from "./strategicPlanning";

export function requestMinutes(text: string) {
  const value = text.replace(/[۰-۹٠-٩]/g,d=>String("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(d)%10));
  // A subject-specific allocation (e.g. ۱ ساعت نهایی) is not the whole day.
  const quantity = String.raw`(\d{1,4}(?:[.٫]\d+)?)[ \u200c]*(ساعت|دقیقه)(?:[ \u200c]*(?:و[ \u200c]*)?(?:(\d{1,2})[ \u200c]*دقیقه|(نیم)))?`;
  const matches = [...value.matchAll(new RegExp(String.raw`(?:روزی|روزانه|هر[ \u200c]*روز|سقف(?:[ \u200c]*روزانه)?)[ \u200c]*(?:مطالعه[ \u200c]*)?(?:حدود[ \u200c]*)?`+quantity,"g"))];
  for (const m of matches) {
    const tail=value.slice(m.index!+m[0].length);
    if (/^\s*(?:برای\s*)?(?:دروس\s*)?(?:نهایی|تشریحی|زیست|شیمی|فیزیک|ریاضی|تحلیل آزمون)/.test(tail)) continue;
    const n=Number(m[1].replace("٫","."))*(m[2]==="ساعت"?60:1)+(m[3]?Number(m[3]):m[4]?30:0);
    if(Number.isInteger(n)&&n>=1&&n<=1440)return n;
  }
  // Also accept a full-day duration stated after the quantity, or a program
  // duration in a brief. Clock ranges and per-part descriptions are separate.
  if (!/(?:از|ساعت)\s*\d{1,2}(?::\d{2})?\s*(?:تا|الی|–|-)\s*(?:ساعت\s*)?\d/.test(value) && !/پارت|هر درس|هر مبحث/.test(value)) {
    const m=value.match(new RegExp(quantity+String.raw`[ \u200c]*(?:مطالعه|در[ \u200c]*روز|روزانه)`)) ??
      (/برنامه/.test(value)?value.match(new RegExp(quantity+String.raw`[ \u200c]*$`)):null);
    if(m){const n=Number(m[1].replace("٫","."))*(m[2]==="ساعت"?60:1)+(m[3]?Number(m[3]):m[4]?30:0);if(Number.isInteger(n)&&n>=1&&n<=1440)return n;}
  }
}
type Options = {
  text: string;
  weak: string[];
  examDate?: string;
  target?: LocalExam;
  picks?: ResourcePick[];
  restricted?: boolean;
  recovery?: boolean;
  expandTemplate?: boolean;
  manualOnly?: boolean;
  examAnalysis?: boolean;
  examAnalysisStart?: number;
  window?: StudyWindow;
};
export function draftSlots(plan: StrategicPlanningInput["plan"], cap: number) {
  if (plan.parts.length) return plan;
  return {
    ...plan,
    parts: Array.from(
      { length: Math.max(1, Math.min(14, Math.ceil(cap / 30))) },
      (_, i) => ({ id: "p" + (i + 1), duration: Math.min(30, cap) }),
    ),
  };
}
const core =
  /^(زیست|شیمی|فیزیک|ریاضی|هندسه|حسابان|گسسته|آمار|علوم و فنون|منطق|فلسفه|تاریخ|جامعه|اقتصاد|روان|جغرافیا|زمین‌شناسی)/;
function matches(subject: string, phrase: string) {
  const name = normalize(subject),
    s = normalize(phrase);
  if (!name || !s) return false;
  // Short course names must not pull in unrelated general-education titles.
  if (name.startsWith("زیست"))
    return s.replaceAll("محیطزیست", "").includes("زیست");
  if (name.includes("محیطزیست")) return s.includes("محیطزیست");
  if (name.startsWith("زبان"))
    return /زبان|انگلیسی/.test(s.replaceAll("زبانقرآن", ""));
  if (name.startsWith("عربی")) return s.includes("عربی");
  return (
    s.includes(name) ||
    [
      "فیزیک",
      "ریاضی",
      "دینی",
      "عربی",
      "گسسته",
      "تاریخ",
      "روان",
      "جامعه",
      "فنون",
    ].some(
      (k) =>
        s.includes(k) &&
        (name.includes(k) || (k === "دینی" && name.includes("دینو"))),
    )
  );
}
export function adaptivePlan(
  base: StrategicPlanningInput,
  {
    text,
    weak,
    examDate,
    target,
    picks = [],
    restricted = false,
    recovery = false,
    expandTemplate = false,
    manualOnly = false,
    examAnalysis = false,
    examAnalysisStart,
    window,
  }: Options,
) {
  const { scope, fromDay, profile, dailyCapacityMinutes: cap } = base;
  if (!Number.isInteger(cap) || cap < 1 || cap > 1440)
    throw Error("سقف روزانه را بین ۱ و ۱۴۴۰ دقیقه وارد کن.");
  const calendar = scopeDays(base.plan, scope);
  const until = normalize(text).match(
    /تا(?:روز)?(یکشنبه|دوشنبه|سهشنبه|چهارشنبه|پنجشنبه|جمعه|شنبه)/,
  )?.[1];
  const untilIndex = until
    ? calendar.find(
        (d) =>
          ["شنبه", "یکشنبه", "دوشنبه", "سهشنبه", "چهارشنبه", "پنجشنبه", "جمعه"][
            (serial(base.plan.startDate) + 2 + d) % 7
          ] === until,
      )
    : undefined;
  if (until && untilIndex === undefined)
    throw Error("روز پایانی خارج از بازه است. محدوده را روی هفته بگذار.");
  const examDay = target
    ? target.day
    : examDate
      ? serial(today(new Date(examDate + "T12:00:00Z")))
      : null;
  const lastBeforeExam = target
    ? target.day - serial(base.plan.startDate) - 1
    : undefined;
  const end =
    lastBeforeExam === undefined
      ? untilIndex
      : Math.min(lastBeforeExam, untilIndex ?? Infinity);
  const days = calendar.filter(
    (d) =>
      (end === undefined || d <= end) &&
      d >= fromDay &&
      !base.plan.blocked.includes(d),
  );
  const warnings: string[] = [];
  if (target)
    warnings.push(
      "مهلت مطالعه تا روز پیش از آزمون " +
        target.label +
        " است." +
        (picks.length
          ? ""
          : " محدوده‌ای انتخاب نشده و موضوعات، پیشنهاد تمرینی‌اند."),
    );
  if (until) warnings.push("مهلت تعیین‌شده توسط مشاور تا پایان " + until);
  const analysisDay = target
    ? target.day - serial(base.plan.startDate)
    : undefined;
  const withAnalysis =
    examAnalysis &&
    Number.isInteger(examAnalysisStart) && examAnalysisStart! >= 0 && examAnalysisStart! + 180 <= 1440 &&
    cap >= 180 &&
    !manualOnly &&
    analysisDay !== undefined &&
    calendar.includes(analysisDay) &&
    analysisDay >= fromDay &&
    !base.plan.blocked.includes(analysisDay) &&
    (untilIndex === undefined || analysisDay <= untilIndex);
  if (examAnalysis && !withAnalysis && analysisDay !== undefined && calendar.includes(analysisDay))
    warnings.push("تحلیل آزمون نیازمند پایان قطعی آزمون و دست‌کم ۱۸۰ دقیقه زمان آزاد است؛ به بازبینی دستی موکول شد.");
  const studyWindow = window ?? requestWindow(text);
  const rawWindows = intersectWindows(calendar, base.availability, studyWindow);
  const availability =
    end === undefined
      ? rawWindows
      : [
          ...(rawWindows || []).filter(
            (a) => a.day <= end || (withAnalysis && a.day === analysisDay),
          ),
          ...calendar
            .filter((d) => d > end && !(withAnalysis && d === analysisDay))
            .map((day) => ({ day, windows: [] })),
        ];
  const request =
    !manualOnly && scope.kind !== "part"
      ? konkurRequest(profile, text, cap)
      : undefined;
  let plan = draftSlots(base.plan, cap);
  // An explicit weekly draft target can require more real slots than an
  // empty/sparse default template provides. Append only; a coach's existing
  // part identities, cells, day-specific limits, fixed times and busy periods
  // remain untouched. Validate the whole calendar before adopting expansion.
  if(request&&expandTemplate&&scope.kind==="week"&&plan===base.plan&&plan.parts.length&&calendar.some(d=>!plan.blocked.includes(d)&&plan.days?.[d]?.limit===undefined)){
    const count=Math.min(8,Math.max(2,Math.ceil(cap/75)));
    while(plan.parts.length<count){
      const ids=new Set(plan.parts.map(p=>p.id));
      let n=plan.parts.length+1;while(ids.has("saie-"+n))n++;
      const next={...plan,parts:[...plan.parts,{id:"saie-"+n,duration:30}]};
      if(scheduleError(next))break;
      plan=next;
    }
    if(plan!==base.plan)warnings.push("برای هدف انتخابی، پارت آزاد به انتهای الگو اضافه شد؛ پارت‌های موجود و محدودیت اختصاصی روز تغییر نکردند.");
  }
  if (request && !base.plan.parts.length && plan !== base.plan) {
    const slots = Math.min(8, Math.max(2, Math.ceil(cap / 60) + 1));
    plan.parts = Array.from({ length: slots }, (_, i) => ({
      id: "p" + (i + 1),
      duration: Math.min(cap, 30),
    }));
  }
  // Only a new, empty template may adopt an earlier requested start.
  if (
    !base.plan.parts.length && plan !== base.plan &&
    studyWindow &&
    studyWindow.start <
      Number(plan.morningStart.slice(0, 2)) * 60 +
        Number(plan.morningStart.slice(3))
  ) {
    plan.morningStart = clockText(studyWindow.start);
  }
  if (!base.plan.parts.length && plan !== base.plan)
    warnings.push(
      "برای هفتهٔ بدون پارت، پارت‌های پیشنهادی فقط در پیش‌نویس ایجاد می‌شوند.",
    );
  const grade = profile.grade;
  const books = library.filter(
    (b) =>
      (grade === "graduate" || b.grade === grade) &&
      profile.field &&
      b.fields.includes(profile.field),
  );
  // A field descriptor is not a request to study only the similarly named course.
  const subjectBrief=text.replace(/رشت(?:هٔ|ۀ|ه)[\s‌]*(?:ی[\s‌]*)?(?:علوم\s*)?(?:ریاضی(?:\s*(?:و\s*)?فیزیک)?|تجربی|انسانی)/g," ");
  const named = (s: string) => matches(s, subjectBrief);
  const avoid = (s: string) =>
    text
      .replace(/بدون\s*تست/g, "")
      .split(/بدون|به جز|به‌جز/)
      .slice(1)
      .some((x) => matches(s, x.split(/[،.؛]/)[0]));
  const focused =
    books.some((b) => named(b.subject) && !avoid(b.subject)) ||
    base.topics.some((t) => named(t.subject) && !avoid(t.subject));
  const only =
    text.includes("فقط") &&
    (focused || library.some((b) => named(b.subject)) || weak.some(named));
  const include = (s: string) => !avoid(s) && (!only || named(s));
  const isWeak = (s: string) => weak.some((w) => matches(s, w));
  const near =
    examDay !== null &&
    days.some((d) => {
      const gap = examDay - serial(plan.startDate) - d;
      return gap >= 0 && gap <= 6;
    });
  const intent = studyIntent(request?.brief ?? text, profile.goal);
  const written = !request && (intent.goal === "finals" || intent.onlyWritten);
  const free = scopeSlots(plan, scope, fromDay).filter((s) =>
    days.includes(s.day),
  );
  const room = days.map((d) =>
    Math.max(
      0,
      Math.min(cap, plan.days?.[d]?.capacity ?? cap) - loadDay(plan, d),
    ),
  );
  const a = base.adaptation;
  const lowCompletion =
    (a?.source?.trim() &&
      a.sample >= 3 &&
      a.sample <= 84 &&
      a.completed >= 0 &&
      a.actualMinutes >= 0 &&
      a.plannedMinutes > 0 &&
      a.completed / a.sample < 0.65 &&
      a.actualMinutes < a.plannedMinutes * 0.8);
  // Poor adherence may reserve a bounded portion of capacity; it must not
  // collapse an ordinary 6–10h plan into a handful of 20-minute packets.
  // Short, explicitly scoped micro-plans retain the gentle progression.
  const slow = recovery || (!request && cap <= 90 && lowCompletion);
  const week = calendarScopeWeeks(plan).find((w) => w.days.includes(scope.day));
  const remaining =
    base.weeklyCapacityHours > 0
      ? Math.max(
          0,
          Math.floor(base.weeklyCapacityHours * 60) -
            (week?.days || []).reduce((n, d) => n + loadDay(plan, d), 0),
        )
      : Infinity;
  // A nearly full day must not reduce every other session to a few minutes.
  const typical = slow ? 20 : cap >= 180 ? 45 : cap >= 120 ? 40 : 30;
  const windowSize = studyWindow ? studyWindow.end - studyWindow.start : 1440;
  const minutes = Math.max(
    1,
    Math.min(typical, Math.max(0, ...room), remaining, windowSize),
  );
  if (!days.length && !withAnalysis)
    warnings.unshift(
      "در این بازه روز آزاد پیش از مهلت وجود ندارد. تاریخ یا محدوده را تغییر بده.",
    );
  else if (!remaining)
    warnings.unshift(
      "سقف مطالعهٔ این هفته تکمیل شده است. هفتهٔ دیگری انتخاب کن.",
    );
  else if (!withAnalysis && (!free.length || !room.some(Boolean)))
    warnings.unshift(
      "ظرفیت روزها یا پارت‌های این بازه پر است. روز دیگری انتخاب کن.",
    );
  const effort = (subject:string, testing:boolean) => {
    const rate=questionRate(subject,false,isWeak(subject)||profile.level==="weak");
    const tests=testing?quantityFor(minutes,rate):0;
    return {source:"estimate" as const,minutes: Math.max(1,testing&&tests?durationFor(tests,rate):floorFive(minutes)),tests};
  };
  const personal: StrategicTopic[] = (
    restricted
      ? picks.length
        ? base.topics.filter((t) =>
            picks.some((x) => x.subject === t.subject && x.unit === t.topic),
          )
        : []
      : base.topics
  )
    .filter(
      (t) =>
        include(t.subject) &&
        (manualOnly ||
          (!intent.noTest && !written) ||
          (!t.effort?.tests && !["test", "timed"].includes(t.action))),
    )
    .map((t) =>
      t.effort
        ? t
        : {
            ...t,
            effort: {
              ...effort(t.subject,["test", "timed"].includes(t.action)),
              ref: "برآورد زمان موتور محلی",
            },
          },
    );
  const score = (s: string) =>
    Number(named(s)) * 100 + Number(isWeak(s)) * 10 + Number(core.test(s));
  const pool = books
    .filter(
      (b) =>
        include(b.subject) &&
        (core.test(b.subject) ||
          named(b.subject) ||
          isWeak(b.subject) ||
          written),
    )
    .sort((a, b) => score(b.subject) - score(a.subject));
  const selected: StrategicTopic[] = [];
  const estimated: StrategicTopic[] = [];
  const existing = tasksFor(plan).filter(
    (t) => t.part >= 0 && days.includes(t.day),
  );
  const scheduled = (s: string, u: string) =>
    existing.some(
      (t) =>
        normalize(t.subject) === normalize(s) &&
        (normalize(t.topic) === normalize(u) ||
          normalize(t.topic).endsWith("·" + normalize(u))),
    );

  const add = (subject: string, unit: string, pick?: ResourcePick) => {
    if (
      (!pick && (!include(subject) || scheduled(subject, unit))) ||
      base.topics.some(
        (t) =>
          !(
            t.source.kind === "reported" &&
            t.action === "review" &&
            !t.required?.length &&
            (pick || intent.count || intent.onlyBook || intent.onlyWritten)
          ) &&
          normalize(t.subject) === normalize(subject) &&
          normalize(t.topic) === normalize(unit),
      )
    )
      return;
    const list = pick ? selected : estimated;
    list.push({
      id: (pick ? "pick-" : "estimate-") + list.length,
      subject,
      topic: unit,
      ...(pick
        ? {
            importance: 1,
            importanceRef: "انتخاب مشاور",
            ...(target
              ? { deadlineDay: target.day - 1, deadlineSource: target.label }
              : {}),
          }
        : {}),
      action: "learn",
      source: {
        kind: "estimate",
        ref: pick
          ? pick.origin
          : "پیشنهاد محلی · " +
            (named(subject)
              ? "درخواست مشاور"
              : isWeak(subject)
                ? "نیاز ثبت‌شده"
                : near
                  ? "نزدیکی آزمون"
                  : "تمرین آغازین"),
      },
    });
  };
  for (const pick of picks) {
    const b = library.find((x) => x.id === pick.bookId);
    if (
      !b ||
      b.subject !== pick.subject ||
      !profile.field ||
      !b.fields.includes(profile.field) ||
      !grade ||
      (grade !== "graduate" && b.grade > grade)
    )
      throw Error("پایه و رشتهٔ منبع با انتخاب فعلی سازگار نیست.");
    if (!include(pick.subject)) continue;
    add(pick.subject, pick.unit, pick);
  }
  if (!restricted && !manualOnly)
    for (let i = 0; i < 10; i++)
      for (const b of pool) {
        const units = [...b.units].sort(
          (a, b) =>
            Number(normalize(text).includes(normalize(b))) -
            Number(normalize(text).includes(normalize(a))),
        );
        if (
          units[i] &&
          !picks.some((x) => x.subject === b.subject && x.unit === units[i])
        )
          add(b.subject, units[i]);
      }
  if (!restricted && !manualOnly && !pool.length && !personal.length) {
    const subjects = [
      ...new Set([
        ...weak,
        ...library
          .filter(
            (b) =>
              named(b.subject) &&
              (!profile.field || b.fields.includes(profile.field)),
          )
          .map((b) => b.subject),
      ]),
    ].filter(include);
    if (!subjects.length && !only) subjects.push("مطالعه");
    for (const u of [
      "ارزیابی درس جاری",
      "حل مثال از آخرین درس",
      "مرور نکات دشوار",
      "تحلیل پاسخ‌های اشتباه",
      "تمرین مستقل",
      "بازیابی بدون کتاب",
      "جمع‌بندی هفته",
    ])
      for (const s of subjects) add(s, u);
  }
  if (restricted && !selected.length && !personal.length)
    throw Error(
      "مباحث انتخابی با متن درخواست سازگار نیستند. محدودیت درس یا انتخاب کتاب را تغییر بده.",
    );
  if (
    only &&
    !focused &&
    !estimated.length &&
    !personal.length &&
    !selected.length
  )
    throw Error(
      "درس درخواستی با پایه یا رشتهٔ انتخابی تطبیق ندارد. مشخصات را بررسی کن یا یک فعالیت دستی وارد کن.",
    );
  const count = Math.min(
    scope.kind === "part" ? 1 : 30,
    free.length,
    room.reduce((n, r) => n + Math.ceil(r / minutes), 0),
    Math.ceil(remaining / minutes),
  );
  // Historical reviews compete with new work. Never let a backlog of
  // completed tasks crowd out a targeted request or an entire open week.
  const namedUnits = explicitlyNamed([...selected,...estimated], subjectBrief);
  const exactTopic = namedUnits.length>0&&(only||!!intent.count||/(?:مبحث|فصل|موضوع)\s+/.test(subjectBrief));
  const strictSelection=restricted||only||exactTopic||!!intent.count&&selected.length>0;
  const strictSeeds=restricted?selected:exactTopic?namedUnits:selected.length?selected:namedUnits.length?namedUnits:estimated;
  // Optional resource choices or named priorities are ranked first, not an exclusive inventory.
  const prioritized=[...selected,...namedUnits.filter(t=>!selected.some(s=>s.subject===t.subject&&s.topic===t.topic)),...estimated.filter(t=>!namedUnits.includes(t)&&!selected.some(s=>s.subject===t.subject&&s.topic===t.topic))];
  const specific =
    selected.length > 0 ||
    namedUnits.length > 0 ||
    !!intent.count ||
    intent.onlyBook ||
    intent.onlyTest ||
    intent.onlyWritten;
  const maxReviews =
    manualOnly || intent.onlyReview || (!estimated.length && !selected.length)
      ? Infinity
      : specific
        ? 0
        : Math.min(request ? days.length : Infinity, Math.floor(count / 3));
  const reviews = personal.filter(
    (t) => t.source.kind === "reported" && t.action === "review",
  );
  const keepReviews = new Set(reviews.slice(0, maxReviews));
  const history = personal.filter(
    (t) =>
      t.source.kind !== "reported" ||
      t.action !== "review" ||
      keepReviews.has(t),
  );
  if (keepReviews.size < reviews.length)
    warnings.push(
      "بخشی از مرورهای قبلی برای حفظ زمان یادگیری و تمرین جدید به نوبت بعد موکول شد.",
    );
  const input: StrategicPlanningInput = {
    ...base,
    plan,
    availability,
    topics: history,
    flexibleStart: true,
    enforceStudyPolicy: true,
    ...(!intent.count&&!request?.explicit&&profile.level!=="unknown"?{automaticTestCeiling:studyVolumeBands[profile.level][1]}:{}),
    ...(request
      ? {
          konkur: makePolicy(
            request,
            plan,
            days.filter(
              (d) =>
                availability?.find((a) => a.day === d)?.windows.length !== 0 &&
                serial(plan.startDate) + d !== examDay,
            ),
            examDay,
          ),
        }
      : {}),
  };
  if (withAnalysis && target) {
    input.examAnalysisDay = analysisDay;
    input.topics = [
      ...history,
      {
        id: "post-exam-" + target.id,
        subject: "تحلیل آزمون",
        topic: target.label,
        taskTopic:
          "تفکیک غلط‌ها و نزده‌ها، حل مجدد و ثبت علت · " + target.label,
        source: { kind: "estimate", ref: "آزمون هدف " + target.label },
        action: "diagnostic",
        sequence: {
          order: 0,
          gap: 0,
          onDay: analysisDay,
          notBefore: examAnalysisStart!,
          category: "exam_analysis",
        },
        effort: {
          source: "estimate",
          minutes: 180,
          tests: 0,
        },
      },
    ];
  }
  // For a known exam from the student record (without a selected local
  // calendar), keep the exam day itself out of ordinary study allocations.
  if (
    request &&
    !target &&
    examDay !== null &&
    days.includes(examDay - serial(plan.startDate))
  ) {
    const day = examDay - serial(plan.startDate);
    input.availability = [
      ...(availability ?? []).filter((a) => a.day !== day),
      { day, windows: [] },
    ];
  }
  // Reserve the eve of a Friday exam even for shorter schedules and other
  // levels. A precise volume or single-purpose brief takes precedence.
  if (
    !request &&
    !manualOnly &&
    scope.kind !== "part" &&
    !intent.count &&
    !intent.noTest &&
    !intent.onlyWritten &&
    !intent.onlyBook &&
    !intent.onlyReview &&
    !intent.onlyTest &&
    !written
  ) {
    input.recapDay = days.find((day) => beforeFridayExam(plan, day, examDay));
  }
  const first = buildStrategicPlan(input);
  const available = Math.max(
    0,
    count -
      first.items.filter(
        (x) => Number(x.key.split("_")[0]) !== input.examAnalysisDay,
      ).length,
  );
  const single =
    intent.onlyReview ||
    intent.onlyTest ||
    intent.onlyWritten ||
    days.length === 1;
  const width = single
    ? available
    : Math.max(1, Math.ceil(available / (days.length >= 4 ? 3 : 2)));
  // A chosen book, or a specific topic in the brief, takes precedence over
  // broad suggestions. Use other subjects only when space remains.
  const seeds = strictSelection ? strictSeeds.slice(0,Math.max(width,selected.length,namedUnits.length)) : prioritized.slice(0,Math.max(width,selected.length));
  const sequenceConfig = {
    intent,
    minutes,
    maxMinutes: Math.max(
      1,
      Math.min(
        windowSize,
        remaining,
        Math.max(0, ...room),
        150,
      ),
    ),
    days: days.length,
    slots: available,
    level: profile.level,
    weak: isWeak,
    near,
    slow: !!slow,
    competitive: !!profile.competitiveTarget,
  };
  const quotas = topicQuotas(seeds, request?.brief ?? text, intent);
  const practice = strictSelection ? strictSeeds : prioritized;
  let retryKonkur:(()=>StrategicTopic[])|undefined;
  let retryHistory:(()=>{topics:StrategicTopic[];deferred:number})|undefined;
  if (input.konkur && practice.length) {
    const general =
      !strictSelection
        ? books
            .filter(
              (b) =>
                /فارسی|زبان خارجی|دین و زندگی|عربی/.test(b.subject) &&
                include(b.subject),
            )
            .map((b, i): StrategicTopic => ({
              id: "final-" + i,
              subject: b.subject,
              topic: b.units[0],
              source: {
                kind: "estimate",
                ref: "تمرین نهایی از فهرست درسی پایه",
              },
              action: "written",
            }))
        : [];
    const finals = general.length ? [...general, ...practice] : practice;
    const priorTopics=input.topics.slice();
    const config={input,first,policy:input.konkur,seeds:practice,finals,weak:isWeak,slow:!!slow};
    input.topics.push(...buildKonkurTopics(config));
    retryKonkur=()=>[...priorTopics,...buildKonkurTopics({...config,forceCompact:true})];
    // Recorded catch-up/review is useful, but a backlog can consume every
    // real slot before practice is even attempted. Compare a second full
    // draft with discretionary history deferred; coach decisions, verified
    // obligations, prerequisites, and explicitly sourced deadlines remain.
    const mandatory=priorTopics.filter(t=>t.source.kind!=="reported"||!!t.deadlineSource||!!t.required?.length);
    const discretionary=priorTopics.filter(t=>!mandatory.includes(t));
    if(discretionary.length){
      retryHistory=()=>{
        const retained={...input,topics:mandatory};
        const first=buildStrategicPlan(retained);
        const permitted=discretionary.filter(t=>practice.some(seed=>normalize(seed.subject)===normalize(t.subject)));
        const historicSeeds=strictSelection?practice:[
          ...practice.filter(t=>selected.includes(t)||namedUnits.includes(t)),
          ...permitted,
          ...practice
        ];
        return{deferred:discretionary.length,topics:[...mandatory,...buildKonkurTopics({...config,input:retained,first,seeds:historicSeeds,forceCompact:true})]};
      };
    }

  } else {
    if (input.recapDay !== undefined && practice.length) {
      const policy = {
        low: profile.level==="unknown"?0:studyVolumeBands[profile.level][0],
        high: profile.level==="unknown"?0:studyVolumeBands[profile.level][1],
        mock: /آزمون\s*(?:نمونه|شبیه)/.test(text),
        includeFinals: profile.goal!=="konkur"||intent.final,
        days: [{ day: input.recapDay, kind: "recap" as const }],
      };
      input.topics.push(
        ...buildKonkurTopics({
          input,
          first,
          policy,
          seeds: practice,
          finals: practice,
          weak: isWeak,
          slow: !!slow,
        }),
      );
    }
    const courses = studySequence(seeds, { ...sequenceConfig, quotas });
    const allowOther = !strictSelection && !intent.count;
    if (
      !manualOnly &&
      (days.length !== 1 || input.recapDay === undefined) &&
      (available || selected.length)
    ) {
      const take = Math.max(available, selected.length);
      input.topics.push(...courses.slice(0, take));
      if (allowOther && courses.length < available) {
        const other = estimated.filter((x) => !seeds.includes(x));
        input.topics.push(
          ...studySequence(
            other.slice(0, available - courses.length),
            sequenceConfig,
          ).slice(0, available - courses.length),
        );
      }
    }
  }
  let result = buildStrategicPlan(input);
  // The actual placement may reject a precomputed packet. A bounded second
  // attempt uses the same source scope and rates, and is accepted only if its
  // real post-placement shortfall is smaller; constraints are never relaxed.
  if(input.konkur&&retryKonkur&&loadSummary(result.plan,input.konkur).missing){
    const alternative=retryKonkur();
    if(JSON.stringify(alternative)!==JSON.stringify(input.topics)){
      const trialInput={...input,topics:alternative},trial=buildStrategicPlan(trialInput);
      if(loadSummary(trial.plan,input.konkur).missing<loadSummary(result.plan,input.konkur).missing){input.topics=alternative;result=trial;}
    }
  }
  if(input.konkur&&retryHistory&&loadSummary(result.plan,input.konkur).missing){
    const alternative=retryHistory(),trialInput={...input,topics:alternative.topics},trial=buildStrategicPlan(trialInput);
    if(loadSummary(trial.plan,input.konkur).missing<loadSummary(result.plan,input.konkur).missing){
      input.topics=alternative.topics;result=trial;
      warnings.push("برای حفظ حداقل تست و زمان مطالعه، "+alternative.deferred.toLocaleString("fa-IR")+" پیشنهاد غیرالزامیِ جبران/مرورِ سابقه به بازبینی بعدی موکول شد؛ هیچ کار ثبت‌شده یا مهلت قطعی پاک نشد. مباحث سابقه همچنان در اولویت پیشنهاد قرار گرفتند.");
    }
  }
  if (intent.count && !manualOnly && !input.konkur) {
    const planned = result.evidence.reduce(
      (n, t) => n + (t.sequence ? (t.effort?.tests ?? 0) : 0),
      0,
    );
    const requested = quotas.size
      ? [...quotas.values()].reduce((a, b) => a + b, 0)
      : intent.count * (intent.perUnit ? seeds.length : 1);
    if (requested > planned)
      warnings.unshift(
        "از " +
          requested.toLocaleString("fa-IR") +
          " تست درخواستی، " +
          planned.toLocaleString("fa-IR") +
          " تست در ظرفیت برنامه جا شد.",
      );
  }
  // Respect exact coach volumes. Retry only estimates when reserved or fragmented
  // capacity cannot accommodate a normal block; validate the same final input.
  if (
    !result.items.length &&
    !intent.count &&
    free.length &&
    remaining > 0 &&
    room.some(Boolean) &&
    minutes > 1
  ) {
    const smaller = floorFive(minutes / 2);
    input.topics = input.topics.map((t) =>
      t.effort?.source !== "estimate" || t.sequence?.category === "exam_analysis" || smaller<(t.effort.tests?5:studyBlockMinimum(cap))
        ? t
        : {
            ...t,
            effort: {
              ...t.effort,
              minutes: smaller,
              tests: t.effort.tests ? quantityFor(smaller,questionRate(t.subject,false,isWeak(t.subject)||profile.level==="weak")) : 0,
            },
          },
    );
    result = buildStrategicPlan(input);
    if (result.items.length)
      warnings.push("زمان تمرین برای جا شدن در ظرفیت آزاد کوتاه‌تر شد.");
  }
  if (withAnalysis && !result.evidence.some(t => t.id === "post-exam-" + target?.id))
    warnings.unshift("تحلیل آزمون در سه ساعت پیوسته بعد از پایان آزمون جا نشد؛ زمان یا روز تحلیل را بازبینی کن.");
  if (
    a &&
    a.source &&
    a.sample >= 5 &&
    a.completed >= 0 &&
    a.completed <= a.sample &&
    result.items.length
  ) {
    const expected = Math.round((result.items.length * a.completed) / a.sample);
    warnings.unshift(
      "برآورد ساده بر پایهٔ " +
        a.sample.toLocaleString("fa-IR") +
        " گزارش قبلی، حدود " +
        expected.toLocaleString("fa-IR") +
        " فعالیت از " +
        result.items.length.toLocaleString("fa-IR") +
        " فعالیت قابل تکمیل است. این برآورد قطعی نیست.",
    );
  }
  if (input.konkur && input.konkur.days.length) {
    const totals = loadSummary(result.plan, input.konkur);
    if (totals.missing) {
      const constraints=[strictSelection?"محدودهٔ صریح درس/منبع":null,studyWindow?"بازهٔ ساعت مطالعه":null,base.weeklyCapacityHours>0?"سقف هفتگی ثبت‌شده":null,slow?"تمرین سبک بر اساس گزارش یا انتخاب مشاور":null,first.items.length?"فعالیت‌های پیشین/گزارش‌شده":null].filter(Boolean);
      warnings.push("با زمان و پارت‌های آزاد، "+totals.missing.toLocaleString("fa-IR")+" تست تا حداقل هدف این بازه باقی می‌ماند؛ "+totals.reached.toLocaleString("fa-IR")+" از "+totals.targetDays.toLocaleString("fa-IR")+" روز به هدف رسیده‌اند."+(constraints.length?" محدودیت‌های فعال: "+constraints.join("، ")+".":" ظرفیت و پارت‌بندی را بررسی کن؛ حجم از نرخ حل و بررسی بیشتر نشد."));
    }
    // Make time shortfalls visible, rather than presenting a short plan
    // as if the daily requested time were used. Explicit light days are
    // excluded from this normal-day allocation goal.
    const shortDays=totals.days.filter(d=>d.kind==="regular").map(d=>{
      const c=result.capacity.find(x=>x.day===d.day);
      return Math.max(0,(c?.cap??0)-(c?.reserved??0)-d.minutes);
    }).filter(m=>m>=15);
    if(shortDays.length)warnings.push("در "+shortDays.length.toLocaleString("fa-IR")+" روز، "+shortDays.reduce((n,m)=>n+m,0).toLocaleString("fa-IR")+" دقیقه از ظرفیت مطالعه پس از کسر ذخیره استفاده نشد؛ پارت‌های آزاد، سقف هفتگی یا محدودهٔ درس را بررسی کن.");
    if (totals.shortFinals)
      warnings.push(
        "زمان نهایی در " +
          totals.shortFinals.toLocaleString("fa-IR") +
          " روز کمتر از یک ساعت است.",
      );
    if (input.konkur.days.some((d) => d.kind === "recap"))
      warnings.push(
        "در روز جمع‌بندی، مباحث قبلی و نکات کتاب درسی مرور می‌شوند.",
      );
  }
  if (result.evidence.some((t) => t.effort?.source === "estimate"))
    warnings.push(
      "زمان و حجم تمرین تخمینی است. مباحث پیشنهادی را با درس جاری تطبیق بده.",
    );
  if (near)
    warnings.push(
      "در تمرین‌های نزدیک آزمون، زمان حل و بررسی پاسخ‌ها در نظر گرفته شده است.",
    );
  if (recovery) warnings.push("با انتخاب مشاور تمرین‌ها حداکثر ۲۰ دقیقه‌اند.");
  else if (slow)
    warnings.push("به دلیل افت تکمیل و زمان مطالعه، تمرین‌های پیشنهادی کوتاه‌تر شدند.");
  else if (lowCompletion) warnings.push("افت عملکرد قبلی در اولویت پیشنهاد و ذخیرهٔ محدود ظرفیت بررسی شد؛ پارت‌های کامل تست و تحلیل حفظ شدند.");
  if (!result.items.length)
    warnings.push(
      "در محدودهٔ انتخابی زمان آزاد سازگار پیدا نشد. بازه یا سقف زمان را تغییر بده.",
    );
  return {
    input,
    result: { ...result, warnings: [...warnings, ...result.warnings] },
  };
}
