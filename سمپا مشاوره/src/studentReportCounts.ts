/* UX-100/112/113 — distinguish an omitted count from a recorded zero.
 * These are presentation helpers only; report payload and persistence are unchanged. */
type Counts = { tests?: number | null; correct?: number | null; wrong?: number | null };
export function knownCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
export function countInput(value: string) {
  return value.trim() !== "" && knownCount(Number(value)) ? Number(value) : undefined;
}
export function reportBlank({ tests, correct, wrong }: Counts): number | undefined {
  return knownCount(tests) && knownCount(correct) && knownCount(wrong) &&
    correct + wrong <= tests ? tests - correct - wrong : undefined;
}
export function reportCountsText(row: Counts, fa: (n: number) => string) {
  const { tests, correct, wrong } = row;
  const rightKnown = knownCount(correct), wrongKnown = knownCount(wrong);
  const blank = reportBlank(row);
  if (blank !== undefined && rightKnown && wrongKnown) {
    return "درست " + fa(correct) + "، غلط " + fa(wrong) + "، نزده " + fa(blank);
  }
  if (rightKnown && wrongKnown) {
    return "درست " + fa(correct) + "، غلط " + fa(wrong) + "؛ تعداد نزده قابل محاسبه نیست.";
  }
  if (rightKnown) return "درست " + fa(correct) + "؛ غلط و نزده ثبت نشده‌اند.";
  if (wrongKnown) return "غلط " + fa(wrong) + "؛ درست و نزده ثبت نشده‌اند.";
  return knownCount(tests) && tests > 0 ? "درست، غلط و نزده ثبت نشده‌اند." : "";
}
// With mixed evidence, do not silently discard incomplete reports and present
// the accuracy of the remaining subset as if it represented the whole subject.
export function subjectResponseAccuracy(rows: readonly Counts[]) {
  let right = 0, answered = 0, incomplete = false;
  for (const row of rows) {
    if (row.tests === 0 && row.correct == null && row.wrong == null) continue;
    if (reportBlank(row) === undefined || !knownCount(row.correct) || !knownCount(row.wrong)) {
      incomplete = true;
      continue;
    }
    right += row.correct;
    answered += row.correct + row.wrong;
  }
  return { incomplete, percent: !incomplete && answered > 0 ? Math.round(100 * right / answered) : undefined };
}

export function reportNumber(value:string,max:number):number|undefined {
 const s=value.trim().replace(/[۰-۹٠-٩]/g,c=>String(c.charCodeAt(0)-(c<"۰"?1632:1776)));
 if(!/^\d+$/.test(s))return undefined;
 const n=Number(s);return Number.isSafeInteger(n)&&n<=max?n:undefined;
}
