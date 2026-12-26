import { TaskPage } from "./Navigation";
import { RefreshIcon, ClockCircleIcon } from "@solar-icons/react/bold-duotone";
import { Invoice } from "./Invoice";
import { useEffect, useRef, useState } from "react";
import {
  GraphUpIcon,
  UsersGroupRoundedIcon,
  Book2Icon,
  WalletIcon,
  PenIcon,
  ArrowLeftIcon,
  ShieldCheckIcon,
} from "@solar-icons/react/bold-duotone";
import { api, fa, digits, Field, Form } from "./ui";
import { lazy, Suspense } from "react";
const FinanceHub = lazy(() =>
  import("./FinanceHub").then(({ FinanceHub }) => ({ default: FinanceHub })),
);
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
  orderState,
  paymentReferences,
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
export function Admin({ economy }: { economy: boolean }) {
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
      <Console
        economy={economy}
        data={data}
        busy={busy}
        reload={load}
        notify={notify}
      />
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </>
  );
}
function Console({
  economy,
  data,
  busy,
  reload,
  notify,
}: {
  economy: boolean;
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
        (filter === "همهٔ پیگیری‌ها" &&
          !s.closed &&
          state(s) !== "تخصیص‌یافته") ||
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
  const sum = totals(orders);
  const income = names.map(
    (t) => totals(orders.filter((o) => o.tier === t)).income,
  );
  const capacity = enabled.reduce((n, c) => n + c.capacity, 0);
  const vacant = enabled.reduce((n, c) => n + free(c), 0);
  const slices = income.map((v) => (sum.income ? (100 * v) / sum.income : 0));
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
  const filters =
    tab === 1
      ? [
          "همهٔ پیگیری‌ها",
          "بدون مشاور",
          "تخصیص‌یافته",
          "نیازمند پیگیری",
          "نزدیک تمدید",
          "بایگانی",
        ]
      : tab === 2
        ? ["فعال", "غیرفعال", "دارای ظرفیت"]
        : [];
  const n = tab === 1 ? roster.length : staff.length;
  const metrics = [
    ["دانش‌آموز", cases.length],
    ["مشاور فعال", enabled.length],
    ["نیازمند پیگیری", intake.length],
    ["سهم تسویه‌نشده", sum.due],
  ] as const;
  return (
    <div className="admin stack" data-section={tab}>
      {tab === 3 ? (
        <h1 className="sr-only" aria-live="polite">
          مدیریت مجموعه · {tabs[tab]}
        </h1>
      ) : (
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
      )}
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
      {tab !== 0 && tab !== 3 && <Office data={data} tab={tab} />}
      {tab === 3 ? (
        <Suspense fallback={<p role="status">در حال دریافت امور مالی…</p>}>
          <FinanceHub
            key={filter + "-" + q}
            economy={economy}
            orders={orders}
            students={cases}
            admin={{
              data,
              refresh: reload,
              busy,
              initialQuery: q,
              settlements: filter === "settlements",
              onOrder: (o) => edit({ kind: "order", o }),
              onOffer: () => edit({ kind: "offer" }),
            }}
          />
        </Suspense>
      ) : tab === 4 ? (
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
          {tab === 0 ? (
            <div className="metrics">
              {metrics.map(([label, value], i) => (
                <button
                  className="statLink"
                  key={label}
                  onClick={() => {
                    if (i === 0) nav(1);
                    else if (i === 1) nav(2, "فعال");
                    else if (i === 2) nav(1, "همهٔ پیگیری‌ها");
                    else nav(3, "settlements");
                  }}
                >
                  <div className="row split">
                    <small>{label}</small>
                    <span className="symbol">
                      {i === 0 ? (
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
                    {fa(value)} {i === 3 && <small>تومان</small>}
                  </b>
                </button>
              ))}
            </div>
          ) : null}
          {tab === 0 ? (
            <>
              <div className="adminPair">
                <article className="panel stack">
                  <div className="row split">
                    <h2>درآمد به تفکیک طرح</h2>
                    <button className="ghost" onClick={() => nav(3)}>
                      امور مالی <ArrowLeftIcon />
                    </button>
                  </div>
                  <div className="incomeSplit">
                    <div
                      className="incomeRing"
                      style={{
                        background: sum.income
                          ? "conic-gradient(var(--tier1) 0 " +
                            slices[0] +
                            "%, var(--tier2) 0 " +
                            (slices[0] + slices[1]) +
                            "%, var(--tier3) 0)"
                          : "var(--line)",
                      }}
                    >
                      <span>
                        <b>
                          {fa(
                            orders.filter((o) => o.paid && o.amount > 0).length,
                          )}
                        </b>
                        خرید
                      </span>
                    </div>
                    <div>
                      <strong>{money(sum.income)}</strong>
                      <small>درآمد کل دوره</small>
                      {names.map((t, i) => (
                        <div className="tierLegend" key={t}>
                          <span>
                            <i
                              aria-hidden="true"
                              style={{
                                background: "var(--tier" + (i + 1) + ")",
                              }}
                            />
                            {tiers[t]}
                          </span>
                          <b>{money(income[i])}</b>
                        </div>
                      ))}
                    </div>
                  </div>
                  <button onClick={() => nav(3, "settlements")}>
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
                  <div className="capacitySummary">
                    <b>{fa(vacant)} جای خالی</b>
                    <small>از {fa(capacity)} ظرفیت فعال</small>
                    {capacity > 0 && (
                      <progress
                        value={capacity - vacant}
                        max={capacity}
                        aria-label="ظرفیت تکمیل‌شدهٔ مشاوران"
                      />
                    )}
                  </div>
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
              <Office data={data} tab={tab} />
              <div className="panel">
                <h2>عملکرد ۳۰ روز گذشته</h2>
                <div className="adminHistory">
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
                      }
                      <b>{fa(v)}</b>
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
                    {tabs[tab]} <span role="status">{fa(n)} مورد</span>
                  </h2>
                  {tab === 2 && (
                    <button
                      className="primary"
                      onClick={() => edit({ kind: "coach" })}
                    >
                      افزودن مشاور
                    </button>
                  )}
                </div>
                <div className="filters">
                  <input
                    type="search"
                    aria-label="جست‌وجو"
                    placeholder={"جست‌وجو در " + tabs[tab]}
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
                </div>
                {!n ? (
                  <p>موردی پیدا نشد.</p>
                ) : (
                  <div>
                    {tab === 1
                      ? people(roster.slice(0, limit))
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
                            <span className={"chip " + (c.active ? "ok" : "")}>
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
          {action.o.requested && (
            <small>تاریخ درخواست تسویه {date(action.o.requested)}</small>
          )}
          {action.o.paid && <Invoice order={action.o} />}
          {paymentReferences(action.o).map(([label, value]) => (
            <small key={label}>
              {label} <bdi>{value}</bdi>
            </small>
          ))}
          {action.o.ref && !paymentReferences(action.o).length && (
            <small>کد پیگیری {action.o.ref}</small>
          )}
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
