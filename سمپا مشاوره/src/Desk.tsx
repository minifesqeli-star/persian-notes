import {createLatestRequestGate} from "../latestRequestGate";
import type { Picker } from "./PhonePlanner";
import { ReportDesk } from "./ReportDesk";
import { studentHomeState } from "../studentHomeState";
import { studentDisplay } from "../studentDisplay";
import { resolveDeskDestination, normalizeAdminSection, selectDeskCase } from "../deskRoute";
import { serviceDeliveryEvidence } from "../serviceDeliveryEvidence";
import { Exports } from "./Exports";
import { reportFor } from "../revisions";
import { PlannerDrawer } from "./PlannerDrawer";

import { Account, PageIntro, Feedback, useTitle } from "./Experience";
import {
  HomeSmileIcon,
  WalletIcon,
  UserRoundedIcon,
  ClipboardCheckIcon,
  CalendarDateIcon,
  FireIcon,
  ChartSquareIcon,
  CheckCircleIcon,
  BookBookmarkIcon,
  SendSquareIcon,
  AltArrowDownIcon,
  AltArrowLeftIcon,
  CheckIcon,
  CheckReadIcon,
} from "@solar-icons/react/bold-duotone";
import { metrics } from "./Progress";
import { normalize } from "./adminData";
import { Countdown } from "./Countdown";
import { Profile, StudyDetails, dailyLabel } from "./Profile";
import { useLive, Attachment, Media } from "./Chat";
import { DailyTrack } from "./DailyTrack";
import { ReportFields, useClock } from "./Focus";
import { saveReportAndRefresh } from "./reportSaveState";
import { Roster } from "./Roster";
import "./workspace.css";
import { PdfButton } from "./PdfButton";
import { Admin } from "./Admin";
import "./coach.css";
import "./coachFlow.css";
import "./planDelivery.css";
import { MobileNav } from "./MobileNav";
import { Alerts, usePulse } from "./Insights";
import { Exams } from "./Exams";
import { Finance } from "./Finance";
import { lazy, Suspense, useEffect, useState, useRef, Fragment } from "react";
import {
  CalendarIcon,
  ChatSquareIcon,
  Book2Icon,
  UsersGroupRoundedIcon,
  StarsIcon,
  ShieldCheckIcon,
  ClockCircleIcon,
} from "@solar-icons/react/bold-duotone";
import { api, token, fa, Brand, Theme, Form, Field, Preloader } from "./ui";
import { Student, Context, Coach, RecordData, Version } from "./types";
import { tasksFor, times, when } from "../plan";
import { Planner } from "./Planner";
const CoachFinance = lazy(() =>
  import("./FinanceHub").then(({ CoachFinance }) => ({
    default: CoachFinance,
  })),
);
type Identity = { id: string; name: string; role: string };
type Overview = { economy?: boolean; coach: Coach | null; cases: Student[] };
const stamp = (time: string) =>
  new Date(time).toLocaleString("fa-IR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Tehran",
  });
const timeOnly = (time: string) =>
  new Date(time).toLocaleTimeString("fa-IR", {
    timeStyle: "short",
    timeZone: "Asia/Tehran",
  });
export default function Desk() {
  const [user, login] = useState<Identity>(),
    [info, desk] = useState<Overview>(),
    [sid, select] = useState(""),
    [page, go] = useState("خانه"),
    [homeVisit, revisitHome] = useState(0),
    [error, fail] = useState(""),
    [notice, notify] = useState(""),
    [revision, refresh] = useState(0);
  // Older history entries and report notifications open the reports tab of Home.
  function navigate(destination: string) {
    if (destination === "خانه" && page === destination)
      revisitHome((n) => n + 1);
    go(destination);
  }
  const navPage = page === "گزارش‌ها" ? "خانه" : page;
  const displayName =
    info?.coach && page === "برنامه"
      ? "برنامه‌ساز"
      : info?.coach && navPage === "خانه"
        ? "پروندهٔ دانش‌آموز"
        : navPage;
  useTitle(displayName);
  useEffect(() => {
    if (!info || !user) return;
    const state = { desk: user.id, page, sid };
    const previous = history.state;
    if (previous?.desk !== user.id || location.hash !== "#/panel")
      history.replaceState(state, "", "/#/panel");
    else if (previous.page !== page || previous.sid !== sid)
      history.pushState(state, "", "/#/panel");
    const back = (e: PopStateEvent) => {
      if (e.state?.desk === user.id) {
        const destination=resolveDeskDestination({role:user.role,coach:!!info.coach,cases:info.cases,requested:e.state});
        select(destination.sid);
        go(destination.page);
      }
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [user?.id, info, page, sid]);
  useEffect(() => {
    if (!user) return;
    const id = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      document.getElementById("content")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [user?.id, page, sid, homeVisit]);
  const load = async () => {
    const { user } = await api("auth/me");
    login(user);
    const overview: Overview = await api("desk");
    const query=new URLSearchParams(location.search);
    const requested=info ? {page,sid} : history.state?.desk===user.id ? history.state : undefined;
    const destination=resolveDeskDestination({
      role:user.role,coach:!!overview.coach,cases:overview.cases,requested,
      paymentReturn:!info&&query.has("payment"),
      planRequest:!info&&query.has("plan"),
      offerSelected:!info&&!!sessionStorage.getItem("sampa.selectedOffer"),
    });
    select(destination.sid);
    go(destination.page);
    if (!info) history.replaceState({desk:user.id,...destination,
      ...(destination.page==="مدیریت" ? {section:normalizeAdminSection(requested?.section)} : {}),
    },"","/#/panel");
    desk(overview);
    refresh((v) => v + 1);
    fail("");
  };
  useEffect(() => {
    load().catch((e) => fail(e.message));
  }, []);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => notify(""), 3800);
      return () => clearTimeout(t);
    }
  }, [notice]);
  const pulseState = usePulse(user?.id, revision);
  const pulse = pulseState.rows;
  async function logout() {
    try {
      if ("serviceWorker" in navigator)
        try {
          const sub = await (
            await navigator.serviceWorker.getRegistration()
          )?.pushManager?.getSubscription();
          if (sub) {
            await api("live/push", { remove: true, endpoint: sub.endpoint });
            await sub.unsubscribe();
          }
        } catch {}
      await api("auth/logout", {});
    } finally {
      sessionStorage.removeItem(token);
      sessionStorage.removeItem("preferred");
      location.href = "/";
    }
  }
  if (!user || !info)
    return error ? (
      <div className="wrap">
        <Feedback
          title="پنل بارگذاری نشد"
          body={error}
          onClick={() => load().catch((e) => fail(e.message))}
        />
        <button onClick={logout}>بازگشت به ورود</button>
      </div>
    ) : (
      <Preloader />
    );
  const coach = !!info.coach,
    s = selectDeskCase(info.cases,coach,sid);
  if (user.role === "admin" && page === "مدیریت")
    return (
      <div className="wrap desk adminDesk">
        <header>
          <Brand />
          <div className="row">
            <Theme />
            <Account
              name={user.name}
              role="مدیر مجموعه"
              page={page}
              logout={logout}
              switchPanel={() =>
                go(
                  info.coach
                    ? "دانش‌آموزان"
                    : info.cases.length
                      ? "خانه"
                      : "پرونده",
                )
              }
            />
          </div>
        </header>
        <main id="content" tabIndex={-1} aria-label="مدیریت">
          <Admin economy={!!info.economy} />
        </main>
      </div>
    );
  const items = [
    ...(s ? [["خانه", coach ? UserRoundedIcon : HomeSmileIcon]] : []),
    ...(s && s.coach && !s.closed
      ? [
          ["برنامه", CalendarIcon],
          ["گفت‌وگو", ChatSquareIcon],
          ["آزمون", StarsIcon],
        ]
      : []),
    [coach ? "دانش‌آموزان" : "پرونده", UsersGroupRoundedIcon],
    ["امور مالی", WalletIcon],
    ...(user.role === "admin" ? [["مدیریت", ShieldCheckIcon]] : []),
  ] as [string, typeof Book2Icon][];
  if (coach)
    items.unshift(
      ...items.splice(
        items.findIndex(([n]) => n === "دانش‌آموزان"),
        1,
      ),
    );
  const pick = (id: string) => {
    select(id);
    go("خانه");
  };
  return (
    <div className={"wrap desk " + (coach ? "mentorDesk" : "")}>
      <header>
        <div className="row brandLine">
          <Brand />
          <span>{displayName}</span>
        </div>
        <div className="row">
          <Alerts
            key={user.id}
            rows={pulse}
            coach={coach}
            status={pulseState.status}
            retry={pulseState.retry}
            visit={(id, p) => {
              select(id);
              go(p);
              refresh((v) => v + 1);
            }}
          />
          <Theme />
          <Account
            name={user.name}
            publicName={info.coach?.name}
            role={
              coach ? "مشاور" : user.role === "admin" ? "مدیر" : "دانش‌آموز"
            }
            page={displayName}
            logout={logout}
          />
        </div>
      </header>
      <MobileNav items={items} page={navPage} go={navigate} />
      <div className="body">
        <aside aria-label="منوی پنل">
          <small className="navLabel">{coach ? "پنل مشاور" : "پنل شخصی"}</small>
          {coach &&
            s &&
            page !== "دانش‌آموزان" &&
            page !== "برنامه" &&
            page !== "امور مالی" && (
              <label className="navStudent">
                <span className="navStudentAvatar" aria-hidden="true">
                  {s.name.trim().slice(0, 1) || <UserRoundedIcon />}
                </span>
                <span className="navStudentInfo" aria-hidden="true">
                  <strong>{s.name}</strong>
                  <small>{studentDisplay(s).grade} · <bdi>{studentDisplay(s).reference}</bdi></small>
                </span>
                <AltArrowDownIcon aria-hidden="true" />
                <select
                  title={studentDisplay(s).label}
                  aria-label="دانش‌آموز"
                  value={s.student}
                  onChange={(e) => pick(e.target.value)}
                >
                  {info.cases.map((st) => (
                    <option key={st.student} value={st.student}>
                      {studentDisplay(st).label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          {items.map(([t, Icon]) => (
            <button
              key={t}
              onClick={() => navigate(t)}
              className={navPage === t ? "active" : ""}
              aria-current={navPage === t ? "page" : undefined}
            >
              <Icon />
              {coach && t === "خانه"
                ? "پروندهٔ دانش‌آموز"
                : coach && t === "برنامه"
                  ? "برنامه‌ساز"
                  : t}
            </button>
          ))}
        </aside>
        <main id="content" tabIndex={-1} aria-label={displayName}>
          <h1 className="sr-only">{displayName}</h1>
          {info.coach?.limited && (
            <small>سطح محدود • انتشار برنامه و عملیات گروهی غیرفعال است.</small>
          )}
          {error && <p role="alert">{error}</p>}
          {page === "امور مالی" ? (
            coach || info.economy ? (
              <Suspense
                fallback={<p role="status">در حال دریافت امور مالی…</p>}
              >
                <CoachFinance
                  coach={coach}
                  students={info.cases}
                  economy={!!info.economy}
                />
              </Suspense>
            ) : (
              <Finance />
            )
          ) : page === "دانش‌آموزان" || (coach && !s) ? (
            <Roster
              plan={(id) => {
                select(id);
                go("برنامه");
              }}
              pulse={pulse}
              uid={user.id}
              limited={!!info.coach?.limited}
              students={info.cases}
              pick={pick}
              load={load}
            />
          ) : page === "پرونده" || !s ? (
            <Profile
              s={s}
              saved={async () => {
                await load();
                go("خانه");
              }}
            />
          ) : (
            <Case
              students={info.cases}
              switchStudent={select}
              key={s.student}
              {...{ s, coach, page, go, notify, revision, homeVisit }}
              name={user.name}
            />
          )}
        </main>
      </div>
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}
type Props = Picker &
  Pick<Context, "coach" | "s" | "notify" | "name"> & {
    page: string;
    go: (p: string) => void;
    revision: number;
    homeVisit: number;
  };
function Case(props: Props) {
  const { coach, s, page, go, notify, revision } = props,
    base = "study/" + s.student;
  const [data, set] = useState<RecordData>(),
    [error, fail] = useState(""),
    [history, show] = useState<Version>(),
    [historyLoading, loadingHistory] = useState(false);
  const historyRequests=useRef(createLatestRequestGate());
  const requests=useRef(createLatestRequestGate());
  const reload = async () => {
    const generation=requests.current.begin();
    try{
      const latest=await api(base);
      if(requests.current.isCurrent(generation)){set(latest);fail("");}
    }catch(error){if(requests.current.isCurrent(generation))throw error;}
  };
  useEffect(() => {
    show(undefined);
    loadingHistory(false);
    reload().catch((e) => fail(e.message));
    return ()=>{requests.current.invalidate();historyRequests.current.invalidate();};
  }, [page, revision]);
  if (error)
    return (
      <Feedback
        title="پرونده بارگذاری نشد"
        body={error}
        onClick={() => reload().catch((e) => fail(e.message))}
      />
    );
  if (!data)
    return (
      <div
        className="panel stack sk-panel"
        role="status"
        aria-label="در حال بارگذاری"
      >
        <span className="sk-bar sk-title" />
        <span className="sk-bar sk-text" />
        <span className="sk-bar sk-text short" />
        <span className="sk-bar sk-card" />
      </div>
    );
  if (s.closed)
    return (
      <Feedback
        title="پرونده بایگانی شده"
        action={coach ? "دانش‌آموزان" : "مشاهدهٔ پرونده"}
        onClick={() => go(coach ? "دانش‌آموزان" : "پرونده")}
      />
    );
  if (!s.coach)
    return (
      <Feedback
        title={s.name + "، درخواستت ثبت شد"}
        body="بعد از تعیین مشاور، برنامه و گفت‌وگو اینجا فعال می‌شن."
        action="بررسی وضعیت"
        onClick={() => location.reload()}
      />
    );
  const ctx = { ...props, base, data, reload };
  if (page === "برنامه" && coach)
    return (
      <Planner
        {...ctx}
        studentView={(plan) => (
          <Timeline {...ctx} version={{ plan, _id: "preview", at: "" }} />
        )}
      />
    );
  if (page === "گفت‌وگو" || page === "آزمون")
    return <Events key={page} {...ctx} exam={page === "آزمون"} />;
  if (page === "برنامه") return (
    <div className="panel studentDeliveryPage">
      <PlanDelivery data={data} />
      <ServiceEvidence data={data} coachId={s.coach} />
    </div>
  );
  const next = data.events
    .filter((e) => e.kind === "meeting" && Date.parse(e.date!) > Date.now())
    .sort((a, b) => a.date!.localeCompare(b.date!))[0];
  const latest = data.events.find(
    (e) => e.kind === "message" || e.kind === "analysis",
  );
  const homeState = studentHomeState(data);
  const dayExtras = <>
    {next && <button onClick={() => go("گفت‌وگو")}>جلسه بعدی • {stamp(next.date!)} • {next.body}</button>}
    {latest && <button className="row split" onClick={() => go(latest.kind === "analysis" ? "آزمون" : "گفت‌وگو")}>
      آخرین پیام • {latest.body.slice(0, 90)}<small>{stamp(latest.at)}</small>
    </button>}
    {!coach && <Countdown open={() => go("آزمون")} />}
  </>;
  return (
    <div className="stack studyHome">
      <ReportDesk
        ctx={ctx}
        key={page + props.homeVisit}
        startOnReports={page === "گزارش‌ها"}
        dayExtras={coach ? undefined : dayExtras}
        header={(openToday, section) => {
          const sectionCopy = {
            reports: { title: "گزارش‌های مطالعه", body: "زمان مطالعه و عملکرد ثبت‌شده‌ات" },
            follow: { title: "پیگیری برنامه", body: "فعالیت‌های انجام‌شده و باقی‌مانده" },
            subjects: { title: "عملکرد در درس‌ها", body: "روند مطالعه و تست‌زنی به تفکیک درس" },
            history: { title: "تاریخچهٔ برنامه", body: "برنامه‌های منتشرشده در دوره‌های قبلی" },
          } as const;
          const copy = !coach && section !== "day" ? sectionCopy[section] : null;
          return (
          <div className="band welcome studentCover">
            <div>
              <h2>
                {copy ? copy.title : coach ? (
                  <>
                    پروندهٔ <bdi>{s.name}</bdi>
                  </>
                ) : (
                  <>
                    سلام <bdi title={s.name}>{s.name.trim().split(/\s+/)[0] || s.name}</bdi>!
                  </>
                )}
              </h2>
              <p>
                {copy ? copy.body : [s.grade, s.goal].filter(Boolean).join(" • ")}
              </p>
              {!copy && !coach && !("count" in homeState) && <p className="dayCaption" role="status">{homeState.status}</p>}
              {!copy && <button onClick={() => coach || homeState.target === "plan" ? go("برنامه") : openToday()}>
                {coach ? "طراحی برنامه" : homeState.action}
                <AltArrowLeftIcon aria-hidden="true" />
              </button>}
            </div>
            <img src="/mentor.webp" alt="" />
          </div>
          );
        }}
        highlights={(openTab) => <Highlights ctx={ctx} openTab={openTab} />}
        track={(task) => (
          <Timeline
            key={data.current?._id}
            {...ctx}
            version={data.current}
            track={task ?? "today"}
          />
        )}
      >
        {data.versions.length > 0 && (
          <label className="archiveVersionSelect">
            نسخهٔ برنامه
            <select
              aria-label="تاریخچه برنامه"
              disabled={historyLoading}
              value={history?._id || data.current?._id || ""}
              onChange={async (e) => {
                const id = e.target.value;
                const request = historyRequests.current.begin();
                if (id === data.current?._id) {show(undefined);return;}
                loadingHistory(true);
                try {
                  const receipt = await api(base + "/history/" + id);
                  if(historyRequests.current.isCurrent(request)) show(receipt);
                } catch (e) {
                  if(historyRequests.current.isCurrent(request)) notify("دریافت نسخهٔ برنامه انجام نشد.");
                } finally {
                  if(historyRequests.current.isCurrent(request)) loadingHistory(false);
                }
              }}
            >
              {data.versions.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.plan.meta.title || "برنامهٔ مطالعه"} • {stamp(v.at)}
                </option>
              ))}
            </select>
          </label>
        )}
        {historyLoading && <small role="status">در حال دریافت نسخه…</small>}
        <Timeline {...ctx} key={history?._id || data.current?._id} version={history || data.current} archive />
      </ReportDesk>
      {coach && (
        <details className="panel">
          <summary>مشخصات و محدودیت‌ها</summary>
          <p>
            {s.school} • معدل {s.average || "ثبت نشده"} • هدف روزانه{" "}
            {dailyLabel(s)}
          </p>
          <StudyDetails data={s} />
          <p>
            اشتراک •{" "}
            {data.expires ? stamp(data.expires) : "بدون اشتراک مالی فعال"}
          </p>
          {data.noteEdits != null && (
            <p>
              سمپا نوت • {fa(data.noteEdits)} جزوه به‌روزشده در هفت روز منتهی به{" "}
              {stamp(data.noteSync!)}
            </p>
          )}
          <p>زمان آزاد • {s.availability}</p>
        </details>
      )}
      {coach && dayExtras}
    </div>
  );
}
function Highlights({
  ctx,
  openTab,
}: {
  ctx: Context;
  openTab: (tab: "follow" | "subjects") => void;
}) {
  const { reports, current } = ctx.data,
    m = metrics(reports),
    total = current
      ? tasksFor(current.plan).filter((t) => t.categoryId !== "rest")
      : [];
  const done = total.filter(
    (t) => current && reportFor(reports, current, t.key)?.done,
  ).length;
  const entries = [
    {
      label: "مطالعهٔ ثبت‌شدهٔ ۷ روز",
      short: "مطالعهٔ ۷ روز",
      value:
        m.reportedWeek === 0 ? "—" : m.week >= 60
          ? fa(Math.floor(m.week / 60)) + " س " + fa(m.week % 60) + " د"
          : fa(m.week) + " دقیقه",
      icon: ClockCircleIcon,
    },
    { label: "تداوم مطالعه", short:"تداوم مطالعه", value: m.reportedWeek ? fa(m.streak) + " روز" : "—", icon: FireIcon },
    {
      label: "فعالیت‌های تکمیل‌شدهٔ برنامه",
      short: "پیشرفت برنامه",
      value: total.length
        ? fa(done) + " از " + fa(total.length)
        : "—",
      icon: ChartSquareIcon,
    },
  ];
  return (
    <div className="studyStats">
      {entries.map(({ label, short, value, icon: Icon }, index) => (
        <button
          key={label}
          onClick={() => openTab(index === 2 ? "follow" : "subjects")}
          aria-label={label + " · " + value}
          title={index === 2 ? "پیگیری فعالیت‌ها" : "عملکرد مطالعه"}
        >
          <span className="symbol">
            <Icon />
          </span>
          <span>
            <b>{value}</b>
            <small>{ctx.coach ? label : short}</small>
          </span>
          <AltArrowLeftIcon />
        </button>
      ))}
    </div>
  );
}
function ServiceEvidence({ data, coachId }: { data: RecordData; coachId: string }) {
  const evidence = serviceDeliveryEvidence(data, coachId);
  const date = (value: string) => new Date(value).toLocaleString("fa-IR", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran",
  });
  return (
    <section className="serviceHistory" aria-label="شواهد تحویل خدمت">
      <h3>سوابق خدمات</h3>
      <p>سوابق ثبت‌شده، تأیید انجام تعهدات قراردادی نیست.</p>
      <div className="row split"><b>جلسهٔ بعدی ثبت‌شده</b><span>{evidence.upcomingMeetingAt ? date(evidence.upcomingMeetingAt) : "زمانی ثبت نشده"}</span></div>
      {evidence.previousScheduledMeetingAt && <small>آخرین زمان جلسهٔ گذشته: {date(evidence.previousScheduledMeetingAt)}؛ برگزار شدن جلسه از ثبت زمان به تنهایی مشخص نیست.</small>}
      <div className="row split"><b>آخرین تحلیل ثبت‌شدهٔ مشاور</b><span>{evidence.latestAnalysisAt ? date(evidence.latestAnalysisAt) : "در سوابق موجود ثبت نشده"}</span></div>
      <a href="/about.html">گزارش مشکل در دریافت خدمات یا پیگیری پشتیبانی</a>
    </section>
  );
}

function PlanDelivery({ data }: { data: RecordData }) {
  const { current, planStatus } = data;
  const p = current?.plan;
  const pending = planStatus === "writing" || planStatus === "scheduled";
  const status =
    planStatus === "scheduled"
      ? p
        ? "انتشار نسخهٔ بعدی زمان‌بندی شده"
        : "انتشار برنامه زمان‌بندی شده"
      : planStatus === "writing"
        ? p
          ? "مشاور در حال نوشتن نسخهٔ بعدی است"
          : "مشاور در حال نوشتن برنامه است"
        : p
          ? "برنامه آمادهٔ دانلود است"
          : "هنوز برنامه‌ای منتشر نشده";
  return (
    <section className="panel planDelivery" aria-label="دریافت برنامه">
      <div className="deliveryState" role="status">
        {p && !pending ? <CheckCircleIcon /> : <CalendarDateIcon />}
        {status}
      </div>
      {p && current ? (
        <>
          <h2>{p.meta.title || "برنامهٔ مطالعه"}</h2>
          <p>
            {when(p.startDate).caption} تا{" "}
            {when(p.startDate, p.weeksCount * 7 - 1).caption}
          </p>
          <small>
            آخرین انتشار در{" "}
            <time dateTime={current.at}>
              {new Date(current.at).toLocaleString("fa-IR", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Asia/Tehran",
              })}
            </time>
          </small>
          <div className="deliveryFiles">
            <PdfButton plan={p} />
            <details className="deliveryFormats">
              <summary>فرمت‌های دیگر</summary>
              <Exports p={p} downloadsOnly />
            </details>
          </div>
        </>
      ) : (
        <p>فایل برنامه بعد از انتشار اینجا قرار می‌گیرد.</p>
      )}
    </section>
  );
}

function Timeline({
  version,
  archive,
  track,
  data,
  coach,
  reload,
  base,
  notify,
}: Context & {
  version: Version | null;
  archive?: boolean;
  track?: "today" | ReturnType<typeof tasksFor>[number];
}) {
  const p = version?.plan;
  const [key, edit] = useState("");
  const [stale, markStale] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refreshingRef = useRef(false);
  const timer = useClock(base);

  if (!p || !version)
    return archive && !coach ? <div className="homeQuietEmpty" role="status"><CalendarDateIcon aria-hidden="true"/><p>هنوز نسخه‌ای از برنامه منتشر نشده.</p></div> : (
      <Feedback
        title="هنوز برنامه‌ای منتشر نشده"
        body={
          coach
            ? "برای ساخت اولین برنامه، وارد برنامه‌ساز شو."
            : "بعد از انتشار برنامه، فعالیت‌های امروز را اینجا می‌بینی."
        }
      />
    );
  const report = (k: string) => reportFor(data.reports, version, k);
  const r = report(key);
  type Activity = ReturnType<typeof tasksFor>[number];
  const actions = (t: Activity) => {
    const r = report(t.key);
    return (
      !coach &&
      !archive && (
        <div className="lessonActions">
          {t.categoryId !== "rest" &&
            !r?.done &&
            timer.control(version._id + t.key)}
          <button disabled={stale} aria-haspopup="dialog" onClick={() => edit(t.key)}>
            <ClipboardCheckIcon />
            {r ? "ویرایش گزارش" : "ثبت گزارش"}
          </button>
        </div>
      )
    );
  };
  const extras = (t: Activity) => {
    const r = report(t.key);
    return (
      <>
        {t.attachment && (
          <a href={t.attachment} target="_blank" rel="noopener noreferrer">
            فایل یا تدریس · {new URL(t.attachment).hostname} ↗
          </a>
        )}
        {t.exercise && <p>تمرین جزوه · {t.exercise}</p>}
        {(t.noteUrl || (!coach && t.categoryId !== "rest")) && (
          <details className="lessonNotes">
            <summary>جزوه‌های این فعالیت</summary>
            {t.noteUrl && (
              <a href={t.noteUrl} target="_blank" rel="noopener noreferrer">
                باز کردن جزوه در سمپا نوت ↗
              </a>
            )}
            {!coach && t.categoryId !== "rest" && (
              <a
                href={
                  "https://sampanote.ir/ai-notes#consult-topic=" +
                  encodeURIComponent(t.subject + " • " + t.topic)
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                ساخت جزوه با این عنوان ↗
              </a>
            )}
          </details>
        )}
        {r && (
          <p>
            {r.done ? "تکمیل شد" : "ناتمام"} • {fa(r.minutes)} دقیقه •{" "}
            {fa(r.tests)} تست{" "}
            {r.correct != null || r.wrong != null
              ? " • درست " +
                fa(r.correct || 0) +
                "، غلط " +
                fa(r.wrong || 0) +
                "، نزده " +
                fa(r.tests - (r.correct || 0) - (r.wrong || 0))
              : ""}{" "}
            {r.mastery ? " • تسلط " + fa(r.mastery) + "/۵" : ""}{" "}
            {r.focus ? " • تمرکز " + fa(r.focus) + "/۵" : ""} {r.reason}{" "}
            {r.note}
          </p>
        )}
      </>
    );
  };
  const activity = key && tasksFor(p).find((t) => t.key === key);
  const editor = activity && (
    <PlannerDrawer
      title={r ? "ویرایش گزارش" : "ثبت گزارش"}
      subtitle={activity.subject + " · " + when(p.startDate, activity.day).caption}
      close={() => edit("")}
    >
      <Form
        label={r ? "ذخیرهٔ تغییرات" : "ثبت گزارش"}
        save={async (v) => {
          const outcome = await saveReportAndRefresh(
            () => api(base + "/report", {
              key,
              version: version._id,
              minutes: +v.minutes,
              tests: +v.tests,
              note: v.note,
              correct: v.correct ? +v.correct : null,
              wrong: v.wrong ? +v.wrong : null,
              mastery: +v.mastery,
              focus: +v.focus,
              reason: v.done ? "" : v.reason,
              done: !!v.done,
            }),
            () => timer.reset(version._id + key),
            reload,
          );
          markStale(outcome === "stale");
          edit("");
          notify("گزارش ثبت شد.");
        }}
      >
        <ReportFields
          r={r}
          topic={activity.topic}
          minutes={timer.minutes(version._id + key)}
        />
      </Form>
    </PlannerDrawer>
  );
  if (!archive) {
    const staleNotice = stale && (
      <div className="panel stack" role="status" aria-busy={refreshing}>
        <strong>گزارش ثبت شد؛ نمایش اطلاعات هنوز به‌روز نیست.</strong>
        <small>برای دیدن نتیجه، اطلاعات را دوباره دریافت کن؛ نیازی به ارسال مجدد نیست.</small>
        <button type="button" disabled={refreshing} onClick={async () => {
          if (refreshingRef.current) return;
          refreshingRef.current = true;
          setRefreshing(true);
          try { await reload(); markStale(false); }
          catch { notify("دریافت اطلاعات هنوز ممکن نیست."); }
          finally { refreshingRef.current = false; setRefreshing(false); }
        }}>{refreshing ? "در حال دریافت…" : "به‌روزرسانی گزارش‌ها"}</button>
      </div>
    );
    const detail = (t: Activity) => {
      const rest = t.categoryId === "rest";
      const r = report(t.key);
      return (
        <div className="trackDetail lesson">
          <small>
            {typeof track === "object" && t.part >= 0 && (
              <bdi dir={t.floating ? "rtl" : "ltr"}>
                {times(p, t.day)[t.part].range.replace(/[0-9]/g, (n) => fa(+n))}
              </bdi>
            )}
            {[
              typeof track === "object" && t.tests > 0 && fa(t.tests) + " تست",
              t.grade,
              t.chapter,
              t.source,
              t.pages && "صفحه " + t.pages,
              t.testsRange && "تست " + t.testsRange,
              t.priority,
              t.difficulty,
              !rest && p.categories.find((c) => c.id === t.categoryId)?.label,
              t.duration > 0 && fa(t.duration) + " دقیقه",
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
          {t.instruction && <p>{t.instruction}</p>}
          {actions(t)}
          {extras(t)}
          {coach && !r && !rest && (
            <small>هنوز گزارشی برای این فعالیت ثبت نشده.</small>
          )}
        </div>
      );
    };
    if (typeof track === "object")
      return (
        <>
          {staleNotice}
          {detail(track)}
          {editor}
        </>
      );
    const path = (
      <DailyTrack
        version={version}
        reports={data.reports}
        key={version._id}
        standalone={!track}
        coach={coach}
        detail={detail}
        clockSlot={timer.slot}
      />
    );
    return (
      <>
        {staleNotice}
        {track ? (
          path
        ) : (
          <div className={"studentPlan studyHome" + (coach ? " desk" : "")}>
            {path}
          </div>
        )}
        {editor}
      </>
    );
  }
  const tasks = tasksFor(p);
  const active = tasks.filter((t) => t.categoryId !== "rest");
  const done = active.filter((t) => report(t.key)?.done).length;
  if (!coach) {
    const days = [...new Set(tasks.map(t => t.day))];
    return (
      <section className="archiveOverview">
        <div className="archiveSummary">
          <div className="archiveSummaryTitle">
            <h3>{p.meta.title || "برنامهٔ مطالعه"}</h3>
            <small>{when(p.startDate).caption} تا {when(p.startDate, p.weeksCount*7-1).caption}</small>
          </div>
          <div className="archiveProgress">
            <div className="row split"><small>{fa(done)} از {fa(active.length)} فعالیت انجام شده</small><strong>{active.length ? fa(Math.round(done*100/active.length))+"٪" : "—"}</strong></div>
            <progress aria-label="پیشرفت کل برنامه" value={done} max={Math.max(1,active.length)}/>
          </div>
          <div className="archiveFileActions">
            <PdfButton plan={p}/>
            <details className="archiveExports"><summary>خروجی‌های دیگر</summary><Exports p={p} inline={<></>}/></details>
          </div>
        </div>
        {(version.reason || !!version.changes?.length || p.meta.notes) && (
          <details className="archiveNotes">
            <summary>یادداشت و تغییرات برنامه</summary>
            {version.reason && <p>{version.reason}</p>}
            {p.meta.notes && <p>{p.meta.notes}</p>}
            {version.changes?.map(k=> {
              const [d,i] = k.split("_").map(Number);
              return <p key={k}>{when(p.startDate,d).caption} · {k.includes("_g") ? "هدف روزانه" : "فعالیت "+fa(i+1)+" · "+(p.cells[k]?.subject || "حذف شده")}</p>;
            })}
          </details>
        )}
        <div className="archiveDays">
          <h3>فعالیت‌های برنامه</h3>
          {!days.length && <div className="homeQuietEmpty" role="status"><CalendarDateIcon aria-hidden="true"/><p>برای این نسخه فعالیتی ثبت نشده.</p></div>}
          {days.map(day=>{
            const dayTasks=tasks.filter(t=>t.day===day);
            const dayActive=dayTasks.filter(t=>t.categoryId!=="rest");
            const completed=dayActive.filter(t=>report(t.key)?.done).length;
            return <details className="archiveDay" key={day}>
              <summary>
                <span className="archiveDayIcon"><CalendarDateIcon aria-hidden="true"/></span>
                <span className="archiveDayTitle"><b>{when(p.startDate,day).caption}</b><small>{fa(dayTasks.length)} فعالیت</small></span>
                <span className="archiveDayCount"><b>{fa(completed)} از {fa(dayActive.length)}</b><small>انجام شده</small></span>
              </summary>
              <div className="archiveDayActivities">
                {dayTasks.map(t=>{
                  const r=report(t.key);
                  return <article className="archiveActivity" key={t.key}>
                    <span className={"archiveActivityIcon"+(r?.done?" completed":"")}>{r?.done?<CheckCircleIcon aria-hidden="true"/>:<BookBookmarkIcon aria-hidden="true"/>}</span>
                    <div className="archiveActivityBody">
                      <div className="archiveActivityTitle"><b>{t.part<0?t.topic:t.subject||"فعالیت"}</b><small><bdi>{(t.part<0?"هدف روزانه":times(p,t.day)[t.part].range).replace(/[0-9]/g,n=>fa(+n))}</bdi></small></div>
                      {t.part>=0 && t.topic && <p>{t.topic}</p>}
                      <small>{[t.grade,t.chapter,t.source,t.pages&&"صفحه "+t.pages,t.testsRange&&"تست "+t.testsRange,t.priority,t.difficulty,p.categories.find(c=>c.id===t.categoryId)?.label,t.testCount&&fa(t.tests)+" تست"].filter(Boolean).join(" · ")}</small>
                      {t.instruction&&<p>{t.instruction}</p>}
                      {extras(t)}
                    </div>
                  </article>;
                })}
              </div>
            </details>;
          })}
        </div>
      </section>
    );
  }
  return (
    <div className="stack schedule">
      <section className="panel scheduleHead">
        {version.reason && <p>{version.reason}</p>}
        {!!version.changes?.length && (
          <details>
            <summary>
              تغییرات مشاور · {fa(version.changes.length)} فعالیت
            </summary>
            {version.changes.map((k) => {
              const [d, i] = k.split("_").map(Number);
              if (k.includes("_g"))
                return (
                  <p key={k}>{when(p.startDate, d).caption} · هدف روزانه</p>
                );
              return (
                <p key={k}>
                  {when(p.startDate, d).caption} · فعالیت {fa(i + 1)} ·{" "}
                  {p.cells[k]?.subject || "حذف شده"}
                </p>
              );
            })}
          </details>
        )}
        <div className="row split">
          <div>
            <h2>{p.meta.title}</h2>
            <small>
              {fa(done) + " از " + fa(active.length) + " فعالیت انجام شده"}
            </small>
          </div>
          <PdfButton plan={p} />
        </div>
        <Exports p={p} />
        <progress
          aria-label="پیشرفت کل برنامه"
          value={done}
          max={Math.max(1, active.length)}
        />
        {p.meta.notes && <p>{p.meta.notes}</p>}
      </section>
      {!tasks.length && <Feedback title="برای این برنامه فعالیتی ثبت نشده" />}
      {tasks.map((t) => {
        const r = report(t.key);
        return (
          <article
            className={"panel lesson " + (r?.done ? "completed" : "")}
            key={t.key}
          >
            <div className="lessonGrid">
              <div className="lessonTime">
                <span className="symbol">
                  {r?.done ? <CheckCircleIcon /> : <BookBookmarkIcon />}
                </span>
                <div>
                  <bdi>
                    {(t.part < 0
                      ? "هدف روزانه"
                      : times(p, t.day)[t.part].range
                    ).replace(/[0-9]/g, (n) => fa(+n))}
                  </bdi>
                  <small>{when(p.startDate, t.day).caption}</small>
                </div>
              </div>
              <div className="lessonTitle">
                <div className="row">
                  <h3>{t.part < 0 ? t.topic : t.subject || "فعالیت"}</h3>
                  {r?.done && <small className="nextLabel">انجام شده</small>}
                </div>
                {t.part >= 0 && t.topic && <p>{t.topic}</p>}
                <small>
                  {[
                    t.grade,
                    t.chapter,
                    t.source,
                    t.pages && "صفحه " + t.pages,
                    t.testsRange && "تست " + t.testsRange,
                    t.priority,
                    t.difficulty,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
                {t.instruction && <p>{t.instruction}</p>}
                <small>
                  {[
                    p.categories.find((c) => c.id === t.categoryId)?.label,
                    t.testCount && fa(t.tests) + " تست",
                  ]
                    .filter(Boolean)
                    .join(" • ")}
                </small>
              </div>
            </div>
            {extras(t)}
          </article>
        );
      })}
    </div>
  );
}
function Events(ctx: Context & { exam: boolean }) {
  const { coach, base, data, reload, exam } = ctx;
  const [kind, pick] = useState(
    exam ? (coach ? "analysis" : "exam") : "message",
  );
  const kinds: Record<string, string> = {
    message: "پیام",
    private: "یادداشت خصوصی مشاور",
    meeting: "جلسه",
    exam: "نتیجه آزمون",
    analysis: "تحلیل مشاور",
  };
  const [query, search] = useState(""),
    [reply, respond] = useState(""),
    [body, write] = useState("");
  const [messageStale, markMessageStale] = useState(false);
  const [messageRefreshing, setMessageRefreshing] = useState(false);
  const messageRefreshingRef = useRef(false);
  const list = data.events.filter(
    (e) => ["analysis", "exam"].includes(e.kind) === exam,
  );
  const [channel, switchTo] = useState("all"),
    [finding, find] = useState(false),
    [away, mark] = useState(false);
  const log = useRef<HTMLDivElement>(null),
    near = useRef(true);
  const excerpt = (id: string) =>
    data.events
      .find((e) => e._id === id && e.kind === "message")
      ?.body.slice(0, 90) || "پیام قبلی";
  const filtered = list
    .filter(
      (e) =>
        exam ||
        (channel === "all" && ["message", "meeting"].includes(e.kind)) ||
        (channel === "pinned" && e.pinned && e.kind === "message") ||
        (channel === "media" && e.media && e.kind === "message") ||
        channel === e.kind,
    )
    .filter((e) => normalize(e.body || "").includes(normalize(query)))
    .sort((a, b) =>
      exam
        ? Number(!!b.pinned) - Number(!!a.pinned)
        : Date.parse(a.at) - Date.parse(b.at),
    );
  useLive(ctx, filtered);
  const last = filtered.at(-1),
    self = coach ? ctx.s.coach : ctx.s.student;
  const bottom = () => {
    const el = log.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
      near.current = true;
      mark(false);
    }
  };
  useEffect(() => {
    if (exam) return;
    near.current = true;
    bottom();
  }, [channel, query]);
  useEffect(() => {
    if (exam || !last) return;
    if (near.current || last.author === self) bottom();
    else mark(true);
  }, [last?._id]);
  const dayLabel = (s: string) =>
    new Date(s).toLocaleDateString("fa-IR", {
      timeZone: "Asia/Tehran",
      day: "numeric",
      month: "long",
      weekday: "long",
    });
  const modes = [
    ["all", "گفت‌وگو"],
    ["meeting", "جلسه‌ها"],
    ["pinned", "سنجاق‌ها"],
    ["media", "فایل‌ها"],
    ...(coach ? [["private", "یادداشت خصوصی"]] : []),
  ];
  const changeChannel = (id: string) => {
    const next =
      id === "private"
        ? "private"
        : id === "meeting" && coach
          ? "meeting"
          : "message";
    if (kind !== next) {
      write("");
      respond("");
    }
    pick(next);
    switchTo(id);
    search("");
    find(false);
  };
  return (
    <div className={exam ? "stack examsPage" : "coachFlow conversation" + (!coach ? " studentConversation" : "")}>
      {!exam && (
        <>
          <div className="flowHead">
            <div className="row">
              <span className="chatAvatar">
                {(coach ? ctx.s.name : "مشاور").slice(0, 1)}
              </span>
              <div>
                <h3>{coach ? ctx.s.name : "مشاور من"}</h3>
                {coach && <small>
                  {channel === "private"
                    ? "فقط برای مشاور"
                    : fa(filtered.length) + " مورد"}
                </small>}
              </div>
            </div>
            <button
              aria-expanded={finding}
              onClick={() => {
                find(!finding);
                search("");
              }}
            >
              {finding ? "بستن جست‌وجو" : "جست‌وجو"}
            </button>
          </div>
          <nav className="flowNav" aria-label="فیلتر پیام‌ها">
            {modes.map(([id, t]) => (
              <button
                key={id}
                aria-pressed={id === channel}
                onClick={() => changeChannel(id)}
              >
                {t}
              </button>
            ))}
          </nav>
          {finding && (
            <input
              autoFocus
              type="search"
              aria-label="جست‌وجو در پیام‌ها"
              placeholder="جست‌وجو در همین بخش"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          )}
        </>
      )}
      {exam && (
        <PageIntro
          title={exam ? "کارنامه و تحلیل آزمون" : "گفت‌وگو و جلسات"}
          icon={exam ? ClipboardCheckIcon : ChatSquareIcon}
          hint={
            exam
              ? coach ? "کارنامه‌ها، پاسخ‌نامه و تحلیل دانش‌آموز را بررسی کن." : "کارنامه‌ات را ثبت کن و نتیجه آزمون را بررسی کن."
              : coach
                ? "گفت‌وگو با " + ctx.s.name
                : "پیام‌ها و زمان جلساتت با مشاور"
          }
        />
      )}
      {exam && <Exams ctx={ctx} />}
      <div
        className="thread stack"
        ref={log}
        role="log"
        aria-label="پیام‌ها"
        onScroll={(e) => {
          const el = e.currentTarget;
          near.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
          if (near.current) mark(false);
        }}
      >
        {exam && (
          <>
            <h3>{exam ? "گفت‌وگوهای آزمون" : "پیام‌های اخیر"}</h3>
            <input
              type="search"
              aria-label="جست‌وجو در پیام‌ها"
              placeholder="جست‌وجو در پیام‌های اخیر"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </>
        )}
        {filtered.length === 0 && (
          <Feedback
            title={
              query
                ? "پیامی پیدا نشد"
                : channel === "pinned"
                  ? "هنوز پیامی سنجاق نشده"
                  : channel === "media"
                    ? "فایلی ارسال نشده"
                    : channel === "meeting"
                      ? "جلسه‌ای ثبت نشده"
                      : "هنوز پیامی ثبت نشده"
            }
            body={
              query
                ? "واژهٔ کوتاه‌تری را امتحان کن."
                : channel === "private"
                  ? "یادداشت برای دانش‌آموز ارسال نمی‌شود."
                  : channel === "pinned"
                    ? "پیام‌های سنجاق‌شده را اینجا می‌بینی."
                    : "گفت‌وگو را از پایین صفحه ادامه بده."
            }
          />
        )}
        {filtered.map((e, i) => (
          <Fragment key={e._id}>
            {!exam &&
              (!i || dayLabel(filtered[i - 1].at) !== dayLabel(e.at)) && (
                <small className="chatDay">{dayLabel(e.at)}</small>
              )}
            <article
              className={
                "panel bubbleMsg " +
                (e.author === (coach ? ctx.s.coach : ctx.s.student)
                  ? "own "
                  : "") +
                (e.pinned ? "pinned " : "") +
                e.kind
              }
              key={e._id}
            >
              <b>
                {e.pinned ? "سنجاق‌شده · " : ""}
                {!exam && !coach && e.kind === "message"
                  ? e.author === ctx.s.student ? "من" : "مشاور"
                  : !exam && !coach && e.kind === "meeting"
                    ? "جلسهٔ ثبت‌شده"
                    : kinds[e.kind] + " • " + (e.author === ctx.s.student ? "دانش‌آموز" : "مشاور")}
              </b>{" "}
              <small className="chatTime">{!exam&&!coach&&e.kind==="meeting" ? (e.date ? stamp(e.date) : "زمان ثبت نشده") : timeOnly(e.date || e.at)}</small>
              {e.reply && <blockquote>{excerpt(e.reply)}</blockquote>}
              <p>{e.body}</p>
              {e.media && <Attachment e={e} ctx={ctx} />}
              {e.kind === "message" && (
                <div className="row">
                  <button
                    onClick={() => {
                      changeChannel("all");
                      respond(e._id);
                      document.getElementById("composer")?.focus();
                    }}
                  >
                    پاسخ
                  </button>
                  {coach ? (
                    <button
                      onClick={() =>
                        api("live/" + ctx.s.student + "/pin", {
                          key: e._id,
                          pinned: !e.pinned,
                        })
                          .then(reload)
                          .catch((e) => ctx.notify(e.message))
                      }
                    >
                      {e.pinned ? "لغو سنجاق" : "سنجاق"}
                    </button>
                  ) : (
                    null
                  )}
                  {e.author === (coach ? ctx.s.coach : ctx.s.student) && (
                    <span
                      className={"seenMark" + (e.seen ? " read" : "")}
                      role="img"
                      title={e.seen ? "خوانده شده" : "ارسال شده"}
                      aria-label={e.seen ? "خوانده شده" : "ارسال شده"}
                    >
                      {e.seen ? (
                        <CheckReadIcon aria-hidden="true" />
                      ) : (
                        <CheckIcon aria-hidden="true" />
                      )}
                    </span>
                  )}
                </div>
              )}
            </article>
          </Fragment>
        ))}
      </div>
      {away && !exam && (
        <button className="newMessages" onClick={bottom}>
          پیام‌های جدید ↓
        </button>
      )}
      {messageStale && (
        <div className="panel stack" role="status" aria-busy={messageRefreshing}>
          <strong>ارسال تأیید شد؛ نمایش پیام‌ها هنوز به‌روز نیست.</strong>
          <small>پیام را دوباره نفرست. برای دیدن آن، گفت‌وگو را به‌روزرسانی کن.</small>
          <button type="button" disabled={messageRefreshing} onClick={async () => {
            if (messageRefreshingRef.current) return;
            messageRefreshingRef.current = true;
            setMessageRefreshing(true);
            try { await reload(); markMessageStale(false); }
            catch { ctx.notify("دریافت پیام‌ها هنوز انجام نشد."); }
            finally { messageRefreshingRef.current = false; setMessageRefreshing(false); }
          }}>{messageRefreshing ? "در حال دریافت…" : "به‌روزرسانی گفت‌وگو"}</button>
        </div>
      )}
      {!(!coach && channel === "meeting") && (
        <article
          className={"panel compose " + (kind === "private" ? "private" : "")}
        >
          <Form
            key={kind}
            label={
              kind === "private"
                ? "ذخیرهٔ یادداشت"
                : kind === "meeting"
                  ? "ثبت جلسه"
                  : "ارسال"
            }
            icon={kind === "message" ? <SendSquareIcon /> : undefined}
            save={async (v, f) => {
              if (!v.body.trim()) throw Error("متن را وارد کن");
              await api(base + "/event", {
                kind,
                body: v.body,
                reply: kind === "message" && reply ? reply : undefined,
                ...(v.date
                  ? { date: new Date(v.date + ":00+03:30").toISOString() }
                  : {}),
              });
              f.reset();
              search("");
              if (!exam && kind === "message") switchTo("all");
              ctx.notify(
                kind === "private" ? "یادداشت خصوصی ذخیره شد" : "ارسال شد",
              );
              respond("");
              write((current) => current === v.body ? "" : current);
              try { await reload(); markMessageStale(false); }
              catch { markMessageStale(true); }
            }}
          >
            <div className="composeTop">
              {kind === "meeting" && (
                <Field
                  name="date"
                  type="datetime-local"
                  label="تاریخ و ساعت به وقت ایران"
                />
              )}
              {kind === "message" && reply && (
                <button type="button" onClick={() => respond("")}>
                  × پاسخ به {excerpt(reply)}
                </button>
              )}
              {coach && kind === "message" && (
                <details className="canned">
                  <summary>پاسخ‌های آماده</summary>
                  <div className="row">
                    {[
                      "گزارشت رو دیدم، خسته نباشی!",
                      "لطفاً گزارش امروز رو تکمیل کن.",
                      "برای جلسه چه ساعتی آزادی؟",
                    ].map((x) => (
                      <button
                        type="button"
                        key={x}
                        onClick={(e) => {
                          write(x);
                          e.currentTarget.closest("details")!.open = false;
                          document.getElementById("composer")?.focus();
                        }}
                      >
                        {x}
                      </button>
                    ))}
                  </div>
                </details>
              )}
              {kind === "private" && (
                <small>فقط خودت این یادداشت را می‌بینی.</small>
              )}
            </div>
            <label>
              <span className="sr-only">{kinds[kind]}</span>
              <textarea
                placeholder={
                  kind === "message" ? "پیامت رو بنویس…" : kinds[kind]
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey))
                    e.currentTarget.form?.requestSubmit();
                }}
                rows={kind==="message"?1:2}
                id="composer"
                className={kind === "analysis" ? "analysisText" : undefined}
                name="body"
                value={body}
                onChange={(e) => write(e.target.value)}
                required
                maxLength={2000}
              />
            </label>
            {kind === "message" && <Media key={ctx.s.student} ctx={ctx} />}
          </Form>
        </article>
      )}
    </div>
  );
}
