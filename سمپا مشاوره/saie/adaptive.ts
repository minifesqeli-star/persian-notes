import { library, normalize } from "./library";
import { scopeDays, scopeSlots } from "../plannerScope";
import { serial, today } from "../plan";
import { loadDay } from "../scheduling";
import {
  buildStrategicPlan,
  type StrategicPlanningInput,
  type StrategicTopic,
} from "./strategicPlanning";

export function requestMinutes(text: string) {
  const m = text
    .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
    .match(/(?:روزی|روزانه|هر روز|سقف)\s*(\d+)\s*(دقیقه|ساعت)/);
  return m ? Number(m[1]) * (m[2] === "ساعت" ? 60 : 1) : undefined;
}
type Options = { text: string; weak: string[]; examDate?: string };
const core =
  /زیست|شیمی|فیزیک|ریاضی|هندسه|حسابان|گسسته|آمار|علوم و فنون|منطق|فلسفه|تاریخ|جامعه|اقتصاد|روان|جغرافیا|زمین‌شناسی/;
function matches(subject: string, phrase: string) {
  const name = normalize(subject),
    s = normalize(phrase);
  return (
    s.includes(name) ||
    [
      "زیست",
      "فیزیک",
      "ریاضی",
      "دینی",
      "عربی",
      "گسسته",
      "زبان",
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
  { text, weak, examDate }: Options,
) {
  const { scope, fromDay, profile, dailyCapacityMinutes: cap } = base;
  const calendar = scopeDays(base.plan, scope);
  const until = normalize(text).match(
    /تا(?:روز)?(یکشنبه|دوشنبه|سهشنبه|چهارشنبه|پنجشنبه|جمعه|شنبه)/,
  )?.[1];
  const end = until
    ? calendar.find(
        (d) =>
          ["شنبه", "یکشنبه", "دوشنبه", "سهشنبه", "چهارشنبه", "پنجشنبه", "جمعه"][
            (serial(base.plan.startDate) + 2 + d) % 7
          ] === until,
      )
    : undefined;
  if (until && end === undefined)
    throw Error("روز پایانی خارج از بازه است. محدوده را روی هفته بگذار.");
  const days = calendar.filter(
    (d) =>
      (end === undefined || d <= end) &&
      d >= fromDay &&
      !base.plan.blocked.includes(d),
  );
  const warnings: string[] = [];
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
  const plan = base.plan.parts.length
    ? base.plan
    : {
        ...base.plan,
        parts: Array.from(
          { length: Math.min(4, Math.ceil(cap / 30)) },
          (_, i) => ({ id: "p" + (i + 1), duration: Math.min(30, cap) }),
        ),
      };
  if (plan !== base.plan)
    warnings.push(
      "برای هفتهٔ بدون پارت، پارت‌های پیشنهادی فقط در پیش‌نویس ایجاد می‌شوند.",
    );
  const grade = profile.grade === "graduate" ? 12 : profile.grade;
  const books = library.filter(
    (b) =>
      b.grade === grade && profile.field && b.fields.includes(profile.field),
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
  const isWeak = (s: string) =>
    weak.some((w) => matches(s, w) || matches(w, s));
  const examDay = examDate
    ? serial(today(new Date(examDate + "T12:00:00Z")))
    : null;
  const near =
    examDay !== null &&
    days.some((d) => {
      const gap = examDay - serial(plan.startDate) - d;
      return gap >= 0 && gap <= 6;
    });
  const review = /مرور|جمع‌بندی|جمع بندی/.test(text) || near;
  const written =
    /تشریحی|نهایی|بدون تست/.test(text) || profile.goal === "finals";
  const test =
    !written && (/تست|کنکور/.test(text) || profile.goal === "konkur");
  const action = written
    ? "written"
    : review
      ? "review"
      : test
        ? "test"
        : profile.level === "weak"
          ? "learn"
          : "diagnostic";
  const label = {
    written: "حل تشریحی و تصحیح",
    review: "مرور و تحلیل خطا",
    test: "تست و تحلیل پاسخ",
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
    a &&
    a.sample >= 3 &&
    a.plannedMinutes > 0 &&
    a.completed / a.sample < 0.65 &&
    a.actualMinutes < a.plannedMinutes * 0.8;
  const minutes = Math.max(
    1,
    Math.min(
      slow ? 20 : profile.level === "strong" ? 40 : 30,
      ...room.filter(Boolean),
      base.weeklyCapacityHours > 0
        ? Math.floor(base.weeklyCapacityHours * 60)
        : cap,
    ),
  );
  const effort = (testing: boolean) => ({
    source: "estimate" as const,
    minutes,
    tests: testing ? Math.max(1, Math.floor(minutes / 4)) : 0,
  });
  const personal: StrategicTopic[] = base.topics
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
  const estimated: StrategicTopic[] = [];
  const add = (subject: string, unit: string) => {
    if (
      !include(subject) ||
      base.topics.some(
        (t) =>
          normalize(t.subject) === normalize(subject) &&
          normalize(t.topic) === normalize(unit),
      )
    )
      return;
    estimated.push({
      id: "estimate-" + estimated.length,
      subject,
      topic: unit,
      taskTopic: label + " · " + unit,
      action,
      source: {
        kind: "estimate",
        ref:
          "پیشنهاد محلی · " +
          (named(subject)
            ? "درخواست مشاور"
            : isWeak(subject)
              ? "نیاز ثبت‌شده"
              : near
                ? "نزدیکی آزمون"
                : "تمرین آغازین"),
      },
      effort: effort(action === "test"),
    });
  };
  for (let i = 0; i < 10; i++)
    for (const b of pool) {
      const units = [...b.units].sort(
        (a, b) =>
          Number(normalize(text).includes(normalize(b))) -
          Number(normalize(text).includes(normalize(a))),
      );
      if (units[i]) add(b.subject, units[i]);
    }
  if (!pool.length && !personal.length) {
    const subjects = [
      ...new Set([
        ...weak,
        ...library.filter((b) => named(b.subject)).map((b) => b.subject),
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
  if (only && !focused && !estimated.length)
    warnings.push("درس درخواستی شناسایی نشد. نام درس را بررسی کن.");
  const count = Math.min(
    30,
    free.length,
    room.reduce((n, r) => n + Math.floor(r / minutes), 0),
  );
  const input = { ...base, plan, availability, topics: personal };
  const first = buildStrategicPlan(input);
  const extra = Math.max(0, count - first.items.length);
  if (
    extra &&
    (!personal.length || !first.items.length || focused || !text.trim())
  ) {
    input.topics = [...personal, ...estimated.slice(0, extra)];
  }
  const result = buildStrategicPlan(input);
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
  if (near)
    warnings.push("آزمون نزدیک است؛ مرور در پیشنهادهای تکمیلی اولویت دارد.");
  if (slow)
    warnings.push(
      "به دلیل افت تکمیل و زمان مطالعه، تمرین‌های پیشنهادی کوتاه‌تر شدند.",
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
