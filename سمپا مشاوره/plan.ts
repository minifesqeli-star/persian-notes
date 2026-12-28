import { z } from "zod";
import jalali from "jalaali-js";
export const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const label = z.string().max(160);
const date = z
  .object({
    year: z.number().int().min(1300).max(1550),
    month: z.number().int(),
    day: z.number().int(),
  })
  .refine(
    (d) => jalali.isValidJalaaliDate(d.year, d.month, d.day),
    "تاریخ شمسی معتبر نیست",
  );
type Day = z.infer<typeof date>;
export function today(now = new Date()) {
  // Derive the Gregorian calendar date in Tehran, independent of the
  // browser/runner's local timezone. No local midnight conversion.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran", calendar: "gregory", numberingSystem: "latn",
    year: "numeric", month: "numeric", day: "numeric",
  }).formatToParts(now);
  const value = (type: "year" | "month" | "day") => Number(parts.find(p => p.type === type)?.value);
  const { jy: year, jm: month, jd: day } = jalali.toJalaali(value("year"), value("month"), value("day"));
  return { year, month, day };
}
export const serial = (d: Day) => jalali.j2d(d.year, d.month, d.day);
const persian = (v: string | number) =>
  String(v).replace(/[0-9]/g, (n) => "۰۱۲۳۴۵۶۷۸۹"[+n]);
export function when(d: Day, i = 0) {
  const n = serial(d) + i,
    { jy, jm, jd } = jalali.d2j(n);
  return {
    year: jy,
    month: jm,
    day: jd,
    caption:
      ["دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه", "یکشنبه"][
        n % 7
      ] +
      " " +
      persian(jm) +
      "/" +
      persian(jd),
  };
}
export function parseDate(s: string) {
  const [year, month, day] = s
    .trim()
    .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
    .split("/")
    .map(Number);
  return date.parse({ year, month, day });
}
export const dayString = (d: Day) => [d.year, d.month, d.day].join("/");
export const faDayString = (d: Day) => persian(dayString(d));
export const cell = z.object({
  subject: label.default(""),
  noteUrl: z
    .string()
    .regex(
      /^https:\/\/sampanote\.ir\/editor\/[a-f0-9]{24}$/,
      "لینک ویرایشگر سمپا نوت معتبر نیست",
    )
    .or(z.literal(""))
    .optional(),
  categoryId: label.default(""),
  topic: z.string().max(500).default(""),
  testCount: z
    .union([z.number(), z.string().max(40)])
    .transform((v) => String(v))
    .default(""),
  fixed: clock.or(z.literal("")).optional(),
  floating: z.boolean().optional(),
  chain: label.optional(),
  reviewOf: label.optional(),
  interval: z.number().int().positive().max(90).optional(),
  offsets: z.array(z.number().int().min(1).max(90)).max(8).optional(),
  locked: z.boolean().optional(),
  exercise: label.optional(),
  attachment: z
    .string()
    .url()
    .startsWith("https://")
    .max(500)
    .or(z.literal(""))
    .optional(),
  source: label.optional(),
  grade: label.optional(),
  chapter: label.optional(),
  pages: label.optional(),
  testsRange: label.optional(),
  priority: label.optional(),
  difficulty: label.optional(),
  instruction: z.string().max(500).optional(),
  duration: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.coerce.number().int().min(1).max(360).optional(),
  ),
  isCustomSubject: z.boolean().optional(),
});
export type Cell = z.infer<typeof cell>;
export const schema = z.object({
  meta: z.object({
    student: label,
    grade: label,
    counselor: label,
    title: label,
    notes: z.string().max(4000),
  }),
  weeksCount: z.union([z.literal(1), z.literal(2)]),
  startDate: date,
  // An explicitly emptied draft still belongs to its chosen period.
  retainStartDate: z.literal(true).optional(),
  morningStart: clock,
  eveningStart: clock,
  breakMinutes: z.number().int().min(0).max(180),
  goals: z
    .record(
      z.string().regex(/^([0-9]|1[0-3])$/),
      z
        .array(z.object({ id: z.string().uuid(), text: z.string().max(300) }))
        .max(30)
        .refine((a) => new Set(a.map((t) => t.id)).size === a.length),
    )
    .optional(),
  parts: z
    .array(z.object({ id: label, duration: z.number().int().min(1).max(360) }))
    .min(0)
    .max(14),
  categories: z
    .array(z.object({ id: label, label, color: label, hasTest: z.boolean() }))
    .max(80),
  cells: z.record(z.string().regex(/^([0-9]|1[0-3])_([0-9]|1[0-3])$/), cell),
  days: z
    .record(
      z.string().regex(/^([0-9]|1[0-3])$/),
      z.object({
        start: clock,
        limit: z.number().int().min(1).max(14),
        capacity: z.number().int().min(1).max(1440).optional(),
        gap: z.number().int().min(0).max(180),
      }),
    )
    .optional(),
  busy: z
    .array(
      z
        .object({
          day: z.number().int().min(0).max(13),
          kind: label.optional(),
          start: clock,
          end: clock,
        })
        .refine((v) => v.start < v.end, "پایان باید بعد از شروع باشد"),
    )
    .max(60)
    .default([]),
  blocked: z.array(z.number().int().min(0).max(13)).default([]),
});
export type Plan = z.infer<typeof schema>;
export function blank(student = "", grade = "", counselor = ""): Plan {
  const ids = [
    "video",
    "textbook",
    "handout",
    "edu_test",
    "mastery_test",
    "timed_test",
    "review_book",
    "review_test",
    "exam_time",
    "exam_analysis",
    "rest",
  ];
  return {
    meta: { student, grade, counselor, title: "برنامهٔ مطالعاتی", notes: "" },
    weeksCount: 2,
    startDate: saturday(),
    morningStart: "08:00",
    eveningStart: "16:00",
    breakMinutes: 15,
    parts: Array.from({ length: 10 }, (_, i) => ({
      id: "p" + (i + 1),
      duration: 60,
    })),
    categories: [
      "ویدیو",
      "کتاب درسی",
      "درسنامه",
      "تست آموزشی",
      "تست تسلطی",
      "تست زمان‌دار",
      "مرور متنی",
      "مرور تستی",
      "آزمون",
      "تحلیل آزمون",
      "استراحت",
    ].map((label, i) => ({
      label,
      id: ids[i],
      color: [
        "purple",
        "blue",
        "cyan",
        "emerald",
        "teal",
        "amber",
        "indigo",
        "orange",
        "rose",
        "rose",
        "slate",
      ][i],
      hasTest: [3, 4, 5, 7].includes(i),
    })),
    cells: {},
    blocked: [],
    busy: [],
  };
}
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(-2));
export function limit(p: Plan, d: number) {
  return Math.min(p.parts.length, p.days?.[d]?.limit ?? 14);
}
export function times(p: Plan, day = -1) {
  const settings = p.days?.[day];
  let m = minutes(settings?.start ?? p.morningStart);
  const time = (v: number) =>
    String(Math.floor(v / 60)).padStart(2, "0") +
    ":" +
    String(v % 60).padStart(2, "0");
  return p.parts.map((part, i) => {
    const c = p.cells[day + "_" + i],
      duration = c?.duration ?? part.duration;
    if (c?.floating)
      return { start: -1, end: -1, range: "شناور · " + duration + " دقیقه" };
    if (!settings && i === 5) m = Math.max(m, minutes(p.eveningStart));
    const start = c?.fixed ? minutes(c.fixed) : m,
      end = start + duration;
    m = Math.max(m, end + (settings?.gap ?? p.breakMinutes));
    return {
      start,
      end,
      range:
        end > 1440 ? "خارج از محدودهٔ روز" : time(start) + " – " + time(end),
    };
  });
}
export const count = (c: Cell) =>
  Number(
    c.testCount
      .replace(/[۰-۹]/g, (v) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(v)))
      .match(/\d+/)?.[0] || 0,
  );
export function sessions(p: Plan) {
  return Object.entries(p.cells)
    .flatMap(([key, c]) => {
      const [day, part] = key.split("_").map(Number);
      return day >= p.weeksCount * 7 ||
        part >= limit(p, day) ||
        p.blocked.includes(day) ||
        !(c.subject || c.categoryId || c.topic)
        ? []
        : [
            {
              ...c,
              key,
              day,
              part,
              duration: c.duration ?? p.parts[part].duration,
              tests: count(c),
            },
          ];
    })
    .sort((a, b) => a.day - b.day || a.part - b.part);
}
// Keep old drafts readable. Validate the template as well as each day's overrides.
function scheduleOverflow(p: Plan) {
  function overflow(part: number, day: number | null) {
    const label =
      day === null ? "زمان‌بندی عمومی" : when(p.startDate, day).caption;
    return {
      kind: "overflow" as const,
      day,
      part,
      message:
        "پارت " +
        persian(part + 1) +
        " در " +
        label +
        " از نیمه‌شب (۲۴:۰۰) می‌گذرد. شروع را زودتر بگذار یا تعداد، مدت یا فاصلهٔ پارت‌ها را کم کن.",
    };
  }
  const last = times(p).findIndex((t) => t.end > 1440);
  if (last >= 0) return overflow(last, null);
  for (let d = 0; d < p.weeksCount * 7; d++) {
    if (p.blocked.includes(d)) continue;
    const count = limit(p, d);
    const invalid = times(p, d).findIndex((t, i) => i < count && t.end > 1440);
    if (invalid >= 0) return overflow(invalid, d);
  }
  return null;
}
export function scheduleError(p: Plan) {
  return scheduleOverflow(p)?.message ?? "";
}
// Keep the position alongside the message so the editor can open the right controls.
export function timingIssue(p: Plan, activities = sessions(p)) {
  const overflow = scheduleOverflow(p);
  if (overflow) return overflow;
  const collision = activities.find((t) => conflicts(p, t.day, t.part));
  if (!collision) return null;
  const { day, part } = collision;
  return {
    kind: "conflict" as const,
    day,
    part,
    message:
      "تداخل زمان پارت‌ها یا کلاس در " +
      when(p.startDate, day).caption +
      "، پارت " +
      (part + 1),
  };
}
export function publishable(p: Plan) {
  const issue = timingIssue(p);
  if (issue) return issue.message;
  if (!tasksFor(p).length) return "حداقل یک هدف یا پارت بنویس.";
  return "";
}
export function conflicts(p: Plan, day: number, part: number) {
  if (part >= limit(p, day)) return true;
  const slots = times(p, day),
    slot = slots[part];
  if (slot.start < 0) return false;
  if (
    slots.some(
      (v, i) =>
        i !== part &&
        i < limit(p, day) &&
        p.cells[day + "_" + i] &&
        v.start < slot.end &&
        v.end > slot.start,
    )
  )
    return true;
  return (
    p.busy?.some(
      (b) =>
        b.day === day &&
        minutes(b.start) < slot.end &&
        minutes(b.end) > slot.start,
    ) ?? false
  );
}
export function catchUp(p: Plan, tasks: Cell[], from: number) {
  const next = structuredClone(p);
  let added = 0;
  for (let day = from; day < p.weeksCount * 7 && added < tasks.length; day++) {
    if (p.blocked.includes(day)) continue;
    for (let i = 0; i < p.parts.length && added < tasks.length; i++) {
      const k = day + "_" + i;
      if (!next.cells[k] && !conflicts(p, day, i))
        next.cells[k] = cell.parse(tasks[added++]);
    }
  }
  return { plan: next, added };
}
export function saturday(date: Day = today()) {
  const { year, month, day } = when(date, -((serial(date) + 2) % 7));
  return { year, month, day };
}
/** Calendar presentation only. Original offsets remain the keys for cells,
 * goals, reports, restrictions and history. A legacy midweek plan can span
 * more calendar weeks than its number of seven-day program periods. */
export function calendarWeeks(startDate: Day, plannedDays: number, availableDays = plannedDays) {
  const firstOffset = serial(saturday(startDate)) - serial(startDate);
  const groups: {startOffset:number;days:{offset:number;date:ReturnType<typeof when>;inPlan:boolean;selectable:boolean}[]}[] = [];
  for (let startOffset=firstOffset; startOffset<availableDays; startOffset+=7) {
    groups.push({startOffset,days:Array.from({length:7},(_,i)=>{
      const offset=startOffset+i;
      return {offset,date:when(startDate,offset),inPlan:offset>=0&&offset<plannedDays,selectable:offset>=0&&offset<availableDays};
    })});
  }
  return groups;
}
/** Comparing dates rather than Persian/Latin formatted strings prevents an
 * unchanged legacy date from being silently snapped to Saturday on save. */
export function editedPlanStart(current: Day, dateText: string): Day {
  const requested=parseDate(dateText);
  return serial(requested)===serial(current)?current:saturday(requested);
}
export function correctedPlanDay(current: Day, offset: number, dateText: string): Day {
  const requested=parseDate(dateText);
  if(serial(requested)===serial(current)+offset)return current;
  const candidate=when(requested,-offset);
  if((serial(candidate)-serial(current))%7!==0)throw Error("برای اصلاح تاریخ، همان روز هفته را انتخاب کن؛ روزهای برنامه جابه‌جا نمی‌شوند.");
  return {year:candidate.year,month:candidate.month,day:candidate.day};
}
export function hasDatedPlanContent(p: Plan) {
  return Object.keys(p.cells).length>0 || Object.values(p.goals||{}).some(rows=>rows.length>0) ||
    p.busy.length>0 || p.blocked.length>0 || Object.keys(p.days||{}).length>0;
}
export function newWeek(student = "", grade = "", coach = ""): Plan {
  return {
    ...blank(student, grade, coach),
    startDate: saturday(),
    parts: [],
    weeksCount: 1,
    goals: {},
  };
}
export function setGoals(p: Plan, d: number, value: string) {
  const old = [...(p.goals?.[d] || [])];
  const lines = value.split("\n");
  if (lines.length > 30 || lines.some((v) => v.length > 300))
    throw Error("برای هر روز تا ۳۰ هدف و برای هر هدف تا ۳۰۰ نویسه بنویس");
  p.goals ??= {};
  p.goals[d] = lines.map((text) => {
    const i = old.findIndex((a) => a.text === text);
    return i < 0 ? { id: crypto.randomUUID(), text } : old.splice(i, 1)[0];
  });
}
export function tasksFor(p: Plan): ReturnType<typeof sessions> {
  const result = sessions(p);
  for (let day = 0; day < p.weeksCount * 7; day++) {
    if (p.blocked.includes(day)) continue;
    for (const goal of p.goals?.[day] || []) {
      if (!goal.text.trim()) continue;
      result.push({
        ...cell.parse({
          subject: "هدف روزانه",
          topic: goal.text,
          categoryId: "daily_goal",
          floating: true,
        }),
        key: day + "_g" + goal.id,
        day,
        part: -1,
        duration: 0,
        tests: 0,
      });
    }
  }
  return result.sort((a, b) => a.day - b.day || a.part - b.part);
}
