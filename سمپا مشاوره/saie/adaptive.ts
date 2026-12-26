import { library, normalize } from "./library";
import type { LocalExam, ResourcePick } from "./studyPack";
import { scopeDays, scopeSlots, calendarScopeWeeks } from "../plannerScope";
import { serial, today, tasksFor } from "../plan";
import { loadDay } from "../scheduling";
import {
  buildStrategicPlan,
  type StrategicPlanningInput,
  type StrategicTopic,
} from "./strategicPlanning";

export function requestMinutes(text: string) {
  const m = text
    .replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)))
    .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
    .match(/(?:روزی|روزانه|هر روز|سقف)\s*(\d+)\s*(دقیقه|ساعت)/);
  return m ? Number(m[1]) * (m[2] === "ساعت" ? 60 : 1) : undefined;
}
type Options = {
  text: string;
  weak: string[];
  examDate?: string;
  target?: LocalExam;
  picks?: ResourcePick[];
  restricted?: boolean;
  recovery?: boolean;
  manualOnly?: boolean;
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
    manualOnly = false,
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
  const availability =
    end === undefined
      ? base.availability
      : [
          ...(base.availability || []).filter((a) => a.day <= end),
          ...calendar
            .filter((d) => d > end)
            .map((day) => ({ day, windows: [] })),
        ];
  const plan = draftSlots(base.plan, cap);
  if (plan !== base.plan)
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
  const named = (s: string) => matches(s, text);
  const avoid = (s: string) =>
    text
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
  const examDay = target
    ? target.day
    : examDate
      ? serial(today(new Date(examDate + "T12:00:00Z")))
      : null;
  const near =
    examDay !== null &&
    days.some((d) => {
      const gap = examDay - serial(plan.startDate) - d;
      return gap >= 0 && gap <= 6;
    });
  const review =
    /مرور|جمع‌بندی|جمع بندی/.test(text) || (near && !/تست|آموزش/.test(text));
  const written =
    /تشریحی|نهایی|بدون تست/.test(text) || profile.goal === "finals";
  const test =
    !written && (/تست|کنکور/.test(text) || profile.goal === "konkur");
  const action = written
    ? "written"
    : review
      ? "review"
      : test
        ? profile.level === "strong"
          ? "timed"
          : "test"
        : profile.level === "weak" || /آموزش/.test(text)
          ? "learn"
          : "diagnostic";
  const label = {
    written: "حل تشریحی و تصحیح",
    review: "مرور و تحلیل خطا",
    test: "تست و تحلیل پاسخ",
    timed: "تست زمان‌دار و تحلیل",
    learn: "مطالعه و حل مثال",
    diagnostic: "خودسنجی و ثبت اشکال",
  }[action];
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
  const slow =
    recovery ||
    (a?.source?.trim() &&
      a.sample >= 3 &&
      a.sample <= 84 &&
      a.completed >= 0 &&
      a.actualMinutes >= 0 &&
      a.plannedMinutes > 0 &&
      a.completed / a.sample < 0.65 &&
      a.actualMinutes < a.plannedMinutes * 0.8);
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
  const typical = slow ? 20 : profile.level === "strong" ? 40 : 30;
  const minutes = Math.max(
    1,
    Math.min(typical, Math.max(0, ...room), remaining),
  );
  if (!days.length)
    warnings.unshift(
      "در این بازه روز آزاد پیش از مهلت وجود ندارد. تاریخ یا محدوده را تغییر بده.",
    );
  else if (!remaining)
    warnings.unshift(
      "سقف مطالعهٔ این هفته تکمیل شده است. هفتهٔ دیگری انتخاب کن.",
    );
  else if (!free.length || !room.some(Boolean))
    warnings.unshift(
      "ظرفیت روزها یا پارت‌های این بازه پر است. روز دیگری انتخاب کن.",
    );
  const effort = (testing: boolean) => ({
    source: "estimate" as const,
    minutes,
    tests: testing ? Math.max(1, Math.floor(minutes / 4)) : 0,
  });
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
        (!/بدون تست/.test(text) ||
          (!t.effort?.tests && !["test", "timed"].includes(t.action))),
    )
    .map((t) =>
      t.effort
        ? t
        : {
            ...t,
            effort: {
              ...effort(["test", "timed"].includes(t.action)),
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
        (!focused || named(b.subject)) &&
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
          normalize(t.subject) === normalize(subject) &&
          normalize(t.topic) === normalize(unit),
      )
    )
      return;
    const list = pick ? selected : estimated;
    const studyAction =
      action === "diagnostic" && profile.level === "average" && !isWeak(subject)
        ? list.length % 2 === 0
          ? "learn"
          : "written"
        : action;
    const title =
      studyAction === "learn"
        ? "مطالعه و حل مثال"
        : studyAction === "written"
          ? "حل تشریحی و تصحیح"
          : label;
    list.push({
      id: (pick ? "pick-" : "estimate-") + list.length,
      subject,
      topic: unit,
      taskTopic: title + " · " + unit,
      ...(pick
        ? {
            importance: 1,
            importanceRef: "انتخاب مشاور",
            ...(target
              ? { deadlineDay: target.day - 1, deadlineSource: target.label }
              : {}),
          }
        : {}),
      action: studyAction,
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
      effort: effort(studyAction === "test" || studyAction === "timed"),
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
    room.reduce((n, r) => n + Math.floor(r / minutes), 0),
  );
  const input = {
    ...base,
    plan,
    availability,
    topics: [...selected, ...personal],
  };
  const first = buildStrategicPlan(input);
  const extra = manualOnly ? 0 : Math.max(0, count - first.items.length);
  if (extra) {
    input.topics.push(...estimated.slice(0, extra));
  }
  let result = buildStrategicPlan(input);
  // Respect exact coach volumes. Retry only estimates when reserved or fragmented
  // capacity cannot accommodate a normal block; validate the same final input.
  if (
    !result.items.length &&
    free.length &&
    remaining > 0 &&
    room.some(Boolean) &&
    minutes > 1
  ) {
    const smaller = Math.max(1, Math.floor(minutes / 2));
    input.topics = input.topics.map((t) =>
      t.effort?.source !== "estimate"
        ? t
        : {
            ...t,
            effort: {
              ...t.effort,
              minutes: smaller,
              tests: t.effort.tests ? Math.max(1, Math.floor(smaller / 4)) : 0,
            },
          },
    );
    result = buildStrategicPlan(input);
    if (result.items.length)
      warnings.push("زمان تمرین برای جا شدن در ظرفیت آزاد کوتاه‌تر شد.");
  }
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
  if (result.evidence.some((t) => t.effort?.source === "estimate"))
    warnings.push(
      "زمان و حجم تمرین تخمینی است. مباحث پیشنهادی را با درس جاری تطبیق بده.",
    );
  if (near && review && !written)
    warnings.push("آزمون نزدیک است؛ مرور در پیشنهادهای تکمیلی اولویت دارد.");
  if (recovery) warnings.push("با انتخاب مشاور تمرین‌ها حداکثر ۲۰ دقیقه‌اند.");
  else if (slow)
    warnings.push(
      recovery
        ? "به درخواست مشاور، زمان تمرین‌های پیشنهادی حداکثر ۲۰ دقیقه است."
        : "به دلیل افت تکمیل و زمان مطالعه، تمرین‌های پیشنهادی کوتاه‌تر شدند.",
    );
  if (!result.items.length)
    warnings.push(
      "در محدودهٔ انتخابی زمان آزاد سازگار پیدا نشد. بازه یا سقف زمان را تغییر بده.",
    );
  return {
    input,
    result: { ...result, warnings: [...warnings, ...result.warnings] },
  };
}
