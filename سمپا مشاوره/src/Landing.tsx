import { useEffect, useState } from "react";
import {
  ArrowLeftIcon,
  HamburgerMenuIcon,
  HomeSmileIcon,
  CalendarIcon,
  CalendarDateIcon,
  ChatSquareIcon,
  CheckIcon,
  CheckReadIcon,
  CheckCircleIcon,
  ClockCircleIcon,
  FireIcon,
  ChartSquareIcon,
  DownloadIcon,
  AltArrowDownIcon,
  ListCheckIcon,
  TargetIcon,
  BellIcon,
  StarsIcon,
  Book2Icon,
  CompassIcon,
  DocumentTextIcon,
  LightbulbIcon,
  MedalStarIcon,
  QuestionCircleIcon,
  RocketIcon,
  ShieldCheckIcon,
  BoltIcon,
  DiplomaIcon,
  MicrophoneIcon,
  PaperclipIcon,
  ClipboardCheckIcon,
  GraphUpIcon,
} from "@solar-icons/react/bold-duotone";
import { Brand, Theme, api, fa } from "./ui";
import { useTitle } from "./Experience";
import AuthPage from "./AuthPage";
import { useDisclosure } from "./Navigation";
import { posts, faqs, paths, plans } from "./publicContent";
import { CheckoutModal } from "./CheckoutModal";
import { readPublicCoaches, publicCoachProfileHref, type PublicCoach } from "../publicCoach";
import {
  beginPublicOffers,
  failPublicOffers,
  finishPublicOffers,
  initialPublicOfferState,
  publicOfferAt,
} from "./publicOfferState";

type DeskTab = "خانه" | "برنامه" | "گفت‌وگو" | "آزمون";
type ShowcaseTab = "week" | "exam" | "report";
type AuthMode = "" | "login" | "signup";

interface SampleStep {
  key: string;
  subject: string;
  topic: string;
  range: string;
  tests: number;
  minutes: number;
  note: string;
  defaultDone: boolean;
}

const sampleSteps: SampleStep[] = [
  {
    key: "bio",
    subject: "زیست‌شناسی",
    topic: "فصل ۵ • تنظیم عصبی",
    range: "۰۸:۰۰ تا ۱۰:۰۰",
    tests: 20,
    minutes: 120,
    note: "مطالعهٔ متن کتاب درسی و حل ۲۰ تست آموزشی بدون محدودیت زمان.",
    defaultDone: true,
  },
  {
    key: "chem",
    subject: "شیمی",
    topic: "استوکیومتری و مسائل حجمی",
    range: "۱۰:۳۰ تا ۱۲:۰۰",
    tests: 15,
    minutes: 90,
    note: "مرور فرمول‌های تبدیل واحد و ثبت خطاهای محاسباتی در دفتر مرور.",
    defaultDone: true,
  },
  {
    key: "math",
    subject: "ریاضی",
    topic: "تابع و معادلات مثلثاتی",
    range: "۱۶:۰۰ تا ۱۸:۰۰",
    tests: 20,
    minutes: 120,
    note: "۲۰ تست زمان‌دار و علامت‌زدن سؤال‌های نیازمند بررسی مشاور.",
    defaultDone: false,
  },
];

const weekData = [
  [
    { day: "22", month: "آذر", name: "شنبه", sampleDay: true, minutes: sampleSteps.reduce((sum, step) => sum + step.minutes, 0), summary: "زیست‌شناسی، شیمی، ریاضی", done: sampleSteps.filter((step) => step.defaultDone).length, total: sampleSteps.length },
    { day: "23", month: "آذر", name: "یک‌شنبه", sampleDay: false, minutes: 210, summary: "ریاضی، فیزیک", done: 0, total: 3 },
    { day: "24", month: "آذر", name: "دوشنبه", sampleDay: false, minutes: 150, summary: "زیست‌شناسی، مرور خطا", done: 0, total: 2 },
    { day: "25", month: "آذر", name: "سه‌شنبه", sampleDay: false, minutes: 180, summary: "شیمی، ریاضی", done: 0, total: 3 },
    { day: "26", month: "آذر", name: "چهارشنبه", sampleDay: false, minutes: 120, summary: "جمع‌بندی و تست زمان‌دار", done: 0, total: 2 },
  ],
  [
    { day: "29", month: "آذر", name: "شنبه", sampleDay: false, minutes: 195, summary: "فیزیک، زیست‌شناسی", done: 0, total: 3 },
    { day: "30", month: "آذر", name: "یک‌شنبه", sampleDay: false, minutes: 165, summary: "شیمی، ریاضی", done: 0, total: 3 },
    { day: "01", month: "دی", name: "دوشنبه", sampleDay: false, minutes: 180, summary: "آزمون آمادگی مبحثی", done: 0, total: 2 },
    { day: "02", month: "دی", name: "سه‌شنبه", sampleDay: false, minutes: 150, summary: "تحلیل آزمون و اصلاح برنامه", done: 0, total: 2 },
  ],
];

const samplePlanTotal = weekData.flat().reduce((sum, day) => sum + day.total, 0);

const heatLevels = [
  0.14, 0.45, 0.72, 0.55, 0.9, 0.68, 0.25, 0.85, 0.95, 0.62,
  0.38, 0.78, 0.5, 0.16, 0.88, 0.7, 0.92, 0.44, 0.6, 0.84,
  0.96, 0.52, 0.76, 0.3, 0.8, 0.94, 0.66, 0.86, 0.48, 1.0,
];

const examRows: [string, number, string][] = [
  ["زیست‌شناسی", 76, "۳۴ تست • ۲۶ درست"],
  ["فیزیک", 66, "۲۵ تست • ۱۷ درست"],
  ["شیمی", 64, "۳۰ تست • ۲۰ درست"],
  ["ریاضی", 58, "۲۵ تست • ۱۵ درست"],
];

const progressSubjects = [
  { name: "زیست‌شناسی", pct: 86, actual: 300, planned: 350, tests: 90, acc: 82 },
  { name: "شیمی", pct: 75, actual: 225, planned: 300, tests: 75, acc: 76 },
  { name: "ریاضی", pct: 67, actual: 200, planned: 300, tests: 65, acc: 71 },
  { name: "فیزیک", pct: 67, actual: 180, planned: 270, tests: 55, acc: 74 },
];

const deskTabs: Array<{ id: DeskTab; icon: typeof HomeSmileIcon; sub: string }> = [
  { id: "خانه", icon: HomeSmileIcon, sub: "مسیر امروز" },
  { id: "برنامه", icon: CalendarIcon, sub: "نمای هفتگی" },
  { id: "گفت‌وگو", icon: ChatSquareIcon, sub: "با مشاور" },
  { id: "آزمون", icon: StarsIcon, sub: "تحلیل درصد" },
];

const showcaseTabs: [ShowcaseTab, string][] = [
  ["week", "برنامهٔ هفتگی"],
  ["exam", "کارنامه و آزمون"],
  ["report", "گزارش مطالعه"],
];

const navLinks = [
  ["plans", "طرح‌ها"],
  ["services", "امکانات"],
  ["preview", "پنل دانش‌آموز"],
  ["how", "مسیر مشاوره"],
  ["coaches", "مشاورها"],
  ["faq", "سوال‌ها"],
] as const;

const steps = [
  ["حساب بساز و پرونده‌ات رو تکمیل کن", "پایه، رشته، هدف و ساعت‌های آزادت رو ثبت کن."],
  ["مشاور و طرح رو هماهنگ کن", "مدیریت با توجه به ظرفیت، درخواستت رو بررسی می‌کنه. طرح فعال و هزینهٔ قطعی رو در پنل ببین."],
  ["برنامهٔ هفتگی بگیر", "پس از فعال شدن دوره، مشاور با توجه به مدرسه، کلاس و استراحت برنامه‌ات رو تنظیم می‌کنه."],
  ["پیگیری روزانه و اصلاح مسیر", "گزارش مطالعه و تحلیل آزمون، مسیر هفتهٔ بعد رو دقیق‌تر و مطمئن‌تر می‌کنه."],
] as const;

const purchaseFirstSteps = [
  ["حساب بساز و طرح را انتخاب کن","طرح مناسب رشته‌ات را انتخاب کن و مبلغ کامل دوره را در پنل بررسی کن."],
  ["اشتراک را پرداخت کن","بعد از تأیید پرداخت، فرم کامل تحصیلی باز می‌شود."],
  ["پرونده را تکمیل کن","پس از تکمیل پرونده، مشاور دارای ظرفیت رشته‌ات را انتخاب کن."],
  ["دوره را شروع کن","دورهٔ ۳۰روزه از تخصیص معتبر مشاور و آغاز خدمت شروع می‌شود، نه از پرداخت."],
] as const;
const outcomes = [
  ["آشنایی با امکانات پنل", "قبل از شروع، با محیط پنل و ابزارهای برنامه‌ریزی آشنا شو."],
  ["تصمیم بر اساس دادهٔ واقعی", "درصدها، تداوم مطالعه و خطاهای پرتکرار کنار هم قرار می‌گیرند تا هفتهٔ بعد دقیق‌تر شود."],
  ["همراهی انسانی مشاور", "ساختار دقیق پنل در خدمت گفت‌وگوی واقعی تو و مشاور اختصاصی‌ات است."],
] as const;

function CompletionRing({
  done,
  count,
  label,
  cover = false,
}: {
  done: number;
  count: number;
  label: string;
  cover?: boolean;
}) {
  const percent = count ? Math.round((done * 100) / count) : 0;
  return (
    <div
      className={"sp-w-ring" + (cover ? " is-cover" : "")}
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuetext={fa(done) + " از " + fa(count)}
    >
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="28" />
        <circle
          cx="32"
          cy="32"
          r="28"
          pathLength="100"
          strokeDasharray="100"
          strokeDashoffset={100 - percent}
        />
      </svg>
      <b>{fa(percent)}٪</b>
    </div>
  );
}

const authFromHash = (): AuthMode =>
  typeof location === "undefined"
    ? ""
    : location.hash === "#/signup"
      ? "signup"
      : location.hash === "#/login"
        ? "login"
        : "";

export function Landing() {
  const [menu, toggle] = useState(false);
  const [purchaseFirst,setPurchaseFirst]=useState(false);
  useEffect(()=>{let active=true;const controller=new AbortController();api("purchase-v2/public",undefined,controller.signal).then(r=>{if(active)setPurchaseFirst(r?.available===true);}).catch(()=>{});return()=>{active=false;controller.abort();};},[]);
  const [motionReady, setMotionReady] = useState(false);
  const [offerState, setOfferState] = useState(initialPublicOfferState);
  const [offerAttempt, retryOffer] = useState(0);
  const offers = offerState.offers;
  const [attempt, retry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [coachCheckedAt, setCoachCheckedAt] = useState<number | null>(null);
  const [deskTab, setDeskTab] = useState<DeskTab>("خانه");
  const [heroExpanded, setHeroExpanded] = useState(false);
  const [doneMap, setDoneMap] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(sampleSteps.map((s) => [s.key, s.defaultDone])),
  );
  const [openStep, setOpenStep] = useState<string>("math");
  const [hideDone, setHideDone] = useState(false);
  const [heroWeek, setHeroWeek] = useState<0 | 1>(0);
  const [pickedDay, setPickedDay] = useState(0);
  const [tab, setTab] = useState<ShowcaseTab>("week");
  const [showcaseWeek, setShowcaseWeek] = useState<0 | 1>(0);
  const [auth, setAuth] = useState<AuthMode>(() => authFromHash());
  const [coaches, list] = useState<PublicCoach[]>([]);
  const [unavailable, fail] = useState(false);
  const [checkoutTier, setCheckoutTier] = useState<"base" | "smart" | "all" | null>(null);
  const disclosure = useDisclosure(menu, () => toggle(false));

  const doneCount = sampleSteps.filter((s) => doneMap[s.key]).length;
  const totalMinutes = sampleSteps
    .filter((s) => doneMap[s.key])
    .reduce((sum, s) => sum + s.minutes, 0);
  const doneTests = sampleSteps
    .filter((s) => doneMap[s.key])
    .reduce((sum, s) => sum + s.tests, 0);
  const leftTests = sampleSteps
    .filter((s) => !doneMap[s.key])
    .reduce((sum, s) => sum + s.tests, 0);
  const visibleSteps = sampleSteps.filter((s) => !(hideDone && doneMap[s.key] && doneCount < sampleSteps.length));

  useTitle(
    auth === "login"
      ? "ورود"
      : auth === "signup"
        ? "ثبت‌نام"
        : "مشاوره و برنامه‌ریزی کنکور",
  );

  useEffect(() => {
    setMotionReady(true);
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (!els.length || typeof IntersectionObserver === "undefined") {
      els.forEach((el) => el.classList.add("is-in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        }
      },
      { threshold: 0.02, rootMargin: "0px 0px 80px 0px" },
    );
    els.forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight + 80) {
        el.classList.add("is-in");
      } else {
        io.observe(el);
      }
    });
    return () => io.disconnect();
  }, [auth, coaches.length, loading]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => { if(active) { active=false; controller.abort(); setOfferState(failPublicOffers); } },15000);
    setOfferState(beginPublicOffers);
    api("offers", undefined, controller.signal)
      .then((rows) => {
        if (!active) return;
        setOfferState(finishPublicOffers(rows, Date.now()));
      })
      .catch(() => {
        if (active) setOfferState(failPublicOffers);
      }).finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [offerAttempt]);

  const refreshOffers = () => {
    setOfferState(beginPublicOffers);
    retryOffer((n) => n + 1);
  };
  const snapshotTime = (at: number) =>
    new Date(at).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short" });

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
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    fail(false);
    api("coaches", undefined, controller.signal)
      .then((rows) => {
        if (!active) return;
        const publicRows = readPublicCoaches(rows);
        list(publicRows);
        setCoachCheckedAt(Date.now());
        const coach = new URLSearchParams(location.search).get("coach");
        if (coach && publicRows.some((c) => c.uid === coach)) {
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
      controller.abort();
    };
  }, [attempt]);

  const refreshCoaches = () => {
    setLoading(true);
    fail(false);
    retry((n) => n + 1);
  };

  const go = () => showAuth("signup");

  if (auth) {
    return <AuthPage key={auth} mode={auth} onSwitch={switchAuth} onHome={closeAuth} />;
  }

  return (
    <div id="page-top" className={"sp-root" + (motionReady ? " sp-motion" : "")}>
      {/* ── Sticky Header ── */}
      <header id="site-header" className="sp-header">
        <div className="sp-container sp-header-inner">
          <Brand />
          <nav className="sp-nav" aria-label="منوی اصلی">
            {navLinks.map(([key, label]) => (
              <a key={key} href={"#" + key}>
                {label}
              </a>
            ))}
          </nav>
          <div className="sp-header-actions">
            <Theme />
            <a className="sp-header-login" href="#/login">ورود به پنل</a>
            <a className="sp-btn sp-btn-primary sp-btn-sm" href="#plans">
              مشاهدهٔ طرح‌ها
            </a>
            <button
              type="button"
              className="sp-menu-btn"
              aria-label="منوی اصلی"
              {...disclosure.button}
              onClick={() => toggle(!menu)}
            >
              <HamburgerMenuIcon />
            </button>
          </div>
        </div>
      </header>

      {menu && (
        <>
          <div className="sp-drawer-backdrop" aria-hidden="true" onClick={() => toggle(false)} />
          <div {...disclosure.panel} className="sp-drawer" role="navigation" aria-label="منوی موبایل">
            {navLinks.map(([key, label]) => (
              <a key={key} href={"#" + key} onClick={() => toggle(false)}>
                {label}
                <ArrowLeftIcon aria-hidden="true" />
              </a>
            ))}
            <a href="/guides.html" onClick={() => toggle(false)}>
              مجلهٔ سمپا
              <ArrowLeftIcon aria-hidden="true" />
            </a>
            <a href="/about.html" onClick={() => toggle(false)}>
              پشتیبانی
              <ArrowLeftIcon aria-hidden="true" />
            </a>
            <div className="sp-drawer-ctas">
              <a className="sp-btn sp-btn-secondary sp-btn-sm" href="#plans" onClick={() => toggle(false)}>
                طرح‌ها
              </a>
              <a className="sp-btn sp-btn-primary sp-btn-sm" href="#/login" onClick={() => toggle(false)}>
                ورود به پنل
              </a>
            </div>
          </div>
        </>
      )}

      <main id="content" tabIndex={-1}>
        {/* ── Hero + 1:1 Real Student Dashboard Replica ── */}
        <section className="sp-hero">
          <div className="sp-hero-dots" aria-hidden="true" />
          <div className="sp-hero-container">
            <div className="sp-hero-grid">
              <div className="sp-hero-copy">
                <span className="sp-hero-eyebrow">
                  <StarsIcon />
                  مشاوره و برنامه‌ریزی کنکور
                </span>
                <h1>
                  برنامه، تحلیل، پیشرفت.
                  <br />
                  یک <span className="sp-hero-mark">مسیر واقعی</span> تا کنکور.
                </h1>
                <p className="sp-hero-lead">برنامه‌ریزی هفتگی، پیگیری روزانه و تحلیل آزمون با مشاور انسانی.</p>
                <div className="sp-hero-ctas">
                  <a className="sp-btn sp-btn-primary" href="#plans">
                    مقایسه طرح‌های مشاوره
                    <ArrowLeftIcon />
                  </a>
                </div>
              </div>

              {/* ── Real Desk.tsx Interactive Replica ── */}
              <div className={"sp-desk-stage" + (heroExpanded ? " is-expanded" : "")}>
                <img
                  className="sp-mascot-perch"
                  src="/mascot.webp"
                  alt="ماسکات رسمی سمپا"
                  width="720"
                  height="460"
                  decoding="async"
                />
                <div className="sp-desk-halo">
                <div className="sp-desk-frame" aria-label="آشنایی تعاملی با پنل دانش‌آموز؛ اعداد و اطلاعات نمونه‌اند">
                  {/* Real Desk header */}
                  <div className="sp-desk-header">
                    <div className="sp-desk-brand">
                      <Brand />
                      <span>{deskTab}</span>
                      <small className="sp-desk-live">
                        داده‌های نمونه
                      </small>
                    </div>
                  <div className="sp-desk-user">
                    <span className="sp-desk-bell" aria-hidden="true">
                      <BellIcon />
                    </span>
                    <div className="sp-desk-acct">
                      <span className="sp-desk-acct-av">س</span>
                      <div>
                        <b>پنل دانش‌آموز</b>
                        <small>دانش‌آموز</small>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Real Desk body: aside + main */}
                <div className="sp-desk-body">
                  <aside className="sp-desk-aside" aria-label="منوی نمونه پنل">
                    <small className="sp-desk-aside-label">پنل شخصی</small>
                    {deskTabs.map(({ id, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        className={deskTab === id ? "active" : ""}
                        aria-current={deskTab === id ? "page" : undefined}
                        onClick={() => { setDeskTab(id); setHeroExpanded(true); }}
                      >
                        <Icon />
                        {id}
                      </button>
                    ))}
                  </aside>

                  <div id="hero-panel-details" className="sp-desk-main sp-pane-anim" key={deskTab}>
                    {deskTab === "خانه" && (
                      <>
                        {/* Real Highlights / studyStats */}
                        <div className="sp-w-studystats">
                          <div className="sp-w-sstat">
                            <span className="sp-w-sstat-ico"><ClockCircleIcon /></span>
                            <span>
                              <b>{fa(Math.floor(totalMinutes / 60))} س {fa(totalMinutes % 60)} د</b>
                              <small>مطالعهٔ روز</small>
                            </span>
                          </div>
                          <div className="sp-w-sstat">
                            <span className="sp-w-sstat-ico"><FireIcon /></span>
                            <span>
                              <b>۵ روز</b>
                              <small>تداوم مطالعه</small>
                            </span>
                          </div>
                          <div className="sp-w-sstat">
                            <span className="sp-w-sstat-ico"><ChartSquareIcon /></span>
                            <span>
                              <b>{fa(Math.round((doneCount / sampleSteps.length) * 100))}٪</b>
                              <small>اجرای برنامه</small>
                            </span>
                          </div>
                        </div>

                        {/* Real studentPlan studyHome (DailyTrack + PlanCover) */}
                        <div className="sp-w-card">
                          <div className="sp-w-cover">
                            <div className="sp-w-cover-info">
                              <span>
                                <CalendarDateIcon />
                                ۲۲ تا ۲۶ آذر
                              </span>
                              <h3>برنامهٔ هفتگی — دوازدهم تجربی</h3>
                              <span>
                                {fa(doneCount)} از {fa(sampleSteps.length)} فعالیت روز منتخب انجام شده
                              </span>
                            </div>
                            <span className="sp-w-cover-btn" aria-hidden="true">
                              <DownloadIcon />
                              دریافت برنامه
                            </span>
                            <CompletionRing done={doneCount} count={sampleSteps.length} label="پیشرفت روز" cover />
                          </div>

                          <div className="sp-w-trackbody">
                            <div className="sp-w-trackover">
                              <CompletionRing done={doneCount} count={sampleSteps.length} label="پیشرفت فعالیت‌های روز منتخب" />
                              <div className="sp-w-tracktotals">
                                <b>{fa(doneCount)} از {fa(sampleSteps.length)} فعالیت انجام شده</b>
                                <div>
                                  <span>
                                    <ClockCircleIcon />
                                    {fa(totalMinutes)} دقیقه مطالعه
                                  </span>
                                  <span>
                                    <ListCheckIcon />
                                    {fa(doneTests)} تست ثبت‌شده
                                  </span>
                                  {leftTests > 0 && (
                                    <span>
                                      <TargetIcon />
                                      {fa(leftTests)} تست باقی‌مانده
                                    </span>
                                  )}
                                </div>
                              </div>
                              <button
                                type="button"
                                className="sp-w-filter"
                                aria-pressed={hideDone}
                                onClick={() => setHideDone((v) => !v)}
                              >
                                {hideDone ? "نمایش همه" : "فقط ناتمام‌ها"}
                              </button>
                            </div>

                            <ol className="sp-w-path" aria-label="فعالیت‌های روز">
                              {visibleSteps.map((s, idx) => {
                                const done = !!doneMap[s.key];
                                const nextKey = sampleSteps.find((st) => !doneMap[st.key])?.key;
                                const active = !done && s.key === nextKey;
                                const state = done ? "done" : active ? "active" : "pending";
                                const isOpen = openStep === s.key;
                                return (
                                  <li key={s.key} data-state={state}>
                                    <button
                                      type="button"
                                      className="sp-w-step"
                                      aria-expanded={isOpen}
                                      onClick={() => setOpenStep(isOpen ? "" : s.key)}
                                    >
                                      <span className="sp-w-node" aria-hidden="true">
                                        {done ? <CheckIcon /> : fa(idx + 1)}
                                      </span>
                                      <span className="sp-w-step-name">
                                        <strong>{s.subject}</strong>
                                        <span>{s.topic}</span>
                                        <small>
                                          {s.range} · {fa(s.tests)} تست
                                        </small>
                                      </span>
                                      <span className="sp-w-state">
                                        {done ? "انجام شد" : active ? "پیش رو" : "در انتظار"}
                                      </span>
                                      <AltArrowDownIcon className="sp-w-arrow" aria-hidden="true" />
                                    </button>
                                    {isOpen && (
                                      <div className="sp-w-detail">
                                        <span>{s.note}</span>
                                        <button
                                          type="button"
                                          className={"sp-w-toggle-btn" + (done ? "" : " is-primary")}
                                          onClick={() =>
                                            setDoneMap((prev) => ({ ...prev, [s.key]: !prev[s.key] }))
                                          }
                                        >
                                          {done ? "برگشت به ناتمام" : "ثبت به‌عنوان انجام‌شده"}
                                        </button>
                                      </div>
                                    )}
                                  </li>
                                );
                              })}
                            </ol>
                          </div>
                        </div>
                      </>
                    )}

                    {deskTab === "برنامه" && (
                      <div className="sp-w-card">
                        <div className="sp-w-cover">
                          <div className="sp-w-cover-info">
                            <span><CalendarDateIcon />۲۲ آذر تا ۲ دی</span>
                            <h3>نمای هفتگی برنامه</h3>
                            <span>برای دیدن هر روز روی همان ردیف کلیک کن</span>
                          </div>
                          <CompletionRing done={doneCount} count={samplePlanTotal} label="پیشرفت کل برنامه" cover />
                        </div>
                        <div className="sp-w-weekwrap">
                          <div className="sp-w-weeks" role="group" aria-label="هفتهٔ برنامه">
                            {[0, 1].map((w) => (
                              <button
                                key={w}
                                type="button"
                                aria-pressed={heroWeek === w}
                                onClick={() => { setHeroWeek(w as 0 | 1); setPickedDay(0); }}
                              >
                                {w === 0 ? "هفتهٔ اول" : "هفتهٔ دوم"}
                                <small>{w === 0 ? "۲۲ تا ۲۶ آذر" : "۲۹ آذر تا ۲ دی"}</small>
                              </button>
                            ))}
                          </div>
                          <div className="sp-w-weeklist">
                            {weekData[heroWeek].map((d, i) => (
                              <button
                                key={d.day + d.month}
                                type="button"
                                className="sp-w-dayrow"
                                data-sample-day={d.sampleDay ? "true" : undefined}
                                aria-pressed={pickedDay === i}
                                onClick={() => setPickedDay(i)}
                              >
                                <span className="sp-w-date">
                                  {fa(+d.day)}
                                  <small>{d.month}</small>
                                </span>
                                <span className="sp-w-topics">
                                  <strong>
                                    {d.name}
                                    {d.sampleDay && <em>روز منتخب</em>}
                                  </strong>
                                  <small>
                                    {fa(d.minutes)} دقیقه · {d.summary}
                                  </small>
                                </span>
                                <span className="sp-w-dayprog">
                                  <small>{fa(d.sampleDay ? doneCount : d.done)}/{fa(d.total)}</small>
                                  <i><i style={{ width: `${Math.round(((d.sampleDay ? doneCount : d.done) / d.total) * 100)}%` }} /></i>
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {deskTab === "گفت‌وگو" && (
                      <div className="sp-w-card">
                        <div className="sp-w-cover" style={{ paddingBlock: 16 }}>
                          <div className="sp-w-cover-info">
                            <span><ChatSquareIcon />گفت‌وگوی مستقیم پرونده</span>
                            <h3>ارتباط با مشاور اختصاصی</h3>
                          </div>
                        </div>
                        <div className="sp-w-thread">
                          <div className="sp-w-bubble own">
                            امروز زیست و شیمی تموم شد، ولی سر تست‌های زمان‌دار ریاضی یکم زمان کم آوردم. فایل ویس توضیح هم می‌ذارم.
                            <small>
                              <CheckReadIcon />
                              ۲۰:۱۵ • خوانده شد
                            </small>
                          </div>
                          <div className="sp-w-bubble">
                            دمت گرم که دقیق گزارش دادی. فردا یه بازهٔ ۴۵ دقیقه‌ای تمرین زمان‌دار با بررسی اشتباه‌ها به برنامه‌ات اضافه می‌کنم تا سرعتت متعادل بشه.
                            <small>۲۰:۲۸ • مشاور اختصاصی</small>
                          </div>
                          <div className="sp-w-bubble own">
                            عالیه، مرسی! پس همون تایم عصر اجراش می‌کنم.
                            <small>
                              <CheckReadIcon />
                              ۲۰:۳۲ • خوانده شد
                            </small>
                          </div>
                        </div>
                        <div className="sp-w-compose">
                          <span>پیام یا گزارش کوتاه بنویس…</span>
                          <span className="sp-w-compose-icons" aria-hidden="true">
                            <PaperclipIcon />
                            <MicrophoneIcon />
                          </span>
                        </div>
                      </div>
                    )}

                    {deskTab === "آزمون" && (
                      <>
                        <div className="sp-w-examstats">
                          <div>
                            <small>آزمون‌های اخیر</small>
                            <b>۱۲</b>
                          </div>
                          <div>
                            <small>آخرین درصد</small>
                            <b>۶۶٪</b>
                          </div>
                          <div>
                            <small>کارنامه‌ها</small>
                            <b>۴</b>
                          </div>
                        </div>
                        <div className="sp-w-card">
                          <div className="sp-w-bars">
                            {examRows.map(([name, pct, meta]) => (
                              <div className="sp-w-bar-item" key={name}>
                                <div className="sp-w-bar-head">
                                  <b>{name}</b>
                                  <span>{meta} • {fa(pct)}٪</span>
                                </div>
                                <div className="sp-w-progress">
                                  <i style={{ width: pct + "%" }} />
                                </div>
                              </div>
                            ))}
                          </div>
                          <div className="sp-w-compose">
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--sp-accent)", fontWeight: 700 }}>
                              <ClipboardCheckIcon />
                              ثبت پاسخ‌نامه و کلید یک مبحث (نمرهٔ منفی یک‌سوم)
                            </span>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <button type="button" className="sp-hero-preview-toggle"
                  aria-expanded={heroExpanded} aria-controls="hero-panel-details"
                  onClick={() => {
                    if (heroExpanded) { setDeskTab("خانه"); setHeroExpanded(false); }
                    else setHeroExpanded(true);
                  }}>
                  {heroExpanded ? "نمایش خلاصهٔ پنل" : "نمایش کامل پنل"}
                  <AltArrowDownIcon aria-hidden="true" />
                </button>
              </div>
            </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── 3-Tier Plans ── */}
        <section className="sp-plans-band" id="plans">
          <div className="sp-container">
            <div className="sp-sec-head is-center" >
              <span className="sp-eyebrow">
                <BoltIcon />
                طرح‌های مشاوره
              </span>
              <h2>طرحی که با نیاز و هدفت<br className="sp-desk-br" /> هماهنگ است</h2>
              <p>
                خدمات و هزینهٔ طرح‌های فعال را مقایسه کن.{" "}
                <a href="/plans.html" style={{ color: "var(--sp-accent)", fontWeight: 700 }}>
                  جزئیات کامل طرح‌ها
                </a>
              </p>
            </div>
            {(offerState.status !== "ready" || offers.length === 0) && (
              <div className="sp-empty-card" aria-live="polite">
                <div>
                  <p>
                    {offerState.status === "loading"
                      ? "در حال دریافت تعرفه‌های فعال…"
                      : offerState.status === "error"
                        ? "دریافت تعرفه‌ها موقتاً ممکن نشد."
                        : "در حال حاضر تعرفهٔ فعالی ثبت نشده است."}
                    {offerState.status !== "ready" && offerState.checkedAt !== null && (
                      <> آخرین دریافت: {snapshotTime(offerState.checkedAt)}. قیمت‌های قبلی صرفاً برای اطلاع‌اند.</>
                    )}
                  </p>
                </div>
                {offerState.status !== "loading" && (
                  <button type="button" className="sp-btn sp-btn-secondary sp-btn-sm" onClick={refreshOffers}>
                    تلاش مجدد
                  </button>
                )}
              </div>
            )}
            <div className="sp-plans">
              {plans.map((p, i) => {
                const tier = (["base", "smart", "all"] as const)[i];
                const { offer, canSelect, stale } = publicOfferAt(offerState, tier);
                const featured = i === 1;
                return (
                  <article key={p.name} className={"sp-plan" + (featured ? " is-featured" : "")} >
                    {featured && <span className="sp-plan-badge">پیشنهاد سمپا</span>}
                    <div>
                      <h3>{p.name}</h3>
                      <p className="sp-plan-desc">{p.desc}</p>
                    </div>
                    <div className="sp-plan-price" aria-live="polite">
                      <small>{stale ? "آخرین قیمت دریافتی" : "هزینهٔ طرح"}</small>
                      <strong>
                        {offer
                          ? fa(offer.firstMonth ?? offer.amount) + " تومان"
                          : offerState.status === "loading"
                            ? "در حال دریافت قیمت…"
                            : offerState.status === "error"
                              ? "دریافت قیمت ناموفق بود"
                              : "تعرفهٔ فعال ندارد"}
                      </strong>
                      {offer?.firstMonth ? (
                        <small>ماه اول · هزینه تمدید <b>{fa(offer.amount)} تومان</b></small>
                      ) : offer ? (
                        <small>{fa(offer.days)} روز</small>
                      ) : null}
                    </div>
                    <ul>
                      {p.features.map((f) => (
                        <li key={f}>
                          <CheckCircleIcon />
                          {f}
                        </li>
                      ))}
                    </ul>
                    <div className="sp-plan-actions">
                      {canSelect && (
                        <button
                          type="button"
                          className={"sp-btn " + (featured ? "sp-btn-lime" : "sp-btn-primary")}
                          onClick={() => {
                            sessionStorage.removeItem("sampa.checkoutDraft");
                            setCheckoutTier(tier);
                          }}
                        >
                          انتخاب طرح
                          <ArrowLeftIcon />
                        </button>
                      )}
                      <a
                        className={"sp-btn sp-btn-sm " + (featured ? "sp-btn-dark-ghost" : "sp-btn-secondary")}
                        href="/plans.html"
                      >
                        جزئیات و شرایط
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>


        {/* ── 4-Metric Bar (Section 3 intro) ── */}
        <div className="sp-container">
          <div className="sp-metrics-strip" aria-label="سمپا در یک نگاه">
            <div className="sp-metric-cell">
              <strong>۳</strong>
              <span>رشتهٔ هدف</span>
              <small>تجربی، ریاضی و انسانی · پذیرش بر اساس ظرفیت رشته</small>
            </div>
            <div className="sp-metric-cell">
              <strong>۳</strong>
              <span>پایهٔ تحصیلی</span>
              <small>دهم، یازدهم و دوازدهم</small>
            </div>
            <div className="sp-metric-cell">
              <strong>۷ روز</strong>
              <span>برنامهٔ هفتگی</span>
              <small>متناسب با زمان واقعی تو</small>
            </div>
            <div className="sp-metric-cell">
              <strong>۱</strong>
              <span>مشاور اختصاصی</span>
              <small>در دورهٔ فعال پس از تخصیص</small>
            </div>
          </div>
        </div>

        {/* ── Asymmetric Bento Grid (1:1 Mini Widgets from Real Dashboard) ── */}
        <section className="sp-sec" id="services">
          <div className="sp-container">
            <div className="sp-sec-head" data-reveal="">
              <span className="sp-eyebrow">
                <CompassIcon />
                امکانات سمپا
              </span>
              <h2 className="sp-bento-title">ابزارهای مطالعه و پیگیری<br className="sp-bento-br" /> در یک پنل</h2>
              <p>
                از برنامهٔ هفتگی تا تحلیل آزمون، با امکانات پنل آشنا شو؛ اعداد و سوابق نمایش‌داده‌شده صرفاً نمایشی‌اند.
              </p>
            </div>

            <div className="sp-bento">
              <article className="sp-bento-card sp-bento-7" data-reveal="">
                <div className="sp-bento-copy">
                  <span className="sp-bento-kicker">
                    <CalendarIcon />
                    برنامهٔ هفتگی
                  </span>
                  <h3>برنامهٔ هفته متناسب با وقتت</h3>
                  <p>متناسب با ساعت مدرسه، کلاس و زمان استراحت.</p>
                </div>
                <div className="sp-vignette" aria-hidden="true">
                  <div className="sp-w-weeklist">
                    {weekData[0].slice(0, 3).map((d) => (
                      <div
                        key={d.day}
                        className="sp-w-dayrow"
                        data-sample-day={d.sampleDay ? "true" : undefined}
                        data-demo-selected={d.sampleDay ? "true" : undefined}
                        style={{ cursor: "default" }}
                      >
                        <span className="sp-w-date">
                          {fa(+d.day)}
                          <small>{d.month}</small>
                        </span>
                        <span className="sp-w-topics">
                          <strong>{d.name}{d.sampleDay && <em>روز منتخب</em>}</strong>
                          <small>{fa(d.minutes)} دقیقه · {d.summary}</small>
                        </span>
                        <span className="sp-w-dayprog">
                          <small>{fa(d.done)}/{fa(d.total)}</small>
                          <i><i style={{ width: `${Math.round((d.done / d.total) * 100)}%` }} /></i>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </article>

              <article className="sp-bento-card sp-bento-5" data-reveal="">
                <div className="sp-bento-copy">
                  <span className="sp-bento-kicker">
                    <GraphUpIcon />
                    تحلیل آزمون
                  </span>
                  <h3>نمای کارنامه و مبحث‌های نیازمند تمرین</h3>

                </div>
                <div className="sp-vignette" aria-hidden="true" style={{ display: "grid", gap: 10 }}>
                  <div className="sp-w-examstats">
                    <div>
                      <small>آزمون</small>
                      <b style={{ fontSize: "1.08rem" }}>۱۲</b>
                    </div>
                    <div>
                      <small>آخرین</small>
                      <b style={{ fontSize: "1.08rem" }}>۶۶٪</b>
                    </div>
                    <div>
                      <small>کارنامه</small>
                      <b style={{ fontSize: "1.08rem" }}>۴</b>
                    </div>
                  </div>
                  <div style={{ display: "grid", gap: 7 }}>
                    {examRows.slice(0, 3).map(([name, pct]) => (
                      <div key={name} className="sp-w-bar-item">
                        <div className="sp-w-bar-head" style={{ fontSize: "0.78rem" }}>
                          <b>{name}</b>
                          <span>{fa(pct)}٪</span>
                        </div>
                        <div className="sp-w-progress">
                          <i style={{ width: pct + "%" }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </article>

              <article className="sp-bento-card sp-bento-4" data-reveal="">
                <div className="sp-bento-copy">
                  <span className="sp-bento-kicker">
                    <ChatSquareIcon />
                    گفت‌وگوی روزانه
                  </span>
                  <h3>پیام، ویس و گزارش در یک جا</h3>

                </div>
                <div className="sp-vignette" aria-hidden="true" style={{ display: "grid", gap: 8 }}>
                  <div className="sp-w-bubble own" style={{ padding: "9px 12px", fontSize: "0.8rem" }}>
                    گزارش زیست و شیمی ثبت شد.
                    <small><CheckReadIcon />خوانده شد</small>
                  </div>
                  <div className="sp-w-bubble" style={{ padding: "9px 12px", fontSize: "0.8rem" }}>
                    عالیه؛ مرور شیمی رو اضافه کردم.
                  </div>
                </div>
              </article>

              <article className="sp-bento-card sp-bento-4" data-reveal="">
                <div className="sp-bento-copy">
                  <span className="sp-bento-kicker">
                    <Book2Icon />
                    مسیر روزانه
                  </span>
                  <h3>گام‌به‌گام با حلقهٔ پیشرفت</h3>

                </div>
                <div className="sp-vignette" aria-hidden="true" style={{ paddingInline: 14 }}>
                  <ol className="sp-w-path" style={{ ["--node" as string]: "26px", ["--indent" as string]: "38px" }}>
                    <li data-state="done">
                      <div className="sp-w-step" style={{ paddingBlock: 7, gridTemplateColumns: "26px 1fr auto" }}>
                        <span className="sp-w-node"><CheckIcon /></span>
                        <span className="sp-w-step-name"><strong style={{ fontSize: "0.84rem" }}>زیست‌شناسی</strong></span>
                        <span className="sp-w-state">انجام شد</span>
                      </div>
                    </li>
                    <li data-state="active">
                      <div className="sp-w-step" style={{ paddingBlock: 7, gridTemplateColumns: "26px 1fr auto" }}>
                        <span className="sp-w-node">۲</span>
                        <span className="sp-w-step-name"><strong style={{ fontSize: "0.84rem" }}>ریاضی</strong></span>
                        <span className="sp-w-state">پیش رو</span>
                      </div>
                    </li>
                    <li data-state="pending">
                      <div className="sp-w-step" style={{ paddingBlock: 7, gridTemplateColumns: "26px 1fr auto" }}>
                        <span className="sp-w-node">۳</span>
                        <span className="sp-w-step-name"><strong style={{ fontSize: "0.84rem" }}>مرور خطا</strong></span>
                        <span className="sp-w-state">در انتظار</span>
                      </div>
                    </li>
                  </ol>
                </div>
              </article>

              <article className="sp-bento-card sp-bento-4" data-reveal="">
                <div className="sp-bento-copy">
                  <span className="sp-bento-kicker">
                    <ChartSquareIcon />
                    نقشهٔ استمرار
                  </span>
                  <h3>استمرار مطالعه در یک نگاه</h3>
                  <p>رنگ تیره‌تر یعنی زمان مطالعهٔ بیشتر.</p>
                </div>
                <div className="sp-vignette" aria-hidden="true">
                  <div className="sp-w-heat sp-w-heat-compact">
                    {heatLevels.map((op, i) => (
                      <i key={i} style={{ opacity: op }} />
                    ))}
                  </div>
                </div>
              </article>

              <article className="sp-bento-card sp-bento-12" data-reveal="">
                <div className="sp-bento-copy">
                  <span className="sp-bento-kicker">
                    <StarsIcon />
                    آزمون‌های آمادگی
                  </span>
                  <h3>آزمون‌های آمادگی در طرح همراه نزدیک</h3>
                  <p>
                    در طرح همراه نزدیک، علاوه بر برنامهٔ هفتگی و تحلیل تخصصی آزمون، هر دو هفته
                    یک آزمون آمادگی به‌همراه بررسی نتیجه و جلسات رفع اشکال ارائه می‌شود.
                  </p>
                </div>
                <a className="sp-btn sp-btn-secondary" href="#plans">
                  مقایسهٔ طرح‌ها
                  <ArrowLeftIcon />
                </a>
              </article>
            </div>
          </div>
        </section>

        {/* ── Full-Bleed SamPa Aubergine Showcase (Exact Real Views) ── */}
        <section className="sp-dark-band" id="preview">
          <div className="sp-container">
            <div className="sp-sec-head is-center" data-reveal="">
              <span className="sp-eyebrow sp-eyebrow-dark">
                <DocumentTextIcon />
                آشنایی با پنل دانش‌آموز
              </span>
              <h2 className="sp-dark-title">هر سه نمای اصلی پنل دانش‌آموز</h2>
              <p>
                برنامهٔ هفتگی، کارنامهٔ آزمون و گزارش مطالعه را در بخش‌های پنل ببین. اعداد و تاریخ‌ها نمونه‌اند و به پروندهٔ واقعی دانش‌آموزان تعلق ندارند.
              </p>
            </div>

            <div className="sp-showcase-tabs" role="tablist" aria-label="نمای پنل دانش‌آموز">
              {showcaseTabs.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  id={"lp-" + key}
                  aria-controls="lp-pane"
                  aria-selected={tab === key}
                  tabIndex={tab === key ? 0 : -1}
                  className={tab === key ? "is-active" : ""}
                  onClick={() => setTab(key)}
                  onKeyDown={(e) => {
                    const i = showcaseTabs.findIndex(([id]) => id === key);
                    const next = (
                      {
                        ArrowLeft: i + 1,
                        ArrowRight: i - 1,
                        Home: 0,
                        End: showcaseTabs.length - 1,
                      } as Record<string, number>
                    )[e.key];
                    if (typeof next !== "number") return;
                    e.preventDefault();
                    const target = showcaseTabs[(next + showcaseTabs.length) % showcaseTabs.length][0];
                    setTab(target);
                    document.getElementById("lp-" + target)?.focus();
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="sp-showcase-frame" role="tabpanel" id="lp-pane" aria-labelledby={"lp-" + tab}>
              <div className="sp-pane-anim" key={tab} style={{ display: "grid", gap: 14 }}>
                {tab === "week" && (
                  <div className="sp-w-card">
                    <div className="sp-w-cover">
                      <div className="sp-w-cover-info">
                        <span><CalendarDateIcon />۲۲ آذر تا ۲ دی</span>
                        <h3>برنامهٔ دوهفته‌ای — دوازدهم تجربی</h3>
                        <span>۲ از ۱۳ فعالیت تکمیل شده</span>
                      </div>
                      <span className="sp-w-cover-btn" aria-hidden="true">
                        <DownloadIcon />
                        دریافت برنامه
                      </span>
                      <CompletionRing done={weekData[0][0].done} count={samplePlanTotal} label="پیشرفت کل" cover />
                    </div>
                    <div className="sp-w-weekwrap">
                      <div className="sp-w-weeks">
                        {[0, 1].map((w) => (
                          <button
                            key={w}
                            type="button"
                            aria-pressed={showcaseWeek === w}
                            onClick={() => setShowcaseWeek(w as 0 | 1)}
                          >
                            {w === 0 ? "هفتهٔ اول" : "هفتهٔ دوم"}
                            <small>{w === 0 ? "۲۲ تا ۲۶ آذر" : "۲۹ آذر تا ۲ دی"}</small>
                          </button>
                        ))}
                      </div>
                      <div className="sp-w-weeklist">
                        {weekData[showcaseWeek].map((d) => (
                          <div
                            key={d.day + d.month}
                            className="sp-w-dayrow"
                            data-sample-day={d.sampleDay ? "true" : undefined}
                            data-demo-selected={d.sampleDay ? "true" : undefined}
                            style={{ cursor: "default" }}
                          >
                            <span className="sp-w-date">
                              {fa(+d.day)}
                              <small>{d.month}</small>
                            </span>
                            <span className="sp-w-topics">
                              <strong>{d.name}{d.sampleDay && <em>روز منتخب</em>}</strong>
                              <small>{fa(d.minutes)} دقیقه · {d.summary}</small>
                            </span>
                            <span className="sp-w-dayprog">
                              <small>{fa(d.done)}/{fa(d.total)}</small>
                              <i><i style={{ width: `${Math.round((d.done / d.total) * 100)}%` }} /></i>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {tab === "exam" && (
                  <>
                    <div className="sp-w-examstats">
                      <div>
                        <small>آزمون‌های اخیر</small>
                        <b>۱۲</b>
                      </div>
                      <div>
                        <small>آخرین درصد</small>
                        <b>۶۶٪</b>
                      </div>
                      <div>
                        <small>کارنامه‌ها</small>
                        <b>۴</b>
                      </div>
                    </div>
                    <div className="sp-w-card">
                      <div className="sp-w-bars">
                        {examRows.map(([name, pct, meta]) => (
                          <div className="sp-w-bar-item" key={name}>
                            <div className="sp-w-bar-head">
                              <b>{name}</b>
                              <span>{meta} • {fa(pct)}٪</span>
                            </div>
                            <div className="sp-w-progress">
                              <i style={{ width: pct + "%" }} />
                            </div>
                          </div>
                        ))}
                        <div
                          style={{
                            marginTop: 6,
                            padding: "12px 14px",
                            borderRadius: 14,
                            background: "var(--sp-soft)",
                            color: "var(--sp-ink)",
                            display: "flex",
                            alignItems: "flex-start",
                            gap: 8,
                            fontSize: "0.86rem",
                          }}
                        >
                          <LightbulbIcon style={{ color: "#c7821c", width: 20, height: 20, flexShrink: 0, marginTop: 2 }} />
                          <span>
                            پیشنهاد مشاور: این هفته فصل ۳ شیمی را مرور کن و ۳۰ تست زمان‌دار از مبحث‌های دارای خطای تکرارشونده بزن.
                          </span>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {tab === "report" && (
                  <>
                    <div className="sp-w-report-hero">
                      <div>
                        <small>سمپا مشاوره • هفت روز اخیر</small>
                        <h3>۱۶۸۰ دقیقه مطالعه</h3>
                        <p>۵ روز پیوسته • رکورد روزانهٔ ۶۰ روز اخیر ۳۲۰ دقیقه</p>
                        <strong>به مسیرت ادامه بده</strong>
                      </div>
                      <img src="/mentor.webp" alt="" aria-hidden="true" width="224" height="224" loading="lazy" decoding="async" />
                    </div>
                    <div className="sp-w-card" style={{ padding: 18, display: "grid", gap: 14 }}>
                      <div className="sp-w-heat">
                        {heatLevels.map((op, i) => (
                          <i key={i} style={{ opacity: op }} />
                        ))}
                      </div>
                      <div style={{ display: "grid", gap: 10 }}>
                        {progressSubjects.map((sub) => (
                          <div className="sp-w-bar-item" key={sub.name}>
                            <div className="sp-w-bar-head">
                              <b>{sub.name} • {fa(sub.pct)}٪</b>
                              <span>{fa(sub.actual)} از {fa(sub.planned)} دقیقه</span>
                            </div>
                            <div className="sp-w-progress">
                              <i style={{ width: sub.pct + "%" }} />
                            </div>
                            <small style={{ fontSize: "0.75rem", color: "var(--sp-muted)" }}>
                              {fa(sub.tests)} تست • دقت پاسخ‌های ثبت‌شده {fa(sub.acc)}٪
                            </small>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="sp-outcomes">
              {outcomes.map(([title, body]) => (
                <div className="sp-outcome" key={title} data-reveal="">
                  <h3>
                    <CheckCircleIcon />
                    {title}
                  </h3>
                  <p>{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── 4-Step Process ── */}
        <section className="sp-sec" id="how">
          <div className="sp-container">
            <div className="sp-sec-head" data-reveal="">
              <span className="sp-eyebrow">
                <RocketIcon />
                مسیر مشاوره
              </span>
              <h2>از ثبت درخواست تا برنامهٔ منظم<br className="sp-desk-br" /> در چهار قدم</h2>
              <p>
                از ساخت حساب تا فعال شدن خدمت، وضعیت هر مرحله را در پنل بررسی کن.
              </p>
            </div>
            <ol className="sp-steps">
              {(purchaseFirst?purchaseFirstSteps:steps).map(([title, desc], i) => (
                <li className="sp-step" key={title} data-reveal="">
                  <span className="sp-step-num">{fa(i + 1)}</span>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── Coaches Spotlight ── */}
        <section className="sp-sec" id="coaches">
          <div className="sp-container">
            <div className="sp-sec-head" data-reveal="">
              <span className="sp-eyebrow">
                <MedalStarIcon />
                مشاورها
              </span>
              <h2 className="sp-single-title">{purchaseFirst?"مشاورهای سمپا رو بشناس":"مشاورت رو بشناس و انتخاب کن"}</h2>
              <p>
                {loading
                  ? "در حال دریافت فهرست مشاورها…"
                  : unavailable
                    ? "دریافت فهرست مشاورها موقتاً ممکن نشد."
                    : coaches.length
                      ? purchaseFirst?"معرفی مشاوران برای آشنایی است؛ انتخاب مشاور دارای ظرفیت بعد از خرید تأییدشده و تکمیل پرونده انجام می‌شود.":"مشاور مورد نظرت را به‌عنوان ترجیح مشخص کن؛ معرفی در فهرست به معنی رزرو ظرفیت یا تخصیص قطعی نیست."
                      : "در حال حاضر فهرست مشاور فعالی دریافت نشده است."}
              </p>
            </div>

            {(loading || unavailable) && coaches.length > 0 && (
              <div className="sp-empty-card" aria-live="polite">
                <div>
                  <p>
                    فهرست قبلی صرفاً برای اطلاع نمایش داده شده است.
                    {coachCheckedAt !== null && <> آخرین دریافت: {snapshotTime(coachCheckedAt)}.</>}
                  </p>
                </div>
                {unavailable && !loading && (
                  <button type="button" className="sp-btn sp-btn-secondary sp-btn-sm" onClick={refreshCoaches}>
                    تلاش مجدد
                  </button>
                )}
              </div>
            )}
            {loading && coaches.length === 0 ? (
              <div className="sp-skel-row" role="status" aria-label="در حال بارگذاری">
                <div className="sp-skel-card" />
                <div className="sp-skel-card" />
                <div className="sp-skel-card" />
              </div>
            ) : coaches.length ? (
              <div className="sp-coaches">
                {coaches.map((c) => (
                  <article key={c.uid} className="sp-coach">
                    <div className="sp-coach-avatar" aria-hidden="true">
                      <span>{c.name.slice(0, 1).toUpperCase()}</span>
                      {c.profile?.photoPath && <img src={c.profile.photoPath} alt="" loading="lazy"
                        onError={e=>{e.currentTarget.hidden=true;}} />}
                    </div>
                    <div className="sp-coach-name"><h3 dir="auto">{c.name}</h3>
                      {c.profile ? <span className="sp-coach-reviewed">معرفی بازبینی‌شده</span> : <span className="sp-coach-awaiting">مشاور تحصیلی</span>}
                    </div>
                    {c.profile ? <div className="sp-coach-details">
                      <span className="sp-coach-fields">{c.profile.fields.map(field=><span key={field}>{field}</span>)}</span>
                      {c.profile.education && <small>{c.profile.education}</small>}
                      {c.profile.rank && <small className="sp-coach-rank">رتبه {fa(c.profile.rank)} <span>· {c.profile.rankContext}</span></small>}
                      {c.profile.followUp && <small>{c.profile.followUp}</small>}
                    </div> : <p className="sp-coach-placeholder">درخواست مشاوره پس از بررسی ظرفیت نهایی می‌شود.</p>}
                    {!loading && !unavailable && publicCoachProfileHref(c) && (
                      <a className="sp-coach-profile-link" href={publicCoachProfileHref(c)} aria-label={"معرفی کامل "+c.name}>معرفی کامل مشاور <ArrowLeftIcon aria-hidden="true"/></a>
                    )}
                    <button
                      type="button"
                      className="sp-btn sp-btn-secondary sp-btn-sm"
                      disabled={loading || unavailable}
                      onClick={() => {
                        if (loading || unavailable) return;
                        if(!purchaseFirst)sessionStorage.setItem("preferred", c.uid);
                        go();
                      }}
                    >
                      {purchaseFirst?"ساخت حساب و ادامه":"ثبت ترجیح مشاور"}
                      <ArrowLeftIcon />
                    </button>
                  </article>
                ))}
              </div>
            ) : unavailable ? (
              <div className="sp-empty-card">
                <div>
                  <h3>فهرست مشاورها موقتاً در دسترس نیست</h3>
                  <p>می‌توانی دوباره تلاش کنی یا مستقیم درخواستت را ثبت کنی.</p>
                </div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button type="button" className="sp-btn sp-btn-secondary sp-btn-sm" onClick={refreshCoaches}>
                    تلاش مجدد
                  </button>
                  <button type="button" className="sp-btn sp-btn-primary sp-btn-sm" onClick={go}>
                    ثبت درخواست
                    <ArrowLeftIcon />
                  </button>
                </div>
              </div>
            ) : (
              <div className="sp-empty-card">
                <div>
                  <h3>در حال حاضر مشاور فعالی در فهرست نیست</h3>
                  <p>می‌توانی دوباره تلاش کنی یا برای اطلاع از ظرفیت، درخواستت را ثبت کنی.</p>
                  <button type="button" className="sp-btn sp-btn-secondary sp-btn-sm" onClick={refreshCoaches}>
                    تلاش مجدد
                  </button>
                </div>
                <button type="button" className="sp-btn sp-btn-primary sp-btn-sm" onClick={go}>
                  ثبت درخواست
                  <ArrowLeftIcon />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* ── Sticky Split FAQ ── */}
        <section className="sp-sec" id="faq">
          <div className="sp-container">
            <div className="sp-faq-layout">
              <div className="sp-faq-sticky sp-sec-head" style={{ marginBottom: 0 }}>
                <span className="sp-eyebrow">
                  <QuestionCircleIcon />
                  سوال‌های پرتکرار
                </span>
                <h2>هر چیزی که قبل از شروع<br className="sp-desk-br" /> خوبه بدونی</h2>
                <p>
                  اگر قبل از خرید سؤالی داری، از <a href="/about.html">راه‌های پشتیبانی</a> استفاده کن.
                </p>
              </div>
              <div className="sp-faq-list">
                {(purchaseFirst?[["مشاوره از چه زمانی شروع می‌شود؟","اشتراک پس از تأیید پرداخت، تکمیل پرونده و تخصیص معتبر مشاور آغاز می‌شود. دوره از زمان پرداخت محاسبه نمی‌شود."],["هزینه را چطور می‌پردازم؟","مبلغ کامل دوره در پنل، طبق مبلغ و شرایط دقیق سفارش پرداخت می‌شود؛ تمدید خودکار نیست."],["اگر مشاور رشته‌ام ظرفیت نداشته باشد چه می‌شود؟","قبل از خرید، ظرفیت بررسی می‌شود. در صورت عدم تخصیص پس از پرداخت می‌توانی وضعیت را پیگیری یا درخواست بررسی استرداد کنی."],["خریدار زیر ۱۸ سال چه شرایطی دارد؟","خریدار بالغ یا ولی قانونی باید در مسیر بررسی خریدار جداگانه تأیید شود."],...faqs.filter(([q])=>!/(شروع|پرداخت|خرید|مشاور|استرداد|لغو|تمدید)/.test(q))]:faqs).map(([q, a]) => (
                  <details className="sp-faq-item" key={q}>
                    <summary>{q}</summary>
                    <p>{a}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── Study Journal ── */}
        <section className="sp-sec" id="read">
          <div className="sp-container">
            <div className="sp-sec-head" data-reveal="">
              <span className="sp-eyebrow">
                <DiplomaIcon />
                مجلهٔ سمپا
              </span>
              <h2 className="sp-single-title">راهنمای عملی مطالعه و تحلیل آزمون</h2>
              <p>نکته‌های کوتاه و کاربردی برای اینکه هر هفته را هوشمندانه‌تر جمع کنی.</p>
            </div>
            <div className="sp-journal">
              {posts.map(([t, p], i) => (
                <article className="sp-article" key={t} data-reveal="">
                  <details>
                    <summary>{t}</summary>
                    <p>{p}</p>
                  </details>
                  <a className="sp-article-link" href={"/" + (paths[i] ?? "guides") + ".html"}>
                    مطالعهٔ کامل راهنما
                    <ArrowLeftIcon />
                  </a>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ── Closing CTA with Mascot ── */}
        <div className="sp-container">
          <div className="sp-cta-wrap" data-reveal="">
            <img className="sp-cta-mascot" src="/mascot.webp" alt="" aria-hidden="true" width="720" height="460" loading="lazy" decoding="async" />
            <section className="sp-cta-band">
              <div>
                <span className="sp-eyebrow sp-eyebrow-dark">
                  <ShieldCheckIcon />
                  شروع امن و شفاف
                </span>
                <h2>مشاوره‌ات رو شروع کن</h2>
                <p>
                  {purchaseFirst?"حساب بساز و اشتراک مناسب را انتخاب کن. بعد از تأیید پرداخت و تکمیل پرونده، مشاور دارای ظرفیت را انتخاب کن.":"پایه، هدفت و ساعت‌های آزادت را ثبت کن. بعد از تخصیص مشاور، زمان شروع و جزئیات برنامه را با هم هماهنگ کنید."}
                </p>
              </div>
              <button type="button" className="sp-btn sp-btn-lime" onClick={go}>
                ثبت درخواست مشاوره
                <ArrowLeftIcon />
              </button>
            </section>
          </div>
        </div>
      </main>

      {/* ── Footer ── */}
      <footer className="sp-footer">
        <div className="sp-container">
          <div className="sp-foot-grid">
            <div className="sp-foot-brand">
              <div className="sp-foot-brand-top">
                <Brand />
                <p>
                  همراه مسیر مطالعه و برنامه‌ریزی کنکور؛ اتصال برنامهٔ هفتگی،
                  پیگیری روزانه و تحلیل آزمون زیر نظر مشاور اختصاصی.
                </p>
              </div>
              <div className="sp-foot-cta">
                <a className="sp-btn sp-btn-primary sp-btn-sm" href="#plans">
                  انتخاب طرح
                  <ArrowLeftIcon />
                </a>
                <span className="sp-foot-tags">دهم تا دوازدهم · تجربی، ریاضی، انسانی</span>
              </div>
            </div>
            <div className="sp-foot-col">
              <h3>بخش‌ها</h3>
              <div className="sp-foot-links">
                <a href="#plans">طرح‌ها</a>
                <a href="#services">امکانات</a>
                <a href="#preview">پنل دانش‌آموز</a>
                <a href="#how">مسیر مشاوره</a>
                <a href="#faq">سوال‌ها</a>
              </div>
            </div>
            <div className="sp-foot-col">
              <h3>دسترسی</h3>
              <div className="sp-foot-links">
                <a
                  href="/#/signup"
                  onClick={(e) => {
                    e.preventDefault();
                    showAuth("signup");
                  }}
                >
                  ثبت‌نام
                </a>
                <a href="/about.html">درباره و پشتیبانی</a>
                <a href="/terms.html">شرایط استفاده و انصراف</a>
                <a href="/privacy.html">حریم خصوصی</a>
                <a href="https://sampanote.ir">سمپا نوت ↗</a>
              </div>
            </div>
            <div className="sp-foot-col sp-foot-col-wide">
              <h3>راهنما</h3>
              <div className="sp-foot-links">
                <a href="/guides.html">مجلهٔ سمپا</a>
                <a href="/consulting.html">راهنمای مشاوره تحصیلی</a>
                <a href="/daily-study.html">هدف مطالعهٔ روزانه</a>
                <a href="#coaches">انتخاب مشاور</a>
              </div>
            </div>
          </div>

          <div className="sp-foot-bottom">
            <small>© {(1405).toLocaleString("fa-IR",{useGrouping:false})} سمپا مشاوره · تمام حقوق محفوظ است.</small>
            <span
              className="sp-enamad"
              dangerouslySetInnerHTML={{
                __html: `<a referrerpolicy='origin' target='_blank' rel='noopener' href='https://trustseal.enamad.ir/?id=9400097&Code=jPnd9ovlThYBfBO2PrDAn176w64iVfCD'><img referrerpolicy='origin' src='https://trustseal.enamad.ir/logo.aspx?id=9400097&Code=jPnd9ovlThYBfBO2PrDAn176w64iVfCD' alt='' style='cursor:pointer' code='jPnd9ovlThYBfBO2PrDAn176w64iVfCD'><span>استعلام نشان اعتماد</span></a>`,
              }}
            />
            <a className="sp-backtop" href="#page-top" onClick={(event) => {
              event.preventDefault();
              window.scrollTo({top:0,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
            }}>بازگشت به بالای صفحه ↑</a>
          </div>
        </div>
      </footer>

      {checkoutTier && offerState.status === "ready" && (
        <CheckoutModal
          purchaseFirst={purchaseFirst}
          initialTier={checkoutTier}
          offers={offers}
          onClose={() => setCheckoutTier(null)}
          onContinue={(t, mode) => {
            // Remember only the selected plan, never personal details.
            sessionStorage.setItem("sampa.selectedOffer", t);
            setCheckoutTier(null);
            showAuth(mode);
          }}
        />
      )}
    </div>
  );
}
