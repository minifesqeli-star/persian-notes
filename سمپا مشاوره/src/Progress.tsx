import {DesktopRowButton} from "./DesktopRowButton";
import {useStudentLayout} from "./StudentAdaptive";
import {analyticsMetricRows,reportAnalytics} from "./reportAnalytics";
import { reportFor } from "../revisions";
import { Report, Context } from "./types";
import { tasksFor as sessions } from "../plan";
import { fa } from "./ui";
import {HomeSectionHead,HomeEmpty} from "./MobileHomeDetails";
import {PlannerDrawer} from "./PlannerDrawer";
import { subjectResponseAccuracy } from "./studentReportCounts";
import { useRef, useState, type RefObject, type KeyboardEvent } from "react";
import { BookBookmarkIcon, ChartSquareIcon, ShareIcon, AltArrowLeftIcon } from "@solar-icons/react/bold-duotone";
import {metrics} from "./studyMetrics";
import {MobileStudyTrend} from "./MobileStudyTrend";
export {metrics} from "./studyMetrics";
// 60 calendar days, today to oldest, in the original RTL block grid. Missing data is never a zero minute report.
function StudyTrend({ m, target, now, reportRef, share }: {
  m: ReturnType<typeof metrics>;
  target: number;
  now: number;
  reportRef: RefObject<HTMLDivElement>;
  share: () => Promise<void>;
}) {
  const [selected, select] = useState(0);
  const allReported = m.reported.filter(Boolean).length;
  const periodValue = (offset: number, length: number, value: number) =>
    m.reported.slice(offset, offset + length).some(Boolean) ? fa(value) : "—";
  const date = (offset: number, full = false) =>
    new Date(now - offset * 86400000).toLocaleDateString("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran", day: "numeric", month: full ? "long" : "short",
      ...(full ? { year: "numeric", weekday: "long" } as const : {}),
    });
  const dayValue = (offset: number) =>
    m.reported[offset] ? fa(m.totals[offset]) + " دقیقه" : "بدون گزارش";
  function moveDay(e: KeyboardEvent<HTMLButtonElement>, offset: number) {
    const grid = e.currentTarget.parentElement;
    if (!grid) return;
    const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
    const next = {
      ArrowLeft: offset + 1, ArrowRight: offset - 1,
      ArrowDown: offset + columns, ArrowUp: offset - columns,
      Home: 0, End: 59,
    }[e.key as "ArrowLeft" | "ArrowRight" | "ArrowDown" | "ArrowUp" | "Home" | "End"];
    if (next === undefined) return;
    e.preventDefault();
    const value = Math.max(0, Math.min(59, next));
    select(value);
    grid.querySelector<HTMLButtonElement>(`[data-day="${value}"]`)?.focus();
  }
  return (
    <div className="studyTrend subjectHistoryBody" aria-label="روند مطالعه در ۶۰ روز">
      <div className="subjectShareReport studyTrendRecap" ref={reportRef}>
        <div>
          <small>سمپا مشاوره · ۷ روز اخیر</small>
          <h3>{periodValue(0, 7, m.week)} <small>دقیقه مطالعه</small></h3>
          <p>{fa(m.reportedWeek)} روز دارای گزارش{allReported > 0 ? " · " + fa(m.streak) + " روز پیوسته" : ""}</p>
        </div>
        <div className="studyTrendRecord">
          <small>رکورد روزانه · ۶۰ روز</small>
          <b>{allReported ? fa(m.best) + " دقیقه" : "—"}</b>
          {!!target && <small>{m.reportedWeek && m.week >= target ? "هدف هفتگی محقق شده" : "هدف هفتگی: " + fa(target) + " دقیقه"}</small>}
        </div>
      </div>
      <div className="studyTrendPeriods" aria-label="مجموع دقایق ثبت‌شده">
        {[
          ["۷ روز قبل", periodValue(7, 7, m.before)],
          ["۳۰ روز اخیر", periodValue(0, 30, m.month)],
          ["۳۰ روز قبل", periodValue(30, 30, m.previous)],
        ].map(([label, value]) => <div key={label}><small>{label}</small><b>{value} <small>دقیقه</small></b></div>)}
      </div>
      <figure className="studyTrendFigure">
        <figcaption className="studyTrendFigureHead">
          <span><ChartSquareIcon aria-hidden="true"/> مطالعهٔ روزانه</span>
          <small>{fa(allReported)} از ۶۰ روز دارای گزارش</small>
        </figcaption>
        <div className="studyTrendSelected" role="status" aria-live="polite" aria-atomic="true">
          <span>{date(selected, true)}{selected === 0 ? " · امروز" : ""}</span>
          <strong data-state={!m.reported[selected] ? "missing" : m.totals[selected] === 0 ? "zero" : "positive"}>{dayValue(selected)}</strong>
        </div>
        <div className="studyTrendPlot">
          <div className="studyTrendDates" aria-hidden="true"><span>امروز</span><span>{date(59)} · ۵۹ روز قبل</span></div>
          <div className="heat studyTrendBlocks" role="group" dir="rtl" aria-label="نمودار بلوکی مطالعهٔ ۶۰ روز، از امروز تا ۵۹ روز قبل">
            {m.totals.map((value, offset) => {
              const state = !m.reported[offset] ? "missing" : value === 0 ? "zero" : "positive";
              const level = state === "positive" ? Math.max(1, Math.min(4, Math.ceil(value / Math.max(1, m.best) * 4))) : 0;
              return (
                <button
                  key={offset}
                  type="button"
                  className="studyTrendCell"
                  data-day={offset}
                  data-state={state}
                  data-level={level}
                  data-selected={selected === offset}
                  aria-pressed={selected === offset}
                  aria-label={date(offset, true) + "، " + dayValue(offset)}
                  title={date(offset, true) + " · " + dayValue(offset)}
                  tabIndex={selected === offset ? 0 : -1}
                  onClick={() => select(offset)}
                  onKeyDown={e => moveDay(e, offset)}
                />
              );
            })}
          </div>
        </div>
        <div className="studyTrendLegend" aria-label="راهنمای نمودار">
          <span className="studyTrendScale">کم <i data-state="positive" data-level="1"/><i data-state="positive" data-level="2"/><i data-state="positive" data-level="3"/><i data-state="positive" data-level="4"/> زیاد</span>
          <span><i data-state="zero"/>صفرِ ثبت‌شده</span>
          <span><i data-state="missing"/>بدون گزارش</span>
        </div>
        {!allReported && <p className="studyTrendEmpty">هنوز گزارشی در این بازه ثبت نشده است.</p>}
      </figure>
      <button type="button" className="subjectShareAction" onClick={share}><ShareIcon aria-hidden="true"/> اشتراک تصویر بدون نام</button>
    </div>
  );
}
export function Progress({
  ctx,
  mini = false,phone=false,back,openSubject,openPlan,openReport,
}: {
  ctx: Context;
  mini?: boolean;
  phone?:boolean;back?:()=>void;openSubject?:(subject:string)=>void;openPlan?:()=>void;openReport?:()=>void;
}) {
  const {desktop}=useStudentLayout();
  const { data, s, notify } = ctx,
    rows = data.reports;
  const now = Date.now(), m = metrics(analyticsMetricRows(data), now),
    target = (s.weekly || 0) * 60;
  const ref = useRef<HTMLDivElement>(null);
  const [kind,pickKind]=useState<"done"|"actual"|"tests">("done"),[chosen,choose]=useState<string|null>(null);
  const [trend,showTrend]=useState(false),trendButton=useRef<HTMLButtonElement>(null);
  async function share() {
    try {
      const { toBlob } = await import("html-to-image");
      const blob = await toBlob(ref.current!, { pixelRatio: 2, backgroundColor: getComputedStyle(ref.current!).getPropertyValue("--card").trim(), style: { padding: "18px" } });
      if (!blob) throw Error();
      const file = new File([blob], "sampa-week.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] }))
        await navigator.share({ files: [file] });
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") notify("ساخت تصویر ممکن نشد");
    }
  }
  const active = data.current
    ? sessions(data.current.plan).filter((t) => t.categoryId !== "rest")
    : [];
  const bySubject = [...new Set(active.map((a) => a.subject))];
  const match = (k: string) =>
    data.current ? reportFor(rows, data.current, k) : undefined;
  const currentReports=reportAnalytics(data).map(a=>a.report).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  const weak = Array.from(
    new Set(
      currentReports
        .filter(
          (r) =>
            r.mastery &&
            r.mastery < 3 &&
            r.topic &&
            currentReports.find((v) => v.topic === r.topic && v.subject === r.subject) ===
              r,
        )
        .map((r) => r.subject + " • " + r.topic),
    ),
  );
  if (mini)
    return (
      <div className="detailStrip row">
        <b>{fa(m.week)} دقیقه در ۷ روز</b>
        <small>{fa(m.streak)} روز پیوسته</small>
        {!!target && <progress value={m.week} max={target} />}
      </div>
    );
  {
    const subjects = bySubject.map(subject => {
      const tasks = active.filter(t => t.subject === subject);
      const reports = tasks.map(t => match(t.key)).filter((v): v is Report => !!v);
      const done = reports.filter(r => r.done).length;
      const accuracy = subjectResponseAccuracy(reports);
      return {
        label:subject || "سایر", subject, total:tasks.length, done, reported:reports.length, plannedTests:tasks.reduce((n,t)=>n+t.tests,0),
        planned:tasks.reduce((n,t) => n + t.duration,0),
        actual:reports.reduce((n,r) => n + r.minutes,0),
        tests:reports.reduce((n,r) => n + r.tests,0), accuracy
      };
    });
    if(phone){
      if(trend)return <MobileStudyTrend m={m} now={now} target={target} hasPlan={!!data.current} back={()=>{showTrend(false);requestAnimationFrame(()=>trendButton.current?.focus())}} openPlan={openPlan} openReport={openReport} notify={notify}/>;
      const detail=subjects.find(s=>s.subject===chosen)||(desktop?subjects[0]:undefined);
      const accuracyText=(a:ReturnType<typeof subjectResponseAccuracy>,has:boolean)=>!has?"بدون گزارش":a.incomplete?"اطلاعات ناقص":a.percent===undefined?"قابل محاسبه نیست":fa(a.percent)+"٪";
      const v=(s:typeof subjects[number])=>kind==="done"?s.done:kind==="actual"?s.actual:s.tests;
      const limit=(s:typeof subjects[number])=>kind==="done"?s.total:kind==="actual"?s.planned:s.plannedTests;
      const unit=kind==="actual"?"دقیقه":kind==="tests"?"تست":"فعالیت";
      return <section className="subjectOverview mobileHomeDetails mobileSubjects">
      <HomeSectionHead title="عملکرد درس‌ها" back={back}/>
      {!subjects.length?<HomeEmpty kind="subjects" action={openPlan}>{data.current?"فعالیت درسی ثبت نشده":undefined}</HomeEmpty>:<>
      <div className="mh-toolbar"><b>برنامه جاری</b><small>{fa(subjects.length)} درس</small></div>
      <div hidden={desktop} className="mh-tabs mh-subject-tabs" role="group" aria-label="شاخص عملکرد">{([["done","اجرا"],["actual","مطالعه"],["tests","تست"]] as const).map(([k,label])=><button key={k} aria-pressed={kind===k} onClick={()=>pickKind(k)}>{label}</button>)}</div>
      {!subjects.some(s=>s.reported)&&<HomeEmpty kind="subjects" action={openReport} label="ثبت گزارش">هنوز گزارشی ثبت نشده</HomeEmpty>}
      {desktop?<div className="desktopSubjectWorkspace"><div className="desktopSurface"><table className="desktopDataTable"><thead><tr><th>درس</th><th>اجرا</th><th>مطالعه</th><th>تست</th><th>دقت</th></tr></thead><tbody>{subjects.map(s=><tr key={s.subject} data-selected={detail?.subject===s.subject||undefined}><th scope="row"><DesktopRowButton className="desktopExamSelect" aria-pressed={detail?.subject===s.subject} onClick={()=>choose(s.subject)}><b>{s.label}</b><small>{s.reported?fa(s.reported)+"/"+fa(s.total)+" گزارش":"بدون گزارش"}</small></DesktopRowButton></th><td>{s.reported?fa(s.done):"—"} / {fa(s.total)}</td><td>{s.reported?fa(s.actual):"—"} / {fa(s.planned)} د</td><td>{s.reported?fa(s.tests):"—"} / {fa(s.plannedTests)}</td><td>{accuracyText(s.accuracy,!!s.reported)}</td></tr>)}</tbody></table></div>{detail&&<section className="desktopSurface desktopSubjectInspector"><div className="desktopCommand"><h2>{detail.label}</h2></div><div className="mh-detail-content"><dl className="mh-detail-facts"><div><dt>انجام فعالیت</dt><dd>{detail.reported?fa(detail.done):"—"} از {fa(detail.total)}</dd></div><div><dt>گزارش ثبت‌شده</dt><dd>{fa(detail.reported)} از {fa(detail.total)}</dd></div><div><dt>مطالعه</dt><dd>{detail.reported?fa(detail.actual):"—"} / {fa(detail.planned)}</dd></div><div><dt>تست</dt><dd>{detail.reported?fa(detail.tests):"—"}</dd></div></dl><div className="mh-toolbar"><b>دقت پاسخ‌ها</b><small>{accuracyText(detail.accuracy,!!detail.reported)}</small></div><button className="primary" onClick={()=>openSubject?.(detail.subject)}>فعالیت‌های این درس</button></div></section>}</div>:<div className="mh-subject-list">{subjects.map(s=><button key={s.subject} type="button" className="mh-subject-row" onClick={()=>choose(s.subject)} aria-label={"جزئیات "+s.label}>
      <div className="mh-subject-head"><span className="mh-state"><BookBookmarkIcon/></span><b>{s.label}</b><AltArrowLeftIcon/></div>
      <div className="mh-subject-values"><span><strong>{s.reported?fa(v(s)):"—"}</strong> از {fa(kind==="tests"?s.plannedTests:limit(s))} {unit}</span><small>{s.reported?fa(s.reported)+"/"+fa(s.total)+" گزارش":"بدون گزارش"}</small></div>
      {s.reported?<progress aria-label={unit+" "+s.label} max={Math.max(1,limit(s),v(s))} value={v(s)} aria-valuetext={fa(v(s))+" از "+fa(limit(s))+" "+unit}/>:<span className="mh-progress-missing"/>}
      <small>دقت: {accuracyText(s.accuracy,!!s.reported)}</small></button>)}</div>}
      </>}
      {!!weak.length&&<aside className="mh-review"><b>پیشنهاد مرور</b><small>تسلط ثبت‌شده</small><ul>{weak.slice(0,8).map(topic=><li key={topic}>{topic}</li>)}</ul></aside>}
      <button ref={trendButton} type="button" className="mst-entry" onClick={()=>showTrend(true)}><ChartSquareIcon aria-hidden="true"/> روند مطالعه<AltArrowLeftIcon aria-hidden="true"/></button>
      {!desktop&&detail&&<PlannerDrawer compact title={detail.label} close={()=>choose(null)}><div className="mh-detail-content"><dl className="mh-detail-facts"><div><dt>انجام فعالیت</dt><dd>{detail.reported?fa(detail.done):"—"} از {fa(detail.total)}</dd></div><div><dt>گزارش ثبت‌شده</dt><dd>{fa(detail.reported)} از {fa(detail.total)}</dd></div><div><dt>مطالعه</dt><dd>{detail.reported?fa(detail.actual):"—"} / {fa(detail.planned)}</dd></div><div><dt>تست</dt><dd>{detail.reported?fa(detail.tests):"—"}</dd></div></dl><div className="mh-toolbar"><b>دقت پاسخ‌ها</b><small>{accuracyText(detail.accuracy,!!detail.reported)}</small></div><button className="primary" onClick={()=>{choose(null);openSubject?.(detail.subject)}}>فعالیت‌های این درس</button></div></PlannerDrawer>}
      </section>
    }
    return (
      <section className="subjectOverview">
        <div className="subjectSectionHead">
          <h3>درس‌های برنامهٔ جاری</h3>
          <small>{fa(subjects.length)} درس</small>
        </div>
        {subjects.length === 0 && <div className="homeQuietEmpty" role="status"><BookBookmarkIcon aria-hidden="true"/><p>هنوز برنامه‌ای منتشر نشده.</p></div>}
        <div className="subjectList">
          {subjects.map(({label,total,done,planned,actual,tests,accuracy}) => (
            <article key={label} className="subjectProgressRow">
              <div className="subjectRowHead">
                <span className="subjectBookIcon"><BookBookmarkIcon aria-hidden="true"/></span>
                <h4>{label}</h4>
                <strong>{fa(Math.round(done*100/total))}٪</strong>
              </div>
              <progress aria-label={"اجرای " + label} max={total} value={done}/>
              <dl className="subjectFacts">
                <div><dt>فعالیت</dt><dd>{fa(done)} از {fa(total)}</dd></div>
                <div><dt>مطالعه (دقیقه)</dt><dd>{fa(actual)}{planned ? " از " + fa(planned) : ""}</dd></div>
                <div><dt>تست</dt><dd>{fa(tests)}</dd></div>
                {(accuracy.incomplete || accuracy.percent !== undefined) && <div className="subjectAccuracyMetric">
                  <dt>{accuracy.incomplete ? "دقت پاسخ‌ها" : "دقت پاسخ‌های ثبت‌شده"}</dt>
                  <dd>{accuracy.incomplete ? "اطلاعات ناقص" : fa(accuracy.percent!) + "٪"}</dd>
                </div>}
              </dl>
            </article>
          ))}
        </div>
        {!!weak.length && <aside className="subjectReview"><div className="subjectReviewTitle"><strong>پیشنهاد مرور</strong><small>تسلط ثبت‌شده</small></div><ul>{weak.slice(0,8).map(topic => <li key={topic}>{topic}</li>)}</ul></aside>}
        <details className="subjectHistoryFold">
          <summary><ChartSquareIcon aria-hidden="true"/> روند مطالعه در ۶۰ روز</summary>
          <StudyTrend m={m} target={target} now={now} reportRef={ref} share={share}/>
        </details>
      </section>
    );
  }
}
