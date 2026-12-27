import { latin } from "./quick";
import { limit } from "./plan";
import { Plan, Cell, cell, count } from "./plan";
export const position = (key: string) => key.split("_").map(Number);
export function rectangle(a: string, b: string, p: Plan) {
  const [x, y] = position(a),
    [i, j] = position(b),
    out: string[] = [];
  for (let d = Math.min(x, i); d <= Math.max(x, i); d++)
    if (!p.blocked.includes(d))
      for (let n = Math.min(y, j); n <= Math.max(y, j); n++)
        if (n < limit(p, d)) out.push(d + "_" + n);
  return out;
}
export function lockedChange(p: Plan, n: Plan) {
  return Object.entries(p.cells).some(([k, c]) => {
    const [d, i] = position(k);
    return (
      c.locked &&
      (JSON.stringify(c) !== JSON.stringify(n.cells[k]) ||
        !n.parts[i] ||
        d >= n.weeksCount * 7 ||
        n.blocked.includes(d) !== p.blocked.includes(d))
    );
  });
}
// Clear only writing within the current draft's period. Hidden legacy rows
// outside this period and locked cells are not part of this action.
const inPeriod = (key: string, p: Plan) => +key.split("_")[0] < p.weeksCount * 7;
export function hasDraftWriting(p: Plan) {
  return !!p.meta.notes || Object.entries(p.cells).some(([key, c]) => inPeriod(key,p) && !c.locked) ||
    Object.entries(p.goals || {}).some(([key, rows]) => inPeriod(key,p) && rows.length);
}
export function clearDraftWriting(p: Plan) {
  if (!hasDraftWriting(p)) return;
  for (const [key, c] of Object.entries(p.cells))
    if (inPeriod(key,p) && !c.locked) delete p.cells[key];
  for (const key of Object.keys(p.goals || {}))
    if (inPeriod(key,p)) delete p.goals![key];
  p.meta.notes = "";
  p.retainStartDate = true;
}
export function advance(c: Cell, step: number) {
  const inc = (s: string) =>
    latin(s)
      .replace(/(\d+)\s*(تا|-)\s*(\d+)/g, (_, a, sep, b) => {
        const dx = step * (+b - a + 1);
        return +a + dx + " تا " + (+b + dx);
      })
      .replace(
        /(جلسه|گفتار|فصل) (\d+)/g,
        (_, name, n) => name + " " + (+n + step),
      );
  return {
    ...c,
    topic: inc(c.topic),
    pages: inc(c.pages || ""),
    testsRange: inc(c.testsRange || ""),
    locked: false,
  };
}
export function shift(p: Plan, keys: string[], to: string, move: boolean) {
  const [d, i] = position(to),
    [a, b] = position(keys[0]);
  const entries = keys.map((k) => {
    const [x, y] = position(k),
      r = d + x - a,
      j = i + y - b,
      t = r + "_" + j;
    if (
      r < 0 ||
      r >= p.weeksCount * 7 ||
      p.blocked.includes(r) ||
      j >= limit(p, r) ||
      !p.parts[j] ||
      (p.cells[t] && !(move && keys.includes(t)))
    )
      throw Error("مقصد خالی یا در دسترس نیست");
    return [t, p.cells[k]] as const;
  });
  if (move) keys.forEach((k) => delete p.cells[k]);
  for (const [k, c] of entries) if (c) p.cells[k] = { ...c, locked: false };
}
export function splitMerge(p: Plan, keys: string[], split: boolean) {
  const [a, ...rest] = keys,
    c = p.cells[a];
  if (
    !c ||
    !rest.length ||
    keys.some(
      (k, i) =>
        position(k)[0] !== position(a)[0] ||
        position(k)[1] !== position(a)[1] + i,
    )
  )
    throw Error("پارت‌های پشت‌سرهم یک روز را به ترتیب انتخاب کن");
  if (split) {
    if (rest.some((k) => p.cells[k]))
      throw Error("بعد از پارت اول خانه‌های خالی انتخاب کن");
    const total = count(c);
    const duration = c.duration || p.parts[position(a)[1]].duration;
    if (duration < keys.length) throw Error("مدت برای تقسیم کافی نیست");
    const range = latin(c.testsRange || "")
      .match(/\d+/g)
      ?.map(Number);
    const size = Math.floor(total / keys.length),
      extra = total % keys.length;
    const start = (i: number) =>
      (range?.[0] || 1) + i * size + Math.min(i, extra);
    keys.forEach(
      (k, i) =>
        (p.cells[k] = {
          ...c,
          fixed: i ? "" : c.fixed,
          duration:
            Math.floor(duration / keys.length) +
            (i < duration % keys.length ? 1 : 0),
          testsRange:
            range?.length === 2 && start(i + 1) > start(i)
              ? start(i) + " تا " + (start(i + 1) - 1)
              : "",
          topic: c.topic + " · بخش " + (i + 1),
          testCount: String(
            Math.floor(total / keys.length) + (i < total % keys.length ? 1 : 0),
          ),
        }),
    );
  } else {
    if (rest.some((k) => p.cells[k]?.subject !== c.subject))
      throw Error("درس همهٔ پارت‌ها باید یکسان باشد");
    p.cells[a] = {
      ...c,
      duration: keys.reduce(
        (n, k) => n + (p.cells[k].duration || p.parts[position(k)[1]].duration),
        0,
      ),
      testsRange: keys
        .map((k) => p.cells[k].testsRange)
        .filter(Boolean)
        .join("، "),
      topic: keys.map((k) => p.cells[k].topic).join("، "),
      testCount: String(keys.reduce((n, k) => n + count(p.cells[k]), 0)),
    };
    rest.forEach((k) => delete p.cells[k]);
  }
}
