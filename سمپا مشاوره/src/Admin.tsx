import { TaskPage } from "./Navigation";
import {
  RefreshIcon,
  ClockCircleIcon,
  ChartSquareIcon,
} from "@solar-icons/react/bold-duotone";
import { Invoice } from "./Invoice";
import { useEffect, useRef, useState } from "react";
import {
  GraphUpIcon,
  UsersGroupRoundedIcon,
  Book2Icon,
  WalletIcon,
  DownloadIcon,
  PenIcon,
  ArrowLeftIcon,
  ShieldCheckIcon,
} from "@solar-icons/react/bold-duotone";
import { api, fa, digits, Field, Form } from "./ui";
import { Office } from "./Office";
import { Library } from "./Exams";
import { Student, Coach } from "./types";
import {
  AdminData,
  Order,
  Tier,
  tiers,
  totals,
  date,
  csv,
  orderState,
  normalize,
} from "./adminData";
import "./admin.css";
const tabs = [
  "نمای کلی",
  "دانش‌آموزان",
  "مشاوران",
  "امور مالی",
  "منابع و آزمون‌ها",
];
const icons = [
  GraphUpIcon,
  UsersGroupRoundedIcon,
  ShieldCheckIcon,
  WalletIcon,
  Book2Icon,
];
const names = Object.keys(tiers) as Tier[];
const money = (n: number) => fa(n) + " تومان";
const states = ["در انتظار تسویه", "تسویه‌شده", "در انتظار پرداخت", "رایگان"];
type Action =
  | { kind: "student" | "grant"; s: Student }
  | { kind: "coach"; c?: Coach }
  | { kind: "order"; o: Order }
  | { kind: "offer" };
async function fetchAdmin() {
  const [info, ledger, stats] = await Promise.all([
    api("admin/overview"),
    api("admin/finance"),
    api("admin/insights"),
  ]);
  let before = ledger.next;
  const orders: Order[] = ledger.orders;
  while (before) {
    const page = await api("admin/finance?before=" + before);
    orders.push(...page.orders);
    before = page.next;
  }
  return {
    ...info,
    orders: orders.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    offers: ledger.offers,
    stats,
  } as AdminData;
}
export function Admin() {
  const [data, set] = useState<AdminData>(),
    [message, notify] = useState(""),
    [error, fail] = useState(""),
    [gate, ask] = useState(false),
    [busy, wait] = useState(false);
  const timer = useRef<number>();
  async function load() {
    wait(true);
    fail("");
    ask(false);
    try {
      const f = await api("auth/admin-session");
      if (!f.verified) {
        set(undefined);
        if (!f.configured) fail("کلید تأیید مدیر روی سرور تنظیم نشده است.");
        else ask(true);
        return;
      }
      window.clearTimeout(timer.current);
      if (typeof f.remaining === "number")
        timer.current = window.setTimeout(() => {
          set(undefined);
          ask(true);
        }, f.remaining * 1000);
      set(await fetchAdmin());
    } catch (e) {
      set(undefined);
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    load();
    return () => window.clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => notify(""), 3400);
      return () => clearTimeout(t);
    }
  }, [message]);
  if (!data)
    return (
      <section className="panel stack adminLogin">
        <h2>مدیریت سمپا مشاوره</h2>
        {gate ? (
          <Form
            label="تأیید"
            save={async (v) => {
              await api("auth/admin-session", { code: digits(v.code) });
              await load();
            }}
          >
            <Field name="code" label="کد دومرحله‌ای" max={6} />
          </Form>
        ) : error ? (
          <>
            <p role="alert">{error}</p>
            <button onClick={load}>تلاش مجدد</button>
          </>
        ) : (
          <p role="status">دریافت اطلاعات…</p>
        )}
      </section>
    );
  return (
    <>
      <Console data={data} busy={busy} reload={load} notify={notify} />
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </>
  );
}
function Console({
  data,
  busy,
  reload,
  notify,
}: {
  data: AdminData;
  busy: boolean;
  reload: () => Promise<void>;
  notify: (msg: string) => void;
}) {
  const { cases, coaches, orders, offers, stats } = data;
  const [tab, go] = useState<number>(() => history.state?.section ?? 0),
    [filter, setFilter] = useState(""),
    [q, search] = useState(""),
    [action, edit] = useState<Action>(),
    [period, range] = useState(0),
    [tier, plan] = useState<Tier>("base"),
    [limit, more] = useState(20);
  const coach = new Map(coaches.map((c) => [c.uid, c])),
    student = new Map(cases.map((s) => [s.student, s]));
  const who = (id: string) => coach.get(id)?.name || "بدون مشاور";
  const count = (c: Coach) => cases.filter((s) => s.coach === c.uid).length;
  const state = (s: Student) =>
    s.closed
      ? "بایگانی"
      : !s.coach
        ? "بدون مشاور"
        : coach.get(s.coach)?.active
          ? "تخصیص‌یافته"
          : "نیازمند پیگیری";
  const intake = cases.filter((s) => !s.closed && state(s) !== "تخصیص‌یافته");
  const free = (c: Coach) =>
    c.active ? Math.max(0, c.capacity - count(c)) : 0;
  const enabled = coaches.filter((c) => c.active);
  const price = offers.find((p) => p.tier === tier);
  const since = Date.now() - period * 86400000;
  const matches = (...parts: string[]) =>
    normalize(parts.join(" ")).includes(normalize(q));
  const lastExpiry = new Map<string, number>();
  for (const o of orders)
    if (o.paid && o.until)
      lastExpiry.set(
        o.student,
        Math.max(Date.parse(o.until), lastExpiry.get(o.student) || 0),
      );
  const renew = new Set(
    [...lastExpiry.entries()]
      .filter(([, at]) => at > Date.now() && at <= Date.now() + 7 * 86400000)
      .map(([id]) => id),
  );
  const roster = cases.filter(
    (s) =>
      matches(s.name, s.grade, who(s.coach), s.student) &&
      (!filter ||
        state(s) === filter ||
        s.coach === filter ||
        (filter === "نزدیک تمدید" && renew.has(s.student))),
  );
  const staff = coaches.filter(
    (c) =>
      matches(c.name, c.email, c.bio) &&
      (!filter ||
        (filter === "فعال"
          ? c.active
          : filter === "غیرفعال"
            ? !c.active
            : free(c) > 0)),
  );
  const ledger = orders.filter(
    (o) =>
      (!period || Date.parse(o.at) >= since) &&
      (!filter || filter === orderState(o)) &&
      matches(
        o.student,
        student.get(o.student)?.name || "",
        who(o.coach),
        tiers[o.tier],
        o.ref || "",
        o.receipt || "",
        o.number,
      ),
  );
  const sum = totals(tab === 3 ? ledger : orders);
  const max = Math.max(
    1,
    ...names.map((t) => totals(orders.filter((o) => o.tier === t)).income),
  );
  const subscription = (s: Student) =>
    orders
      .filter(
        (o) =>
          o.student === s.student &&
          o.paid &&
          o.until &&
          Date.parse(o.until) > Date.now(),
      )
      .sort((a, b) => names.indexOf(b.tier) - names.indexOf(a.tier))[0];
  const nav = (i: number, f = "", push = true) => {
    if (push && i !== tab)
      history.pushState({ ...history.state, section: i }, "");
    go(i);
    search("");
    setFilter(f);
    range(0);
    more(20);
    edit(undefined);
  };
  useEffect(() => {
    const back = (e: PopStateEvent) => {
      if (e.state?.page === "مدیریت") nav(e.state.section ?? 0, "", false);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [tab]);
  useEffect(() => {
    const button = document.querySelector<HTMLElement>(
      ".adminTabs button[aria-current]",
    );
    if (button && button.getBoundingClientRect().top < 0)
      button.scrollIntoView({ block: "start" });
  }, [tab]);
  const close = () => edit(undefined);
  async function save(path: string, v: object) {
    await api("admin/" + path, v);
    close();
    await reload();
    notify("تغییر ثبت شد.");
  }
  function download() {
    const contents = csv([
      [
        "تاریخ",
        "شماره سفارش",
        "دانش‌آموز",
        "مشاور",
        "طرح",
        "مبلغ تومان",
        "سهم مشاور تومان",
        "وضعیت",
        "رسید",
      ],
      ...ledger.map((o) => [
        date(o.at),
        o.number,
        student.get(o.student)?.name || "",
        who(o.coach),
        tiers[o.tier],
        o.amount,
        o.paid ? o.payout : 0,
        orderState(o),
        o.receipt || "",
      ]),
    ]);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([contents], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "sampa-finance.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }
  function people(rows: Student[]) {
    return rows.map((s) => {
      const active = subscription(s);
      return (
        <button
          className="record"
          key={s.student}
          onClick={() => edit({ kind: "student", s })}
        >
          <span className="person">
            <i>{s.name.slice(0, 1)}</i>
            <span>
              <b>{s.name}</b>
              <small>{s.grade}</small>
            </span>
          </span>
          <span>
            {s.coach
              ? who(s.coach)
              : s.preferred
                ? "درخواست " + who(s.preferred)
                : "انتخاب مجموعه"}
          </span>
          <span>
            {active
              ? tiers[active.tier] + " تا " + date(active.until!)
              : "بدون اشتراک فعال"}
          </span>
          <span
            className={"chip " + (state(s) === "تخصیص‌یافته" ? "ok" : "warn")}
          >
            {state(s)}
          </span>
          <ArrowLeftIcon />
        </button>
      );
    });
  }
  function payments(rows: Order[]) {
    return rows.map((o) => (
      <button
        className="record"
        key={o._id}
        onClick={() => edit({ kind: "order", o })}
      >
        <span>
          <b>{student.get(o.student)?.name || "پرونده قدیمی"}</b>
          <small>
            {date(o.at)} • {tiers[o.tier]}
          </small>
        </span>
        <span>{who(o.coach)}</span>
        <span>
          {money(o.amount)}
          <small>
            سهم مشاور {o.paid ? money(o.payout) : "در انتظار پرداخت"}
          </small>
        </span>
        <span
          className={
            "chip " + (o.paid && (!o.payout || o.settled) ? "ok" : "warn")
          }
        >
          {o.requested && !o.settled ? "درخواست تسویه" : orderState(o)}
        </span>
        <ArrowLeftIcon />
      </button>
    ));
  }
  const filters =
    tab === 1
      ? [
          "بدون مشاور",
          "تخصیص‌یافته",
          "نیازمند پیگیری",
          "نزدیک تمدید",
          "بایگانی",
        ]
      : tab === 2
        ? ["فعال", "غیرفعال", "دارای ظرفیت"]
        : states;
  const n =
    tab === 1 ? roster.length : tab === 2 ? staff.length : ledger.length;
  const metrics =
    tab === 3
      ? ([
          ["پرداخت موفق", sum.income],
          ["سهم مجموعه", sum.net],
          ["سهم مشاوران", sum.payout],
          ["تسویه‌نشده", sum.due],
        ] as const)
      : ([
          ["دانش‌آموز", cases.length],
          ["مشاور فعال", enabled.length],
          ["نیازمند پیگیری", intake.length],
          ["سهم تسویه‌نشده", sum.due],
        ] as const);
  return (
    <div className="admin stack">
      <div className="row split adminHero">
        <div>
          <h1>
            مدیریت مجموعه
            <span className="sr-only" aria-live="polite">
              {" "}
              • {tabs[tab]}
            </span>
          </h1>
          <small>
            {new Date().toLocaleDateString("fa-IR", {
              dateStyle: "full",
              timeZone: "Asia/Tehran",
            })}
          </small>
        </div>
        <button onClick={reload} disabled={busy}>
          <RefreshIcon />
          {busy ? "در حال دریافت…" : "به‌روزرسانی"}
        </button>
      </div>
      <div className="adminTabs" role="navigation" aria-label="بخش‌های مدیریت">
        {tabs.map((t, i) => {
          const Icon = icons[i];
          return (
            <button
              key={t}
              aria-current={tab === i ? "page" : undefined}
              onClick={() => nav(i)}
            >
              <Icon />
              {t}
            </button>
          );
        })}
      </div>
      {tab !== 0 && <Office data={data} tab={tab} />}
      {tab === 4 ? (
        <>
          <Library admin />
          <details className="panel">
            <summary>افزودن قالب سازمانی</summary>
            <Form
              label="انتشار برای همه مشاوران"
              save={async (v, f) => {
                const file = new FormData(f).get("plan") as File;
                if (file.size > 900000) throw Error("حجم زیاد است");
                await api("admin/template", {
                  title: v.title,
                  plan: JSON.parse(await file.text()),
                });
                f.reset();
                notify("قالب به ابزارهای برنامه‌ساز اضافه شد.");
              }}
            >
              <Field name="title" label="عنوان" />
              <label>
                فایل JSON برنامه‌ساز بدون محتوای شخصی
                <input required type="file" name="plan" accept=".json" />
              </label>
            </Form>
          </details>
        </>
      ) : (
        <>
          {tab === 0 || tab === 3 ? (
            <div className="metrics">
              {metrics.map(([label, value], i) => (
                <article className="panel" key={label}>
                  <div className="row split">
                    <small>{label}</small>
                    <span className="symbol">
                      {tab === 3 ? (
                        <WalletIcon />
                      ) : i === 0 ? (
                        <UsersGroupRoundedIcon />
                      ) : i === 1 ? (
                        <ShieldCheckIcon />
                      ) : i === 2 ? (
                        <ClockCircleIcon />
                      ) : (
                        <WalletIcon />
                      )}
                    </span>
                  </div>
                  <b>
                    {fa(value)} {(tab === 3 || i === 3) && <small>تومان</small>}
                  </b>
                </article>
              ))}
            </div>
          ) : null}
          {tab === 0 ? (
            <>
              <Office data={data} tab={tab} />
              <div className="adminPair">
                <article className="panel stack">
                  <div className="row split">
                    <h2>درآمد به تفکیک طرح</h2>
                    <button className="ghost" onClick={() => nav(3)}>
                      امور مالی <ArrowLeftIcon />
                    </button>
                  </div>
                  <strong>
                    {money(sum.income)} <small>• کل دوره</small>
                  </strong>
                  {names.map((t) => {
                    const amount = totals(
                      orders.filter((o) => o.tier === t),
                    ).income;
                    return (
                      <div key={t}>
                        <div className="row split">
                          <span>{tiers[t]}</span>
                          <b>{money(amount)}</b>
                        </div>
                        <progress
                          aria-label="درآمد طرح"
                          max={max}
                          value={amount}
                        />
                      </div>
                    );
                  })}
                  <button onClick={() => nav(3, states[0])}>
                    پیگیری تسویه‌ها <ArrowLeftIcon />
                  </button>
                </article>
                <article className="panel stack">
                  <div className="row split">
                    <h2>ظرفیت مشاوران</h2>
                    <button className="ghost" onClick={() => nav(2)}>
                      همه <ArrowLeftIcon />
                    </button>
                  </div>
                  <small>
                    {fa(coaches.reduce((a, c) => a + free(c), 0))} جای خالی برای
                    دانش‌آموز جدید
                  </small>
                  {enabled.slice(0, 4).map((c) => (
                    <button
                      key={c.uid}
                      className="row split coachRow"
                      onClick={() => nav(1, c.uid)}
                    >
                      <span>{c.name}</span>
                      <progress
                        aria-label={"ظرفیت " + c.name}
                        max={c.capacity}
                        value={count(c)}
                      />
                      <small>
                        {fa(count(c))} از {fa(c.capacity)}
                      </small>
                    </button>
                  ))}
                  <button onClick={() => edit({ kind: "coach" })}>
                    افزودن مشاور
                  </button>
                </article>
              </div>
              <section className="panel">
                <div className="row split">
                  <h2>پرونده‌های نیازمند پیگیری</h2>
                  <button className="ghost" onClick={() => nav(1)}>
                    همهٔ دانش‌آموزان <ArrowLeftIcon />
                  </button>
                </div>
                {intake.length ? (
                  people(intake.slice(0, 5))
                ) : (
                  <p>همهٔ دانش‌آموزان مشاور فعال دارند.</p>
                )}
              </section>
              <div className="panel">
                <h2>عملکرد ۳۰ روز گذشته</h2>
                <div className="row">
                  {stats.map((v, i) => (
                    <span className="tag" key={i}>
                      {
                        [
                          "برنامه",
                          "آزمون",
                          "گزارش",
                          "درآمد (تومان)",
                          "سهم مشاوران",
                          "درخواست دستیار",
                          "توکن",
                        ][i]
                      }{" "}
                      • {fa(v)}
                    </span>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <section className="panel stack">
                <div className="row split">
                  <h2>
                    {tab === 3 ? "دفتر مالی" : tabs[tab]} • {fa(n)}
                  </h2>
                  {tab === 2 && (
                    <button
                      className="primary"
                      onClick={() => edit({ kind: "coach" })}
                    >
                      افزودن مشاور
                    </button>
                  )}
                  {tab === 3 && (
                    <div className="row">
                      <button onClick={() => edit({ kind: "offer" })}>
                        تعرفه‌ها
                      </button>
                      <button onClick={download} disabled={!n}>
                        <DownloadIcon />
                        دریافت CSV
                      </button>
                    </div>
                  )}
                </div>
                <div className="filters">
                  <input
                    type="search"
                    aria-label="جست‌وجو"
                    placeholder={
                      tab === 3
                        ? "نام، طرح یا شماره پیگیری"
                        : "جست‌وجو در " + tabs[tab]
                    }
                    value={q}
                    onChange={(e) => {
                      search(e.target.value);
                      more(20);
                    }}
                  />
                  <select
                    aria-label="فیلتر وضعیت"
                    value={filter}
                    onChange={(e) => {
                      setFilter(e.target.value);
                      more(20);
                    }}
                  >
                    <option value="">همهٔ وضعیت‌ها</option>
                    {filters.map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                    {tab === 1 && (
                      <optgroup label="مشاور">
                        {coaches.map((c) => (
                          <option key={c.uid} value={c.uid}>
                            {c.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  {tab === 3 && (
                    <select
                      aria-label="بازه مالی"
                      value={period}
                      onChange={(e) => range(+e.target.value)}
                    >
                      <option value={0}>کل دوره</option>
                      {[7, 30, 90].map((t) => (
                        <option key={t} value={t}>
                          {fa(t)} روز اخیر
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                {tab === 3 && (
                  <small>
                    جمع‌ها و فایل خروجی مطابق فیلترهای انتخابی هستند. مبالغ
                    پرداخت‌نشده در جمع درآمد لحاظ نمی‌شوند.
                  </small>
                )}
                {!n ? (
                  <p>موردی پیدا نشد.</p>
                ) : (
                  <div>
                    {tab === 1
                      ? people(roster.slice(0, limit))
                      : tab === 3
                        ? payments(ledger.slice(0, limit))
                        : staff.slice(0, limit).map((c) => (
                            <button
                              className="record"
                              key={c.uid}
                              onClick={() => edit({ kind: "coach", c })}
                            >
                              <span>
                                <b>{c.name}</b>
                                <small dir="ltr">{c.email}</small>
                              </span>
                              <span>{c.bio}</span>
                              <span>
                                {fa(count(c))} از {fa(c.capacity)} دانش‌آموز
                                <progress value={count(c)} max={c.capacity} />
                              </span>
                              <span
                                className={"chip " + (c.active ? "ok" : "")}
                              >
                                {c.active ? "فعال" : "غیرفعال"}
                              </span>
                              <PenIcon />
                            </button>
                          ))}
                  </div>
                )}
                {limit < n && (
                  <button onClick={() => more(limit + 20)}>نمایش بیشتر</button>
                )}
              </section>
            </>
          )}
        </>
      )}
      {action?.kind === "student" && (
        <TaskPage title={action.s.name} close={close}>
          <p>
            {action.s.grade} • مشاور فعلی {who(action.s.coach)}
          </p>
          <small>شناسهٔ پرونده {action.s.student}</small>
          <Form
            label="ذخیرهٔ تخصیص"
            save={(v) =>
              save("assign", {
                student: action.s.student,
                coach: v.coach,
                expected: action.s.coach,
                closed: !!v.closed,
              })
            }
          >
            <label>
              مشاور
              <select name="coach" defaultValue={action.s.coach}>
                <option value="">بدون مشاور</option>
                {coaches
                  .filter((c) => c.active || c.uid === action.s.coach)
                  .map((c) => (
                    <option
                      key={c.uid}
                      disabled={!free(c) && c.uid !== action.s.coach}
                      value={c.uid}
                    >
                      {c.name} • {fa(free(c))} جای خالی
                    </option>
                  ))}
              </select>
            </label>
            <label className="row">
              <input
                type="checkbox"
                name="closed"
                defaultChecked={action.s.closed}
              />{" "}
              بایگانی پروندهٔ بدون مشاور
            </label>
            {action.s.coach && (
              <small>
                با تغییر مشاور، دسترسی مشاور قبلی قطع می‌شود و سابقهٔ خصوصی او
                منتقل نمی‌شود.
              </small>
            )}
          </Form>
          {action.s.coach && (
            <button onClick={() => edit({ kind: "grant", s: action.s })}>
              اعطای اشتراک رایگان
            </button>
          )}
          <button
            onClick={() => {
              nav(3);
              search(action.s.student);
            }}
          >
            سوابق مالی
          </button>
        </TaskPage>
      )}
      {action?.kind === "grant" && (
        <TaskPage title={"اشتراک رایگان • " + action.s.name} close={close}>
          <Form
            label="تأیید فعال‌سازی"
            save={(v) =>
              save("finance/grant", {
                student: action.s.student,
                tier: v.tier,
                days: +v.days,
              })
            }
          >
            <label>
              طرح
              <select name="tier">
                {names.map((t) => (
                  <option key={t} value={t}>
                    {tiers[t]}
                  </option>
                ))}
              </select>
            </label>
            <Field name="days" label="روز" type="number" value={30} />
          </Form>
        </TaskPage>
      )}
      {action?.kind === "coach" && (
        <TaskPage title={action.c?.name || "افزودن مشاور"} close={close}>
          <Form
            label="ذخیرهٔ مشاور"
            save={(v) =>
              save("coach", {
                email: action.c?.email || v.email,
                bio: v.bio,
                capacity: +v.capacity,
                active: !!v.active,
                limited: !!v.limited,
                commission: v.commission ? +v.commission : null,
              })
            }
          >
            {action.c ? (
              <small>{action.c.email}</small>
            ) : (
              <Field name="email" label="ایمیل حساب ثبت‌شده" type="email" />
            )}
            <label className="row">
              <input
                type="checkbox"
                name="limited"
                defaultChecked={action.c?.limited}
              />{" "}
              محدودیت انتشار برنامه و عملیات گروهی
            </label>
            <Field
              name="commission"
              type="number"
              optional
              label="درصد سهم اختصاصی (خالی برای تعرفهٔ عادی)"
              value={action.c?.commission ?? ""}
            />
            <Field name="bio" label="معرفی عمومی" value={action.c?.bio} />
            <Field
              name="capacity"
              type="number"
              label="ظرفیت دانش‌آموز"
              value={action.c?.capacity ?? 20}
            />
            <label className="row">
              <input
                type="checkbox"
                name="active"
                defaultChecked={action.c?.active ?? true}
              />
              فعال و قابل نمایش در سایت
            </label>
          </Form>
          {action.c && (
            <button onClick={() => nav(1, action.c!.uid)}>
              دانش‌آموزان این مشاور
            </button>
          )}
        </TaskPage>
      )}
      {action?.kind === "offer" && (
        <TaskPage title="تعرفهٔ طرح‌ها" close={close}>
          <label>
            طرح
            <select value={tier} onChange={(e) => plan(e.target.value as Tier)}>
              {names.map((t) => (
                <option key={t} value={t}>
                  {tiers[t]}
                </option>
              ))}
            </select>
          </label>
          <Form
            key={tier}
            save={(v) =>
              save("finance/offer", {
                tier,
                amount: +v.amount,
                share: +v.share,
                days: +v.days,
                enabled: !!v.enabled,
              })
            }
          >
            <Field
              name="amount"
              type="number"
              label="مبلغ به تومان"
              value={price?.amount}
            />
            <Field
              name="share"
              type="number"
              label="درصد سهم مشاور"
              value={price?.share}
            />
            <Field
              name="days"
              type="number"
              label="تعداد روز"
              value={price?.days ?? 30}
            />
            <label className="row">
              <input
                type="checkbox"
                name="enabled"
                defaultChecked={price?.enabled}
              />
              فعال برای خرید
            </label>
          </Form>
        </TaskPage>
      )}
      {action?.kind === "order" && (
        <TaskPage title="جزئیات تراکنش" close={close}>
          <b>
            {student.get(action.o.student)?.name} • {tiers[action.o.tier]}
          </b>
          <span>
            {date(action.o.at)} • {money(action.o.amount)}
          </span>
          <span>
            مشاور {who(action.o.coach)} •{" "}
            {money(action.o.paid ? action.o.payout : 0)}
          </span>
          <small>شمارهٔ سفارش {action.o.number}</small>
          {action.o.paid && <Invoice order={action.o} />}
          {action.o.ref && <small>کد پیگیری {action.o.ref}</small>}
          {action.o.paid && action.o.payout > 0 && !action.o.settled ? (
            <Form
              label="ثبت تسویه"
              save={(v) =>
                save("finance/settle", {
                  order: action.o._id,
                  receipt: v.receipt,
                })
              }
            >
              <Field label="شماره رسید واریز" name="receipt" />
              <label className="row">
                <input required type="checkbox" />
                واریز را انجام داده‌ام. فقط رسید ثبت می‌شود.
              </label>
            </Form>
          ) : (
            <p>
              {orderState(action.o)}{" "}
              {action.o.settled && date(action.o.settled)} {action.o.receipt}
            </p>
          )}
        </TaskPage>
      )}
    </div>
  );
}
