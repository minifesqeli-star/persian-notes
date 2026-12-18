import { ReactNode, useState } from "react";
import { Context } from "./types";
import { fa } from "./ui";
import { tasksFor, when, today, serial, saturday } from "../plan";
import { reportFor } from "../revisions";
import { Progress } from "./Progress";
import { excel } from "./GroupTools";
const labels = [
  "نمای کلی",
  "پیگیری فعالیت‌ها",
  "عملکرد درس‌ها",
  "نسخه‌های قبلی",
];
const dayNumber = (at: string) =>
  Math.floor((Date.parse(at) + 12600000) / 86400000);
export function ReportDesk({
  ctx,
  children,
}: {
  ctx: Context;
  children: ReactNode;
}) {
  const { data, s, coach } = ctx,
    version = data.current;
  const [tab, go] = useState(0),
    [offset, shift] = useState(0),
    [filter, pick] = useState("همه"),
    [subject, choose] = useState(""),
    [date, set] = useState(-1);
  const start = when(saturday(), offset * 7),
    delta = serial(start) - serial(today());
  const entries = version
    ? tasksFor(version.plan)
        .filter((t) => t.categoryId !== "rest")
        .map((t) => {
          const r = reportFor(data.reports, version, t.key);
          const d = when(version.plan.startDate, t.day);
          return {
            t,
            r,
            d,
            status: r?.done
              ? "انجام شده"
              : r
                ? "ناتمام"
                : serial(d) < serial(today())
                  ? "بدون گزارش"
                  : "در انتظار",
          };
        })
    : [];
  const states = ["همه", "بدون گزارش", "ناتمام", "در انتظار", "انجام شده"];
  const filtered = entries.filter(
    (a) =>
      (!subject || a.t.subject === subject) &&
      (filter === "همه" || a.status === filter),
  );
  const done = entries.filter((a) => a.r?.done).length;
  const need = entries.filter((a) =>
    ["بدون گزارش", "ناتمام"].includes(a.status),
  );
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = when(start, i),
      rows = data.reports.filter(
        (r) =>
          dayNumber(r.recorded || r.at) ===
          dayNumber(new Date().toISOString()) + delta + i,
      );
    return {
      d,
      rows,
      time: rows.reduce((n, r) => n + r.minutes, 0),
      tests: rows.reduce((n, r) => n + r.tests, 0),
    };
  });
  const max = Math.max(1, ...days.map((d) => d.time), s.dailyMinutes || 0);
  const total = days.reduce((a, d) => a + d.time, 0);
  const hours = (m: number) =>
    fa(Math.floor(m / 60)) + " ساعت و " + fa(m % 60) + " دقیقه";
  return (
    <div className="coachFlow reportDesk">
      <div className="flowHead">
        <div>
          <small>گزارش مطالعه</small>
          <h3>
            {s.name} · {s.grade}
          </h3>
        </div>
        <button
          onClick={() => {
            pick("همه");
            choose("");
            go(1);
          }}
        >
          اجرای برنامه · {fa(done)} از {fa(entries.length)}
        </button>
      </div>
      <nav className="flowNav" aria-label="بخش گزارش‌ها">
        {labels.map((t, i) => (
          <button key={t} aria-pressed={tab === i} onClick={() => go(i)}>
            {t}
          </button>
        ))}
      </nav>
      {tab === 0 && (
        <div className="flowBody">
          {need.length > 0 && (
            <div className="flowReview row split">
              <b>{fa(need.length)} فعالیت نیاز به پیگیری دارد</b>
              <button
                onClick={() => {
                  choose("");
                  pick(need[0].status);
                  go(1);
                }}
              >
                بررسی موارد
              </button>
            </div>
          )}
          <div className="row split">
            <div>
              <small>
                مطالعه ثبت‌شده · {start.caption} تا {days[6].d.caption}
              </small>
              <h2>{hours(total)}</h2>
            </div>
            <div className="row">
              <button
                onClick={() => {
                  shift(offset - 1);
                  set(-1);
                }}
              >
                هفته قبل
              </button>
              <button
                disabled={offset === 0}
                onClick={() => {
                  shift(0);
                  set(-1);
                }}
              >
                این هفته
              </button>
              {offset < 0 && (
                <button
                  onClick={() => {
                    shift(offset + 1);
                    set(-1);
                  }}
                >
                  هفته بعد
                </button>
              )}
            </div>
          </div>
          <div className="studyPlot">
            {days.map(({ d, time, rows }, i) => (
              <button
                key={i}
                aria-pressed={date === i}
                aria-label={d.caption + " · " + fa(time) + " دقیقه"}
                onClick={() => set(i === date ? -1 : i)}
              >
                <small>{rows.length ? fa(time) : "—"}</small>
                <span>
                  <i style={{ height: (100 * time) / max + "%" }} />
                </span>
                <b>{d.caption.split(" ")[0]}</b>
                <small>{fa(d.day)}</small>
              </button>
            ))}
          </div>
          <div className="row split">
            <small>به دقیقه · خط تیره یعنی گزارشی ثبت نشده</small>
            <small>
              هدف روزانه{" "}
              {s.dailyMinutes ? fa(s.dailyMinutes) + " دقیقه" : "ثبت نشده"}
            </small>
          </div>
          {date >= 0 && (
            <div>
              <b>{days[date].d.caption}</b>
              {!days[date].rows.length && <p>گزارشی برای این روز ثبت نشده.</p>}
              {days[date].rows.map((r) => (
                <div className="flowLine" key={r.version + r.key}>
                  <span>
                    {r.subject} · {r.topic}
                    <small>{r.note || r.reason}</small>
                  </span>
                  {fa(r.minutes)} دقیقه · {fa(r.tests)} تست
                </div>
              ))}
            </div>
          )}
          <div className="reportTotals">
            <div>
              <b>{fa(days.reduce((n, d) => n + d.tests, 0))}</b> تست
            </div>
            <div>
              <b>{fa(days.filter((d) => d.time > 0).length)}</b> روز مطالعه
            </div>
            <div>
              <b>
                {fa(
                  days.filter(
                    (d) => !!s.dailyMinutes && d.time >= s.dailyMinutes,
                  ).length,
                )}
              </b>{" "}
              روز رسیدن به هدف
            </div>
          </div>
          {!data.reports.length && (
            <p>
              {coach
                ? "پس از ثبت اولین گزارش، جزئیات اینجا دیده می‌شود."
                : "از برنامهٔ روزانه، گزارش اولین فعالیتت را ثبت کن."}
            </p>
          )}
        </div>
      )}
      {tab === 1 && (
        <div className="flowBody">
          <div className="row split">
            <h3>آخرین برنامه</h3>
            <button
              disabled={!filtered.length}
              onClick={() =>
                excel("پیگیری", [
                  ["روز", "درس", "مبحث", "وضعیت", "دقیقه", "تست"],
                  ...filtered.map(({ t, d, r, status }) => [
                    d.caption,
                    t.subject,
                    t.topic,
                    status,
                    r?.minutes ?? "",
                    r?.tests ?? "",
                  ]),
                ]).catch(() => ctx.notify("خروجی ساخته نشد"))
              }
            >
              اکسل نتایج
            </button>
          </div>
          <div className="reportFilters">
            <label>
              وضعیت
              <select value={filter} onChange={(e) => pick(e.target.value)}>
                {states.map((t) => (
                  <option key={t} value={t}>
                    {t} (
                    {fa(
                      entries.filter((a) => t === "همه" || a.status === t)
                        .length,
                    )}
                    )
                  </option>
                ))}
              </select>
            </label>
            <label>
              درس
              <select value={subject} onChange={(e) => choose(e.target.value)}>
                <option value="">همه درس‌ها</option>
                {[
                  ...new Set(entries.map((a) => a.t.subject).filter(Boolean)),
                ].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          </div>
          {!filtered.length && (
            <p>
              {entries.length
                ? "موردی با این انتخاب پیدا نشد."
                : "هنوز برنامه‌ای منتشر نشده است."}
            </p>
          )}
          {filtered.map(({ t, d, r, status }) => (
            <div className="flowLine" key={t.key}>
              <span>
                <small>
                  {d.caption} · {t.subject}
                </small>
                <b>{t.topic || t.source || t.subject}</b>
                {r && (
                  <small>
                    {fa(r.minutes)} دقیقه · {fa(r.tests)} تست · {r.reason}{" "}
                    {r.note}
                  </small>
                )}
              </span>
              <strong className="tag">{status}</strong>
            </div>
          ))}
        </div>
      )}
      {tab === 2 && (
        <div className="flowBody">
          <Progress ctx={ctx} />
        </div>
      )}
      {tab === 3 && <div className="flowBody">{children}</div>}
    </div>
  );
}
