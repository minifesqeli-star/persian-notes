import type { Picker } from "./PhonePlanner";
import { ReportDesk } from "./ReportDesk";
import { Exports } from "./Exports";
import { reportFor } from "../revisions";
import { TaskPage } from "./Navigation";
import { inform } from "./Prompt";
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
  AltArrowRightIcon,
  AltArrowLeftIcon,
  CheckIcon,
  CheckReadIcon,
} from "@solar-icons/react/bold-duotone";
import { metrics } from "./Progress";
import { normalize } from "./adminData";
import { Countdown } from "./Countdown";
import { Profile, StudyDetails, dailyLabel } from "./Profile";
import { useLive, Attachment, Media } from "./Chat";
import { Progress } from "./Progress";
import { ReportFields, useClock } from "./Focus";
import { GroupTools, issues } from "./GroupTools";
import "./workspace.css";
import { PdfButton } from "./PdfButton";
import { Admin } from "./Admin";
import "./coach.css";
import {
  ArrowLeftIcon,
  MagnifierIcon,
  LinkIcon,
  RefreshIcon,
} from "@solar-icons/react/bold-duotone";
import { MobileNav } from "./MobileNav";
import { Alerts, Summary, usePulse, Trends } from "./Insights";
import { Exams } from "./Exams";
import { Finance } from "./Finance";
import { useEffect, useState, useRef, Fragment } from "react";
import {
  CalendarIcon,
  ChatSquareIcon,
  GraphUpIcon,
  Book2Icon,
  UsersGroupRoundedIcon,
  StarsIcon,
  ShieldCheckIcon,
  ClockCircleIcon,
} from "@solar-icons/react/bold-duotone";
import { api, token, fa, Brand, Theme, Form, Field, Preloader } from "./ui";
import { Student, Context, Coach, RecordData, Version } from "./types";
import { tasksFor, times, serial, today, when } from "../plan";
import { Planner } from "./Planner";
type Identity = { id: string; name: string; role: string };
type Overview = { coach: Coach | null; cases: Student[] };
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
    [error, fail] = useState(""),
    [notice, notify] = useState(""),
    [revision, refresh] = useState(0);
  const displayName =
    info?.coach && page === "برنامه"
      ? "برنامه‌ساز"
      : info?.coach && page === "خانه"
        ? "پروندهٔ دانش‌آموز"
        : page;
  useTitle(displayName);
  useEffect(() => {
    if (!info || !user) return;
    const state = { desk: user.id, page, sid };
    const previous = history.state;
    if (previous?.desk !== user.id) history.replaceState(state, "");
    else if (previous.page !== page || previous.sid !== sid)
      history.pushState(state, "");
    const back = (e: PopStateEvent) => {
      if (e.state?.desk === user.id) {
        const valid =
          !e.state.sid || info.cases.some((s) => s.student === e.state.sid);
        select(valid ? e.state.sid : "");
        go(valid ? e.state.page : info.coach ? "دانش‌آموزان" : "خانه");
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
  }, [user?.id, page, sid]);
  const load = async () => {
    const { user } = await api("auth/me");
    login(user);
    const overview: Overview = await api("desk");
    if (user.role === "admin" && !info) go("مدیریت");
    else if (
      !info &&
      !overview.coach &&
      overview.cases.length &&
      new URLSearchParams(location.search).has("plan")
    ) {
      go("برنامه");
      history.replaceState(null, "", "/");
    } else if (!info && new URLSearchParams(location.search).has("payment")) {
      go("امور مالی");
      history.replaceState(null, "", "/");
    } else if (
      !info &&
      history.state?.desk === user.id &&
      (!history.state.sid ||
        overview.cases.some((c) => c.student === history.state.sid))
    ) {
      select(history.state.sid || "");
      go(history.state.page);
    } else if (!info && overview.coach) go("دانش‌آموزان");
    else if (!info && !overview.cases.length) go("پرونده");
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
  const pulse = usePulse(user?.id, revision);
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
    s = info.cases.find((c) => c.student === sid) || info.cases[0];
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
          <Admin />
        </main>
      </div>
    );
  const items = [
    ...(s ? [["خانه", coach ? UserRoundedIcon : HomeSmileIcon]] : []),
    ...(s && s.coach && !s.closed
      ? [
          ["برنامه", CalendarIcon],
          ["گزارش‌ها", GraphUpIcon],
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
            rows={pulse}
            coach={coach}
            visit={(id, p) => {
              select(id);
              go(p);
              refresh((v) => v + 1);
            }}
          />
          <Theme />
          <Account
            name={user.name}
            role={
              coach ? "مشاور" : user.role === "admin" ? "مدیر" : "دانش‌آموز"
            }
            page={displayName}
            logout={logout}
          />
        </div>
      </header>
      <MobileNav items={items} page={page} go={go} />
      <div className="body">
        <aside aria-label="منوی پنل">
          <small className="navLabel">{coach ? "پنل مشاور" : "پنل شخصی"}</small>
          {coach && s && page !== "دانش‌آموزان" && page !== "برنامه" && (
            <label className="navStudent">
              <span className="navStudentAvatar" aria-hidden="true">
                {s.name.trim().slice(0, 1) || <UserRoundedIcon />}
              </span>
              <span className="navStudentInfo" aria-hidden="true">
                <strong>{s.name}</strong>
                <small>{s.grade}</small>
              </span>
              <AltArrowDownIcon aria-hidden="true" />
              <select
                title={s.name + " · " + s.grade}
                aria-label="دانش‌آموز"
                value={s.student}
                onChange={(e) => pick(e.target.value)}
              >
                {info.cases.map((st) => (
                  <option key={st.student} value={st.student}>
                    {st.name} • {st.grade}
                  </option>
                ))}
              </select>
            </label>
          )}
          {items.map(([t, Icon]) => (
            <button
              key={t}
              onClick={() => go(t)}
              className={page === t ? "active" : ""}
              aria-current={page === t ? "page" : undefined}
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
            <Finance coach={coach} />
          ) : page === "دانش‌آموزان" || (coach && !s) ? (
            <Roster
              plan={(id) => {
                select(id);
                go("برنامه");
              }}
              pulse={pulse}
              uid={user.id}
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
              {...{ s, coach, page, go, notify, revision }}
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
function Roster({
  plan,
  pulse,
  uid,
  students,
  pick,
  load,
}: {
  plan: (id: string) => void;
  pulse: ReturnType<typeof usePulse>;
  uid: string;
  students: Student[];
  pick: (id: string) => void;
  load: () => Promise<void>;
}) {
  const [q, set] = useState(""),
    [filter, choose] = useState(0),
    [issue, setIssue] = useState(""),
    [copied, mark] = useState(false),
    [invite, setInvite] = useState("");
  const find = (s: Student) => pulse.find((v) => v.student === s.student);
  const groups = [
    students,
    students.filter((s) => {
      const n = find(s)?.remaining;
      return n === null || (typeof n === "number" && n <= 2);
    }),
    students.filter((s) => find(s)?.pending),
    students.filter((s) => find(s)?.meeting),
  ];
  const visible = groups[filter].filter(
    (s) =>
      normalize([s.name, s.grade, s.goal, find(s)?.tag].join(" ")).includes(
        normalize(q),
      ) &&
      (!issue || issues(find(s)).includes(issue)),
  );
  return (
    <section className="stack roster">
      <div className="rosterHero">
        <small>
          {new Date().toLocaleDateString("fa-IR", {
            dateStyle: "full",
            timeZone: "Asia/Tehran",
          })}
        </small>
        <h2>میز کار مشاور</h2>
        <button
          onClick={async () => {
            const link = location.origin + "/?coach=" + uid;
            try {
              await navigator.clipboard.writeText(link);
              mark(true);
              setTimeout(() => mark(false), 2500);
            } catch {
              setInvite(link);
            }
          }}
        >
          <LinkIcon />
          {copied ? "لینک کپی شد" : "دعوت دانش‌آموز"}
        </button>
        <img src="/mentor.webp" alt="" />
      </div>
      {invite && (
        <label>
          لینک دعوت دانش‌آموز را کپی کن
          <input
            type="url"
            readOnly
            dir="ltr"
            value={invite}
            onClick={(e) => e.currentTarget.select()}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      )}
      <div className="rosterFilters">
        {[
          "همهٔ دانش‌آموزان",
          "نیاز به برنامه",
          "فعالیت‌های باز",
          "جلسهٔ پیش رو",
        ].map((t, i) => {
          const Icon = [
            UsersGroupRoundedIcon,
            CalendarIcon,
            GraphUpIcon,
            ClockCircleIcon,
          ][i];
          return (
            <button
              key={t}
              aria-pressed={i === filter}
              onClick={() => choose(i)}
            >
              <Icon />
              <strong>{fa(groups[i].length)}</strong>
              <span>{t}</span>
            </button>
          );
        })}
      </div>
      <div className="panel">
        <GroupTools
          {...{ visible, issue, setIssue, load, pulse }}
          toolbar={
            <>
              <label className="lookup">
                <MagnifierIcon />
                <input
                  type="search"
                  aria-label="جست‌وجو"
                  placeholder="نام، پایه، هدف یا برچسب"
                  value={q}
                  onChange={(e) => set(e.target.value)}
                />
              </label>
              <button
                className="icon"
                aria-label="به‌روزرسانی"
                onClick={() =>
                  load().catch(() => inform("به‌روزرسانی انجام نشد."))
                }
              >
                <RefreshIcon />
              </button>
            </>
          }
        />
        {!visible.length && (
          <div className="emptyResults" role="status">
            <p>
              {students.length
                ? "دانش‌آموزی با این مشخصات پیدا نشد."
                : "پس از تخصیص مدیر، پرونده‌ها اینجا دیده می‌شن."}
            </p>
            {!!(q || issue || filter) && (
              <button
                onClick={() => {
                  set("");
                  setIssue("");
                  choose(0);
                }}
              >
                پاک کردن فیلترها
              </button>
            )}
          </div>
        )}
        {visible.map((s) => {
          const v = find(s);
          return (
            <article className="pupil" key={s.student}>
              <button className="profileLink" onClick={() => pick(s.student)}>
                <i>{s.name[0]}</i>
                <span>
                  {s.name}
                  <small>
                    {[s.grade, s.goal, v?.tag].filter(Boolean).join(" • ")}
                  </small>
                  <small className="focusLabel">{issues(v).join(" · ")}</small>
                </span>
                <ArrowLeftIcon />
              </button>
              <div className="pupilStatus">
                <span>
                  {!v
                    ? "…"
                    : v.remaining === null
                      ? "بدون برنامه"
                      : v.remaining <= 0
                        ? "برنامه تمام شده"
                        : fa(v.remaining) + " روز تا پایان"}
                </span>
                <small>{v ? fa(v.pending) + " فعالیت باز" : ""}</small>
              </div>
              <div className="pupilTime">
                <small>{v?.meeting ? "جلسه بعدی" : "آخرین گزارش"}</small>
                {v?.meeting
                  ? stamp(v.meeting)
                  : v?.latest
                    ? stamp(v.latest)
                    : "ثبت نشده"}
              </div>
              <button onClick={() => plan(s.student)}>
                <CalendarIcon />
                برنامه‌ساز
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
type Props = Picker &
  Pick<Context, "coach" | "s" | "notify" | "name"> & {
    page: string;
    go: (p: string) => void;
    revision: number;
  };
function Case(props: Props) {
  const { coach, s, page, go, notify, revision } = props,
    base = "study/" + s.student;
  const [data, set] = useState<RecordData>(),
    [error, fail] = useState(""),
    [history, show] = useState<Version>();
  const reload = async () => {
    set(await api(base));
    fail("");
  };
  useEffect(() => {
    show(undefined);
    reload().catch((e) => fail(e.message));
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
  if (page === "گزارش‌ها")
    return (
      <ReportDesk ctx={ctx}>
        {data.versions.length > 0 && (
          <label>
            تاریخچهٔ برنامه
            <select
              aria-label="تاریخچه برنامه"
              value={history?._id || data.current?._id || ""}
              onChange={async (e) => {
                try {
                  show(await api(base + "/history/" + e.target.value));
                } catch (e) {
                  notify(String(e));
                }
              }}
            >
              {data.versions.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.plan.meta.title} • {stamp(v.at)}
                </option>
              ))}
            </select>
          </label>
        )}
        <Timeline {...ctx} version={history || data.current} archive />
      </ReportDesk>
    );
  if (page === "برنامه") return <Timeline {...ctx} version={data.current} />;
  const next = data.events
    .filter((e) => e.kind === "meeting" && Date.parse(e.date!) > Date.now())
    .sort((a, b) => a.date!.localeCompare(b.date!))[0];
  const latest = data.events.find(
    (e) => e.kind === "message" || e.kind === "analysis",
  );
  return (
    <div className="stack">
      <div className="band welcome">
        <div>
          <small className="dayCaption">
            <CalendarDateIcon />
            {new Date().toLocaleDateString("fa-IR", {
              dateStyle: "full",
              timeZone: "Asia/Tehran",
            })}
          </small>
          <h2>
            {coach ? (
              <>
                پروندهٔ <bdi>{s.name}</bdi>
              </>
            ) : (
              <>
                سلام <bdi>{s.name}</bdi>!
              </>
            )}
          </h2>
          <p>
            {s.grade} • {s.goal}
          </p>
          <button onClick={() => go("برنامه")}>
            {coach ? "طراحی برنامه" : "برنامهٔ من"}
          </button>
        </div>
        <img src="/mentor.webp" alt="" />
      </div>
      <Highlights ctx={ctx} go={go} />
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
      {next && (
        <button onClick={() => go("گفت‌وگو")}>
          جلسه بعدی • {stamp(next.date!)} • {next.body}
        </button>
      )}
      {latest && (
        <button
          className="row split"
          onClick={() => go(latest.kind === "analysis" ? "آزمون" : "گفت‌وگو")}
        >
          آخرین پیام • {latest.body.slice(0, 90)}
          <small>{stamp(latest.at)}</small>
        </button>
      )}
      {!coach && <Countdown open={() => go("آزمون")} />}
      <Timeline {...ctx} version={data.current} daily />
    </div>
  );
}
function Highlights({ ctx, go }: { ctx: Context; go: (page: string) => void }) {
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
      label: "مطالعهٔ ۷ روز",
      value:
        m.week >= 60
          ? fa(Math.floor(m.week / 60)) + " س " + fa(m.week % 60) + " د"
          : fa(m.week) + " دقیقه",
      icon: ClockCircleIcon,
    },
    { label: "تداوم مطالعه", value: fa(m.streak) + " روز", icon: FireIcon },
    {
      label: "اجرای برنامه",
      value: total.length
        ? fa(Math.round((done / total.length) * 100)) + "٪"
        : "—",
      icon: ChartSquareIcon,
    },
  ];
  return (
    <div className="studyStats">
      {entries.map(({ label, value, icon: Icon }) => (
        <button
          key={label}
          onClick={() => go("گزارش‌ها")}
          title="مشاهدهٔ گزارش‌ها"
        >
          <span className="symbol">
            <Icon />
          </span>
          <span>
            <b>{value}</b>
            <small>{label}</small>
          </span>
          <AltArrowLeftIcon />
        </button>
      ))}
    </div>
  );
}
function Timeline({
  version,
  archive,
  daily,
  data,
  coach,
  reload,
  base,
}: Context & { version: Version | null; archive?: boolean; daily?: boolean }) {
  const p = version?.plan,
    now = p ? serial(today()) - serial(p.startDate) : 0;
  const [day, pick] = useState(now),
    [key, edit] = useState("");
  const timer = useClock(base);
  const [unfinished, filterTasks] = useState(!!daily);
  if (!p || !version)
    return (
      <Feedback
        title="هنوز برنامه‌ای منتشر نشده"
        body={
          coach
            ? "برای ساخت اولین برنامه، وارد برنامه‌ساز شو."
            : "بعد از انتشار مشاور، برنامه و گزارش هر روز را اینجا می‌بینی."
        }
      />
    );
  const report = (k: string) => reportFor(data.reports, version, k);
  const list = tasksFor(p),
    shown = daily ? now : day >= 0 && day < p.weeksCount * 7 ? day : 0;
  const active = list.filter((t) => t.categoryId !== "rest"),
    done = active.filter((t) => report(t.key)?.done).length;
  const tasks = list.filter((t) => archive || t.day === shown),
    ts = times(p),
    r = report(key);
  const studying = tasks.filter((t) => t.categoryId !== "rest");
  const current = studying.find((t) => !report(t.key)?.done);
  const left = studying.reduce(
    (n, t) =>
      n +
      (report(t.key)?.done
        ? 0
        : Math.max(0, t.tests - (report(t.key)?.tests || 0))),
    0,
  );
  const total = tasks.reduce((a, t) => a + (report(t.key)?.minutes || 0), 0);
  const firstDay = Math.floor(shown / 7) * 7;
  const complete = studying.filter((t) => report(t.key)?.done).length;
  const next = current;
  const dateTitle = when(p.startDate, shown).caption.replace(/[0-9]/g, (n) =>
    fa(+n),
  );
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
            <h2>{daily ? "برنامهٔ امروز" : p.meta.title}</h2>
            <small>
              {daily
                ? p.meta.title
                : fa(done) + " از " + fa(active.length) + " فعالیت انجام شده"}
            </small>
          </div>
          <PdfButton plan={p} />
        </div>
        {!daily && <Exports p={p} />}
        {!daily && (
          <progress
            aria-label="پیشرفت کل برنامه"
            value={done}
            max={Math.max(1, active.length)}
          />
        )}
        {p.meta.notes && <p>{p.meta.notes}</p>}
        {!daily && !archive && (
          <>
            <div className="row split weekChoice">
              <div className="row">
                {Array.from({ length: p.weeksCount }, (_, i) => (
                  <button
                    key={i}
                    aria-pressed={i === firstDay / 7}
                    onClick={() => pick(i * 7)}
                  >
                    هفتهٔ {fa(i + 1)}
                  </button>
                ))}
              </div>
              {now >= 0 && now < p.weeksCount * 7 && (
                <button className="ghost" onClick={() => pick(now)}>
                  امروز
                </button>
              )}
            </div>
            <div className="dayStrip" role="group" aria-label="انتخاب روز">
              {Array.from({ length: 7 }, (_, i) => {
                const index = i + firstDay,
                  d = when(p.startDate, index),
                  items = active.filter((t) => t.day === index);
                const label = d.caption.split(" ")[0];
                return (
                  <button
                    key={index}
                    onClick={() => pick(index)}
                    aria-pressed={shown === index}
                    title={d.caption}
                    aria-current={index === now ? "date" : undefined}
                  >
                    <small>{label.slice(0, 1)}</small>
                    <b>{fa(d.day)}</b>
                    <span className="sr-only">
                      {d.caption}{" "}
                      {p.blocked.includes(index)
                        ? "تعطیل"
                        : fa(items.length) + " فعالیت"}
                    </span>
                    <i className={items.length ? "hasTasks" : ""} />
                  </button>
                );
              })}
            </div>
          </>
        )}
        {!archive && (
          <div className="dailyBar" aria-live="polite">
            <div className="row split">
              <b>{dateTitle}</b>
              <small>
                {fa(complete)} از {fa(studying.length)} فعالیت
              </small>
            </div>
            {!!studying.length && (
              <progress
                value={complete}
                max={studying.length}
                aria-label="پیشرفت روز"
              />
            )}
            <div className="row split">
              <small>
                {fa(total)} دقیقه •{" "}
                {fa(tasks.reduce((a, t) => a + (report(t.key)?.tests || 0), 0))}{" "}
                تست ثبت شده
              </small>
              {!!studying.length && (
                <small>
                  {current
                    ? fa(left) + " تست باقی‌مانده"
                    : "همهٔ فعالیت‌ها انجام شد"}
                </small>
              )}
            </div>
          </div>
        )}
      </section>
      {!tasks.length && (
        <Feedback
          title={
            shown < 0
              ? "برنامه هنوز شروع نشده"
              : shown >= p.weeksCount * 7
                ? "این برنامه تمام شده"
                : p.blocked.includes(shown)
                  ? "روز تعطیل"
                  : "برای این روز فعالیتی ثبت نشده"
          }
          body={shown < 0 ? "شروع از " + when(p.startDate).caption : undefined}
        />
      )}
      {daily && complete > 0 && current && (
        <button
          className="doneToggle"
          aria-pressed={!unfinished}
          onClick={() => filterTasks(!unfinished)}
        >
          {unfinished
            ? "نمایش " + fa(complete) + " فعالیت انجام‌شده"
            : "فقط فعالیت‌های باقی‌مانده"}
        </button>
      )}
      {tasks
        .filter((t) => !(daily && unfinished && current && report(t.key)?.done))
        .map((t) => {
          const r = report(t.key);
          return (
            <article
              className={
                "panel lesson " +
                (r?.done
                  ? "completed"
                  : next?.key === t.key && !archive
                    ? "upcoming"
                    : "")
              }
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
                    <small>
                      {archive
                        ? when(p.startDate, t.day).caption
                        : t.part < 0
                          ? "بدون ساعت"
                          : fa(t.duration) + " دقیقه"}
                    </small>
                  </div>
                </div>
                <div className="lessonTitle">
                  <div className="row">
                    <h3>{t.part < 0 ? t.topic : t.subject || "فعالیت"}</h3>
                    {next?.key === t.key && !archive && (
                      <small className="nextLabel">فعالیت پیش رو</small>
                    )}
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
                {!coach && !archive && (
                  <div className="lessonActions">
                    {t.categoryId !== "rest" &&
                      !r?.done &&
                      timer.control(version._id + t.key)}
                    <button onClick={() => edit(t.key)}>
                      <ClipboardCheckIcon />
                      {r ? "ویرایش گزارش" : "ثبت گزارش"}
                    </button>
                  </div>
                )}
              </div>
              {t.attachment && (
                <a
                  href={t.attachment}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  فایل یا تدریس · {new URL(t.attachment).hostname} ↗
                </a>
              )}
              {t.exercise && <p>تمرین جزوه · {t.exercise}</p>}
              {(t.noteUrl || (!coach && t.categoryId !== "rest")) && (
                <details className="lessonNotes">
                  <summary>جزوه‌های این فعالیت</summary>
                  {t.noteUrl && (
                    <a
                      href={t.noteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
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
            </article>
          );
        })}
      {key && (
        <TaskPage title="گزارش این فعالیت" close={() => edit("")}>
          <Form
            save={async (v) => {
              await api(base + "/report", {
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
              });
              timer.reset(version._id + key);
              await reload();
              edit("");
            }}
          >
            <Field
              name="minutes"
              label="زمان واقعی (دقیقه)"
              type="number"
              value={timer.minutes(version._id + key) ?? r?.minutes}
            />
            <Field
              name="tests"
              label="کل تست‌ها با نزده‌ها"
              type="number"
              value={r?.tests || 0}
            />
            <ReportFields r={r} />
            <Field
              name="note"
              label="توضیحات"
              type="area"
              value={r?.note}
              optional
            />
            <label className="row">
              <input
                type="checkbox"
                name="done"
                defaultChecked={r?.done ?? true}
              />
              کامل انجام شد
            </label>
          </Form>
        </TaskPage>
      )}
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
    <div className={exam ? "stack examsPage" : "coachFlow conversation"}>
      {!exam && (
        <>
          <div className="flowHead">
            <div className="row">
              <span className="chatAvatar">
                {(coach ? ctx.s.name : "مشاور").slice(0, 1)}
              </span>
              <div>
                <h3>{coach ? ctx.s.name : "مشاور من"}</h3>
                <small>
                  {channel === "private"
                    ? "فقط برای مشاور"
                    : fa(filtered.length) + " مورد"}
                </small>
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
              ? "آزمون بده، پاسخ‌ها را بررسی کن یا کارنامه بفرست."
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
                {kinds[e.kind]} •{" "}
                {e.author === ctx.s.student ? "دانش‌آموز" : "مشاور"}
              </b>{" "}
              <small className="chatTime">{timeOnly(e.date || e.at)}</small>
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
                    e.pinned && <small>سنجاق‌شده</small>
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
              write("");
              await reload();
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
                  kind === "message" ? "پیامت را بنویس…" : kinds[kind]
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey))
                    e.currentTarget.form?.requestSubmit();
                }}
                rows={2}
                id="composer"
                name="body"
                value={body}
                onChange={(e) => write(e.target.value)}
                required
                maxLength={2000}
              />
            </label>
            {kind === "message" && <Media ctx={ctx} />}
          </Form>
        </article>
      )}
    </div>
  );
}
