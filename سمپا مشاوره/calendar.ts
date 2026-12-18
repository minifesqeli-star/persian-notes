import jalali from "jalaali-js";
import { Plan, tasksFor, when, times } from "./plan";
const escape = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n|\r/g, "\\n")
    .replace(/[,;]/g, "\\$&");
const fold = (s: string) => {
  const encoder = new TextEncoder();
  let line = "",
    out = "";
  for (const c of s) {
    if (encoder.encode(line + c).length > 74) {
      out += line + "\r\n ";
      line = "";
    }
    line += c;
  }
  return out + line;
};
export function calendar(p: Plan) {
  const stamp = (date: Date) =>
    date.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sampa//Consulting//FA",
    "CALSCALE:GREGORIAN",
  ];
  for (const t of tasksFor(p)) {
    const d = when(p.startDate, t.day),
      { gy, gm, gd } = jalali.toGregorian(d.year, d.month, d.day);
    const time = times(p, t.day)[t.part];
    const utc = (m: number) => new Date(Date.UTC(gy, gm - 1, gd, 0, m - 210));
    const day = (offset: number) =>
      stamp(new Date(Date.UTC(gy, gm - 1, gd + offset))).slice(0, 8);
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + crypto.randomUUID() + "@my.sampanote.ir",
      "DTSTAMP:" + stamp(new Date()),
      "SUMMARY:" + escape(t.subject + " " + t.topic),
      "DESCRIPTION:" +
        escape(
          [
            t.duration ? t.duration + " دقیقه" : "",
            t.source,
            t.testsRange,
            t.instruction,
            t.noteUrl,
          ]
            .filter(Boolean)
            .join(" · "),
        ),
    );
    if (t.floating)
      lines.push(
        "DTSTART;VALUE=DATE:" + day(0),
        "DTEND;VALUE=DATE:" + day(1),
        "TRANSP:TRANSPARENT",
      );
    else
      lines.push(
        "DTSTART:" + stamp(utc(time.start)),
        "DTEND:" + stamp(utc(time.end)),
      );
    lines.push("END:VEVENT");
  }
  return [...lines, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
