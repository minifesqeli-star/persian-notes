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
  const load = async () => {
    const { user } = await api("auth/me");
    login(user);
    if (user.role === "admin" && !info) go("مدیریت");
    else if (!info && new URLSearchParams(location.search).has("payment")) {
      go("امور مالی");
      history.replaceState(null, "", "/");
    }
    desk(await api("desk"));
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
  useEffect(() => {
    if (info?.coach && !sid && page === "خانه") go("دانش‌آموزان");
  }, [info?.coach?.uid]);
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
        <p>{error}</p>
        <button onClick={logout}>بازگشت به ورود</button>
      </div>
    ) : (
      <Preloader />
    );
  const coach = !!info.coach,
    s = info.cases.find((c) => c.student === sid) || info.cases[0];
  if (user.role === "admin" && page === "مدیریت")
    return (
      <div className="wrap desk">
        <header>
          <Brand />
          <div className="row">
            <Theme />
            <button onClick={() => go("خانه")}>پنل شخصی</button>
            <button onClick={logout}>خروج</button>
          </div>
        </header>
        <Admin />
      </div>
    );
  const items = [
    ["خانه", Book2Icon],
    ...(s
      ? [
          ["برنامه", CalendarIcon],
          ["گزارش‌ها", GraphUpIcon],
          ["گفت‌وگو", ChatSquareIcon],
          ["آزمون", StarsIcon],
        ]
      : []),
    [coach ? "دانش‌آموزان" : "پرونده", UsersGroupRoundedIcon],
    ["امور مالی", ClockCircleIcon],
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
        <Brand />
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
          <b className="identity">{coach ? "مشاور" : user.name}</b>
          <button onClick={logout}>خروج</button>
        </div>
      </header>
      <MobileNav items={items} page={page} go={go} />
      <div className="body">
        <aside>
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
            >
              <Icon />
              {t}
            </button>
          ))}
        </aside>
        <main>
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
      [s.name, s.grade, s.goal, find(s)?.tag].join(" ").includes(q.trim()) &&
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
              prompt("لینک درخواست مشاوره", link);
            }
          }}
        >
          <LinkIcon />
          {copied ? "لینک کپی شد" : "دعوت دانش‌آموز"}
        </button>
        <img src="/mentor.webp" alt="" />
      </div>
      <div className="rosterFilters">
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
      <div className="panel">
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
                load().catch(() => alert("به‌روزرسانی انجام نشد."))
              }
            >
              <RefreshIcon />
            </button>
          </div>
        </div>
        <GroupTools {...{ visible, issue, setIssue, load, pulse }} />
        {!visible.length && (
          <p>
            {students.length
              ? "دانش‌آموزی با این مشخصات پیدا نشد."
              : "پس از تخصیص مدیر، پرونده‌ها اینجا دیده می‌شوند."}
          </p>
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
    <div className="panel stack">
      <h2>{s ? "پروندهٔ من" : "درخواست مشاوره"}</h2>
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
  if (error) return <p role="alert">{error}</p>;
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
      <p className="panel">
        پرونده بایگانی شده. از بخش پرونده با مدیر در ارتباط باش.
      </p>
    );
  if (!s.coach)
    return (
      <div className="panel stack">
        <h2>{s.name}، درخواستت ثبت شد</h2>
        <p>بعد از تعیین مشاور، برنامه و گفت‌وگو اینجا فعال می‌شن.</p>
        <button onClick={() => location.reload()}>بررسی وضعیت</button>
      </div>
    );
  const ctx = { ...props, base, data, reload };
  if (page === "برنامه" && coach) return <Planner {...ctx} />;
  if (page === "گفت‌وگو" || page === "آزمون")
    return <Events key={page} {...ctx} exam={page === "آزمون"} />;
  if (page === "گزارش‌ها")
    return (
      <div className="stack">
        <h2>گزارش مطالعه و نسخه‌های برنامه</h2>
        <Progress ctx={ctx} />
        <Trends rows={data.reports} />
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
    <div className="stack">
      <div className="band welcome">
        <div>
          <h2>{coach ? "پروندهٔ " + s.name : s.name + "، سلام!"}</h2>
          <p>
            {s.grade} • {s.goal}
          </p>
          <button onClick={() => go("برنامه")}>
            {coach ? "طراحی برنامه" : "برنامهٔ من"}
          </button>
        </div>
        <img src="/mentor.webp" alt="" />
      </div>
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
      <Progress ctx={ctx} mini />
      <Timeline {...ctx} version={data.current} daily />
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
  if (!p || !version)
    return <div className="panel">هنوز برنامه‌ای منتشر نشده.</div>;
  const report = (k: string) =>
    data.reports.find((r) => r.version === version._id && r.key === k);
  const list = sessions(p),
    shown = daily ? now : day >= 0 && day < p.weeksCount * 7 ? day : 0;
  const done = list.filter((t) => report(t.key)?.done).length;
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
  return (
    <div className="stack">
      <div className="panel">
        <div className="row split">
          <h3>{p.meta.title}</h3>
          <PdfButton plan={p} />
          <span>
            {fa(done)} از {fa(list.length)} پارت
          </span>
        </div>
        <progress value={done} max={list.length} />
        <p>{p.meta.notes}</p>
      </div>
      <div className="row split">
        {daily ? (
          <h2>امروز • {when(today()).caption}</h2>
        ) : !archive ? (
          <select
            aria-label="انتخاب روز"
            className="mini"
            value={shown}
            onChange={(e) => pick(+e.target.value)}
          >
            {Array.from({ length: p.weeksCount * 7 }, (_, i) => (
              <option value={i} key={i}>
                {when(p.startDate, i).caption}
              </option>
            ))}
          </select>
        ) : (
          <h3>تمام روزها</h3>
        )}
        <small>
          {fa(total)} دقیقه •{" "}
          {fa(tasks.reduce((a, t) => a + (report(t.key)?.tests || 0), 0))} تست
          انجام شده
        </small>
      </div>
      {daily && !!studying.length && (
        <div className="panel stack">
          <div className="row split">
            <b>
              {current
                ? "پارت پیش رو • " + current.subject
                : "برنامهٔ امروز کامل شد!"}
            </b>
            <small>{fa(left)} تست باقی‌مانده</small>
          </div>
          <progress
            max={studying.length}
            value={studying.filter((t) => report(t.key)?.done).length}
          />
          <small>
            {fa(studying.filter((t) => report(t.key)?.done).length)} از{" "}
            {fa(studying.length)} پارت امروز
          </small>
        </div>
      )}
      {!tasks.length && <p>برای این روز فعالیتی ثبت نشده.</p>}
      {tasks.map((t) => {
        const r = report(t.key);
        return (
          <article className="panel" key={t.key}>
            <div className="row split">
              <div>
                <small>
                  {when(p.startDate, t.day).caption} •{" "}
                  <bdi>{ts[t.part].range}</bdi>
                </small>
                <h3>
                  {t.subject} • {t.topic}
                </h3>
                {t.noteUrl && (
                  <a href={t.noteUrl} target="_blank" rel="noopener noreferrer">
                    باز کردن جزوه در سمپا نوت
                  </a>
                )}
                {!coach && t.categoryId !== "rest" && (
                  <a
                    className="tag"
                    href={
                      "https://sampanote.ir/ai-notes#consult-topic=" +
                      encodeURIComponent(t.subject + " • " + t.topic)
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    ساخت جزوه با این عنوان
                  </a>
                )}
                <div>
                  {p.categories.find((c) => c.id === t.categoryId)?.label}{" "}
                  {t.testCount && " · " + t.testCount + " تست"}
                </div>
              </div>
              {!coach && !archive && (
                <div className="row">
                  {t.categoryId !== "rest" &&
                    !r?.done &&
                    timer.control(version._id + t.key)}
                  <button onClick={() => edit(t.key)}>
                    {r ? "ویرایش گزارش" : "ثبت گزارش"}
                  </button>
                </div>
              )}
            </div>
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
  useLive(ctx, list);
  const excerpt = (id: string) =>
    data.events.find((e) => e._id === id)?.body.slice(0, 90) || "پیام قبلی";
  return (
    <div className="stack">
      <h2>{exam ? "کارنامه و تحلیل آزمون" : "گفت‌وگو و جلسات"}</h2>
      {exam && <Exams ctx={ctx} />}
      <article className="panel">
        <Form
          label="ارسال"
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
            <div className="row">
              {[
                "گزارشت رو دیدم، خسته نباشی!",
                "لطفاً گزارش امروز رو تکمیل کن.",
                "برای جلسه چه ساعتی آزادی؟",
              ].map((x) => (
                <button type="button" key={x} onClick={() => write(x)}>
                  {x}
                </button>
              ))}
            </div>
          )}
          <label>
            {kinds[kind]}
            <textarea
              id="composer"
              name="body"
              value={body}
              onChange={(e) => write(e.target.value)}
              required
              maxLength={2000}
            />
          </label>
        </Form>
      </article>
      {!exam && <Media ctx={ctx} />}
      <input
        type="search"
        aria-label="جست‌وجو در پیام‌ها"
        placeholder="جست‌وجو در پیام‌های اخیر"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {list
        .filter((e) => e.body.includes(query))
        .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
        .map((e) => (
          <article className="panel" key={e._id}>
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
  );
}
