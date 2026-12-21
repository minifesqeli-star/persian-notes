import { useEffect, useState } from "react";
import {
  ArrowLeftIcon,
  HamburgerMenuIcon,
  CalendarIcon,
  ChatSquareIcon,
  GraphUpIcon,
  CheckCircleIcon,
  StarsIcon,
  Book2Icon,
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
} from "@solar-icons/react/bold-duotone";
import { Brand, Theme, api, fa } from "./ui";
import { useTitle } from "./Experience";
import AuthPage from "./AuthPage";
import { useDisclosure } from "./Navigation";

const tools = [
  [
    CalendarIcon,
    "برنامهٔ شخصی هفتگی",
    "ساعت کلاس، زمان استراحت و هدفت رو کنار هم می‌ذاریم تا برنامه‌ات واقع‌بینانه و قابل اجرا باشه.",
    "برنامه‌ریزی",
  ],
  [
    ChatSquareIcon,
    "پیگیری روزانه",
    "زمان مطالعه و تعداد تست‌هات رو ثبت کن. مشاورت گزارش رو می‌بینه و هر روز باهات در ارتباطه.",
    "پیگیری",
  ],
  [
    GraphUpIcon,
    "تحلیل آزمون",
    "با بررسی پاسخ‌ها و مبحث‌های هر آزمون، برای مرور و تمرین هفتهٔ بعد تصمیم درست بگیر.",
    "تحلیل",
  ],
  [
    StarsIcon,
    "آزمون‌های آمادگی",
    "در طرح پیشنهادی همراه نزدیک، برگزاری آزمون به وضعیت مجوز و آماده شدن سؤال‌های مجاز بستگی داره.",
    "ارزیابی",
  ],
  [
    Book2Icon,
    "مرور و جمع‌بندی",
    "برای هر مبحث، زمان مرور مشخص می‌کنیم تا مطالب مهم قبل از آزمون از ذهنت نرن.",
    "مرور",
  ],
  [
    ChartSquareIcon,
    "گزارش پیشرفت",
    "روند مطالعه، درصد اجرای برنامه و رشدت رو در یک نگاه ببین و هدف هفتهٔ بعد رو مشخص کن.",
    "گزارش",
  ],
] as const;

const steps = [
  [
    "درخواستت رو ثبت کن",
    "پایه، رشته، هدف و زمان‌هایی که می‌تونی درس بخونی رو در فرم کوتاه درخواست بنویس.",
  ],
  [
    "مشاورت رو بشناس",
    "مشاور مناسب پایه و رشته‌ات درخواستت رو بررسی می‌کنه و برای هدف‌گذاری باهات صحبت می‌کنه.",
  ],
  [
    "برنامهٔ اختصاصی بگیر",
    "بر اساس ساعت‌های آزاد، وضعیت درسی و آزمون‌های پیش‌رو، برنامهٔ هفتگی شخصی‌ات آماده می‌شه.",
  ],
  [
    "پیگیری کن و اصلاح کن",
    "هر روز گزارش بده، هر آزمون رو تحلیل کن و هفته‌به‌هفته مسیرت رو دقیق‌تر کن.",
  ],
] as const;

const weekRows: [string, string, string, string][] = [
  ["شنبه", "۱۶:۰۰ تا ۱۸:۰۰", "زیست‌شناسی", "فصل ۵ • ۲۰ تست"],
  ["یک‌شنبه", "۰۸:۰۰ تا ۱۰:۰۰", "شیمی", "استوکیومتری • ۱۵ تست"],
  ["دوشنبه", "۱۶:۰۰ تا ۱۸:۰۰", "ریاضی", "توابع • ۲۰ تست"],
  ["سه‌شنبه", "۱۰:۰۰ تا ۱۲:۰۰", "فیزیک", "دینامیک • ۱۵ تست"],
  ["چهارشنبه", "۱۶:۰۰ تا ۱۷:۳۰", "مرور و جمع‌بندی", "اشتباه‌های هفته"],
];

const examRows: [string, number][] = [
  ["زیست‌شناسی", 76],
  ["شیمی", 64],
  ["ریاضی", 58],
  ["فیزیک", 66],
];

const reportRows: [string, number][] = [
  ["اجرای برنامه", 86],
  ["ساعت مطالعه", 72],
  ["تست هفته", 64],
];

import { posts, faqs, paths, plans } from "./publicContent";
type Tab = "week" | "exam" | "report";
const tabs: [Tab, string][] = [
  ["week", "برنامهٔ هفتگی"],
  ["exam", "تحلیل آزمون"],
  ["report", "گزارش مطالعه"],
];

type AuthMode = "" | "login" | "signup";
const authFromHash = (): AuthMode =>
  typeof location === "undefined"
    ? ""
    : location.hash === "#/signup"
      ? "signup"
      : location.hash === "#/login"
        ? "login"
        : "";

const sections = [
  ["services", "خدمات"],
  ["how", "مسیر مشاوره"],
  ["preview", "پنل دانش‌آموز"],
  ["coaches", "انتخاب مشاور"],
  ["plans", "طرح‌ها"],
  ["faq", "سوال‌ها"],
];
export function Landing() {
  const [menu, toggle] = useState(false);
  const [offers, setOffers] = useState<
    { tier: string; amount: number; days: number; firstMonth?: number | null }[]
  >([]);
  useEffect(() => {
    api("offers")
      .then(setOffers)
      .catch(() => setOffers([]));
  }, []);
  const [attempt, retry] = useState(0);
  const [loading, setLoading] = useState(typeof window !== "undefined");
  const links = sections.map(([key, text]) => (
    <a key={key} href={"#" + key} onClick={() => toggle(false)}>
      {text}
      <ArrowLeftIcon aria-hidden="true" />
    </a>
  ));
  const disclosure = useDisclosure(menu, () => toggle(false));
  const [auth, setAuth] = useState<AuthMode>(() => authFromHash()),
    [tab, setTab] = useState<Tab>("week"),
    [coaches, list] = useState<{ uid: string; name: string; bio: string }[]>(
      [],
    ),
    [unavailable, fail] = useState(false);
  useTitle(
    auth === "login"
      ? "ورود"
      : auth === "signup"
        ? "ثبت‌نام"
        : "مشاوره و برنامه‌ریزی کنکور",
  );
  useEffect(() => {
    const sync = () => setAuth(authFromHash());
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);
  const showAuth = (mode: "login" | "signup") => {
    toggle(false);
    setAuth(mode);
    const hash = mode === "signup" ? "#/signup" : "#/login";
    if (location.hash !== hash) history.pushState(null, "", hash);
    window.scrollTo(0, 0);
  };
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
  useEffect(() => {
    let active = true;
    setLoading(true);
    fail(false);
    api("coaches")
      .then((rows) => {
        if (!active) return;
        list(rows);
        const coach = new URLSearchParams(location.search).get("coach");
        if (coach && rows.some((c: { uid: string }) => c.uid === coach)) {
          sessionStorage.setItem("preferred", coach);
          showAuth("signup");
        }
      })
      .catch(() => {
        if (active) fail(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  const go = () => showAuth("signup");
  if (auth)
    return (
      <AuthPage
        key={auth}
        mode={auth}
        onSwitch={switchAuth}
        onHome={closeAuth}
      />
    );
  return (
    <div className="landing">
      <header id="site-header" className="lp-header">
        <div className="wrap lp-header-in">
          <Brand />
          <nav aria-label="منوی اصلی">{links} </nav>
          <div className="row">
            <Theme />
            <button
              type="button"
              className="menuOpen icon"
              aria-label="منوی اصلی"
              {...disclosure.button}
              onClick={() => toggle(!menu)}
            >
              <HamburgerMenuIcon />
            </button>
            {menu && (
              <div
                {...disclosure.panel}
                className="sectionLinks siteLinks"
                role="navigation"
                aria-label="منوی اصلی"
              >
                {links}
                <a href="/sample.html">
                  نمونه برنامه <ArrowLeftIcon />
                </a>
                <a href="/guides.html">
                  مجلهٔ سمپا <ArrowLeftIcon />
                </a>
                <a href="/about.html">
                  پشتیبانی <ArrowLeftIcon />
                </a>
                <button type="button" className="primary" onClick={go}>
                  درخواست مشاوره <ArrowLeftIcon />
                </button>
              </div>
            )}
            <button className="ink" onClick={() => showAuth("login")}>
              ورود و ثبت‌نام
            </button>
          </div>
        </div>
      </header>
      <main className="wrap" id="content" tabIndex={-1}>
        <section className="hero lp-hero">
          <article>
            <span className="kicker">
              <StarsIcon />
              مشاوره و برنامه‌ریزی کنکور
            </span>
            <h1>
              هر روز یک قدم
              <br />
              نزدیک‌تر به <em>هدفت</em>
            </h1>
            <p>
              با مشاور اختصاصی سمپا، برنامهٔ درسی خودت رو بساز، پیشرفتت رو ببین و
              از هر آزمون برای قدم بعدی کمک بگیر. از پایه تا روز کنکور، مسیرت
              روشن و منظم می‌مونه.
            </p>
            <div className="lp-price-strip" aria-label="طرح‌های مشاوره">
              {plans.map((plan, i) => {
                const offer = offers.find(
                  (o) => o.tier === ["base", "smart", "all"][i],
                );
                return (
                  <a key={plan.name} href="#plans">
                    <b>{plan.name}</b>
                    <span>
                      {offer
                        ? fa(offer.firstMonth ?? offer.amount) +
                          " تومان" +
                          (offer.firstMonth ? " ماه اول" : "")
                        : "قیمت اعلام نشده"}
                    </span>
                  </a>
                );
              })}
            </div>
            <div className="row lp-hero-cta">
              <a
                className="btn primary"
                href="/#/signup"
                onClick={(event) => {
                  event.preventDefault();
                  go();
                }}
              >
                درخواست مشاوره <ArrowLeftIcon />
              </a>
              <a href="/sample.html" className="btn ghost">
                <Book2Icon />
                دیدن نمونه برنامه
              </a>
            </div>
            <ul className="lp-trust">
              <li>
                <CheckCircleIcon /> مشاور اختصاصی
              </li>
              <li>
                <CheckCircleIcon /> برنامهٔ کاملاً شخصی
              </li>
              <li>
                <CheckCircleIcon /> پیگیری و تحلیل آزمون
              </li>
            </ul>
          </article>
          <div className="scene" aria-hidden="true">
            <div className="orbit"></div>
            <StarsIcon className="spark" />
            <img
              src="/mentor.webp"
              alt=""
              width="800"
              height="800"
              style={{ height: "auto" }}
            />
            <div className="hero-chip">
              <ClipboardCheckIcon /> برنامهٔ هفته آماده است
            </div>
            <div className="sample">
              <div className="row split">
                <b>برنامهٔ امروز</b>
                <span>۲ از ۳</span>
              </div>
              <progress max="3" value="2" />
              {["زیست‌شناسی", "شیمی", "ریاضی"].map((s, i) => (
                <div className="row" key={s}>
                  {i === 2 ? <ClockCircleIcon /> : <CheckCircleIcon />}
                  {s}
                  <small>{fa(8 + i * 2)}:۰۰</small>
                </div>
              ))}
            </div>
            <div className="bubble">
              <GraphUpIcon />{" "}
              <div>
                زمان مطالعه<b>۴ ساعت و ۳۰ دقیقه</b>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-stats" aria-label="سمپا مشاوره در یک نگاه">
          <div className="lp-stat">
            <strong>۳</strong>
            <span>رشتهٔ تحصیلی</span>
            <small>تجربی، ریاضی و انسانی</small>
          </div>
          <div className="lp-stat">
            <strong>۳</strong>
            <span>پایهٔ تحصیلی</span>
            <small>دهم، یازدهم و دوازدهم</small>
          </div>
          <div className="lp-stat">
            <strong>۷ روز</strong>
            <span>برنامهٔ هفتگی</span>
            <small>متناسب با شرایط تو</small>
          </div>
          <div className="lp-stat">
            <strong>۱</strong>
            <span>مشاور اختصاصی</span>
            <small>متناسب با دورهٔ انتخابی</small>
          </div>
        </section>

        <section className="lp-sec" id="services">
          <div className="lp-sec-head">
            <span className="kicker">
              <CompassIcon />
              ابزارهای سمپا
            </span>
            <h2>همه‌چیز برای یک مسیر منظم</h2>
            <p>
              سمپا فقط یک برنامهٔ درسی نیست. از برنامه‌ریزی و پیگیری روزانه تا
              تحلیل آزمون و گزارش پیشرفت، همه‌چیز در یک پروندهٔ شخصی کنار هم قرار
              می‌گیره.
            </p>
          </div>
          <div className="lp-services">
            {tools.map(([Icon, t, p, tag]) => (
              <article key={t} className="panel lp-service">
                <span className="lp-ico">
                  <Icon />
                </span>
                <h3>{t}</h3>
                <p>{p}</p>
                <span className="lp-tag">{tag}</span>
              </article>
            ))}
          </div>
        </section>

        <section className="lp-sec" id="how">
          <div className="lp-sec-head">
            <span className="kicker">
              <RocketIcon />
              مسیر مشاوره
            </span>
            <h2>از ثبت درخواست تا برنامهٔ منظم در چهار قدم</h2>
            <p>
              مسیر ساده‌ست؛ تو فقط هدف و ساعت‌های آزادت رو می‌گی، بقیهٔ مسیر رو
              با مشاورت قدم‌به‌قدم جلو می‌بریم.
            </p>
          </div>
          <ol className="lp-steps">
            {steps.map(([t, p], i) => (
              <li key={t} className="panel">
                <span className="lp-num">{fa(i + 1)}</span>
                <h3>{t}</h3>
                <p>{p}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="lp-sec" id="preview">
          <div className="lp-sec-head">
            <span className="kicker">
              <DocumentTextIcon />
              پنل دانش‌آموز
            </span>
            <h2>هر چیزی که لازم داری، در یک نگاه</h2>
            <p>
              برنامهٔ هفته، کارنامهٔ آزمون و گزارش مطالعه‌ات همیشه در دسترسه تا
              بدونی کجای مسیری و قدم بعدی چیه.
            </p>
          </div>
          <div className="lp-preview panel">
            <div
              className="lp-tabs"
              role="tablist"
              aria-label="نمای پنل دانش‌آموز"
            >
              {tabs.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  id={"lp-" + key}
                  aria-controls="lp-pane"
                  tabIndex={tab === key ? 0 : -1}
                  onKeyDown={(e) => {
                    const i = tabs.findIndex(([id]) => id === key);
                    const next = (
                      {
                        ArrowLeft: i + 1,
                        ArrowRight: i - 1,
                        Home: 0,
                        End: tabs.length - 1,
                      } as Record<string, number>
                    )[e.key];
                    if (typeof next !== "number") return;
                    e.preventDefault();
                    const target = tabs[(next + tabs.length) % tabs.length][0];
                    setTab(target);
                    document.getElementById("lp-" + target)?.focus();
                  }}
                  aria-selected={tab === key}
                  className={tab === key ? "on" : ""}
                  onClick={() => setTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div
              className="lp-dash"
              role="tabpanel"
              id="lp-pane"
              aria-labelledby={"lp-" + tab}
              tabIndex={0}
            >
              {tab === "week" && (
                <>
                  <div className="lp-dash-head">
                    <b>برنامهٔ هفتگی</b>
                    <span className="lp-chip">۸۶٪ اجرا</span>
                  </div>
                  <div className="lp-week">
                    {weekRows.map(([day, time, subject, topic], i) => (
                      <div className="lp-week-row" key={day}>
                        <b>{day}</b>
                        <span dir="ltr">{time}</span>
                        <div>
                          <strong>{subject}</strong>
                          <small>{topic}</small>
                        </div>
                        {i === 0 ? <CheckCircleIcon /> : <ClockCircleIcon />}
                      </div>
                    ))}
                  </div>
                </>
              )}
              {tab === "exam" && (
                <>
                  <div className="lp-dash-head">
                    <b>کارنامهٔ آزمون آزمایشی</b>
                    <span className="lp-chip">آزمون ۱۲</span>
                  </div>
                  <div className="lp-exam">
                    {examRows.map(([name, pct]) => (
                      <div className="lp-exam-row" key={name}>
                        <span>{name}</span>
                        <div className="lp-bar">
                          <i style={{ width: pct + "%" }} />
                        </div>
                        <b>{fa(pct)}٪</b>
                      </div>
                    ))}
                  </div>
                  <p className="lp-insight">
                    <LightbulbIcon />
                    پیشنهاد مشاور: این هفته فصل ۳ شیمی رو مرور کن و ۳۰ تست
                    زمان‌دار از مبحث‌های ضعیف بزن.
                  </p>
                </>
              )}
              {tab === "report" && (
                <>
                  <div className="lp-dash-head">
                    <b>گزارش مطالعهٔ هفته</b>
                    <span className="lp-chip">هفتهٔ جاری</span>
                  </div>
                  <div className="lp-metrics">
                    <div className="lp-metric">
                      <b>۲۸ ساعت</b>
                      <small>مطالعه این هفته</small>
                    </div>
                    <div className="lp-metric">
                      <b>۴۲۰</b>
                      <small>تست زده‌شده</small>
                    </div>
                    <div className="lp-metric">
                      <b>۵ از ۶</b>
                      <small>روز فعال</small>
                    </div>
                  </div>
                  <div className="lp-report">
                    {reportRows.map(([label, pct]) => (
                      <div className="lp-report-row" key={label}>
                        <div>
                          <span>{label}</span>
                          <b>{fa(pct)}٪</b>
                        </div>
                        <div className="lp-bar">
                          <i style={{ width: pct + "%" }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
            <small>
              این یک نمایش نمونه از پنل دانش‌آموز در سمپا مشاوره است.
            </small>
          </div>
        </section>

        <section className="lp-sec" id="coaches">
          <div className="lp-sec-head">
            <span className="kicker">
              <MedalStarIcon />
              مشاورها
            </span>
            <h2>مشاورت رو انتخاب کن</h2>
            <p>
              {unavailable
                ? "دریافت فهرست مشاورها ممکن نشد."
                : coaches.length
                  ? "در فرم درخواست، مشاور مورد نظرت رو مشخص کن."
                  : "با ثبت پایه، رشته و هدفت، برای انتخاب مشاور درخواست بده."}
            </p>
          </div>
          {loading ? (
            <div className="panel" role="status">
              در حال دریافت فهرست مشاورها…
            </div>
          ) : coaches.length ? (
            <div className="lp-coaches">
              {coaches.map((c) => (
                <article key={c.uid} className="panel lp-coach">
                  <div className="lp-avatar">{c.name.slice(0, 1)}</div>
                  <h3>{c.name}</h3>
                  <p>{c.bio}</p>
                  <button
                    onClick={() => {
                      sessionStorage.setItem("preferred", c.uid);
                      go();
                    }}
                  >
                    انتخاب مشاور <ArrowLeftIcon />
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="panel lp-empty">
              <div>
                <h3>
                  {unavailable
                    ? "فهرست مشاورها الان در دسترس نیست."
                    : "مشاور مناسب پایه و رشته‌ات رو برات انتخاب می‌کنیم."}
                </h3>
                <p>
                  {unavailable
                    ? "دوباره تلاش کن یا بدون انتخاب مشاور درخواستت رو بفرست."
                    : "درخواستت رو ثبت کن؛ با دونستن پایه، رشته و هدفت، مشاور مناسب برات معرفی می‌شه."}
                </p>
              </div>
              {unavailable && (
                <button onClick={() => retry((n) => n + 1)}>تلاش دوباره</button>
              )}
              <button className="primary" onClick={go}>
                ثبت درخواست <ArrowLeftIcon />
              </button>
            </div>
          )}
        </section>

        <section className="lp-sec" id="plans">
          <div className="lp-sec-head">
            <span className="kicker">
              <BoltIcon />
              طرح‌های مشاوره
            </span>
            <h2>مقایسهٔ طرح‌های ماهانهٔ مشاوره</h2>
            <p>
              خدمات و قیمت طرح‌های فعال را مقایسه کن.{" "}
              <a href="/plans.html">جزئیات طرح‌ها و شرایط شروع</a>
            </p>
          </div>
          <div className="lp-plans">
            {plans.map((p, i) => (
              <article
                key={p.name}
                className={"panel lp-plan" + (i === 1 ? " featured" : "")}
              >
                {i === 1 && <span className="lp-badge">پیشنهاد سمپا</span>}
                <h3>{p.name}</h3>
                <p>{p.desc}</p>
                <div className="lp-plan-price">
                  <small>هزینهٔ طرح</small>
                  <strong>
                    {offers.find((o) => o.tier === ["base", "smart", "all"][i])
                      ? fa(
                          offers.find(
                            (o) => o.tier === ["base", "smart", "all"][i],
                          )!.firstMonth ??
                            offers.find(
                              (o) => o.tier === ["base", "smart", "all"][i],
                            )!.amount,
                        ) + " تومان"
                      : "قیمت اعلام نشده"}
                  </strong>
                  {offers.find((o) => o.tier === ["base", "smart", "all"][i])
                    ?.firstMonth && (
                    <small>
                      ماه اول · تمدید{" "}
                      {fa(
                        offers.find(
                          (o) => o.tier === ["base", "smart", "all"][i],
                        )!.amount,
                      )}{" "}
                      تومان
                    </small>
                  )}
                </div>
                <div className="lp-plan-features-title">خدمات طرح</div>
                <ul>
                  {p.features.map((f) => (
                    <li key={f}>
                      <CheckCircleIcon />
                      {f}
                    </li>
                  ))}
                </ul>
                {offers.some((o) => o.tier === ["base", "smart", "all"][i]) && (
                  <button
                    className="btn primary"
                    type="button"
                    onClick={() => {
                      sessionStorage.setItem(
                        "sampa.selectedOffer",
                        ["base", "smart", "all"][i],
                      );
                      showAuth("signup");
                    }}
                  >
                    انتخاب طرح <ArrowLeftIcon />
                  </button>
                )}
                <a className="btn" href="/plans.html">
                  جزئیات و شرایط <ArrowLeftIcon />
                </a>
              </article>
            ))}
          </div>
        </section>

        <section className="band lp-band">
          <div>
            <span className="kicker lp-kicker-dark">
              <Book2Icon />
              نمونهٔ رایگان
            </span>
            <h2>قبل از شروع، یک هفته نمونه رو ببین</h2>
            <p>
              نمونهٔ برنامهٔ یک هفته مرور کنکور تجربی رو باز کن، روزها رو عوض کن و
              ببین برنامهٔ سمپا چطور چیده می‌شه.
            </p>
          </div>
          <div className="row">
            <a href="/sample.html" className="btn">
              دیدن نمونه برنامه <ArrowLeftIcon />
            </a>
            <button className="lp-ghost-light" onClick={go}>
              درخواست مشاوره
            </button>
          </div>
        </section>

        <section className="lp-sec" id="faq">
          <div className="lp-sec-head">
            <span className="kicker">
              <QuestionCircleIcon />
              سوال‌های پرتکرار
            </span>
            <h2>هر چیزی که قبل از شروع خوبه بدونی</h2>
            <p>
              اگر جواب سوالت رو اینجا پیدا نکردی، حساب بساز و در پنل با مشاور در
              میون بذار.
            </p>
          </div>
          <div className="lp-faq">
            {faqs.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="lp-sec" id="read">
          <div className="lp-sec-head">
            <span className="kicker">
              <DiplomaIcon />
              مجلهٔ سمپا
            </span>
            <h2>راهنمای مطالعه و تحلیل آزمون</h2>
            <p>
              چند نکتهٔ کاربردی برای اینکه بین آزمون‌ها گیج نشی و از هر هفته
              بیشترین استفاده رو ببری.
            </p>
          </div>
          <div className="lp-read">
            {posts.map(([t, p], i) => (
              <details key={t} className="panel">
                <summary>{t}</summary>
                <p>{p}</p>
                <a href={"/" + paths[i] + ".html"}>راهنمای کامل · {t}</a>
              </details>
            ))}
          </div>
        </section>

        <section className="band lp-cta">
          <div>
            <span className="kicker lp-kicker-dark">
              <ShieldCheckIcon />
              شروع امن و مطمئن
            </span>
            <h2>آماده‌ای مسیرت رو منظم کنی؟</h2>
            <p>
              پایه، هدفت و ساعت‌های آزادت رو ثبت کن. بعد از تعیین مشاور، زمان
              شروع و جزئیات برنامه رو با هم هماهنگ کنید.
            </p>
          </div>
          <button onClick={go}>
            ثبت درخواست مشاوره <ArrowLeftIcon />
          </button>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="wrap">
          <div className="lp-foot-grid">
            <div className="lp-foot-about">
              <Brand />
              <p>
                سمپا مشاوره، سرویس مشاورهٔ تحصیلی مجموعهٔ سمپا به مالکیت سالار حقی
                است.
              </p>
            </div>
            <div>
              <h3>بخش‌ها</h3>
              <a href="#services">خدمات مشاوره</a>
              <a href="#how">مسیر مشاوره</a>
              <a href="#plans">طرح‌ها</a>
              <a href="#faq">سوال‌های پرتکرار</a>
            </div>
            <div>
              <h3>دسترسی</h3>
              <button className="lp-link" onClick={() => showAuth("login")}>
                ورود به پنل
              </button>
              <button className="lp-link" onClick={go}>
                ثبت‌نام و درخواست
              </button>
              <a href="/sample.html" className="lp-link">
                نمونه برنامه
              </a>
              <a href="/about.html">درباره و پشتیبانی</a>
              <a href="/terms.html">شرایط استفاده و انصراف</a>
              <a href="/privacy.html">حریم خصوصی</a>
              <a href="https://sampanote.ir">سمپا نوت ↗</a>
            </div>
            <div>
              <h3>راهنما</h3>
              <a href="/guides.html">مجلهٔ سمپا</a>
              <a href="/consulting.html">راهنمای مشاوره تحصیلی</a>
              <a href="/daily-study.html">هدف مطالعهٔ روزانه</a>
              <a href="#coaches">انتخاب مشاور</a>
              <a href="#preview">پنل دانش‌آموز</a>
            </div>
          </div>
          <div className="row split lp-foot-bottom">
            <small>© {fa(1405)} سمپا مشاوره</small>
            <span
              className="lp-enamad"
              dangerouslySetInnerHTML={{
                __html: `<a referrerpolicy='origin' target='_blank' href='https://trustseal.enamad.ir/?id=9400097&Code=jPnd9ovlThYBfBO2PrDAn176w64iVfCD'><img referrerpolicy='origin' src='https://trustseal.enamad.ir/logo.aspx?id=9400097&Code=jPnd9ovlThYBfBO2PrDAn176w64iVfCD' alt='' style='cursor:pointer' code='jPnd9ovlThYBfBO2PrDAn176w64iVfCD'></a>`,
              }}
            />
            <a className="footerUp" href="#site-header">
              بازگشت به بالای صفحه ↑
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
