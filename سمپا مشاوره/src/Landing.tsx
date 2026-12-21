import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeftIcon,
  HamburgerMenuIcon,
  CalendarIcon,
  ChatSquareIcon,
  GraphUpIcon,
  CheckCircleIcon,
  StarsIcon,
  ClockCircleIcon,
  ClipboardCheckIcon,
  CompassIcon,
  DocumentTextIcon,
  LightbulbIcon,
  MedalStarIcon,
  QuestionCircleIcon,
  RocketIcon,
  ChartSquareIcon,
  ShieldCheckIcon,
  BoltIcon,
  DiplomaIcon,
  TargetIcon,
  NotebookIcon,
  UsersGroupRoundedIcon,
  SunIcon,
  MoonIcon,
} from "@solar-icons/react/bold-duotone";
import { Brand, api, fa } from "./ui";
import { useTitle } from "./Experience";
import AuthPage from "./AuthPage";
import { useDisclosure } from "./Navigation";
import {
  posts,
  faqs,
  paths,
  plans,
  sharedPlanFeatures,
} from "./publicContent";

type Offer = {
  tier: string;
  amount: number;
  days: number;
  firstMonth?: number | null;
};

type AuthMode = "" | "login" | "signup";
const authFromHash = (): AuthMode =>
  typeof location === "undefined"
    ? ""
    : location.hash === "#/signup"
      ? "signup"
      : location.hash === "#/login"
        ? "login"
        : "";

const navLinks = [
  ["features", "امکانات"],
  ["advisors", "مشاوران"],
  ["experience", "تجربهٔ محصول"],
  ["plans", "طرح‌ها"],
  ["magazine", "مجله"],
] as const;

const heroTasks = [
  {
    subject: "زیست‌شناسی",
    detail: "فصل ۵ • ۲۰ تست",
    time: "۱۶:۰۰",
    done: true,
  },
  { subject: "شیمی", detail: "استوکیومتری • ۱۵ تست", time: "۱۸:۰۰", done: true },
  { subject: "ریاضی", detail: "توابع • ۲۰ تست", time: "۰۸:۰۰", done: false },
];

const weekOverview = [
  ["شنبه", 78],
  ["یک‌شنبه", 64],
  ["دوشنبه", 85],
  ["سه‌شنبه", 58],
  ["چهارشنبه", 72],
] as const;

const weekRows: [string, string, string, string][] = [
  ["شنبه", "۱۶:۰۰ تا ۱۸:۰۰", "زیست‌شناسی", "فصل ۵ • ۲۰ تست"],
  ["یک‌شنبه", "۰۸:۰۰ تا ۱۰:۰۰", "شیمی", "استوکیومتری • ۱۵ تست"],
  ["دوشنبه", "۱۶:۰۰ تا ۱۸:۰۰", "ریاضی", "توابع • ۲۰ تست"],
];

const reportBars: [string, number][] = [
  ["اجرای برنامه", 86],
  ["ساعت مطالعه", 72],
  ["تست هفته", 64],
];

const examRows: [string, number][] = [
  ["زیست‌شناسی", 76],
  ["شیمی", 64],
  ["فیزیک", 66],
  ["ریاضی", 58],
];

const journey = [
  [
    ClipboardCheckIcon,
    "ثبت اطلاعات اولیه",
    "حساب می‌سازی و پایه، رشته، هدف و ساعت‌های مطالعه‌ات را ثبت می‌کنی.",
  ],
  [
    DocumentTextIcon,
    "بررسی شرایط تحصیلی",
    "وضعیت درس‌ها، منابع و آزمون‌های پیش‌رو بررسی می‌شود تا هدف‌گذاری واقع‌بینانه باشد.",
  ],
  [
    UsersGroupRoundedIcon,
    "تخصیص مشاور متناسب",
    "مدیر مجموعه با توجه به پایه، رشته و ظرفیت، مشاور مناسب را تعیین می‌کند؛ اگر مشاور خاصی را انتخاب کرده باشی در نظر گرفته می‌شود.",
  ],
  [
    BoltIcon,
    "انتخاب و فعال‌سازی طرح",
    "پس از تعیین مشاور، طرح مناسب را انتخاب می‌کنی و پس از پرداخت، دسترسی طرح فعال می‌شود.",
  ],
  [
    CalendarIcon,
    "دریافت برنامه و شروع مسیر",
    "برنامهٔ هفتگی شخصی، اهداف روزانه و راه ارتباط با مشاور را در پنل می‌بینی.",
  ],
  [
    GraphUpIcon,
    "پایش مستمر و اصلاح برنامه",
    "هر روز گزارش می‌دهی، آزمون‌ها را تحلیل می‌کنی و برنامه بر اساس پیشرفت اصلاح می‌شود.",
  ],
] as const;

const trustItems = [
  [
    ShieldCheckIcon,
    "شرایط ارائهٔ خدمات",
    "شرایط استفاده، پرداخت، انصراف و محدودیت‌های خدمات را پیش از خرید بخوان.",
    "/terms.html",
    "مطالعهٔ شرایط استفاده",
  ],
  [
    UsersGroupRoundedIcon,
    "تغییر مشاور",
    "اگر مشاور مناسب نبود، از بخش پرونده درخواست تغییر مشاور ثبت کن؛ نتیجه در همان بخش اعلام می‌شود.",
    "/about.html",
    "راهنمای تغییر مشاور",
  ],
  [
    DocumentTextIcon,
    "حریم خصوصی داده‌ها",
    "دسترسی مشاور و مدیر به اطلاعات پرونده و روش‌های اصلاح یا حذف اطلاعات را ببین.",
    "/privacy.html",
    "سیاست حریم خصوصی",
  ],
  [
    ChatSquareIcon,
    "پشتیبانی",
    "راه‌های ارتباط با پشتیبانی و پاسخ سؤال‌های رایج دربارهٔ خدمات را ببین.",
    "/about.html",
    "دربارهٔ سمپا و پشتیبانی",
  ],
] as const;

const compareRows: { label: string; cells: string[] }[] = [
  { label: "جلسهٔ شناخت و بررسی سطح علمی", cells: ["yes", "yes", "yes"] },
  { label: "برنامهٔ هفتگی اختصاصی", cells: ["yes", "yes", "yes"] },
  { label: "اهداف روزانه و بررسی پایبندی", cells: ["yes", "yes", "yes"] },
  { label: "تحلیل نتایج آزمون", cells: ["yes", "yes", "yes"] },
  { label: "دریافت و بررسی گزارش شبانه", cells: ["yes", "yes", "yes"] },
  { label: "معرفی منابع و راهکار مطالعاتی", cells: ["yes", "yes", "yes"] },
  { label: "تماس تلفنی", cells: ["هر دو هفته", "هفتگی", "هر سه روز"] },
  {
    label: "تحلیل سؤال‌به‌سؤال غلط‌ها و نزده‌ها",
    cells: ["no", "yes", "yes"],
  },
  {
    label: "پرسش و پاسخ آنلاین مطابق شرایط خدمات",
    cells: ["no", "no", "yes"],
  },
];

const demoDays = [
  {
    key: "sat",
    label: "شنبه",
    tasks: [
      {
        id: "sat-1",
        title: "زیست‌شناسی — فصل ۵",
        detail: "۹۰ دقیقه • ۲۰ تست",
        done: true,
      },
      {
        id: "sat-2",
        title: "ریاضی — توابع",
        detail: "۶۰ دقیقه • ۱۵ تست",
        done: true,
      },
      {
        id: "sat-3",
        title: "مرور اشتباه‌های هفته",
        detail: "۳۰ دقیقه",
        done: false,
      },
    ],
  },
  {
    key: "sun",
    label: "یک‌شنبه",
    tasks: [
      {
        id: "sun-1",
        title: "شیمی — استوکیومتری",
        detail: "۹۰ دقیقه • ۱۵ تست",
        done: false,
      },
      {
        id: "sun-2",
        title: "ادبیات — آرایه‌ها",
        detail: "۴۵ دقیقه",
        done: false,
      },
    ],
  },
  {
    key: "mon",
    label: "دوشنبه",
    tasks: [
      {
        id: "mon-1",
        title: "ریاضی — توابع",
        detail: "۶۰ دقیقه • ۲۰ تست",
        done: true,
      },
      {
        id: "mon-2",
        title: "فیزیک — دینامیک",
        detail: "۶۰ دقیقه • ۱۵ تست",
        done: false,
      },
      {
        id: "mon-3",
        title: "ثبت گزارش روزانه",
        detail: "۱۰ دقیقه",
        done: true,
      },
    ],
  },
  {
    key: "tue",
    label: "سه‌شنبه",
    tasks: [
      {
        id: "tue-1",
        title: "مرور فصل ۳ شیمی",
        detail: "۴۵ دقیقه",
        done: false,
      },
      {
        id: "tue-2",
        title: "تست زمان‌دار ترکیبی",
        detail: "۳۰ دقیقه • ۲۰ تست",
        done: false,
      },
    ],
  },
  {
    key: "wed",
    label: "چهارشنبه",
    tasks: [
      {
        id: "wed-1",
        title: "زیست‌شناسی — ژنتیک",
        detail: "۶۰ دقیقه • ۱۵ تست",
        done: false,
      },
      {
        id: "wed-2",
        title: "جمع‌بندی اشتباه‌های آزمون",
        detail: "۳۰ دقیقه",
        done: false,
      },
    ],
  },
  {
    key: "thu",
    label: "پنجشنبه",
    tasks: [
      {
        id: "thu-1",
        title: "آزمون آزمایشی هفته",
        detail: "۹۰ دقیقه",
        done: false,
      },
      {
        id: "thu-2",
        title: "ثبت گزارش روزانه",
        detail: "۱۰ دقیقه",
        done: false,
      },
    ],
  },
];

type DemoTab = "planner" | "report" | "exam" | "advisor";
const demoTabs: [DemoTab, string][] = [
  ["planner", "برنامه‌ساز"],
  ["report", "گزارش عملکرد"],
  ["exam", "تحلیل آزمون"],
  ["advisor", "ارتباط با مشاور"],
];

function Playground() {
  const [tab, setTab] = useState<DemoTab>("planner");
  const [dayIndex, setDayIndex] = useState(0);
  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      demoDays.flatMap((d) => d.tasks.map((t) => [t.id, !!t.done])),
    ),
  );
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([
    {
      from: "advisor",
      text: "سلام! برنامهٔ این هفته رو دیدم. برای شیمی فصل ۳ دو جلسهٔ مرور گذاشتم.",
    },
    {
      from: "student",
      text: "ممنون. تست‌های زمان‌دار رو کدوم روز بزنم؟",
    },
    {
      from: "advisor",
      text: "سه‌شنبه بعد از مرور، ۲۰ تست زمان‌دار بزن و نتیجه رو گزارش کن.",
    },
  ]);

  const day = demoDays[dayIndex];
  const dayDone = day.tasks.filter((t) => checked[t.id]).length;
  const dayPct = Math.round((dayDone / day.tasks.length) * 100);
  const weekTotal = demoDays.reduce((n, d) => n + d.tasks.length, 0);
  const weekDone = demoDays.reduce(
    (n, d) => n + d.tasks.filter((t) => checked[t.id]).length,
    0,
  );

  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setMessages((list) => [...list, { from: "student", text }]);
    setDraft("");
  }

  return (
    <div className="lx-demo panel">
      <div
        className="lx-demo-tabs"
        role="tablist"
        aria-label="بخش‌های نسخهٔ نمایشی پنل سمپا"
      >
        {demoTabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={"lx-demo-tab-" + key}
            aria-controls="lx-demo-panel"
            aria-selected={tab === key}
            tabIndex={tab === key ? 0 : -1}
            className={tab === key ? "on" : ""}
            onClick={() => setTab(key)}
            onKeyDown={(e) => {
              const i = demoTabs.findIndex(([id]) => id === key);
              const next = (
                {
                  ArrowLeft: i + 1,
                  ArrowRight: i - 1,
                  Home: 0,
                  End: demoTabs.length - 1,
                } as Record<string, number>
              )[e.key];
              if (typeof next !== "number") return;
              e.preventDefault();
              const target =
                demoTabs[(next + demoTabs.length) % demoTabs.length][0];
              setTab(target);
              document.getElementById("lx-demo-tab-" + target)?.focus();
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        className="lx-demo-body"
        role="tabpanel"
        id="lx-demo-panel"
        aria-labelledby={"lx-demo-tab-" + tab}
        tabIndex={0}
      >
        {tab === "planner" && (
          <>
            <div className="lx-pg-head">
              <b>برنامهٔ هفتگی</b>
              <span className="lx-chip">پیشرفت هفته: {fa(weekDone)} از {fa(weekTotal)}</span>
            </div>
            <div
              className="lx-day-tabs"
              role="group"
              aria-label="انتخاب روز هفته"
            >
              {demoDays.map((d, i) => (
                <button
                  key={d.key}
                  type="button"
                  className={i === dayIndex ? "on" : ""}
                  aria-pressed={i === dayIndex}
                  onClick={() => setDayIndex(i)}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <div className="lx-pg-progress">
              <div className="lx-progress-row">
                <span>پیشرفت {day.label}</span>
                <b>{fa(dayPct)}٪</b>
              </div>
              <div
                className="lx-progress"
                role="progressbar"
                aria-label={"پیشرفت " + day.label}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={dayPct}
              >
                <span style={{ width: dayPct + "%" }} />
              </div>
              <small>
                {fa(dayDone)} از {fa(day.tasks.length)} فعالیت کامل شده است.
              </small>
            </div>
            <ul className="lx-pg-tasks">
              {day.tasks.map((t) => (
                <li key={t.id}>
                  <label
                    className={"lx-pg-task" + (checked[t.id] ? " done" : "")}
                  >
                    <input
                      type="checkbox"
                      checked={!!checked[t.id]}
                      onChange={(e) =>
                        setChecked((c) => ({
                          ...c,
                          [t.id]: e.target.checked,
                        }))
                      }
                    />
                    <span className="lx-pg-task-text">
                      <b>{t.title}</b>
                      <small>{t.detail}</small>
                    </span>
                    {checked[t.id] ? (
                      <CheckCircleIcon aria-hidden="true" />
                    ) : (
                      <ClockCircleIcon aria-hidden="true" />
                    )}
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}

        {tab === "report" && (
          <>
            <div className="lx-pg-head">
              <b>گزارش عملکرد هفته</b>
              <span className="lx-chip">هفتهٔ جاری</span>
            </div>
            <div className="lx-metrics">
              <div className="lx-metric">
                <b>{fa(28)} ساعت</b>
                <small>مطالعهٔ این هفته</small>
              </div>
              <div className="lx-metric">
                <b>{fa(420)}</b>
                <small>تست زده‌شده</small>
              </div>
              <div className="lx-metric">
                <b>
                  {fa(5)} از {fa(6)}
                </b>
                <small>روز فعال</small>
              </div>
            </div>
            <div className="lx-report">
              {reportBars.map(([label, pct]) => (
                <div className="lx-report-row" key={label}>
                  <div>
                    <span>{label}</span>
                    <b>{fa(pct)}٪</b>
                  </div>
                  <div className="lx-progress">
                    <span style={{ width: pct + "%" }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="lx-insight">
              <LightbulbIcon aria-hidden="true" />
              گزارش‌های روزانه به مشاور کمک می‌کند برنامهٔ هفتهٔ بعد را دقیق‌تر
              تنظیم کند.
            </p>
          </>
        )}

        {tab === "exam" && (
          <>
            <div className="lx-pg-head">
              <b>کارنامهٔ آزمون آزمایشی</b>
              <span className="lx-chip">نمونهٔ آزمون ۱۲</span>
            </div>
            <div className="lx-exam">
              {examRows.map(([name, pct]) => (
                <div className="lx-exam-row" key={name}>
                  <span>{name}</span>
                  <div className="lx-progress">
                    <span style={{ width: pct + "%" }} />
                  </div>
                  <b>{fa(pct)}٪</b>
                </div>
              ))}
            </div>
            <div className="lx-exam-tags">
              <span>
                <CheckCircleIcon aria-hidden="true" /> نقطهٔ قوت: زیست‌شناسی
              </span>
              <span>
                <TargetIcon aria-hidden="true" /> نیاز به مرور: ریاضی
              </span>
            </div>
            <p className="lx-insight">
              <LightbulbIcon aria-hidden="true" />
              پیشنهاد مشاور: این هفته فصل ۳ شیمی را مرور کن و ۳۰ تست زمان‌دار
              از مبحث‌های ضعیف بزن.
            </p>
          </>
        )}

        {tab === "advisor" && (
          <>
            <div className="lx-pg-head">
              <b>گفت‌وگو با مشاور</b>
              <span className="lx-chip">نمونهٔ پیام‌ها</span>
            </div>
            <div
              className="lx-chat"
              role="log"
              aria-live="polite"
              aria-label="پیام‌های نمونهٔ گفت‌وگو"
            >
              {messages.map((m, i) => (
                <div className={"lx-msg " + m.from} key={i}>
                  <span className="lx-msg-label">
                    {m.from === "advisor" ? "مشاور" : "دانش‌آموز"}
                  </span>
                  <p>{m.text}</p>
                </div>
              ))}
            </div>
            <form className="lx-chat-form" onSubmit={send}>
              <label className="lx-sr-only" htmlFor="lx-demo-msg">
                پیام نمایشی
              </label>
              <input
                id="lx-demo-msg"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="یک پیام نمونه بنویس…"
                maxLength={200}
                autoComplete="off"
              />
              <button
                className="lx-btn lx-btn-primary"
                type="submit"
                disabled={!draft.trim()}
              >
                ارسال نمایشی
              </button>
            </form>
            <small className="lx-chat-note">
              این پیام‌ها نمونه‌اند و ارسال واقعی انجام نمی‌شود.
            </small>
          </>
        )}
      </div>
    </div>
  );
}

export function Landing() {
  const [menu, toggle] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState("");
  const [dark, setDark] = useState(
    () =>
      typeof window !== "undefined" &&
      localStorage.getItem("consult.theme") === "dark",
  );
  const [offers, setOffers] = useState<Offer[]>([]);
  const [attempt, retry] = useState(0);
  const [loading, setLoading] = useState(typeof window !== "undefined");
  const [coaches, list] = useState<
    { uid: string; name: string; bio: string }[]
  >([]);
  const [unavailable, fail] = useState(false);
  const [auth, setAuth] = useState<AuthMode>(() => authFromHash());
  const disclosure = useDisclosure(menu, () => toggle(false));

  useTitle(
    auth === "login"
      ? "ورود"
      : auth === "signup"
        ? "ثبت‌نام"
        : "مشاوره و برنامه‌ریزی کنکور",
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("consult.theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    const ids = navLinks.map(([id]) => id);
    const onScroll = () => {
      setScrolled(window.scrollY > 10);
      const line = window.scrollY + 140;
      let current = "";
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top + window.scrollY <= line)
          current = id;
      }
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  useEffect(() => {
    api("offers")
      .then(setOffers)
      .catch(() => setOffers([]));
  }, []);

  useEffect(() => {
    const sync = () => setAuth(authFromHash());
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fail(false);
    api("coaches")
      .then((rows) => {
        if (!alive) return;
        list(rows);
        const coach = new URLSearchParams(location.search).get("coach");
        if (coach && rows.some((c: { uid: string }) => c.uid === coach)) {
          sessionStorage.setItem("preferred", coach);
          showAuth("signup");
        }
      })
      .catch(() => {
        if (alive) fail(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  function showAuth(mode: "login" | "signup") {
    toggle(false);
    setAuth(mode);
    const hash = mode === "signup" ? "#/signup" : "#/login";
    if (location.hash !== hash) history.pushState(null, "", hash);
    window.scrollTo(0, 0);
  }
  const go = () => showAuth("signup");
  const switchAuth = (signup: boolean) => {
    const mode = signup ? "signup" : "login";
    setAuth(mode);
    const hash = mode === "signup" ? "#/signup" : "#/login";
    if (location.hash !== hash) history.replaceState(null, "", hash);
  };
  const closeAuth = () => {
    setAuth("");
    history.pushState(null, "", location.pathname + location.search);
    window.scrollTo(0, 0);
  };

  if (auth)
    return (
      <AuthPage
        key={auth}
        mode={auth}
        onSwitch={switchAuth}
        onHome={closeAuth}
      />
    );

  const advisors = coaches
    .filter((c) => c.name.trim())
    .map((c) => ({
      uid: c.uid,
      name: c.name.includes("@")
        ? c.bio?.trim() || "مشاور سمپا"
        : c.name.trim(),
    }));

  return (
    <div className="lp2">
      <a className="lx-skip" href="#content">
        پرش به محتوای اصلی
      </a>

      <header
        id="site-header"
        className={"lx-header" + (scrolled ? " is-scrolled" : "")}
      >
        <div className="lx-container lx-header-in">
          <Brand />
          <nav className="lx-nav" aria-label="منوی اصلی">
            {navLinks.map(([id, label]) => (
              <a
                key={id}
                href={"#" + id}
                className={active === id ? "is-active" : undefined}
                aria-current={active === id ? "location" : undefined}
                onClick={() => toggle(false)}
              >
                {label}
              </a>
            ))}
            <a href="/about.html">دربارهٔ سمپا</a>
          </nav>
          <div className="lx-header-actions">
            <button
              type="button"
              className="icon lx-icon-btn lx-theme-desktop"
              aria-label="پوستهٔ تیره"
              aria-pressed={dark}
              title={dark ? "تغییر به حالت روشن" : "تغییر به حالت تیره"}
              onClick={() => setDark((v) => !v)}
            >
              {dark ? <SunIcon aria-hidden="true" /> : <MoonIcon aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="lx-btn lx-btn-quiet lx-login-desktop"
              onClick={() => showAuth("login")}
            >
              ورود به پنل
            </button>
            <button
              type="button"
              className="lx-btn lx-btn-primary lx-header-cta"
              onClick={go}
            >
              شروع مشاوره <ArrowLeftIcon aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon lx-menu-btn"
              aria-label="منوی اصلی"
              {...disclosure.button}
              onClick={() => toggle(!menu)}
            >
              <HamburgerMenuIcon aria-hidden="true" />
            </button>
          </div>
          {menu && (
            <div
              {...disclosure.panel}
              className="lx-mobile-panel"
              role="navigation"
              aria-label="منوی اصلی موبایل"
            >
              {navLinks.map(([id, label]) => (
                <a key={id} href={"#" + id} onClick={() => toggle(false)}>
                  {label}
                  <ArrowLeftIcon aria-hidden="true" />
                </a>
              ))}
              <a href="#trust" onClick={() => toggle(false)}>
                اعتماد و شفافیت
                <ArrowLeftIcon aria-hidden="true" />
              </a>
              <a href="#faq" onClick={() => toggle(false)}>
                سؤال‌های پرتکرار
                <ArrowLeftIcon aria-hidden="true" />
              </a>
              <a href="/about.html" onClick={() => toggle(false)}>
                دربارهٔ سمپا
                <ArrowLeftIcon aria-hidden="true" />
              </a>
              <div className="lx-mobile-actions">
                <button
                  type="button"
                  className="lx-btn lx-btn-ghost"
                  aria-pressed={dark}
                  onClick={() => setDark((v) => !v)}
                >
                  {dark ? <SunIcon aria-hidden="true" /> : <MoonIcon aria-hidden="true" />}
                  {dark ? "حالت روشن" : "حالت تیره"}
                </button>
                <button
                  type="button"
                  className="lx-btn lx-btn-quiet"
                  onClick={() => showAuth("login")}
                >
                  ورود به پنل
                </button>
                <button
                  type="button"
                  className="lx-btn lx-btn-primary"
                  onClick={go}
                >
                  شروع مشاوره <ArrowLeftIcon aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <main id="content" tabIndex={-1}>
        {/* Hero */}
        <section className="lx-hero" aria-labelledby="lx-hero-title">
          <div className="lx-container lx-hero-grid">
            <div className="lx-hero-copy">
              <span className="lx-eyebrow lx-rise">
                <StarsIcon aria-hidden="true" />
                مشاوره تحصیلی، تخصصی‌تر.
              </span>
              <h1 id="lx-hero-title" className="lx-rise lx-d1">
                فقط برنامه نگیر؛
                <br />
                <em>مسیرت</em> رو بساز.
              </h1>
              <p className="lx-lead lx-rise lx-d2">
                با مشاور اختصاصی، برنامه‌ریزی شخصی‌سازی‌شده و ابزارهای هوشمند
                مدیریت تحصیلی، مسیر پیشرفتت رو دقیق‌تر دنبال کن.
              </p>
              <div className="lx-hero-actions lx-rise lx-d3">
                <button
                  type="button"
                  className="lx-btn lx-btn-primary lx-btn-lg"
                  onClick={go}
                >
                  شروع مشاوره <ArrowLeftIcon aria-hidden="true" />
                </button>
                <a className="lx-btn lx-btn-ghost lx-btn-lg" href="#experience">
                  تجربه پنل سمپا
                </a>
              </div>
              <p className="lx-micro lx-rise lx-d3">
                با امکانات سمپا آشنا شو و متناسب با نیازت تصمیم بگیر.
              </p>
              <ul className="lx-hero-points lx-rise lx-d4">
                <li>
                  <CheckCircleIcon aria-hidden="true" /> مشاور اختصاصی
                </li>
                <li>
                  <CheckCircleIcon aria-hidden="true" /> برنامهٔ شخصی
                </li>
                <li>
                  <CheckCircleIcon aria-hidden="true" /> تحلیل آزمون
                </li>
              </ul>
            </div>

            <figure className="lx-hero-visual lx-rise lx-d2">
              <div className="lx-hero-mascot" aria-hidden="true">
                <span className="lx-hero-blob" />
                <img
                  src="/mentor.webp"
                  alt=""
                  width="800"
                  height="800"
                  decoding="async"
                />
              </div>
              <div className="lx-hero-card lx-hero-today">
                <div className="lx-card-top">
                  <span className="lx-ic">
                    <ClipboardCheckIcon aria-hidden="true" />
                  </span>
                  <b>برنامهٔ امروز</b>
                  <span className="lx-chip">{fa(2)} از {fa(3)}</span>
                </div>
                <div className="lx-progress">
                  <span style={{ width: "67%" }} />
                </div>
                <ul className="lx-hero-tasks">
                  {heroTasks.map((t) => (
                    <li key={t.subject}>
                      {t.done ? (
                        <CheckCircleIcon aria-hidden="true" />
                      ) : (
                        <ClockCircleIcon aria-hidden="true" />
                      )}
                      <div>
                        <b>{t.subject}</b>
                        <small>{t.detail}</small>
                      </div>
                      <small dir="ltr">{t.time}</small>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lx-hero-card lx-hero-chart">
                <div className="lx-card-top">
                  <span className="lx-ic">
                    <GraphUpIcon aria-hidden="true" />
                  </span>
                  <b>پیشرفت هفته</b>
                </div>
                <div className="lx-mini-bars" aria-hidden="true">
                  {weekOverview.map(([day, value]) => (
                    <span key={day} style={{ height: value + "%" }} />
                  ))}
                </div>
                <small>روند اجرای برنامه در روزهای هفته</small>
              </div>
              <div className="lx-hero-card lx-hero-note">
                <div className="lx-card-top">
                  <span className="lx-ic">
                    <ChatSquareIcon aria-hidden="true" />
                  </span>
                  <b>بازخورد مشاور</b>
                </div>
                <p>
                  برنامهٔ این هفته رو دیدم. تمرکز این چند روز روی مرور فصل ۳ شیمی
                  و تست زمان‌دار باشه.
                </p>
              </div>
              <figcaption className="lx-demo-badge">
                نمای نمایشی از پنل دانش‌آموز
              </figcaption>
            </figure>
          </div>
        </section>

        {/* Value proposition */}
        <section
          className="lx-section"
          id="features"
          aria-labelledby="lx-features-title"
        >
          <div className="lx-container">
            <div className="lx-section-head">
              <span className="lx-eyebrow">
                <CompassIcon aria-hidden="true" />
                چرا سمپا
              </span>
              <h2 id="lx-features-title">مشاوره، فراتر از یک برنامه هفتگی.</h2>
              <p>
                سمپا فقط یک برنامهٔ درسی نیست؛ مشاور اختصاصی، ابزارهای پیگیری و
                تحلیل، در یک پروندهٔ شخصی کنار هم قرار می‌گیرند تا هر هفته
                دقیق‌تر از هفتهٔ قبل پیش بروی.
              </p>
            </div>
            <div className="lx-bento">
              <article className="lx-bento-card lx-bento-plan">
                <div className="lx-bento-copy">
                  <span className="lx-bento-icon">
                    <CalendarIcon aria-hidden="true" />
                  </span>
                  <h3>برنامه‌ریزی اختصاصی</h3>
                  <p>
                    ساعت کلاس، زمان استراحت و هدفت را کنار هم می‌گذاریم تا
                    برنامه‌ای واقع‌بینانه داشته باشی و اهداف روزانه‌ات را قدم‌به‌قدم
                    کامل کنی.
                  </p>
                </div>
                <div className="lx-mock lx-mock-week" aria-hidden="true">
                  <div className="lx-mock-head">
                    <b>برنامهٔ هفته</b>
                    <span className="lx-chip">اهداف روزانه</span>
                  </div>
                  {weekRows.map(([day, time, subject, topic]) => (
                    <div className="lx-mock-row" key={day}>
                      <span className="lx-mock-day">{day}</span>
                      <div>
                        <b>{subject}</b>
                        <small>{topic}</small>
                      </div>
                      <small dir="ltr">{time}</small>
                    </div>
                  ))}
                </div>
              </article>

              <article className="lx-bento-card lx-bento-analysis">
                <div className="lx-bento-copy">
                  <span className="lx-bento-icon">
                    <ChartSquareIcon aria-hidden="true" />
                  </span>
                  <h3>تحلیل و پایش عملکرد</h3>
                  <p>
                    روند مطالعه، درصد اجرای برنامه و نتیجهٔ آزمون‌ها را ببین؛
                    مشاور بر اساس همین داده‌ها برنامهٔ بعد را اصلاح می‌کند.
                  </p>
                </div>
                <div className="lx-mock lx-mock-exam" aria-hidden="true">
                  <div className="lx-mock-head">
                    <b>کارنامهٔ آزمون</b>
                    <span className="lx-chip">نمای نمایشی</span>
                  </div>
                  {examRows.slice(0, 3).map(([name, pct]) => (
                    <div className="lx-exam-row" key={name}>
                      <span>{name}</span>
                      <div className="lx-progress">
                        <span style={{ width: pct + "%" }} />
                      </div>
                      <b>{fa(pct)}٪</b>
                    </div>
                  ))}
                </div>
              </article>

              <article className="lx-bento-card lx-bento-advisor">
                <div className="lx-bento-copy">
                  <span className="lx-bento-icon">
                    <ChatSquareIcon aria-hidden="true" />
                  </span>
                  <h3>ارتباط مستمر با مشاور</h3>
                  <p>
                    گزارش روزانه‌ات را ثبت می‌کنی، مشاور آن را می‌بیند و بازخورد
                    می‌دهد؛ گفت‌وگوی مستقیم هم در همان پرونده در دسترس است.
                  </p>
                </div>
                <div className="lx-mock lx-mock-chat" aria-hidden="true">
                  <div className="lx-msg advisor">
                    <span className="lx-msg-label">مشاور</span>
                    <p>
                      امروز تمرکزت روی مرور ژنتیک باشه؛ فردا تست زمان‌دار می‌زنیم.
                    </p>
                  </div>
                  <div className="lx-msg student">
                    <span className="lx-msg-label">دانش‌آموز</span>
                    <p>ثبت شد. گزارش امروز رو تا شب می‌فرستم.</p>
                  </div>
                  <div className="lx-mock-report">
                    <NotebookIcon aria-hidden="true" />
                    <div>
                      <b>گزارش روزانه ثبت شد</b>
                      <small>۹۰ دقیقه مطالعه • ۲۰ تست</small>
                    </div>
                    <CheckCircleIcon aria-hidden="true" />
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Advisors */}
        <section
          className="lx-section lx-section-alt"
          id="advisors"
          aria-labelledby="lx-advisors-title"
        >
          <div className="lx-container">
            <div className="lx-section-head">
              <span className="lx-eyebrow">
                <MedalStarIcon aria-hidden="true" />
                تیم مشاوره
              </span>
              <h2 id="lx-advisors-title">مشاوران سمپا</h2>
              <p>
                مشاور موردنظرت را در فرم درخواست انتخاب کن؛ تخصیص نهایی با توجه
                به پایه، رشته و ظرفیت مشاورها انجام می‌شود.
              </p>
            </div>
            {loading ? (
              <div
                className="lx-advisors"
                role="status"
                aria-live="polite"
                aria-label="در حال دریافت فهرست مشاوران"
              >
                {[0, 1, 2, 3].map((i) => (
                  <div className="lx-advisor-card lx-skeleton" key={i}>
                    <span className="lx-skeleton-avatar" />
                    <span className="lx-skeleton-line" />
                    <span className="lx-skeleton-line short" />
                  </div>
                ))}
                <span className="lx-sr-only">در حال دریافت فهرست مشاوران…</span>
              </div>
            ) : advisors.length ? (
              <div className="lx-advisors">
                {advisors.map((c) => (
                  <article className="lx-advisor-card" key={c.uid}>
                    <span className="lx-avatar" aria-hidden="true">
                      {c.name.trim().slice(0, 1)}
                    </span>
                    <h3>{c.name}</h3>
                    <p className="lx-advisor-role">مشاور سمپا</p>
                    <button
                      type="button"
                      className="lx-btn lx-btn-soft"
                      onClick={() => {
                        sessionStorage.setItem("preferred", c.uid);
                        go();
                      }}
                    >
                      انتخاب در درخواست
                      <ArrowLeftIcon aria-hidden="true" />
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <div className="lx-empty">
                <div>
                  <h3>
                    {unavailable
                      ? "فهرست مشاوران الان در دسترس نیست."
                      : "مشاور مناسب پایه و رشته‌ات را برایت انتخاب می‌کنیم."}
                  </h3>
                  <p>
                    {unavailable
                      ? "دوباره تلاش کن یا بدون انتخاب مشاور درخواستت را بفرست."
                      : "درخواستت را ثبت کن؛ با دانستن پایه، رشته و هدفت، مشاور مناسب معرفی می‌شود."}
                  </p>
                </div>
                <div className="lx-empty-actions">
                  {unavailable && (
                    <button
                      type="button"
                      className="lx-btn lx-btn-ghost"
                      onClick={() => retry((n) => n + 1)}
                    >
                      تلاش دوباره
                    </button>
                  )}
                  <button
                    type="button"
                    className="lx-btn lx-btn-primary"
                    onClick={go}
                  >
                    ثبت درخواست <ArrowLeftIcon aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Interactive product experience */}
        <section
          className="lx-section"
          id="experience"
          aria-labelledby="lx-experience-title"
        >
          <div className="lx-container">
            <div className="lx-section-head">
              <span className="lx-eyebrow">
                <DocumentTextIcon aria-hidden="true" />
                تجربهٔ محصول
              </span>
              <h2 id="lx-experience-title">
                قبل از شروع، سمپا رو تجربه کن.
              </h2>
              <p>
                بخشی از امکانات پنل دانش‌آموز را همین‌جا امتحان کن. این بخش یک
                نسخهٔ نمایشی است و داده‌های آن واقعی نیستند.
              </p>
            </div>
            <p className="lx-demo-note">
              <StarsIcon aria-hidden="true" />
              نسخهٔ نمایشی: تغییرات این بخش فقط در همین صفحه می‌ماند و در پروندهٔ
              واقعی ذخیره نمی‌شود.
            </p>
            <Playground />
          </div>
        </section>

        {/* Student journey */}
        <section
          className="lx-section lx-section-alt"
          id="journey"
          aria-labelledby="lx-journey-title"
        >
          <div className="lx-container">
            <div className="lx-section-head">
              <span className="lx-eyebrow">
                <RocketIcon aria-hidden="true" />
                مسیر شروع
              </span>
              <h2 id="lx-journey-title">شروع مسیرت با سمپا، ساده‌ست.</h2>
              <p>
                از ثبت اطلاعات تا پایش مستمر برنامه، شش قدم روشن پیش رو داری.
              </p>
            </div>
            <ol className="lx-journey">
              {journey.map(([Icon, title, desc], i) => (
                <li key={title}>
                  <span className="lx-journey-num">{fa(i + 1)}</span>
                  <span className="lx-journey-icon">
                    <Icon aria-hidden="true" />
                  </span>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Plans & pricing */}
        <section
          className="lx-section"
          id="plans"
          aria-labelledby="lx-plans-title"
        >
          <div className="lx-container">
            <div className="lx-section-head">
              <span className="lx-eyebrow">
                <BoltIcon aria-hidden="true" />
                طرح‌های مشاوره
              </span>
              <h2 id="lx-plans-title">طرحی که با شرایطت جور باشه</h2>
              <p>
                خدمات مشترک همهٔ طرح‌ها یکسان است؛ تفاوت در شدت همراهی و عمق
                تحلیل آزمون است.{" "}
                <a href="/plans.html">جزئیات طرح‌ها و شرایط شروع</a>
              </p>
            </div>

            <div className="lx-shared">
              <h3>امکانات مشترک همهٔ طرح‌ها</h3>
              <ul>
                {sharedPlanFeatures.map((f) => (
                  <li key={f}>
                    <CheckCircleIcon aria-hidden="true" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>

            <div className="lx-plans">
              {plans.map((p) => {
                const offer = offers.find((o) => o.tier === p.tier);
                const featured = p.tier === "smart";
                return (
                  <article
                    key={p.tier}
                    className={
                      "lx-plan" + (featured ? " is-featured" : "")
                    }
                  >
                    <div className="lx-plan-head">
                      <h3>{p.name}</h3>
                      {featured && (
                        <span className="lx-plan-badge">پیشنهاد سمپا</span>
                      )}
                    </div>
                    <p className="lx-plan-desc">{p.desc}</p>
                    <div className="lx-plan-price">
                      {offer ? (
                        <>
                          <small>
                            {offer.firstMonth
                              ? "شهریهٔ ماه اول"
                              : "هزینهٔ طرح"}
                          </small>
                          <strong>
                            {fa(offer.firstMonth ?? offer.amount)}
                            <span> تومان</span>
                          </strong>
                          {offer.firstMonth && (
                            <small className="lx-plan-renew">
                              تمدید: {fa(offer.amount)} تومان
                            </small>
                          )}
                          <small className="lx-plan-days">
                            اعتبار: {fa(offer.days)} روز
                          </small>
                        </>
                      ) : (
                        <>
                          <strong>قیمت اعلام نشده</strong>
                          <small>
                            برای اطلاع از قیمت با پشتیبانی در ارتباط باش.
                          </small>
                        </>
                      )}
                    </div>
                    <div className="lx-plan-call">
                      <ClockCircleIcon aria-hidden="true" />
                      {p.call}
                    </div>
                    {p.extras.length > 0 && (
                      <div className="lx-plan-extras">
                        <b>
                          {p.tier === "smart"
                            ? "علاوه بر امکانات همراه پایه"
                            : "علاوه بر امکانات همراه آزمون"}
                        </b>
                        <ul>
                          {p.extras.map((x) => (
                            <li key={x}>
                              <CheckCircleIcon aria-hidden="true" />
                              {x}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {offer ? (
                      <button
                        type="button"
                        className="lx-btn lx-btn-primary lx-plan-cta"
                        onClick={() => {
                          sessionStorage.setItem("sampa.selectedOffer", p.tier);
                          showAuth("signup");
                        }}
                      >
                        انتخاب طرح <ArrowLeftIcon aria-hidden="true" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="lx-btn lx-btn-soft lx-plan-cta"
                        onClick={go}
                      >
                        ثبت درخواست مشاوره
                        <ArrowLeftIcon aria-hidden="true" />
                      </button>
                    )}
                    <details className="lx-plan-more">
                      <summary>فهرست کامل امکانات</summary>
                      <ul>
                        {p.features.map((f) => (
                          <li key={f}>
                            <CheckCircleIcon aria-hidden="true" />
                            {f}
                          </li>
                        ))}
                      </ul>
                    </details>
                    <a className="lx-plan-link" href="/plans.html">
                      جزئیات و شرایط طرح
                    </a>
                  </article>
                );
              })}
            </div>

            <div className="lx-table-wrap">
              <h3>مقایسهٔ سریع طرح‌ها</h3>
              <table className="lx-compare">
                <caption className="lx-sr-only">
                  مقایسهٔ امکانات طرح‌های ماهانهٔ سمپا مشاوره
                </caption>
                <thead>
                  <tr>
                    <th scope="col">ویژگی</th>
                    {plans.map((p) => (
                      <th scope="col" key={p.tier}>
                        {p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {compareRows.map((row) => (
                    <tr key={row.label}>
                      <th scope="row">{row.label}</th>
                      {row.cells.map((c, i) => (
                        <td key={i}>
                          {c === "yes" ? (
                            <>
                              <CheckCircleIcon
                                className="lx-yes"
                                aria-hidden="true"
                              />
                              <span className="lx-sr-only">دارد</span>
                            </>
                          ) : c === "no" ? (
                            <>
                              <span className="lx-no" aria-hidden="true">
                                —
                              </span>
                              <span className="lx-sr-only">ندارد</span>
                            </>
                          ) : (
                            c
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="lx-table-note">
                تحلیل سؤال‌به‌سؤال و پرسش و پاسخ آنلاین مطابق شرایط خدمات ارائه
                می‌شوند. جزئیات کامل در صفحهٔ طرح‌ها و شرایط استفاده آمده است.
              </p>
            </div>
          </div>
        </section>

        {/* Trust & transparency */}
        <section
          className="lx-section lx-section-alt"
          id="trust"
          aria-labelledby="lx-trust-title"
        >
          <div className="lx-container">
            <div className="lx-section-head">
              <span className="lx-eyebrow">
                <ShieldCheckIcon aria-hidden="true" />
                اعتماد و شفافیت
              </span>
              <h2 id="lx-trust-title">شفاف، قبل از خرید</h2>
              <p>
                به‌جای ادعاهای تبلیغاتی، مسیر خدمات، شرایط و حقوق خودت را از
                منابع رسمی سمپا ببین.
              </p>
            </div>
            <div className="lx-trust">
              {trustItems.map(([Icon, title, desc, href, cta]) => (
                <article className="lx-trust-card" key={title}>
                  <span className="lx-bento-icon">
                    <Icon aria-hidden="true" />
                  </span>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                  <a href={href}>
                    {cta} <ArrowLeftIcon aria-hidden="true" />
                  </a>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Magazine */}
        <section
          className="lx-section"
          id="magazine"
          aria-labelledby="lx-magazine-title"
        >
          <div className="lx-container">
            <div className="lx-section-head">
              <span className="lx-eyebrow">
                <DiplomaIcon aria-hidden="true" />
                مجلهٔ سمپا
              </span>
              <h2 id="lx-magazine-title">علمی‌تر یاد بگیر.</h2>
              <p>
                نکته‌های کاربردی مطالعه، انتخاب منابع و تحلیل آزمون برای اینکه
                بین آزمون‌ها گیج نشوی.
              </p>
            </div>
            <div className="lx-articles">
              {posts.map(([title, lead, category, minutes], i) => (
                <article className="lx-article" key={title}>
                  <div className="lx-article-meta">
                    <span className="lx-chip">{category}</span>
                    <small>
                      <ClockCircleIcon aria-hidden="true" />
                      {minutes}
                    </small>
                  </div>
                  <h3>
                    <a href={"/" + paths[i] + ".html"}>{title}</a>
                  </h3>
                  <p>{lead}</p>
                  <a
                    className="lx-article-link"
                    href={"/" + paths[i] + ".html"}
                    aria-label={"مطالعهٔ مقالهٔ " + title}
                  >
                    مطالعهٔ مقاله <ArrowLeftIcon aria-hidden="true" />
                  </a>
                </article>
              ))}
            </div>
            <div className="lx-section-foot">
              <a className="lx-btn lx-btn-ghost" href="/guides.html">
                همهٔ مقالات مجلهٔ سمپا
                <ArrowLeftIcon aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section
          className="lx-section lx-section-alt"
          id="faq"
          aria-labelledby="lx-faq-title"
        >
          <div className="lx-container lx-faq-wrap">
            <div className="lx-section-head">
              <span className="lx-eyebrow">
                <QuestionCircleIcon aria-hidden="true" />
                سؤال‌های پرتکرار
              </span>
              <h2 id="lx-faq-title">هر چیزی که قبل از شروع خوبه بدونی</h2>
              <p>
                اگر جواب سوالت را اینجا پیدا نکردی، حساب بساز و در پنل با مشاور
                در میان بگذار یا به صفحهٔ پشتیبانی سر بزن.
              </p>
            </div>
            <div className="lx-faq">
              {faqs.map(([q, a]) => (
                <details key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="lx-cta" aria-labelledby="lx-cta-title">
          <div className="lx-container lx-cta-in">
            <div className="lx-cta-copy">
              <span className="lx-eyebrow lx-eyebrow-light">
                <ShieldCheckIcon aria-hidden="true" />
                شروع امن و مطمئن
              </span>
              <h2 id="lx-cta-title">از امروز، اصولی‌تر پیش برو.</h2>
              <p>
                با یک مسیر مشخص، برنامه اختصاصی و همراهی مشاور، برای هدفت آماده
                شو.
              </p>
              <div className="lx-cta-actions">
                <button
                  type="button"
                  className="lx-btn lx-btn-lime lx-btn-lg"
                  onClick={go}
                >
                  شروع مسیر با سمپا <ArrowLeftIcon aria-hidden="true" />
                </button>
                <a className="lx-btn lx-btn-outline-light lx-btn-lg" href="#plans">
                  مشاهده پلن‌های مشاوره
                </a>
              </div>
            </div>
            <div className="lx-cta-mascot" aria-hidden="true">
              <img
                src="/mentor.webp"
                alt=""
                width="800"
                height="800"
                loading="lazy"
                decoding="async"
              />
            </div>
          </div>
        </section>
      </main>

      <footer className="lx-footer">
        <div className="lx-container lx-footer-grid">
          <div className="lx-footer-brand">
            <Brand />
            <p>
              سمپا مشاوره؛ مشاورهٔ تحصیلی همراه با برنامه‌ریزی شخصی، گزارش روزانه
              و تحلیل آزمون برای دانش‌آموزان کنکور.
            </p>
            <a
              className="lx-instagram"
              href="https://instagram.com/sampastudy"
              target="_blank"
              rel="noopener noreferrer"
            >
              اینستاگرام سمپا: sampastudy ↗
            </a>
          </div>
          <div>
            <h3>خدمات</h3>
            <a href="#features">امکانات سمپا</a>
            <a href="#advisors">مشاوران</a>
            <a href="#plans">طرح‌های مشاوره</a>
            <a href="#journey">مسیر شروع</a>
          </div>
          <div>
            <h3>راهنما</h3>
            <a href="/guides.html">مجلهٔ سمپا</a>
            <a href="/consulting.html">راهنمای مشاورهٔ تحصیلی</a>
            <a href="/daily-study.html">هدف مطالعهٔ روزانه</a>
            <a href="/plans.html">جزئیات طرح‌ها</a>
          </div>
          <div>
            <h3>دسترسی</h3>
            <button
              type="button"
              className="lx-link"
              onClick={() => showAuth("login")}
            >
              ورود به پنل
            </button>
            <button type="button" className="lx-link" onClick={go}>
              ثبت‌نام و درخواست
            </button>
            <a href="/about.html">درباره و پشتیبانی</a>
            <a href="/terms.html">شرایط استفاده و انصراف</a>
            <a href="/privacy.html">حریم خصوصی</a>
            <a href="https://sampanote.ir">سمپا نوت ↗</a>
          </div>
        </div>
        <div className="lx-container lx-footer-bottom">
          <small>© {fa(1405)} سمپا مشاوره</small>
          <span
            className="lp-enamad"
            dangerouslySetInnerHTML={{
              __html: `<a referrerpolicy='origin' target='_blank' href='https://trustseal.enamad.ir/?id=9400097&Code=jPnd9ovlThYBfBO2PrDAn176w64iVfCD'><img referrerpolicy='origin' src='https://trustseal.enamad.ir/logo.aspx?id=9400097&Code=jPnd9ovlThYBfBO2PrDAn176w64iVfCD' alt='' style='cursor:pointer' code='jPnd9ovlThYBfBO2PrDAn176w64iVfCD'></a>`,
            }}
          />
          <a className="lx-footer-up" href="#site-header">
            بازگشت به بالای صفحه ↑
          </a>
        </div>
      </footer>
    </div>
  );
}
