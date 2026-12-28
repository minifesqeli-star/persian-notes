import "./plannerEvidenceInteriors.css";
import { overview } from "../coaching";
import { LoadChart, ExamAction } from "./CoachTools";
import type { Student } from "./types";
import type { Plan } from "../plan";
import { useEffect, useState } from "react";
import { tasksFor, serial, when, saturday } from "../plan";
import type { Result } from "../academic";
import type { RecordData, Version } from "./types";
import { reportFor } from "../revisions";
import { api, fa } from "./ui";
import { stamp } from "./Goals";
import { summarizePlanningHistory,validPriorReport } from "../planningHistoryEvidence";
import { analyzeExamEvidence } from "../examEvidence";
export function PlanningEvidence({
  student,
  p,
  index,
  select,
  profile,
  base,
  data,
  day,
  add,
  close,
}: {
  student: string;
  p: Plan;
  index: number;
  select: (d: number) => void;
  profile: Student;
  base: string;
  data: RecordData;
  day: ReturnType<typeof when>;
  add: (items: { text: string; day: number }[]) => void;
  close: () => void;
}) {
  const [results, set] = useState<Result[] | null>(),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let alive = true;
    set(undefined);
    api("exams/" + student)
      .then((v) => {
        if (alive) set(v.results);
      })
      .catch(() => {
        if (alive) set(null);
      });
    return () => {
      alive = false;
    };
  }, [student, attempt]);
  const start = when(saturday(day), -7);
  const first = serial(start);
  const [history, load] = useState<Version[] | null>();
  useEffect(() => {
    let active = true;
    load(undefined);
    // Only fetch the newest applicable version for each date, once per version.
    const ids = new Set<string>();
    for (let i = 0; i < 7; i++) {
      const record = data.versions.find((v) => {
        if (!v.plan.startDate) return false;
        const offset = first + i - serial(v.plan.startDate);
        return offset >= 0 && offset < 7 * v.plan.weeksCount;
      });
      if (record) ids.add(record._id);
    }
    Promise.all(
      [...ids].map((id) =>
        data.current?._id === id ? data.current : api(base + "/history/" + id),
      ),
    )
      .then((items) => {
        if (active) load(items);
      })
      .catch(() => {
        if (active) load(null);
      });
    return () => {
      active = false;
    };
  }, [first, data.versions, data.current, base, attempt]);
  const versions = history || [];
  const previousDays = Array.from({ length: 7 }, (_, i) => {
    const offset = (v: (typeof versions)[number]) =>
      serial(start) + i - serial(v.plan.startDate);
    const v = versions.find(
      (v) => offset(v) >= 0 && offset(v) < 7 * v.plan.weeksCount,
    );
    return {
      covered:!!v,
      tasks:v ? tasksFor(v.plan)
          .filter((t) => t.day === offset(v) && t.categoryId !== "rest")
          .map((t) => ({ t, r: reportFor(data.reports, v, t.key) })) : [],
    };
  });
  const tasks=previousDays.flatMap(d=>d.tasks);
  const evidence=summarizePlanningHistory(tasks.map(t=>t.r),previousDays.filter(d=>d.covered).length);
  const planned=overview(p,index,profile.dailyMinutes||0);
  const delta=planned.minutes-evidence.recordedMinutes;
  const unfinished=tasks.filter(({r})=>validPriorReport(r)&&!r.done);
  const missing=tasks.filter(({r})=>!validPriorReport(r));
  return (
    <section className="planningEvidence planningEvidenceRefined ptei ptei-evidence" aria-label="عملکرد دانش‌آموز">
      <div className="row split"><h3>عملکرد دانش‌آموز</h3><button onClick={close}>بستن</button></div>
      <LoadChart p={p} day={index} target={profile.dailyMinutes || 0} select={select}/>
      <div className="planningEvidenceTarget"><span>افزودن هدف به</span><strong>{day.caption}</strong></div>
      <section className="planningPrior">
        <div className="planningEvidenceHeading"><h4>عملکرد هفته قبل</h4><small>{stamp(start)} تا {stamp(when(start,6))}</small></div>
        {history===null?<button onClick={()=>retry(attempt+1)}>دریافت تاریخچه ناموفق بود · تلاش دوباره</button>:!history?<p role="status">در حال دریافت…</p>:tasks.length?<>
          <div className="planningPriorCounts" aria-label="وضعیت فعالیت‌های هفته قبل">
            <div><strong>{fa(evidence.done)}</strong><small>انجام‌شده</small></div>
            <div><strong>{fa(evidence.unfinished)}</strong><small>ناتمامِ گزارش‌شده</small></div>
            <div><strong>{fa(evidence.unreported)}</strong><small>بدون گزارش</small></div>
          </div>
          <div className="ptei-stacked" aria-hidden="true">{[evidence.done,evidence.unfinished,evidence.unreported].map((n,i)=><i key={i} data-series={i} style={{width:100*n/Math.max(1,evidence.total)+"%"}}/>)}</div>
          <div className="planningPriorMeasure">
            <span>زمان ثبت‌شده</span><b>{evidence.reported?fa(evidence.recordedMinutes)+" دقیقه":"نامشخص"}</b>
            <span>پوشش گزارش</span><b>{fa(evidence.reported)} از {fa(evidence.total)} فعالیت</b>
          </div>
          <small className="planningEvidenceHint">{fa(evidence.coveredDays)} روز دارای برنامه{evidence.comparable&&planned.unknown===0 ? " · "+(delta===0?"زمان برنامه برابر":fa(Math.abs(delta))+" دقیقه "+(delta>0?"بیشتر":"کمتر")+" از زمان ثبت‌شده") : " · مقایسه زمان قابل اتکا نیست"}</small>
          {unfinished.length>0&&<details className="planningPriorFold"><summary>فعالیت‌های ناتمام ({fa(unfinished.length)})</summary>
            {unfinished.map(({t},i)=>{
              const title=t.part<0?t.topic:t.subject+" "+t.topic;
              return <button className="planningGoalAction" key={t.key+"_"+i} onClick={()=>add([{day:index,text:title}])}><span>{title}</span><b>＋</b></button>;
            })}
          </details>}
          {missing.length>0&&<details className="planningPriorFold"><summary>فعالیت‌های بدون گزارش ({fa(missing.length)})</summary>
            <small className="planningEvidenceHint">بدون گزارش به معنی انجام‌نشدن نیست.</small>
            {missing.map(({t},i)=><p key={t.key+"_"+i}>{t.part<0?t.topic:t.subject+" "+t.topic}</p>)}
          </details>}
        </>:<p role="status">برنامه‌ای برای هفته قبل ثبت نشده.</p>}
      </section>
      <details className="planningPriorFold">
        <summary>منابع و نقاط ضعف</summary>
        <p>{profile.books||profile.resources||"منبعی ثبت نشده"}</p>
        {profile.subjects?.filter(t=>t.weak).map(t=><button className="planningGoalAction" key={t.subject} onClick={()=>add([{day:index,text:"تمرین "+t.subject+" "+t.weak}])}><span>{t.subject} · {t.weak}</span><b>＋</b></button>)}
      </details>
      <section className="planningPrior">
        <div className="planningEvidenceHeading"><h4>تحلیل آزمون‌ها</h4><small>{results ? fa(Math.min(results.length,3))+" کارنامه" : ""}</small></div>
        {results===null?<button onClick={()=>retry(attempt+1)}>دریافت نشد · تلاش دوباره</button>:!results?<p role="status">در حال دریافت…</p>:!results.length?<p role="status">هنوز نتیجه‌ای ثبت نشده.</p>:results.slice(0,3).map(r=>{
          const exam=analyzeExamEvidence(r);
          return <details className="planningPriorFold planningExamFold" key={r._id}>
            <summary><span>{r.title}</span><b>{fa(r.percent)}٪</b></summary>
            <div className="planningExamCounts"><span>{fa(r.correct)} درست</span><span>{fa(r.wrong)} غلط</span><span>{fa(r.blank)} نزده</span></div>
            {exam.status==="ready"&&<div className="ptei-stacked" aria-hidden="true">{[r.correct,r.wrong,r.blank].map((n,i)=><i key={i} data-series={i} style={{width:100*n/Math.max(1,r.correct+r.wrong+r.blank)+"%"}}/>)}</div>}
            {exam.status==="unavailable"?<p className="planningEvidenceHint">شواهد سؤال‌به‌سؤال کامل یا سازگار نیست.</p>:exam.topics.filter(t=>t.wrong+t.blank>0).map(t=>{
              const topic=t.subject+" · "+t.topic;
              return t.sampleSmall?<p className="planningEvidenceHint" key={topic}>{topic} · {fa(t.total)} سؤال · نمونه محدود</p>:
              <div className="planningExamTopic" key={topic}><small>{fa(t.wrong)} غلط · {fa(t.blank)} نزده از {fa(t.total)} سؤال</small><ExamAction topic={topic} day={index} p={p} apply={add}/></div>;
            })}
          </details>;
        })}
      </section>
    </section>
  );
}
