import { reportFor } from "../revisions";
import { Report, Context } from "./types";
import { tasksFor as sessions } from "../plan";
import { fa } from "./ui";
import { useRef, useState, type RefObject } from "react";
import "./studyTrend.css";
import { BookBookmarkIcon, ChartSquareIcon, ShareIcon } from "@solar-icons/react/bold-duotone";
export function metrics(rows: Report[], now = Date.now()) {
  const days = (t: number) => Math.floor((t + 12600000) / 86400000);
  const totals = Array.from({ length: 60 }, () => 0);
  const reported = Array.from({ length: 60 }, () => false);
  for (const r of rows) {
    const d = days(now) - days(Date.parse(r.recorded || r.at));
    if (d >= 0 && d < 60) {
      reported[d] = true;
      totals[d] += r.minutes;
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
    reportedWeek: reported.slice(0, 7).filter(Boolean).length,
  };
}
// 60 calendar days, oldest to newest. Missing data is never a zero minute report.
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
  const scale = Math.max(1, m.best);
  const height = 102;
  const bottom = 116;
  const x = (offset: number) => (59 - offset) * 10 + 5;
  function pick(clientX: number, target: HTMLElement) {
    const box = target.getBoundingClientRect();
    if (!box.width) return;
    const index = Math.min(59, Math.max(0, Math.floor((clientX - box.left) / box.width * 60)));
    select(59 - index);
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
        <div className="studyTrendPlot" dir="ltr">
          <div className="studyTrendAxis" aria-hidden="true">
            {m.best > 0 && <span>{fa(m.best)}</span>}
            <span>۰</span>
          </div>
          <div className="studyTrendPlotArea" onPointerDown={e => pick(e.clientX, e.currentTarget)}>
            <svg className="studyTrendBars" viewBox="0 0 600 128" preserveAspectRatio="none" role="img" aria-label="نمودار دقایق مطالعهٔ ۶۰ روز، از قدیمی‌ترین تا امروز">
              {m.best > 0 && <path className="studyTrendGuide" d="M0 14 H600 M0 65 H600" />}
              <path className="studyTrendBaseline" d="M0 116 H600" />
              <rect className="studyTrendHighlight" x={x(selected) - 4.5} y="0" width="9" height="124" rx="1.5"/>
              {m.totals.map((value, offset) => {
                const amount = height * value / scale, state = !m.reported[offset] ? "missing" : value === 0 ? "zero" : "positive";
                return (
                  <g key={offset} data-day={offset} data-state={state} data-selected={selected === offset}>
                    <title>{date(offset, true)} · {dayValue(offset)}</title>
                    {state === "positive" ? (
                      <rect className="studyTrendBar" x={x(offset) - 3.3} y={bottom - amount} width="6.6" height={amount} rx="1.25"/>
                    ) : state === "zero" ? (
                      <rect className="studyTrendZero" x={x(offset) - 3.3} y={bottom - 4} width="6.6" height="4" rx="1"/>
                    ) : (
                      <path className="studyTrendMissing" d={`M${x(offset)-3} ${bottom-1} h6`}/>
                    )}
                  </g>
                );
              })}
            </svg>
            <div className="studyTrendDates"><span>{date(59)}</span><span>{date(29)}</span><span>امروز</span></div>
          </div>
        </div>
        <label className="studyTrendScrub">
          <span>انتخاب روز</span>
          <input dir="ltr" type="range" min="0" max="59" value={59-selected}
            aria-label="انتخاب روز مطالعه" aria-valuetext={date(selected,true) + "، " + dayValue(selected)}
            onChange={e => select(59 - Number(e.target.value))}/>
        </label>
        <div className="studyTrendLegend" aria-label="راهنمای نمودار">
          <span><i data-state="positive"/>مطالعه</span>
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
  mini = false,
}: {
  ctx: Context;
  mini?: boolean;
}) {
  const { data, s, notify } = ctx,
    rows = data.reports;
  const now = Date.now(), m = metrics(rows, now),
    target = (s.weekly || 0) * 60;
  const ref = useRef<HTMLDivElement>(null);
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
  const weak = Array.from(
    new Set(
      rows
        .filter(
          (r) =>
            r.mastery &&
            r.mastery < 3 &&
            r.topic &&
            rows.find((v) => v.topic === r.topic && v.subject === r.subject) ===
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
      const right = reports.reduce((n,r) => n + (r.correct || 0), 0);
      const answered = right + reports.reduce((n,r) => n + (r.wrong || 0), 0);
      return {
        label:subject || "سایر", total:tasks.length, done,
        planned:tasks.reduce((n,t) => n + t.duration,0),
        actual:reports.reduce((n,r) => n + r.minutes,0),
        tests:reports.reduce((n,r) => n + r.tests,0), right, answered
      };
    });
    return (
      <section className="subjectOverview">
        <div className="subjectSectionHead">
          <h3>درس‌های برنامهٔ جاری</h3>
          <small>{fa(subjects.length)} درس</small>
        </div>
        {subjects.length === 0 && <div className="homeQuietEmpty" role="status"><BookBookmarkIcon aria-hidden="true"/><p>هنوز برنامه‌ای منتشر نشده.</p></div>}
        <div className="subjectList">
          {subjects.map(({label,total,done,planned,actual,tests,right,answered}) => (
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
              </dl>
              {!!answered && <small className="subjectAccuracy">دقت پاسخ‌های ثبت‌شده: {fa(Math.round(100*right/answered))}٪</small>}
            </article>
          ))}
        </div>
        {!!weak.length && <aside className="subjectReview"><strong>پیشنهاد مرور</strong><small>بر اساس تسلط ثبت‌شده</small><ul>{weak.slice(0,8).map(topic => <li key={topic}>{topic}</li>)}</ul></aside>}
        <details className="subjectHistoryFold">
          <summary><ChartSquareIcon aria-hidden="true"/> روند مطالعه در ۶۰ روز</summary>
          <StudyTrend m={m} target={target} now={now} reportRef={ref} share={share}/>
        </details>
      </section>
    );
  }
}
