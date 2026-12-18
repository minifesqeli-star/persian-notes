import type { Plan } from "./plan";
export type Goal = NonNullable<Plan["goals"]>[number][number];
export function rows(p: Plan, d: number) {
  if (d < 0 || d >= 7 * p.weeksCount || p.blocked.includes(d))
    throw Error("روز مقصد فعال نیست");
  p.goals ??= {};
  return (p.goals[d] ??= []);
}
export function insertGoals(
  p: Plan,
  d: number,
  text: string[],
  index?: number,
) {
  const a = rows(p, d);
  if (a.length + text.length > 30 || text.some((t) => t.length > 300))
    throw Error("هر روز تا ۳۰ هدف و هر هدف تا ۳۰۰ نویسه ظرفیت دارد.");
  a.splice(
    index ?? a.length,
    0,
    ...text.map((t) => ({ text: t, id: crypto.randomUUID() })),
  );
}
export function moveGoal(
  p: Plan,
  from: number,
  id: string,
  to: number,
  before?: string,
) {
  const a = rows(p, from),
    b = rows(p, to),
    i = a.findIndex((g) => g.id === id);
  if (i < 0 || id === before) return;
  if (a !== b && b.length >= 30) throw Error("روز مقصد ۳۰ هدف دارد.");
  const [item] = a.splice(i, 1);
  const j = b.findIndex((g) => g.id === before);
  b.splice(j < 0 ? b.length : j, 0, item);
}
export function copyGoals(p: Plan, from: number, to: number) {
  const items = p.goals?.[from]?.filter((g) => g.text.trim()) || [];
  if (!p.blocked.includes(from) && items.length)
    insertGoals(
      p,
      to,
      items.map((g) => g.text),
    );
}
export function duplicateWeek(p: Plan) {
  p.weeksCount = 2;
  for (let d = 0; d < 7; d++) {
    copyGoals(p, d, d + 7);
    if (p.blocked.includes(d)) continue;
    for (let j = 0; j < p.parts.length; j++) {
      const item = p.cells[d + "_" + j],
        key = d + 7 + "_" + j;
      if (!item) continue;
      if (p.cells[key] || p.blocked.includes(d + 7))
        throw Error("پارت مقصد پر یا روز تعطیل است. ابتدا مقصد را آزاد کن.");
      p.cells[key] = structuredClone(item);
    }
  }
}
