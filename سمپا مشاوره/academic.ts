import { z } from "zod";
const label = z.string().trim().min(1).max(140);
export const answer = z.number().int().min(1).max(4);
export const question = z.object({
  subject: label,
  topic: label,
  prompt: z.string().trim().min(1).max(1500),
  options: z.array(label).length(4),
  answer,
  difficulty: z.enum(["آسان", "متوسط", "سخت"]),
  explanation: z.string().max(800),
});
export const sheet = z.array(question).min(1).max(100);
export type Question = z.infer<typeof question>;
export function score(items: Question[], answers: number[]) {
  const rows = items.map((q, i) => ({
    subject: q.subject,
    topic: q.topic,
    difficulty: q.difficulty,
    number: i + 1,
    status:
      answers[i] === 0 ? "نزده" : answers[i] === q.answer ? "درست" : "غلط",
  }));
  const correct = rows.filter((q) => q.status === "درست").length,
    wrong = rows.filter((q) => q.status === "غلط").length;
  return {
    rows,
    correct,
    wrong,
    blank: items.length - correct - wrong,
    percent: Math.round(((correct - wrong / 3) / items.length) * 1000) / 10,
  };
}
export type Result = ReturnType<typeof score> & {
  rank?: number;
  scaled?: number;
  paper?: string;
  title: string;
  _id: string;
  at: string;
};
