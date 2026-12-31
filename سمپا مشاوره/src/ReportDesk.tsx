import { ReactNode, useState, useRef, Fragment, useId, useEffect } from "react";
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
import "./mobileStudentHome.css";
import {usePhoneLayout} from "./preferences";
import {useStudentLayout} from "./StudentAdaptive";
import {todayTrack} from "../studyTrack";
import {stamp} from "./Goals";
import {CompletionRing} from "./PlanOverview";
import { Context, Report } from "./types";
import { fa } from "./ui";
import { tasksFor, when, today, serial, saturday } from "../plan";
import {reportAnalytics} from "./reportAnalytics";
import { reportFor } from "../revisions";
import { MobileReport } from "./MobileReport";
import {MobileFollow} from "./MobileHomeDetails";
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
type HomeTab = Section | "hub";
const phoneSections = [{id:"day",title:"مسیر امروز",icon:CalendarDateIcon},{id:"hub",title:"گزارش و روند",icon:GraphUpIcon}] as const;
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
  phoneHistory,openPlan,
}: {
  ctx: Context;
  startOnReports: boolean;
  discuss: (report: Report) => void;
  dayExtras?: ReactNode;
  header: (openToday: () => void, section: Section) => ReactNode;
  track: (task?: ReturnType<typeof tasksFor>[number],extras?:ReactNode) => ReactNode;
  highlights: (openTab: (tab: "follow" | "subjects") => void) => ReactNode;
  children: ReactNode;
  phoneHistory?: (back:()=>void)=>ReactNode;
  openPlan?:()=>void;
}) {
  const { data, s, coach } = ctx,
    version = data.current;
  const [expanded, expand] = useState("");
  const dayView = useRef<HTMLDivElement>(null);
  const tabBase = useId();
  const layout=useStudentLayout(),compact=usePhoneLayout();
  const phone = (compact||layout.student) && !coach,wide=layout.wide&&!coach,desktop=layout.desktop&&!coach;
  const [tab, go] = useState<HomeTab>(startOnReports ? "reports" : "day"),
    [offset, shift] = useState(0),
    [filter, pick] = useState("همه"),
    [subject, choose] = useState(""),
    [date, set] = useState(-1);
  useEffect(()=>{if((!phone||wide)&&tab==="hub")go("reports")},[phone,wide,tab]);
  const subpage=phone&&!wide&&tab!=="day"&&tab!=="hub";
  const back=()=>{const dest=wide?"day":"hub";expand("");go(dest);requestAnimationFrame(()=>document.getElementById(tabBase+"-"+dest)?.focus())};
  const menu = phone&&!wide ? phoneSections : sections;
  const active = phone && !wide && tab !== "day" ? "hub" : tab==="hub" ? "reports" : tab;
  const currentDay = phone && version ? todayTrack(version,data.reports,today()) : undefined;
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
      rows = reportAnalytics(data).filter(a=>a.recordedAt&&dayNumber(a.recordedAt)===weekStart+i).map(a=>a.report);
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
    <div className={"coachFlow reportDesk" + (!coach ? " reportDesk--student" : "")+(phone ? " phoneStudentHome" : "")+(wide?" studentWideHome":"")} data-home-section={wide?tab:undefined}>
      {!phone && header(() => {
        expand("");
        go("day");
        requestAnimationFrame(() => {
          dayView.current?.focus({ preventScroll: true });
          dayView.current?.scrollIntoView({ block: "start", behavior: "instant" });
        });
      }, tab==="hub"?"reports":tab)}
      {!subpage&&<div className="homeTabs" role="tablist" aria-label="برنامه و گزارش‌ها">
        {menu.map(({ id, title, icon: Icon }, index) => (
          <button
            key={title}
            id={tabBase + "-" + id}
            type="button"
            role="tab"
            aria-selected={active === id}
            aria-controls={tabBase + "-panel"}
            tabIndex={active === id ? 0 : -1}
            onClick={() => { expand(""); go(id); }}
            onKeyDown={(e) => {
              const next = ({ArrowLeft:index+1,ArrowRight:index-1,Home:0,End:menu.length-1} as Record<string,number>)[e.key];
              if (next === undefined) return;
              e.preventDefault();
              const target = menu[(next + menu.length) % menu.length].id;
              expand(""); go(target);
              document.getElementById(tabBase + "-" + target)?.focus();
            }}
          >
            <Icon aria-hidden="true" />
            {title}
          </button>
        ))}
      </div>}
      <div id={tabBase + "-panel"} role={subpage?undefined:"tabpanel"} aria-labelledby={subpage?undefined:tabBase + "-" + active} className="homeTabPanel">
      {tab === "day" && <div ref={dayView} tabIndex={-1} aria-label="برنامهٔ امروز">{track(undefined,desktop&&currentDay?dayExtras:undefined)}</div>}
      {phone && tab === "hub" && <div className="phoneHomeHub">
        <section className="phoneHubSummary"><div><small>{when(today()).caption.split(" ")[0]} {stamp(when(today()))}</small><h2>{currentDay?.count ? fa(currentDay.minutes)+" دقیقه" : "—"}</h2><p>{currentDay?.count ? fa(currentDay.tests)+" تست · "+fa(currentDay.done)+" فعالیت تکمیل شده" : "برنامه‌ای برای امروز ثبت نشده"}</p></div>{!!currentDay?.count&&<CompletionRing done={currentDay.done} count={currentDay.count} label="پیشرفت روز"/>}</section>
        <div className="phoneHubLinks">{sections.slice(1).map(({id,icon:Icon})=><button key={id} onClick={()=>{expand("");go(id)}}><Icon aria-hidden="true"/><strong>{({reports:"گزارش‌ها",follow:"پیگیری فعالیت‌ها",subjects:"عملکرد درس‌ها",history:"تاریخچه برنامه"} as Record<string,string>)[id]}</strong><AltArrowLeftIcon aria-hidden="true"/></button>)}</div>
      </div>}
      {phone&&tab==="reports"&&<MobileReport ctx={ctx} discuss={discuss} back={back} follow={()=>{choose("");pick("نیاز به پیگیری");go("follow")}}/>}
      {tab === "reports" && !phone && (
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
      {phone&&tab==="follow"&&<MobileFollow ctx={ctx} entries={entries} filter={filter} subject={subject} pick={pick} choose={choose} track={track} back={back} openPlan={openPlan}/>}
      {tab === "follow" && !phone && (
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
          <Progress ctx={ctx} phone={phone} back={back} openPlan={openPlan} openReport={()=>go("reports")} openSubject={subject=>{choose(subject);pick("همه");go("follow")}} />
        </div>
      )}
      {tab === "history" && (phone&&phoneHistory?phoneHistory(back):<div className="flowBody">{children}</div>)}
      </div>
      {wide&&tab==="day"&&(!desktop||!currentDay)&&<div className="studentDayExtras">{dayExtras}</div>}
    </div>
    {!wide&&(tab === "day" || (phone&&tab==="hub")) && dayExtras}
    </>
  );
}
