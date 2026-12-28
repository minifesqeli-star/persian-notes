import { reportFor } from "../revisions";
import { Report, Context } from "./types";
import { tasksFor as sessions } from "../plan";
import { fa } from "./ui";
import { subjectResponseAccuracy } from "./studentReportCounts";
import { useRef, useState, type RefObject, type KeyboardEvent } from "react";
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
      const accuracy = subjectResponseAccuracy(reports);
      return {
        label:subject || "سایر", total:tasks.length, done,
        planned:tasks.reduce((n,t) => n + t.duration,0),
        actual:reports.reduce((n,r) => n + r.minutes,0),
        tests:reports.reduce((n,r) => n + r.tests,0), accuracy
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
