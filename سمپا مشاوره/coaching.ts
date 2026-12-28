import { Plan, Cell, limit, conflicts, times, sessions } from "./plan";
import { quick, subjects } from "./quick";
import { insertGoals, rows } from "./goalEditing";

const names = [...subjects, "زیست", "زبان", "زمین"].sort(
  (a, b) => b.length - a.length,
);
export function interpret(text: string, books: string[] = []) {
  const clean = text.replace(/[،,]/g, " ").replace(/\s+/g, " ").trim();
  const subject = names.find((n) =>
    (" " + clean + " ").includes(" " + n + " "),
  );
  try {
    const c = quick(
      subject
        ? subject + " " + (" " + clean + " ").replace(" " + subject + " ", " ")
        : "عمومی " + clean,
      subjects,
      books,
    );
    return { ...c, subject: subject || "" };
  } catch {
    return undefined;
  }
}

export function overview(p: Plan, day: number, target: number, range?: number[]) {
  const start = day >= 7 ? 7 : 0;
  const days = (range || Array.from({length:7},(_,i)=>i+start)).map(d=>({
    day: d,
    minutes: 0,
    tests: 0,
    count: 0,
    unknown: 0,
    capacity: p.days?.[d]?.capacity ?? target,
  }));
  const totals = new Map<string, number>();
  function add(d: number, subject: string, minutes: number, tests: number) {
    const row = days.find(row=>row.day===d);
    if (!row || p.blocked.includes(d)) return;
    row.count++;
    row.minutes += minutes;
    row.tests += tests;
    if (!minutes) row.unknown++;
    const name = subject === "زیست" ? "زیست‌شناسی" : subject || "بدون درس مشخص";
    if (minutes) totals.set(name, (totals.get(name) || 0) + minutes);
  }
  for (const t of sessions(p))
    if (t.categoryId !== "rest") add(t.day, t.subject, t.duration, t.tests);
  for (const d of days)
    for (const g of p.goals?.[d.day] || []) {
      if (!g.text.trim()) continue;
      const c = interpret(g.text);
      add(d.day, c?.subject || "", c?.duration || 0, Number(c?.testCount) || 0);
    }
  return {
    days,
    shares: [...totals].sort((a, b) => b[1] - a[1]),
    minutes: days.reduce((a, t) => a + t.minutes, 0),
    tests: days.reduce((a, t) => a + t.tests, 0),
    unknown: days.reduce((a, t) => a + t.unknown, 0),
  };
}

export function convert(p: Plan, d: number, id: string, c: Cell) {
  const a = rows(p, d),
    i = a.findIndex((g) => g.id === id);
  if (i < 0 || !c.subject.trim()) throw Error("درس و هدف را مشخص کن");
  if (!p.parts.length) p.parts = [{ id: "p0", duration: c.duration || 60 }];
  for (let j = 0; j < limit(p, d); j++) {
    const key = d + "_" + j;
    if (p.cells[key]) continue;
    p.cells[key] = c;
    if (
      times(p, d)
        .slice(0, limit(p, d))
        .some(
          (t, k) =>
            p.cells[d + "_" + k] && (t.end > 1440 || conflicts(p, d, k)),
        )
    ) {
      delete p.cells[key];
      continue;
    }
    a.splice(i, 1);
    return key;
  }
  throw Error(
    "پارت آزاد متناسب با این زمان وجود ندارد. تعداد پارت‌ها یا مدت را تغییر بده.",
  );
}
export function batchGoals(
  p: Plan,
  keys: string[],
  op: "copy" | "move" | "delete",
  dest?: number,
) {
  const picked = Array.from({ length: p.weeksCount * 7 }, (_, d) =>
    (p.goals?.[d] || []).filter((g) => keys.includes(d + ":" + g.id)),
  ).flat();
  if (picked.length !== keys.length) throw Error("اهداف را دوباره انتخاب کن");
  if (op !== "copy")
    for (const [d, a] of Object.entries(p.goals || {}))
      p.goals![d] = a.filter((g) => !keys.includes(d + ":" + g.id));
  if (op === "copy")
    insertGoals(
      p,
      dest!,
      picked.map((g) => g.text),
    );
  if (op === "move") {
    const a = rows(p, dest!);
    if (a.length + picked.length > 30) throw Error("ظرفیت مقصد کافی نیست");
    a.push(...picked);
  }
}
export function studySequence(p: Plan, day: number, topic: string) {
  const available = Array.from(
    { length: p.weeksCount * 7 - day },
    (_, i) => day + i,
  ).filter((d) => !p.blocked.includes(d) && (p.goals?.[d]?.length || 0) < 30);
  if (available[0] !== day || available.length < 3)
    throw Error(
      "از روز انتخابی سه روز آزاد لازم است. هفته دوم را هم می‌توانی اضافه کنی.",
    );
  const dates = [
    day,
    available[1],
    available.find((d, i) => i >= 2 && d >= day + 3) ?? available[2],
  ];
  return dates.map((d, i) => ({
    day: d,
    text: ["آموزش", "تمرین", "مرور"][i] + " " + topic,
  }));
}
