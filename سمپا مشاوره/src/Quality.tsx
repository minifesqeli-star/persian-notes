import { reportFor } from "../revisions";
import { useEffect, useState } from "react";
import { warnings } from "../quality";
import { Plan, sessions, when } from "../plan";
import { api, fa } from "./ui";
import { metrics } from "./Progress";
import { RecordData, Student } from "./types";
import type { Result } from "../academic";
export function Quality({
  p,
  data,
  s,
  ignored,
  ignore,
  jump,
}: {
  p: Plan;
  data: RecordData;
  s: Student;
  ignored: string[];
  ignore: (keys: string[]) => void;
  jump: (k: string) => void;
}) {
  const tasks = sessions(p),
    issues = warnings(p, s.dailyMinutes || 0, data.reports).filter(
      (w) => !ignored.includes(w.key + w.reason),
    );
  const old = data.current ? sessions(data.current.plan) : [];
  const actual = old.flatMap(
    (t) => reportFor(data.reports, data.current!, t.key) ?? [],
  );
  const subjects = [
    ...new Set(
      [...old, ...tasks, ...actual].map((t) => t.subject).filter(Boolean),
    ),
  ];
  const sum = (list: typeof tasks, subject: string) =>
    list.reduce((a, t) => a + (t.subject === subject ? t.duration : 0), 0);
  return (
    <details open className="panel">
      <summary>
        کنترل برنامه · {fa(issues.length)} نکته ·{" "}
        {fa(
          tasks
            .filter((t) => t.categoryId.startsWith("review"))
            .reduce((a, t) => a + t.duration, 0),
        )}{" "}
        دقیقه مرور
      </summary>
      {issues.map((w) => {
        const [d, i] = w.key.split("_").map(Number);
        return (
          <div className="row" key={w.key + w.reason}>
            <button onClick={() => jump(w.key)}>
              {when(p.startDate, d).caption} · پارت {fa(i + 1)}
            </button>
            {w.reason}
            <button onClick={() => ignore([...ignored, w.key + w.reason])}>
              نادیده بگیر
            </button>
          </div>
        );
      })}
      {!!ignored.length && (
        <button onClick={() => ignore([])}>نمایش همه</button>
      )}
      <p>مقایسه به دقیقه · گزارش ثبت‌نشده با خط تیره مشخص شده</p>
      <div className="tableBox">
        <table>
          <thead>
            <tr>
              {["درس", "آخرین انتشار", "گزارش واقعی", "پیش‌نویس"].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {subjects.map((t) => (
              <tr key={t}>
                <th>{t}</th>
                <td>{fa(sum(old, t))}</td>
                <td>
                  {actual.some((r) => r.subject === t)
                    ? fa(
                        actual.reduce(
                          (a, r) => a + (r.subject === t ? r.minutes : 0),
                          0,
                        ),
                      )
                    : "—"}
                </td>
                <td>{fa(sum(tasks, t))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
export function Evidence({
  s,
  data,
  subject,
}: {
  s: Student;
  data: RecordData;
  subject: string;
}) {
  const [loaded, set] = useState<{ student: string; results: Result[] | null }>();
  const [attempt, retry] = useState(0);
  const results = loaded?.student === s.student ? loaded.results : undefined;
  useEffect(() => {
    const stop = new AbortController();
    const student = s.student;
    set(undefined);
    api("exams/" + student, undefined, stop.signal)
      .then((v) => {
        if (!stop.signal.aborted) set({ student, results: Array.isArray(v.results) ? v.results : null });
      })
      .catch(() => {
        if (!stop.signal.aborted) set({ student, results: null });
      });
    return () => stop.abort();
  }, [s.student, attempt]);
  const rows = data.reports.filter((r) => r.subject === subject),
    review = s.subjects?.find((r) => r.subject === subject);
  const scores = (results || [])
    .map((r) => r.rows.filter((q) => q.subject === subject))
    .filter((r) => r.length)
    .slice(0, 3);
  const all = scores.flat();
  const observed = metrics(data.reports);
  const summarize = (days: number) => {
    const count = observed.reported.slice(0, days).filter(Boolean).length;
    const total = observed.totals.slice(0, days).reduce((a, n) => a + n, 0);
    return count ? fa(Math.round(total / count)) + " دقیقه (" + fa(count) + " روز دارای گزارش)" : "بدون گزارش";
  };
  return (
    <details open>
      <summary>
        شواهد عملکرد {subject} · {fa(rows.length)} گزارش
      </summary>
      <p>
        میانگین زمان ثبت‌شدهٔ کل، فقط روزهای دارای گزارش · ۷ روز:{" "}
        {summarize(7)}؛ ۳۰ روز: {summarize(30)}
      </p>
      {review && (
        <p>
          {review.rating} · قوت {review.strong || "—"} · ضعف{" "}
          {review.weak || "—"}
        </p>
      )}
      {!!rows.length && (
        <p>
          آخرین گزارش {new Date(rows[0].at).toLocaleDateString("fa-IR")} ·{" "}
          {fa(rows.filter((r) => r.done).length)} تکمیل‌شده از {fa(rows.length)}
        </p>
      )}
      {results === undefined && <p role="status">در حال دریافت کارنامه‌ها…</p>}
      {results === null && <div role="alert">
        <p>دریافت کارنامه‌ها انجام نشد؛ این وضعیت به معنی نبود کارنامه نیست.</p>
        <button type="button" onClick={() => retry((n) => n + 1)}>تلاش دوباره</button>
      </div>}
      {Array.isArray(results) && !all.length && <p>برای این درس نتیجهٔ سؤال‌به‌سؤال در کارنامه‌های دریافت‌شده ثبت نشده.</p>}
      {!!all.length && (
        <p>
          درصد با نمره منفی در {fa(scores.length)} آزمون اخیر ·{" "}
          {fa(
            Math.round(
              (100 *
                (all.filter((r) => r.status === "درست").length -
                  all.filter((r) => r.status === "غلط").length / 3)) /
                all.length,
            ),
          )}
          ٪ از {fa(all.length)} سؤال دارای داده · مباحث غلط یا نزده{" "}
          {Array.from(
            new Set(all.filter((r) => r.status !== "درست").map((r) => r.topic)),
          )
            .slice(0, 5)
            .join("، ") || "ندارد"}
        </p>
      )}
    </details>
  );
}
