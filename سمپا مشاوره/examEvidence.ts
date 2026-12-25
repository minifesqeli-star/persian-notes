// Deterministic analysis of existing scored question rows; no model/API call.
// No inference about attention, mastery, causes, speed, or learning potential.
type Status = "درست" | "غلط" | "نزده";
type Row = { number: number; subject: string; topic: string; status: Status };
type Counts = { correct: number; wrong: number; blank: number; total: number };
export const SCORE_RULE = "four-choice-negative-third-v1";
const zero = (): Counts => ({ correct: 0, wrong: 0, blank: 0, total: 0 });
const count = (c: Counts, s: Status) => {
  c.total++;
  if (s === "درست") c.correct++;
  else if (s === "غلط") c.wrong++;
  else c.blank++;
};
export const netPercent = ({ correct, wrong, total }: Counts) =>
  total ? Math.round(((correct - wrong / 3) / total) * 1000) / 10 : null;
const validRow = (value: unknown): value is Row => {
  if (!value || typeof value !== "object") return false;
  const r = value as Partial<Row>;
  return typeof r.number === "number" && Number.isInteger(r.number) && r.number > 0 &&
    typeof r.subject === "string" && r.subject.trim().length > 0 &&
    typeof r.topic === "string" && r.topic.trim().length > 0 &&
    (r.status === "درست" || r.status === "غلط" || r.status === "نزده");
};
export type EvidenceTopic = Counts & {
  subject: string; topic: string; questionNumbers: readonly number[];
  sampleSmall: boolean; suggestion: "more-evidence" | "review-errors" | "practice-unanswered" | "maintain";
};
export function analyzeExamEvidence(input: { rows?: unknown; correct?: unknown; wrong?: unknown; blank?: unknown; percent?: unknown; scoringRule?: unknown }) {
  if (input.scoringRule!==undefined && input.scoringRule!==SCORE_RULE)
    return { status:"unavailable" as const,reason:"unsupported-rule" as const };
  if (!Array.isArray(input.rows) || input.rows.length === 0 || input.rows.length > 1000)
    return { status: "unavailable" as const, reason: "missing-rows" as const };
  const seen = new Set<number>();
  const totals = zero();
  const topics = new Map<string, Counts & { subject: string; topic: string; questionNumbers: number[] }>();
  const subjects = new Map<string, Counts & { subject: string }>();
  for (const row of input.rows) {
    if (!validRow(row) || seen.has(row.number))
      return { status: "unavailable" as const, reason: "invalid-rows" as const };
    seen.add(row.number);
    const subject = row.subject.trim(), topic = row.topic.trim();
    const key = JSON.stringify([subject, topic]);
    if (!topics.has(key)) topics.set(key, { ...zero(), subject, topic, questionNumbers: [] });
    if (!subjects.has(subject)) subjects.set(subject, { ...zero(), subject });
    const entry = topics.get(key)!;
    entry.questionNumbers.push(row.number);
    count(entry, row.status);
    count(subjects.get(subject)!, row.status);
    count(totals, row.status);
  }
  if (totals.correct !== input.correct || totals.wrong !== input.wrong || totals.blank !== input.blank ||
      netPercent(totals) !== input.percent)
    return { status: "unavailable" as const, reason: "inconsistent-score" as const };
  const topicRows: EvidenceTopic[] = [...topics.values()].map((t) => ({
    ...t, questionNumbers: [...t.questionNumbers].sort((a,b) => a-b),
    // Fewer than 5 is a UI caution threshold only, not a psychometric diagnosis.
    sampleSmall: t.total < 5,
    suggestion: t.total < 5 ? "more-evidence" : t.wrong ? "review-errors" : t.blank ? "practice-unanswered" : "maintain",
  }));
  topicRows.sort((a,b) => Number(a.sampleSmall)-Number(b.sampleSmall) || (b.wrong+b.blank)-(a.wrong+a.blank));
  return { status: "ready" as const, scoreRule: SCORE_RULE, totals, topics: topicRows, subjects: [...subjects.values()] };
}
