import { Plan, Cell, cell, serial, when, times, tasksFor } from "./plan";
import type { Report, Version } from "./src/types";
import { latin } from "./quick";
export function reportFor(rows: Report[], v: Version, k: string) {
  return (
    rows.find((r) => r.version === v._id && r.key === k) ||
    rows.find((r) => r.version === v.inherited?.[k] && r.key === k)
  );
}
export function remaining(c: Cell, r?: Report) {
  const item = cell.parse({
    ...c,
    locked: false,
    chain: undefined,
    offsets: undefined,
    fixed: undefined,
  });
  if (!r) return item;
  const bounds = latin(c.testsRange || "")
    .match(/\d+/g)
    ?.map(Number);
  const total = Number(latin(c.testCount)) || 0;
  if (total && r.tests) {
    item.testCount = String(Math.max(0, total - r.tests));
    item.testsRange =
      bounds?.length === 2 && r.tests < total
        ? bounds[0] + r.tests + " تا " + bounds[1]
        : "";
  }
  if (c.duration) item.duration = Math.max(1, c.duration - r.minutes);
  return item;
}
export function diff(old: Plan, p: Plan) {
  const list = (v: Plan) => new Map(tasksFor(v).map((t) => [t.key, t]));
  const left = list(old),
    right = list(p);
  return [...new Set([...left.keys(), ...right.keys()])].flatMap((k) => {
    const a = left.get(k),
      b = right.get(k);
    const desc = (t: typeof a, v: Plan) =>
      t
        ? [
            when(v.startDate, t.day).caption,
            t.part < 0 ? "هدف" : "پارت " + (t.part + 1),
            times(v, t.day)[t.part]?.range,
            t.subject,
            t.topic,
            t.source,
            t.testsRange,
            t.testCount,
            v.categories.find((c) => c.id === t.categoryId)?.label,
          ]
            .filter(Boolean)
            .join(" · ")
        : "—";
    const before = desc(a, old),
      after = desc(b, p);
    return before === after &&
      JSON.stringify(a) === JSON.stringify(b) &&
      serial(old.startDate) === serial(p.startDate)
      ? []
      : [{ key: k, before, after }];
  });
}
