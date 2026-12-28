import type {Report} from "./types";
export function metrics(rows: Report[], now = Date.now()) {
  const days = (t: number) => Math.floor((t + 12600000) / 86400000);
  const totals = Array.from({ length: 60 }, () => 0);
  const reported = Array.from({ length: 60 }, () => false);
  const testTotals = Array.from({ length: 60 }, () => 0);
  for (const r of rows) {
    const d = days(now) - days(Date.parse(r.recorded || r.at));
    if (d >= 0 && d < 60) {
      reported[d] = true;
      totals[d] += r.minutes;
      testTotals[d] += r.tests;
    }
  }
  const sum = (i: number, n: number) =>
    totals.slice(i, i + n).reduce((a, t) => a + t, 0);
  let streak = 0;
  for (let i = totals[0] ? 0 : 1; totals[i]; i++) streak++;
  return {
    week: sum(0, 7),
    before: sum(7, 7),
    month: sum(0, 30),
    previous: sum(30, 30),
    best: Math.max(...totals),
    streak,
    totals,
    reported,
    testTotals,
    reportedWeek: reported.slice(0, 7).filter(Boolean).length,
  };
}
