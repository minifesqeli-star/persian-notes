import { z } from "zod";
import { Plan, cell, limit } from "./plan";
import { policyError } from "./studyPolicy";
const at = z.string().regex(/^(?:[0-9]|1[0-3])_(?:[0-9]|1[0-3])$/);
export const proposals = z
  .array(
    z.discriminatedUnion("op", [
      z.object({
        op: z.literal("add"),
        key: at,
        subject: z.string().min(1).max(120),
        topic: z.string().max(300),
        tests: z.number().int().min(0).max(500).multipleOf(5),
        duration: z.number().int().min(5).max(360).multipleOf(5),
        categoryId: z.enum(["textbook","video","handout","review_book","edu_test","mastery_test","timed_test","review_test","exam_analysis"]).optional(),
      }),
      z.object({ op: z.literal("move"), key: at, to: at }),
      z.object({
        op: z.literal("duration"),
        key: at,
        duration: z.number().int().min(5).max(360).multipleOf(5),
      }),
    ]),
  )
  .min(1)
  .max(30);
export type Suggestion = z.infer<typeof proposals>[number];
export function propose(p: Plan, items: Suggestion[], capacity: number) {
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
        subject: item.subject,
        topic: item.topic,
        duration: item.duration,
        testCount: String(item.tests),
        categoryId: item.categoryId ?? (item.tests ? "edu_test" : "textbook"),
      });
    } else {
      if (!c) throw Error("پارت پیدا نشد");
      if(c.chain || c.reviewOf || c.priority==="ضروری" || ["exam_time","exam_analysis","rest"].includes(c.categoryId))throw Error("پارت محفوظ است");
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
  const error = policyError(p,next,capacity);
  if(error) throw Error(error);
  return next;
}
