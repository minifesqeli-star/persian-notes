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
    <section className="planningEvidence" aria-label="عملکرد دانش‌آموز">
      <div className="row split">
        <h3>عملکرد دانش‌آموز</h3>
        <button onClick={close}>بستن</button>
      </div>
      <LoadChart
        p={p}
        day={index}
        target={profile.dailyMinutes || 0}
        select={select}
      />
      {history && evidence.comparable && planned.unknown===0 && (
        <p>
          زمان برنامه نسبت به زمان ثبت‌شده در هفته قبل ·{" "}
          {delta === 0 ? "برابر" : fa(Math.abs(delta)) + " دقیقه " + (delta > 0 ? "بیشتر" : "کمتر")}
        </p>
      )}
      {history && tasks.length>0 && (!evidence.comparable||planned.unknown>0) && (
        <p>مقایسه زمان دو هفته هنوز قابل اتکا نیست؛ پوشش گزارش یا زمان برنامه کامل نیست.</p>
      )}
      <p>افزودن به {day.caption}</p>
      <details>
        <summary>منابع و نقاط ضعف</summary>
        <p>{profile.books || profile.resources || "منبعی ثبت نشده"}</p>
        {profile.subjects
          ?.filter((t) => t.weak)
          .map((t) => (
            <button
              key={t.subject}
              onClick={() =>
                add([
                  {
                    day: index,
                    text: "تمرین " + t.subject + " " + t.weak,
                  },
                ])
              }
            >
              ＋ {t.subject} · {t.weak}
            </button>
          ))}
      </details>
      <h4>
        هفته قبل · {stamp(start)} تا {stamp(when(start, 6))}
      </h4>
      {history === null ? (
        <button onClick={() => retry(attempt + 1)}>
          دریافت تاریخچه ناموفق بود · تلاش دوباره
        </button>
      ) : !history ? (
        <p>در حال دریافت…</p>
      ) : tasks.length ? (
        <>
          <p>
            {fa(evidence.done)} انجام‌شده · {fa(evidence.unfinished)} ناتمامِ گزارش‌شده · {fa(evidence.unreported)} بدون گزارش
          </p>
          <p>زمان ثبت‌شده: {evidence.reported ? fa(evidence.recordedMinutes)+" دقیقه" : "نامشخص"} · پوشش {fa(evidence.reported)} از {fa(evidence.total)} فعالیت در {fa(evidence.coveredDays)} روز دارای برنامه</p>
          {unfinished.map(({ t },i) => {
            const title = t.part < 0 ? t.topic : t.subject + " " + t.topic;
            return (
              <button key={t.key+"_"+i} onClick={() => add([{ day: index, text: title }])}>
                ＋ {title} · ناتمامِ گزارش‌شده
              </button>
            );
          })}
          {missing.length>0&&<details><summary>فعالیت‌های بدون گزارش ({fa(missing.length)})</summary>
            <p>ابتدا وضعیت واقعی این فعالیت‌ها را با دانش‌آموز بررسی کن؛ بدون گزارش به معنی انجام‌نشدن نیست.</p>
            {missing.map(({t},i)=><p key={t.key+"_"+i}>{t.part<0?t.topic:t.subject+" "+t.topic}</p>)}
          </details>}
        </>
      ) : (
        <p>برنامه‌ای برای این هفته پیدا نشد.</p>
      )}
      <h4>تحلیل آزمون‌ها</h4>
      {results === null ? (
        <button onClick={() => retry(attempt + 1)}>
          دریافت نشد · تلاش دوباره
        </button>
      ) : !results ? (
        <p>در حال دریافت…</p>
      ) : !results.length ? (
        <p>هنوز نتیجه‌ای ثبت نشده.</p>
      ) : (
        results.slice(0, 3).map((r, i) => {
          const exam=analyzeExamEvidence(r);
          return <details key={r._id} open={!i}>
            <summary>
              {r.title} · {fa(r.percent)}٪
            </summary>
            <p>
              {fa(r.correct)} درست · {fa(r.wrong)} غلط · {fa(r.blank)} نزده
            </p>
            {exam.status==="unavailable" ? <p>شواهد سؤال‌به‌سؤال کامل یا سازگار نیست؛ پیشنهاد موضوعی ارائه نمی‌شود.</p> :
              exam.topics.filter(t=>t.wrong+t.blank>0).map(t=>{
                const topic=t.subject+" · "+t.topic;
                return t.sampleSmall
                  ? <p key={topic}>{topic} · {fa(t.total)} سؤال · نمونه محدود؛ نیازمند بررسی بیشتر</p>
                  : <div key={topic}><small>{fa(t.wrong)} غلط · {fa(t.blank)} نزده از {fa(t.total)} سؤال</small>
                    <ExamAction topic={topic} day={index} p={p} apply={add}/></div>;
              })}
          </details>;
        })
      )}
    </section>
  );
}
