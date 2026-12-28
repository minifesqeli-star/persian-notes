import type { Pulse } from "./Insights";
import type { Student } from "./types";
import { isWorkingCoachCase } from "../coachServiceState";

export type Person = { s: Student; p?: Pulse; flags: string[] };
const tehranDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tehran" });
const conditions: Record<string, (p: Pulse, now: number) => boolean> = {
  "پیام بی‌پاسخ": (p) => !!p.unanswered,
  "۲ روز بدون گزارش": (p, now) =>
    p.pending > 0 &&
    now - Date.parse(p.latest || p.published || "") >= 2 * 86400000,
  "افت نمره": (p) => !!p.drop,
  "منتظر تحلیل": (p) => !!p.review,
  "جلسه امروز": (p, now) =>
    !!p.meeting &&
    Number.isFinite(Date.parse(p.meeting)) &&
    tehranDay.format(new Date(p.meeting)) === tehranDay.format(now),
};
export const issuesList = Object.keys(conditions);
export const categories = ["دوره فعال", "نیاز به برنامه", "فعالیت باز", "جلسه‌ها", "سابقه و بررسی"];
export const orders = [
  "پیش‌فرض",
  "نام دانش‌آموز",
  "پایان برنامه",
  "بیشترین فعالیت باز",
  "نزدیک‌ترین جلسه",
] as const;
export type Filters = { issue: string; order: (typeof orders)[number] };
export const initialFilters: Filters = { issue: "", order: "پیش‌فرض" };

export function rosterGroups(
  students: Student[],
  pulse: Pulse[],
  now = Date.now(),
) {
  const states = new Map(pulse.map((p) => [p.student, p]));
  const people = students.map((s) => {
    const p = states.get(s.student);
    return {
      s,
      p,
      flags: p ? issuesList.filter((label) => conditions[label](p, now)) : [],
    };
  });
  const working = people.filter(({ s }) => isWorkingCoachCase(s.serviceState));
  return [
    working,
    working.filter(({ p }) => p && (p.remaining === null || p.remaining <= 2)),
    working.filter(({ p }) => !!p?.pending),
    working.filter(({ p }) => !!p?.meeting),
    people.filter(({ s }) => !isWorkingCoachCase(s.serviceState)).map((person) => ({ ...person, flags: [] })),
  ];
}

const persian = new Intl.Collator("fa");
export function filteredRoster(people: Person[], { issue, order }: Filters) {
  const filtered = people.filter(
    ({ flags }) => !issue || flags.includes(issue),
  );
  if (order === "پیش‌فرض") return filtered;
  const weight = ({ p }: Person) => {
    if (order === "نام دانش‌آموز") return 0;
    // Pending data must never outrank students with known status.
    if (!p) return Infinity;
    if (order === "پایان برنامه") return p.remaining ?? -Infinity;
    if (order === "بیشترین فعالیت باز") return -p.pending;
    return p.meeting ? Date.parse(p.meeting) : Infinity;
  };
  return filtered.sort(
    (a, b) => weight(a) - weight(b) || persian.compare(a.s.name, b.s.name),
  );
}
