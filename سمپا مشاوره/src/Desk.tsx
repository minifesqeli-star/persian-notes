import { inform, showInvite } from "./Prompt";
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
  AltArrowRightIcon,
  AltArrowLeftIcon,
} from "@solar-icons/react/bold-duotone";
import { metrics } from "./Progress";
import { normalize } from "./adminData";
import { Countdown } from "./Countdown";
import { Bridge } from "./Bridge";
import { Requests } from "./Office";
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
import { useEffect, useState } from "react";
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
import {
  api,
  token,
  fa,
  Modal,
  Brand,
  Theme,
  Form,
  Field,
  Preloader,
} from "./ui";
import { Student, Context, Coach, RecordData, Version } from "./types";
import { sessions, times, serial, today, when } from "../plan";
import { Planner } from "./Planner";
type Identity = { id: string; name: string; role: string };
type Overview = { coach: Coach | null; cases: Student[] };
const stamp = (time: string) =>
  new Date(time).toLocaleString("fa-IR", {
    dateStyle: "short",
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
    else if (!info && new URLSearchParams(location.search).has("payment")) {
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
          {coach && s && page !== "دانش‌آموزان" && (
            <label>
              دانش‌آموز
              <select value={s.student} onChange={(e) => pick(e.target.value)}>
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
    [copied, mark] = useState(false);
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
    <section className="flow roster">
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
              await showInvite(link);
            }
          }}
        >
          <LinkIcon />
          {copied ? "لینک کپی شد" : "دعوت دانش‌آموز"}
        </button>
        <img src="/mentor.webp" alt="" />
      </div>
      <div
        className="rosterFilters"
        role="group"
        aria-label="فیلتر دانش‌آموزان"
      >
        {[
          "همهٔ دانش‌آموزان",
          "نیاز به برنامه",
          "پارت‌های باز",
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
      <div className="rosterList">
        <div className="row split">
          <h2>دانش‌آموزان من</h2>
          <div className="row">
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
          </div>
        </div>
        <GroupTools {...{ visible, issue, setIssue, load, pulse }} />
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
                <small>{v ? fa(v.pending) + " پارت باز" : ""}</small>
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
function Profile({ s, saved }: { s?: Student; saved: () => Promise<void> }) {
  const [coaches, set] = useState<Coach[]>([]);
  useEffect(() => {
    api("coaches")
      .then(set)
      .catch(() => set([]));
  }, []);
  return (
    <div className="stack profileForm">
      <PageIntro
        title={s ? "پروندهٔ من" : "درخواست مشاوره"}
        icon={UserRoundedIcon}
        hint="پایه و هدفت را بنویس تا مشاور برنامه را متناسب با زمان آزادت تنظیم کند."
      />
      <Bridge />
      {s && <Requests />}
      <Form
        label={s ? "ذخیره تغییرات" : "ثبت درخواست"}
        save={async (v) => {
          await api("profile", { ...v, consent: true });
          await saved();
        }}
      >
        <div className="pair">
          <Field name="grade" label="پایه و رشته" value={s?.grade} />
          <Field name="goal" label="هدف و سال کنکور" value={s?.goal} />
        </div>
        <div className="pair">
          <Field optional name="school" label="مدرسه" value={s?.school} />
          <Field
            optional
            name="average"
            label="معدل"
            value={s?.average}
            max={20}
          />
        </div>
        <Field
          type="number"
          optional
          name="weekly"
          label="هدف ساعت مطالعه در هفته"
          value={s?.weekly}
        />
        <Field
          name="level"
          label="سطح درس‌ها، نقاط قوت و ضعف"
          type="area"
          value={s?.level}
          optional
        />
        <Field
          name="resources"
          label="منابع و آزمون‌ها"
          value={s?.resources}
          optional
        />
        <Field
          name="availability"
          label="ساعت‌های آزاد، مدرسه و کلاس"
          value={s?.availability}
          type="area"
          optional
        />
        <label>
          مشاور پیشنهادی
          <select
            key={coaches.length}
            name="preferred"
            defaultValue={
              s?.preferred || sessionStorage.getItem("preferred") || ""
            }
          >
            <option value="">انتخاب توسط مجموعه</option>
            {coaches.map((c) => (
              <option value={c.uid} key={c.uid}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="row">
          <input type="checkbox" required />
          <a target="_blank" rel="noopener" href="/privacy.html">
            حریم خصوصی
          </a>
          با دسترسی مشاور تعیین‌شده به این پرونده و گزارش‌های درسی موافقم.
        </label>
      </Form>
    </div>
  );
}
type Props = Pick<Context, "coach" | "s" | "notify" | "name"> & {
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
  if (page === "برنامه" && coach) return <Planner {...ctx} />;
  if (page === "گفت‌وگو" || page === "آزمون")
    return <Events key={page} {...ctx} exam={page === "آزمون"} />;
  if (page === "گزارش‌ها")
    return (
      <div className="flow reportsPage">
        <PageIntro
          title="گزارش مطالعه"
          icon={ChartSquareIcon}
          hint="روند مطالعه، عملکرد هر درس و نسخه‌های قبلی برنامه"
        />
        <Progress ctx={ctx} />
        <Trends rows={data.reports} />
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
      </div>
    );
  if (page === "برنامه") return <Timeline {...ctx} version={data.current} />;
  const next = data.events
    .filter((e) => e.kind === "meeting" && Date.parse(e.date!) > Date.now())
    .sort((a, b) => a.date!.localeCompare(b.date!))[0];
  const latest = data.events.find(
    (e) => e.kind === "message" || e.kind === "analysis",
  );
  return (
    <div className="flow overview">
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
            {s.school} • معدل {s.average || "ثبت نشده"} • هدف هفتگی{" "}
            {fa(s.weekly || 0)} ساعت
          </p>
          <p>سطح درس‌ها • {s.level}</p>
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
          <p>منابع • {s.resources}</p>
          <p>زمان آزاد • {s.availability}</p>
        </details>
      )}
      {next && (
        <button className="updateLine" onClick={() => go("گفت‌وگو")}>
          <CalendarDateIcon />
          <span>جلسهٔ بعدی • {next.body}</span>
          <small>{stamp(next.date!)}</small>
          <AltArrowLeftIcon />
        </button>
      )}
      {latest && (
        <button
          className="updateLine"
          onClick={() => go(latest.kind === "analysis" ? "آزمون" : "گفت‌وگو")}
        >
          <ChatSquareIcon />
          <span>
            آخرین پیام • {latest.body.slice(0, 90)}
            {latest.body.length > 90 ? "…" : ""}
          </span>
          <small>{stamp(latest.at)}</small>
          <AltArrowLeftIcon />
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
      ? sessions(current.plan).filter((t) => t.categoryId !== "rest")
      : [];
  const done = total.filter((t) =>
    reports.some(
      (r) => r.version === current?._id && r.key === t.key && r.done,
    ),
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
    <div className="studyStats" role="group" aria-label="خلاصهٔ عملکرد">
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
  const report = (k: string) =>
    data.reports.find((r) => r.version === version._id && r.key === k);
  const list = sessions(p),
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
    <section
      className="schedule"
      aria-label={daily ? "برنامهٔ امروز" : p.meta.title}
    >
      <div className="scheduleHead">
        <div className="row split">
          <div>
            <h2>{daily ? "برنامهٔ امروز" : p.meta.title}</h2>
            <small>
              {daily
                ? p.meta.title
                : fa(done) + " از " + fa(active.length) + " پارت انجام شده"}
            </small>
          </div>
          <PdfButton plan={p} />
        </div>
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
                        : fa(items.length) + " پارت"}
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
                {fa(complete)} از {fa(studying.length)} پارت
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
                    : "همهٔ پارت‌ها انجام شد"}
                </small>
              )}
            </div>
          </div>
        )}
      </div>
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
            ? "نمایش " + fa(complete) + " پارت انجام‌شده"
            : "فقط پارت‌های باقی‌مانده"}
        </button>
      )}
      {!!tasks.length && (
        <ol className="agenda" aria-label="پارت‌های برنامه">
          {tasks
            .filter(
              (t) => !(daily && unfinished && current && report(t.key)?.done),
            )
            .map((t) => {
              const r = report(t.key);
              return (
                <li
                  className={
                    "lesson " +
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
                          {ts[t.part].range.replace(/[0-9]/g, (n) => fa(+n))}
                        </bdi>
                        <small>
                          {archive
                            ? when(p.startDate, t.day).caption
                            : fa(t.duration) + " دقیقه"}
                        </small>
                      </div>
                    </div>
                    <div className="lessonTitle">
                      <div className="row">
                        <h3>{t.subject || "فعالیت"}</h3>
                        {next?.key === t.key && !archive && (
                          <small className="nextLabel">پارت پیش رو</small>
                        )}
                        {r?.done && (
                          <small className="nextLabel">انجام شده</small>
                        )}
                      </div>
                      {t.topic && <p>{t.topic}</p>}
                      <small>
                        {[
                          p.categories.find((c) => c.id === t.categoryId)
                            ?.label,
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
                  {(t.noteUrl || (!coach && t.categoryId !== "rest")) && (
                    <details className="lessonNotes">
                      <summary>جزوه‌های این پارت</summary>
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
                      {r.focus ? " • تمرکز " + fa(r.focus) + "/۵" : ""}{" "}
                      {r.reason} {r.note}
                    </p>
                  )}
                </li>
              );
            })}
        </ol>
      )}
      {key && (
        <Modal title="گزارش این پارت" close={() => edit("")}>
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
        </Modal>
      )}
    </section>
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
  useLive(ctx, list);
  const excerpt = (id: string) =>
    data.events.find((e) => e._id === id)?.body.slice(0, 90) || "پیام قبلی";
  const filtered = list
    .filter((e) => normalize(e.body || "").includes(normalize(query)))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  return (
    <div className={"flow " + (exam ? "examsPage" : "chatPage")}>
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
      {exam && <Exams ctx={ctx} />}
      <article className={"compose " + (kind === "private" ? "private" : "")}>
        <Form
          label={
            kind === "private"
              ? "ذخیرهٔ یادداشت"
              : kind === "meeting"
                ? "ثبت جلسه"
                : "ارسال"
          }
          save={async (v, f) => {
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
            ctx.notify(
              kind === "private" ? "یادداشت خصوصی ذخیره شد" : "ارسال شد",
            );
            respond("");
            write("");
            await reload();
          }}
        >
          {coach && !exam && (
            <select
              aria-label="نوع پیام"
              value={kind}
              onChange={(e) => {
                if (kind === "private" || e.target.value === "private")
                  write("");
                pick(e.target.value);
                respond("");
              }}
            >
              {["message", "meeting", "private"].map((k) => (
                <option key={k} value={k}>
                  {kinds[k]}
                </option>
              ))}
            </select>
          )}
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
          <label>
            {kinds[kind]}
            <textarea
              placeholder={kind === "message" ? "پیامت را بنویس…" : kinds[kind]}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey))
                  e.currentTarget.form?.requestSubmit();
              }}
              id="composer"
              name="body"
              value={body}
              onChange={(e) => write(e.target.value)}
              required
              maxLength={2000}
            />
          </label>
        </Form>
        {kind === "message" && <Media ctx={ctx} />}
      </article>
      <div className="thread stack">
        <h3>{exam ? "گفت‌وگوهای آزمون" : "پیام‌های اخیر"}</h3>
        <input
          type="search"
          aria-label="جست‌وجو در پیام‌ها"
          placeholder="جست‌وجو در پیام‌های اخیر"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {filtered.length === 0 && (
          <Feedback
            title={query ? "پیامی پیدا نشد" : "هنوز پیامی ثبت نشده"}
            body={
              query
                ? "واژهٔ کوتاه‌تری را امتحان کن."
                : "اولین پیام را از همین صفحه بفرست."
            }
          />
        )}
        {filtered.map((e) => (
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
              {kinds[e.kind]} •{" "}
              {e.author === ctx.s.student ? "دانش‌آموز" : "مشاور"}
            </b>{" "}
            <small>{stamp(e.date || e.at)}</small>
            {e.reply && <blockquote>{excerpt(e.reply)}</blockquote>}
            <p>{e.body}</p>
            {e.media && <Attachment e={e} ctx={ctx} />}
            {e.kind === "message" && (
              <div className="row">
                <button
                  onClick={() => {
                    pick("message");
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
                {e.seen && <small>خوانده شده</small>}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
