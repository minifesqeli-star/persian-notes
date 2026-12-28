import { z } from "zod";
import { Plan, cell, publishable, limit } from "./plan";
import { loadDay } from "./scheduling";
const at = z.string().regex(/^(?:[0-9]|1[0-3])_(?:[0-9]|1[0-3])$/);
export const proposals = z
  .array(
    z.discriminatedUnion("op", [
      z.object({
        op: z.literal("add"),
        key: at,
        subject: z.string().min(1).max(120),
        topic: z.string().max(300),
        tests: z.number().int().min(0).max(500),
        duration: z.number().int().min(1).max(360),
      }),
      z.object({ op: z.literal("move"), key: at, to: at }),
      z.object({
        op: z.literal("duration"),
        key: at,
        duration: z.number().int().min(1).max(360),
      }),
    ]),
  )
  .min(1)
  .max(30);
export type Suggestion = z.infer<typeof proposals>[number];
export function propose(p: Plan, items: Suggestion[], capacity: number, fixedStarts?:ReadonlyMap<string,string>) {
  const next = structuredClone(p),
    used = new Set<string>();
  const check = (key: string) => {
    const [d, i] = key.split("_").map(Number);
    if (
      d >= p.weeksCount * 7 ||
      i >= limit(p, d) ||
      p.blocked.includes(d) ||
      used.has(key) ||
      p.cells[key]?.locked
    )
      throw Error("خانه خارج از برنامه، تکراری یا قفل است");
    used.add(key);
  };
  for (const item of items) {
    const { key } = item,
      c = next.cells[key];
    check(key);
    if (item.op === "add") {
      if (c) throw Error("مقصد پر است");
      next.cells[key] = cell.parse({
        ...(fixedStarts?.has(key)?{fixed:fixedStarts.get(key)}:{}),
        subject: item.subject,
        topic: item.topic,
        duration: item.duration,
        testCount: String(item.tests),
        categoryId: item.tests ? "edu_test" : "textbook",
      });
    } else {
      if (!c) throw Error("پارت پیدا نشد");
      if (item.op === "move") {
        check(item.to);
        if (
          next.cells[item.to] ||
          c.chain ||
          c.reviewOf ||
          c.priority === "ضروری"
        )
          throw Error("مقصد پر است یا پارت وابسته یا ضروری است");
        next.cells[item.to] = c;
        delete next.cells[key];
      } else next.cells[key] = { ...c, duration: item.duration };
    }
  }
  const error = publishable(next);
  if (error) throw Error(error);
  for (let d = 0; d < 7 * p.weeksCount; d++)
    if (
      loadDay(next, d) >
      Math.max(loadDay(p, d), p.days?.[d]?.capacity || capacity || 1440)
    )
      throw Error("ظرفیت روز کافی نیست");
  return next;
}
