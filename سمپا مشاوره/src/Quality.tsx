import {analyticsMetricRows,reportAnalytics} from "./reportAnalytics";
import "./plannerEvidenceInteriors.css";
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
  const reviewMinutes = tasks.filter(t=>t.categoryId.startsWith("review")).reduce((a,t)=>a+t.duration,0);
  const maxMinutes = Math.max(1,...subjects.flatMap(t=>[sum(old,t),sum(tasks,t),subjectReportCoverage(actual.filter(r=>r.subject===t).map(r=>r.report)).minutes]));
  return (
    <details open className="panel ptei ptei-quality">
      <summary>کنترل کیفیت برنامه</summary>
      <div className="ptei-metrics">
        <div><small>موارد نیازمند بررسی</small><strong>{fa(issues.length)}</strong></div>
        <div><small>زمان مرور</small><strong>{fa(reviewMinutes)} <small>دقیقه</small></strong></div>
        <div><small>درس‌های برنامه</small><strong>{fa(subjects.length)}</strong></div>
      </div>
      <div className="ptei-sectionHeader"><h4>موارد نیازمند بررسی</h4>{!!ignored.length&&<button onClick={()=>ignore([])}>نمایش همه</button>}</div>
      {!issues.length&&<p role="status" className="ptei-muted">در بررسی فعلی نکته‌ای ثبت نشده است.</p>}
      {issues.map((w) => {
        const [d, i] = w.key.split("_").map(Number);
        return (
          <div className="ptei-warning" key={w.key + w.reason}><div><strong>{w.reason}</strong>
            <button onClick={() => jump(w.key)}>
              {when(p.startDate, d).caption} · پارت {fa(i + 1)}
            </button>
            </div>
            <button onClick={() => ignore([...ignored, w.key + w.reason])}>
              نادیده بگیر
            </button>
          </div>
        );
      })}

      <div className="ptei-sectionHeader"><h4>توزیع زمان درس‌ها</h4><small>دقیقه</small></div>
      <div className="ptei-legend"><span>آخرین انتشار</span><span>گزارش واقعی</span><span>پیش‌نویس</span></div>
      {!subjects.length&&<p role="status">هنوز درسی ثبت نشده است.</p>}
      <div className="ptei-subjects">{subjects.map(t=>{
        const coverage=subjectReportCoverage(actual.filter(r=>r.subject===t).map(r=>r.report));
        const values=[sum(old,t),coverage.reported?coverage.minutes:null,sum(tasks,t)];
        return <article className="ptei-subject" key={t}><h5>{t}</h5>{values.map((v,i)=><div className="ptei-barRow" key={i}><small>{["آخرین انتشار","گزارش واقعی","پیش‌نویس"][i]}</small><div className="ptei-track" aria-hidden="true"><i data-series={i} style={{width: v===null?"0%":100*v/maxMinutes+"%"}}/></div><b>{v===null?"—":fa(v)}</b></div>)}
        {coverage.total>0&&<small className="ptei-muted">{fa(coverage.reported)} از {fa(coverage.total)} گزارش معتبر{!coverage.complete?" · پوشش ناقص":""}</small>}</article>
      })}</div>
      <small className="ptei-muted">زمان واقعی فقط از گزارش‌های معتبر محاسبه می‌شود.</small>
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
  const rows = reportAnalytics(data).map(a=>a.report).filter(r=>r.subject===subject).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)),
    review = s.subjects?.find((r) => r.subject === subject);
  const scores=subjectQualityEvidence(results||[],subject);
  const observed = metrics(analyticsMetricRows(data));
  const summarize = (days: number) => {
    const count = observed.reported.slice(0, days).filter(Boolean).length;
    const total = observed.totals.slice(0, days).reduce((a, n) => a + n, 0);
    return count ? fa(Math.round(total / count)) + " دقیقه (" + fa(count) + " روز دارای گزارش)" : "بدون گزارش";
  };
  return (
    <details open className="ptei ptei-qualityEvidence">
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
      {scores.map(score=><div key={score.id} className="ptei-subject">
        <b>{score.title}</b>
        {score.kind==="unavailable"?<small>اطلاعات سؤال‌به‌سؤال ناقص یا ناسازگار است؛ درصد محاسبه نمی‌شود.</small>
          :score.kind==="not-in-exam"?<small>این درس در سؤال‌های ثبت‌شده آزمون وجود ندارد.</small>
          :<p>{score.percent===null?"—":fa(score.percent)+"٪"} · {fa(score.total)} سؤال · {fa(score.wrong)} غلط و {fa(score.blank)} نزده{score.total<5?" · نمونه کم":""}{score.topics.length?" · مباحث قابل بررسی: "+score.topics.join("، "):""}</p>}
      </div>)}
    </details>
  );
}
