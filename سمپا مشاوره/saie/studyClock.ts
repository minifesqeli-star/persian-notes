import { times, type Plan } from "../plan";
import type { StrategicPlanningInput } from "./strategicPlanning";

export const latinDigits = (s: string) =>
  s.replace(/[۰-۹٠-٩]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(d) % 10));
const minutes = (value: string) => {
  const [hour, minute = 0] = value.split(":").map(Number);
  return hour * 60 + minute;
};
export const clockText = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
export type StudyWindow = { start: number; end: number };
export function requestWindow(text: string): StudyWindow | undefined {
  const m = latinDigits(text).match(
    /(?:از\s*(?:ساعت\s*)?|ساعت\s*)(\d{1,2}(?::\d{2})?)\s*(?:تا|الی|–|-)\s*(?:ساعت\s*)?(\d{1,2}(?::\d{2})?)(?![\d:]|\s*(?:دقیقه|تست|سؤال|صفحه|دی|بهمن|اسفند))/,
  );
  if (!m) return;
  const start = minutes(m[1]),
    end = minutes(m[2]);
  if (
    [m[1], m[2]].some((v) => Number(v.split(":")[1]) >= 60) ||
    start >= end ||
    end > 1440
  )
    throw Error("ساعت شروع و پایان را به ترتیب و در یک روز وارد کن.");
  return { start, end };
}
export function intersectWindows(
  days: number[],
  availability: StrategicPlanningInput["availability"],
  requested?: StudyWindow,
) {
  if (!requested) return availability;
  const entries = (availability || []).map((row) => ({
    ...row,
    windows: row.windows
      .map((x) => ({
        start: Math.max(x.start, requested.start),
        end: Math.min(x.end, requested.end),
      }))
      .filter((x) => x.end > x.start),
  }));
  for (const day of days)
    if (!entries.some((x) => x.day === day))
      entries.push({ day, windows: [requested] });
  return entries;
}
// Preserve all existing clocks. A generated slot may move forward to the
// earliest free interval, never through a class or into the next day.
export function studyStart(
  plan: Plan,
  day: number,
  part: number,
  duration: number,
  windows: StudyWindow[] | undefined,
  notBefore = 0,
) {
  const natural = times(plan, day)[part]?.start;
  if (natural === undefined || natural < 0) return null;
  const previous = times(plan, day)
    .slice(0, part)
    .filter((_, i) => plan.cells[day + "_" + i]);
  const gap = plan.days?.[day]?.gap ?? plan.breakMinutes;
  const earliest =
    windows &&
    windows.length &&
    !plan.days?.[day] &&
    windows[0].start < natural &&
    windows[0].end <= natural
      ? Math.max(
          windows[0].start,
          ...previous.filter((t) => t.end >= 0).map((t) => t.end + gap),
        )
      : natural;
  const blocked = plan.busy
    .filter((x) => x.day === day)
    .map((x) => ({ start: minutes(x.start), end: minutes(x.end) }));
  for (const [key, c] of Object.entries(plan.cells)) {
    const [d, i] = key.split("_").map(Number);
    if (d === day && !c.floating && c.fixed) blocked.push(times(plan, d)[i]);
  }
  blocked.sort((a, b) => a.start - b.start);
  for (const window of windows ?? [{ start: 0, end: 1440 }]) {
    let start = Math.max(earliest, window.start, notBefore);
    for (const b of blocked)
      if (start < b.end && start + duration > b.start) start = b.end;
    if (start + duration <= window.end)
      return start === natural ? undefined : clockText(start);
  }
  return null;
}
