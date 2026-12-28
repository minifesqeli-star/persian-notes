import { ReactNode, useState, useRef, Fragment, useId } from "react";
import {
  ChatSquareIcon,
  CalendarDateIcon,
  GraphUpIcon,
  ListCheckIcon,
  BookBookmarkIcon,
  HistoryIcon,
  AltArrowLeftIcon,
} from "@solar-icons/react/bold-duotone";
import "./studyHome.css";
import "./studyTrend.css";
import { Context, Report } from "./types";
import { fa } from "./ui";
import { tasksFor, when, today, serial, saturday } from "../plan";
import { reportFor } from "../revisions";
import { Progress } from "./Progress";
import { excel } from "./GroupTools";
const sections = [
  { id: "day", title: "مسیر روز", icon: CalendarDateIcon },
  { id: "reports", title: "گزارش‌ها", icon: GraphUpIcon },
  { id: "follow", title: "پیگیری", icon: ListCheckIcon },
  { id: "subjects", title: "درس‌ها", icon: BookBookmarkIcon },
  { id: "history", title: "تاریخچه", icon: HistoryIcon },
] as const;
type Section = (typeof sections)[number]["id"];
const dayNumber = (at: string) =>
  Math.floor((Date.parse(at) + 12600000) / 86400000);
export function ReportDesk({
  ctx,
  header,
  track,
  highlights,
  startOnReports,
  discuss,
  dayExtras,
  children,
}: {
  ctx: Context;
  startOnReports: boolean;
  discuss: (report: Report) => void;
  dayExtras?: ReactNode;
  header: (openToday: () => void, section: Section) => ReactNode;
  track: (task?: ReturnType<typeof tasksFor>[number]) => ReactNode;
  highlights: (openTab: (tab: "follow" | "subjects") => void) => ReactNode;
  children: ReactNode;
}) {
  const { data, s, coach } = ctx,
    version = data.current;
  const [expanded, expand] = useState("");
  const dayView = useRef<HTMLDivElement>(null);
  const tabBase = useId();
  const [tab, go] = useState<Section>(startOnReports ? "reports" : "day"),
    [offset, shift] = useState(0),
    [filter, pick] = useState("همه"),
    [subject, choose] = useState(""),
    [date, set] = useState(-1);
  const start = when(saturday(), offset * 7),
    todaySerial = serial(today()),
    weekStart =
      dayNumber(new Date().toISOString()) + serial(start) - todaySerial;
  const entries =
    version && (tab === "reports" || tab === "follow")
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
                  : serial(d) < todaySerial
                    ? "بدون گزارش"
                    : "در انتظار",
            };
          })
      : [];
  const states = [
    "همه",
    "نیاز به پیگیری",
    "بدون گزارش",
    "ناتمام",
    "در انتظار",
    "انجام شده",
  ];
  const needsReview = (status: string) =>
    ["بدون گزارش", "ناتمام"].includes(status);
  const filtered = entries.filter(
    (a) =>
      (!subject || a.t.subject === subject) &&
      (filter === "همه" ||
        (filter === "نیاز به پیگیری"
          ? needsReview(a.status)
          : a.status === filter)),
  );
  const need = entries.filter((a) => needsReview(a.status));
  const days = Array.from({ length: tab === "reports" ? 7 : 0 }, (_, i) => {
    const d = when(start, i),
      rows = data.reports.filter(
        (r) => dayNumber(r.recorded || r.at) === weekStart + i,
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
    <>
    <div className={"coachFlow reportDesk" + (!coach ? " reportDesk--student" : "")}>
      {header(() => {
        expand("");
        go("day");
        requestAnimationFrame(() => {
          dayView.current?.focus({ preventScroll: true });
          dayView.current?.scrollIntoView({ block: "start", behavior: "instant" });
        });
      }, tab)}
      <div className="homeTabs" role="tablist" aria-label="برنامه و گزارش‌ها">
        {sections.map(({ id, title, icon: Icon }, index) => (
          <button
            key={title}
            id={tabBase + "-" + id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls={tabBase + "-panel"}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => { expand(""); go(id); }}
            onKeyDown={(e) => {
              const next = ({ArrowLeft:index+1,ArrowRight:index-1,Home:0,End:sections.length-1} as Record<string,number>)[e.key];
              if (next === undefined) return;
              e.preventDefault();
              const target = sections[(next + sections.length) % sections.length].id;
              expand(""); go(target);
              document.getElementById(tabBase + "-" + target)?.focus();
            }}
          >
            <Icon aria-hidden="true" />
            {title}
          </button>
        ))}
      </div>
      <div id={tabBase + "-panel"} role="tabpanel" aria-labelledby={tabBase + "-" + tab} className="homeTabPanel">
      {tab === "day" && <div ref={dayView} tabIndex={-1} aria-label="برنامهٔ امروز">{track()}</div>}
      {tab === "reports" && (
        <div className="flowBody">
          {highlights(go)}
          {need.length > 0 && (
            <div className="flowReview row split">
              <b>{fa(need.length)} فعالیت نیاز به پیگیری دارد</b>
              <button
                onClick={() => {
                  choose("");
                  pick("نیاز به پیگیری");
                  go("follow");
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
              <small>{fa(days.filter((d) => d.rows.length > 0).length)} از ۷ روز دارای گزارش</small>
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
                aria-label={d.caption + " · " + (rows.length ? fa(time) + " دقیقه ثبت‌شده" : "بدون گزارش")}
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
          <div className="weeklyReportLegend">
            <div aria-label="راهنمای نمودار"><span><b aria-hidden="true">—</b>بدون گزارش</span><span><b aria-hidden="true">۰</b>صفرِ ثبت‌شده</span><span>زمان به دقیقه</span></div>
            <small>هدف روزانه <strong>{s.dailyMinutes ? fa(s.dailyMinutes) + " دقیقه" : "ثبت نشده"}</strong></small>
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
                    {r.note?.trim() && r.at && (
                      <button type="button" className="discussReport" onClick={() => discuss(r)}>
                        <ChatSquareIcon aria-hidden="true" /> دیدن در گفت‌وگو
                      </button>
                    )}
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
          {!days.some((d) => d.rows.length) && (
            <p>
              {coach
                ? "در این هفته گزارشی ثبت نشده؛ هفته‌های دیگر را بررسی کن."
                : offset === 0
                  ? "برای این هفته گزارشی ثبت نشده؛ از برنامهٔ روزانه گزارش فعالیتت را ثبت کن."
                  : "در این هفته گزارشی ثبت نشده؛ هفته‌های دیگر را بررسی کن."}
            </p>
          )}
        </div>
      )}
      {tab === "follow" && (
        <div className="flowBody">
          <div className="row split">
            <h3>پیگیری فعالیت‌ها</h3>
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
                      entries.filter(
                        (a) =>
                          t === "همه" ||
                          (t === "نیاز به پیگیری"
                            ? needsReview(a.status)
                            : a.status === t),
                      ).length,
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
            <Fragment key={t.key}>
              <button
                type="button"
                className="flowLine openActivity"
                aria-expanded={expanded === t.key}
                onClick={() => expand(expanded === t.key ? "" : t.key)}
              >
                <span>
                  <small>
                    {d.caption} · {t.subject}
                  </small>
                  <b>{t.topic || t.source || t.subject}</b>
                  {r && expanded !== t.key && (
                    <small>
                      {fa(r.minutes)} دقیقه · {fa(r.tests)} تست · {r.reason}{" "}
                      {r.note}
                    </small>
                  )}
                </span>
                <strong className="tag">{status}</strong>
                <AltArrowLeftIcon aria-hidden="true" />
              </button>
              {expanded === t.key && track(t)}
            </Fragment>
          ))}
        </div>
      )}
      {tab === "subjects" && (
        <div className="flowBody">
          <Progress ctx={ctx} />
        </div>
      )}
      {tab === "history" && <div className="flowBody">{children}</div>}
      </div>
    </div>
    {tab === "day" && dayExtras}
    </>
  );
}
