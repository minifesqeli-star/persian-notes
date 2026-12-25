import { reportFor } from "../revisions";
import { Report, Context } from "./types";
import { tasksFor as sessions } from "../plan";
import { fa } from "./ui";
import { useRef } from "react";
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
export function Progress({
  ctx,
  mini = false,
}: {
  ctx: Context;
  mini?: boolean;
}) {
  const { data, s, notify } = ctx,
    rows = data.reports;
  const m = metrics(rows),
    target = (s.weekly || 0) * 60;
  const ref = useRef<HTMLDivElement>(null);
  async function share() {
    try {
      const { toBlob } = await import("html-to-image");
      const blob = await toBlob(ref.current!, { pixelRatio: 2 });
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
  if (!ctx.coach) {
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
        <header className="subjectSectionHead">
          <h3>درس‌های برنامهٔ جاری</h3>
          <small>{fa(subjects.length)} درس</small>
        </header>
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
          <div className="subjectHistoryBody">
            <div className="subjectShareReport" ref={ref}>
              <small>سمپا مشاوره · هفت روز اخیر</small>
              <h3>{fa(m.week)} دقیقه مطالعه</h3>
              <p>{fa(m.reportedWeek)} روز دارای گزارش • {fa(m.streak)} روز پیوسته</p>
              <small>رکورد روزانهٔ ۶۰ روز اخیر: {fa(m.best)} دقیقه</small>
              {!!target && <small>{m.week >= target ? "هدف هفتگی محقق شده" : "هدف هفتگی: " + fa(target) + " دقیقه"}</small>}
            </div>
            <div className="subjectPeriodFacts"><span>هفت روز قبل: {fa(m.before)} دقیقه</span><span>۳۰ روز اخیر: {fa(m.month)} دقیقه</span><span>۳۰ روز قبل: {fa(m.previous)} دقیقه</span></div>
            <div className="heat">{m.totals.map((v,i) => <i key={i} role="img" data-missing={!m.reported[i] || undefined} style={{opacity:m.reported[i] ? .12+.88*v/Math.max(1,m.best) : 1}} title={fa(i)+" روز قبل • "+(m.reported[i]?fa(v)+" دقیقه ثبت‌شده":"بدون گزارش")} aria-label={fa(i)+" روز قبل • "+(m.reported[i]?fa(v)+" دقیقه ثبت‌شده":"بدون گزارش")}/>)}</div>
            <small>از امروز تا ۵۹ روز قبل؛ خانهٔ خط‌چین یعنی بدون گزارش.</small>
            <button type="button" className="subjectShareAction" onClick={share}><ShareIcon aria-hidden="true"/> اشتراک تصویر بدون نام</button>
          </div>
        </details>
      </section>
    );
  }
  return (
    <>
      <div className="panel stack">
        <div className="weekReport" ref={ref}>
          <div>
            <small>سمپا مشاوره • هفت روز اخیر · {fa(m.reportedWeek)} روز با گزارش</small>
            <h2>{fa(m.week)} دقیقه مطالعه</h2>
            <p>
              {fa(m.streak)} روز پیوسته • رکورد روزانهٔ ۶۰ روز اخیر {fa(m.best)}{" "}
              دقیقه
            </p>
            <strong>
              {target && m.week >= target
                ? "به هدف هفتگی رسیدی!"
                : m.streak >= 7
                  ? "یک هفته استمرار!"
                  : m.week
                    ? "به مسیرت ادامه بده"
                    : "با اولین فعالیت شروع کن"}
            </strong>
          </div>
          <img
            src="/mentor.webp"
            alt=""
            style={{
              transform: m.streak >= 7 ? "rotate(-10deg) scale(1.1)" : "none",
            }}
          />
        </div>
        <div className="row split">
          <span>۷ روز قبل • {fa(m.before)} دقیقه</span>
          <button onClick={share}>اشتراک تصویر بدون نام</button>
        </div>
        <div className="heat">
          {m.totals.map((v, i) => (
            <i
              key={i}
              role="img"
              data-missing={!m.reported[i] || undefined}
              style={{ opacity: m.reported[i] ? 0.12 + (0.88 * v) / Math.max(1, m.best) : 1 }}
              title={fa(i) + " روز قبل • " + (m.reported[i] ? fa(v) + " دقیقه ثبت‌شده" : "بدون گزارش")}
              aria-label={fa(i) + " روز قبل • " + (m.reported[i] ? fa(v) + " دقیقه ثبت‌شده" : "بدون گزارش")}
            />
          ))}
        </div>
        <small>از امروز تا ۵۹ روز قبل • خانهٔ خط‌چین یعنی بدون گزارش؛ خانهٔ کم‌رنگ با گزارش یعنی زمان کمتر، از جمله صفر</small>
        <p>
          ۳۰ روز اخیر {fa(m.month)} دقیقه • ۳۰ روز قبل {fa(m.previous)} دقیقه
        </p>
      </div>
      <div className="panel stack">
        <h3>اجرای آخرین برنامه</h3>
        {!bySubject.length && (
          <p>با انتشار اولین برنامه، وضعیت هر درس را اینجا می‌بینی.</p>
        )}
        {bySubject.map((subject) => {
          const tasks = active.filter((t) => t.subject === subject),
            reports = tasks
              .map((t) => match(t.key))
              .filter((v): v is Report => !!v);
          const planned = tasks.reduce((a, t) => a + t.duration, 0),
            actual = reports.reduce((a, t) => a + t.minutes, 0);
          const done = reports.filter((t) => t.done).length,
            tests = reports.reduce((a, t) => a + t.tests, 0),
            right = reports.reduce((a, t) => a + (t.correct || 0), 0),
            answered = right + reports.reduce((a, t) => a + (t.wrong || 0), 0);
          return (
            <div key={subject}>
              <div className="row split">
                <b>
                  {subject || "سایر"} •{" "}
                  {fa(Math.round((done * 100) / tasks.length))}٪
                </b>
                <span>
                  {fa(actual)} {planned ? "از " + fa(planned) : ""} دقیقه
                </span>
              </div>
              <progress
                aria-label={"اجرای " + subject}
                max={tasks.length}
                value={done}
              />
              <small>
                {fa(tests)} تست{" "}
                {answered
                  ? "• دقت پاسخ‌های ثبت‌شده " +
                    fa(Math.round((100 * right) / answered)) +
                    "٪"
                  : ""}
              </small>
            </div>
          );
        })}
        {!!weak.length && (
          <p>
            پیشنهاد مرور بر اساس تسلط ثبت‌شده • {weak.slice(0, 8).join("، ")}
          </p>
        )}
      </div>
    </>
  );
}
