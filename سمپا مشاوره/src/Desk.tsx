import { MobileNav } from "./MobileNav";
import { Alerts, Summary, usePulse, Trends, Management } from "./Insights";
import { Exams, Library } from "./Exams";
import { Finance } from "./Finance";
import { useEffect, useState } from "react";
import {
  CalendarIcon,
  ChatSquareIcon,
  GraphUpIcon,
  Book2Icon,
  UsersGroupRoundedIcon,
  PenIcon,
  StarsIcon,
  ShieldCheckIcon,
  ClockCircleIcon,
} from "@solar-icons/react/bold-duotone";
import { api, token, fa, digits, Modal, Brand, Theme, Form, Field } from "./ui";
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
      await api("auth/logout", {});
    } finally {
      sessionStorage.removeItem(token);
      sessionStorage.removeItem("preferred");
      location.href = "/";
    }
  }
  if (!user || !info)
    return (
      <div className="wrap">
        <p>{error || "در حال دریافت اطلاعات…"}</p>
        {error && <button onClick={logout}>بازگشت به ورود</button>}
      </div>
    );
  const coach = !!info.coach,
    s = info.cases.find((c) => c.student === sid) || info.cases[0];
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
  const pick = (id: string) => {
    select(id);
    go("خانه");
  };
  return (
    <div className="wrap desk">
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
          {coach && s && (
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
          {error && <p role="alert">{error}</p>}
          {page === "امور مالی" ? (
            <Finance coach={coach} />
          ) : page === "مدیریت" ? (
            <Admin />
          ) : page === "دانش‌آموزان" || (coach && !s) ? (
            <Roster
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
  pulse,
  uid,
  students,
  pick,
  load,
}: {
  pulse: ReturnType<typeof usePulse>;
  uid: string;
  students: Student[];
  pick: (id: string) => void;
  load: () => Promise<void>;
}) {
  const [q, set] = useState("");
  return (
    <div className="stack">
      <div className="row split">
        <h2>دانش‌آموزان من</h2>
        <button
          onClick={async () => {
            const link = location.origin + "/?coach=" + uid;
            try {
              await navigator.clipboard.writeText(link);
              alert("لینک درخواست مشاوره کپی شد.");
            } catch {
              prompt("لینک درخواست مشاوره", link);
            }
          }}
        >
          کپی لینک دعوت
        </button>
        <button
          onClick={() => load().catch(() => alert("به‌روزرسانی انجام نشد."))}
        >
          به‌روزرسانی
        </button>
      </div>
      {!students.length ? (
        <p>پس از تخصیص مدیر، پرونده‌های دانش‌آموزان اینجا دیده می‌شوند.</p>
      ) : (
        <input
          type="search"
          aria-label="جست‌وجو"
          placeholder="نام یا پایه"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      )}
      {students
        .filter((s) => (s.name + s.grade).includes(q))
        .map((s) => (
          <button
            className="panel row split"
            key={s.student}
            onClick={() => pick(s.student)}
          >
            {s.name} • {s.grade}
            <small>{s.goal}</small>
            <Summary v={pulse.find((r) => r.student === s.student)} />
          </button>
        ))}
    </div>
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
          با دسترسی مشاور تعیین‌شده به این پرونده و گزارش‌های درسی موافقم.
        </label>
      </Form>
    </div>
  );
}
function Admin() {
  const [data, set] = useState<{ coaches: Coach[]; cases: Student[] }>(),
    [error, err] = useState(""),
    [factor, ask] = useState(false);
  const load = async () => {
    const f = await api("auth/admin-session");
    if (!f.verified) {
      ask(true);
      if (!f.configured) err("کلید مدیر روی سرور تنظیم نشده است.");
      return;
    }
    set(await api("admin/overview"));
    err("");
  };
  useEffect(() => {
    load().catch((e) => err(e.message));
  }, []);
  if (!data)
    return (
      <div className="panel">
        <p>{error}</p>
        {factor && !error && (
          <Form
            label="تأیید"
            save={async (v) => {
              await api("auth/admin-session", { code: digits(v.code) });
              await load();
            }}
          >
            <Field name="code" label="کد دومرحله‌ای" />
          </Form>
        )}
      </div>
    );
  return (
    <div className="stack">
      <h2>مدیریت مجموعه</h2>
      <Management />
      <Library admin />
      <details className="panel">
        <summary>امور مالی و طرح‌ها</summary>
        <Finance admin={data} />
      </details>
      <details className="panel">
        <summary>افزودن یا ویرایش مشاور</summary>
        <Form
          save={async (v) => {
            await api("admin/coach", {
              ...v,
              capacity: +v.capacity,
              active: v.active === "yes",
            });
            await load();
          }}
        >
          <Field name="email" label="ایمیل حساب مشاور" type="email" />
          <Field name="bio" label="معرفی عمومی" />
          <Field name="capacity" label="ظرفیت" type="number" value={20} />
          <label className="row">
            <input name="active" value="yes" type="checkbox" defaultChecked />
            فعال و قابل نمایش در سایت
          </label>
        </Form>
      </details>
      {data.coaches.map((c) => (
        <div key={c.uid} className="panel">
          {c.name} • {c.email} • {c.active ? "فعال" : "غیرفعال"} •{" "}
          {fa(data.cases.filter((s) => s.coach === c.uid).length)} از{" "}
          {fa(c.capacity)}
        </div>
      ))}
      <h3>تخصیص مشاور</h3>
      {data.cases.map((s) => (
        <div key={s.student + s.coach} className="panel">
          <Form
            label="ثبت تخصیص"
            save={async (v) => {
              await api("admin/assign", { student: s.student, coach: v.coach });
              await load();
            }}
          >
            <label>
              {s.name} • {s.grade} • درخواست{" "}
              {data.coaches.find((c) => c.uid === s.preferred)?.name || "آزاد"}
              <select name="coach" defaultValue={s.coach}>
                <option value="">بدون مشاور</option>
                {data.coaches
                  .filter((c) => c.active)
                  .map((c) => (
                    <option value={c.uid} key={c.uid}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
          </Form>
        </div>
      ))}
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
  if (!data) return <p>در حال دریافت اطلاعات…</p>;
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
          <p>سطح درس‌ها • {s.level}</p>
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
  const total = tasks.reduce((a, t) => a + (report(t.key)?.minutes || 0), 0);
  return (
    <div className="stack">
      <div className="panel">
        <div className="row split">
          <h3>{p.meta.title}</h3>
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
                <span>
                  {p.categories.find((c) => c.id === t.categoryId)?.label}{" "}
                  {t.testCount && " · " + t.testCount + " تست"}
                </span>
              </div>
              {!coach && !archive && (
                <button onClick={() => edit(t.key)}>
                  {r ? "ویرایش گزارش" : "ثبت گزارش"}
                </button>
              )}
            </div>
            {r && (
              <p>
                {r.done ? "تکمیل شد" : "ناتمام"} • {fa(r.minutes)} دقیقه •{" "}
                {fa(r.tests)} تست • {r.note}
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
                done: !!v.done,
              });
              await reload();
              edit("");
            }}
          >
            <Field
              name="minutes"
              label="زمان واقعی (دقیقه)"
              type="number"
              value={r?.minutes}
            />
            <Field
              name="tests"
              label="تست انجام‌شده"
              type="number"
              value={r?.tests || 0}
            />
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
  const list = data.events.filter(
    (e) => ["analysis", "exam"].includes(e.kind) === exam,
  );
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) reload().catch(() => {});
    }, 30000);
    return () => clearInterval(timer);
  }, []);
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
              ...(v.date
                ? { date: new Date(v.date + ":00+03:30").toISOString() }
                : {}),
            });
            f.reset();
            await reload();
          }}
        >
          {coach && !exam && (
            <select
              aria-label="نوع پیام"
              value={kind}
              onChange={(e) => pick(e.target.value)}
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
          <Field name="body" type="area" label={kinds[kind]} />
        </Form>
      </article>
      {list.map((e) => (
        <article className="panel" key={e._id}>
          <b>
            {kinds[e.kind]} •{" "}
            {e.author === ctx.s.student ? "دانش‌آموز" : "مشاور"}
          </b>{" "}
          <small>{stamp(e.date || e.at)}</small>
          <p>{e.body}</p>
        </article>
      ))}
    </div>
  );
}
