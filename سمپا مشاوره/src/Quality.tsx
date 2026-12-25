import { reportFor } from "../revisions";
import { useEffect, useState } from "react";
import { warnings } from "../quality";
import { Plan, sessions, when } from "../plan";
import { api, fa } from "./ui";
import { metrics } from "./Progress";
import { RecordData, Student } from "./types";
import type { Result } from "../academic";
import { subjectQualityEvidence,subjectReportCoverage } from "../subjectQualityEvidence";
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
  const old = data.current ? sessions(data.current.plan).filter(t=>t.categoryId!=="rest") : [];
  const actual = old.map(t=>({subject:t.subject,report:reportFor(data.reports,data.current!,t.key)}));
  const subjects = [
    ...new Set(
      [...old, ...tasks.filter(t=>t.categoryId!=="rest")].map((t) => t.subject).filter(Boolean),
    ),
  ];
  const sum = (list: typeof tasks, subject: string) =>
    list.reduce((a, t) => a + (t.subject === subject && t.categoryId!=="rest" ? t.duration : 0), 0);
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
      <p>زمان گزارش‌شده فقط از فعالیت‌های دارای گزارش معتبر محاسبه می‌شود؛ پوشش ناقص در ستون گزارش مشخص است.</p>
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
            {subjects.map((t) => {
              const evidence=subjectReportCoverage(actual.filter(r=>r.subject===t).map(r=>r.report));
              return <tr key={t}>
                <th>{t}</th>
                <td>{fa(sum(old, t))}</td>
                <td>
                  {evidence.reported?fa(evidence.minutes):"—"}
                  {evidence.total>0&&<small> · {fa(evidence.reported)} از {fa(evidence.total)} گزارش معتبر{!evidence.complete?" · پوشش ناقص":""}</small>}
                </td>
                <td>{fa(sum(tasks, t))}</td>
              </tr>;
            })}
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
  const scores=subjectQualityEvidence(results||[],subject);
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
      {Array.isArray(results)&&!scores.length&&<p>کارنامه‌ای ثبت نشده است.</p>}
      {scores.length>0&&<small>نتیجه هر آزمون جداگانه است؛ درصدها با توجه به تفاوت مباحث و سطح تجمیع نمی‌شوند.</small>}
      {scores.map(score=><div key={score.id} className="stack">
        <b>{score.title}</b>
        {score.kind==="unavailable"?<small>اطلاعات سؤال‌به‌سؤال ناقص یا ناسازگار است؛ درصد محاسبه نمی‌شود.</small>
          :score.kind==="not-in-exam"?<small>این درس در سؤال‌های ثبت‌شده آزمون وجود ندارد.</small>
          :<p>{score.percent===null?"—":fa(score.percent)+"٪"} · {fa(score.total)} سؤال · {fa(score.wrong)} غلط و {fa(score.blank)} نزده{score.total<5?" · نمونه کم":""}{score.topics.length?" · مباحث قابل بررسی: "+score.topics.join("، "):""}</p>}
      </div>)}
    </details>
  );
}
