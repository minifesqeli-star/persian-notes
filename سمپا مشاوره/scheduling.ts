import {
  Plan,
  Cell,
  limit,
  conflicts,
  times,
  serial,
  sessions,
  cell,
} from "./plan";
export const loadDay = (p: Plan, d: number) =>
  sessions(p).reduce(
    (n, t) => n + (t.day === d && t.categoryId !== "rest" ? t.duration : 0),
    0,
  );
export function place(
  p: Plan,
  d: number,
  c: Cell,
  capacity: number,
  reverse = false,
) {
  if (d < 0 || d >= 7 * p.weeksCount || p.blocked.includes(d)) return;
  const max = p.days?.[d]?.capacity || capacity || 1440,
    used = loadDay(p, d);
  for (let n = 0; n < limit(p, d); n++) {
    const j = reverse ? limit(p, d) - 1 - n : n,
      k = d + "_" + j;
    if (p.cells[k] || used + (c.duration || p.parts[j].duration) > max)
      continue;
    p.cells[k] = cell.parse(c);
    const ts = times(p, d);
    if (
      ts
        .slice(0, limit(p, d))
        .every(
          (t, i) =>
            !p.cells[d + "_" + i] || (t.end <= 1440 && !conflicts(p, d, i)),
        )
    )
      return k;
    delete p.cells[k];
  }
}
export function distribute(
  plan: Plan,
  items: Cell[],
  from: number,
  until: number,
  capacity: number,
  mode: string,
) {
  const p = structuredClone(plan),
    days = Array.from(
      { length: Math.max(0, Math.min(until, 7 * p.weeksCount) - from) },
      (_, i) => i + from,
    );
  let missing = 0;
  const reverse = mode === "reverse";
  let edge = reverse ? Infinity : -1;
  for (const item of reverse ? [...items].reverse() : items) {
    const scores = days
      .map((d) => ({
        d,
        load: loadDay(p, d) / (p.days?.[d]?.capacity || capacity || 1440),
      }))
      .sort((a, b) =>
        mode === "early"
          ? a.d - b.d
          : reverse
            ? b.d - a.d
            : mode === "holiday"
              ? Number((serial(p.startDate) + b.d) % 7 === 4) -
                  Number((serial(p.startDate) + a.d) % 7 === 4) ||
                a.load - b.load
              : a.load - b.load,
      );
    const placed = scores.some(({ d }) => {
      if (reverse && d > edge) return false;
      const k = place(p, d, item, capacity, reverse);
      if (k) edge = d;
      return !!k;
    });
    if (!placed) missing += item.duration || plan.parts[0]?.duration || 60;
  }
  return { p, missing };
}
export function volume(c: Cell, total: number, size: number, start: number) {
  if (
    ![total, size, start].every((n) => Number.isSafeInteger(n) && n > 0) ||
    Math.ceil(total / size) > 196
  )
    throw Error("حجم یا اندازهٔ بازه معتبر نیست");
  return Array.from({ length: Math.ceil(total / size) }, (_, i) => {
    const a = start + i * size,
      n = Math.min(size, total - i * size);
    return { ...c, testCount: String(n), testsRange: a + " تا " + (a + n - 1) };
  });
}
export function reviewQueue(p: Plan, previous?: Plan) {
  const known = new Set(sessions(p).map((t) => t.reviewOf + "_" + t.interval));
  const seen = new Set<string>();
  return [p, ...(previous ? [previous] : [])].flatMap((source) =>
    sessions(source).flatMap((t) => {
      if (!t.chain || !t.offsets || seen.has(t.chain)) return [];
      seen.add(t.chain);
      return t.offsets
        .filter((n) => !known.has(t.chain + "_" + n))
        .map((n) => ({
          task: t,
          n,
          day: serial(source.startDate) + t.day + n - serial(p.startDate),
          source,
        }));
    }),
  );
}
export function scheduleReviews(p: Plan, capacity: number, previous?: Plan) {
  const next = structuredClone(p);
  for (const { task: t, day, n } of reviewQueue(p, previous)) {
    if (day < 0) continue;
    const c = cell.parse({
      reviewOf: t.chain,
      interval: n,
      subject: t.subject,
      source: t.source,
      chapter: t.chapter,
      topic: t.topic,
      categoryId: "review_book",
      duration: Math.min(t.duration, 30),
      noteUrl: t.noteUrl,
      pages: t.pages,
    });
    place(next, day, c, capacity);
  }
  return next;
}
