import { lazy, Suspense, useEffect, useState } from "react";
import {
  ArrowLeftIcon,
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
  FireIcon,
} from "@solar-icons/react/bold-duotone";
import { Brand, Theme, Modal, Form, Field, api, digits, token, fa } from "./ui";
const Sample = lazy(() => import("./Sample"));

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
    "با آزمون‌های زمان‌دار و شبیه‌ساز کنکور، نقاط ضعفت رو قبل از آزمون اصلی پیدا کن.",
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

const plans = [
  {
    name: "پایه",
    desc: "برای شروع منظم و ساختن عادت مطالعه روزانه.",
    featured: false,
    features: [
      "برنامهٔ هفتگی شخصی",
      "برنامه و گزارش روزانه",
      "پیگیری گفت‌وگویی با مشاور",
    ],
  },
  {
    name: "هوشمند",
    desc: "برای دانش‌آموزی که می‌خواد سریع‌تر و دقیق‌تر پیش بره.",
    featured: true,
    features: [
      "همهٔ امکانات طرح پایه",
      "دستیار و تحلیل هوشمند",
      "تحلیل آزمون و پیشنهاد مرور",
      "اولویت در پاسخ‌گویی مشاور",
    ],
  },
  {
    name: "جامع",
    desc: "همراهی کامل تا کنکور، از برنامه تا آزمون‌های جمع‌بندی.",
    featured: false,
    features: [
      "همهٔ امکانات طرح هوشمند",
      "آزمون‌های آمادگی اختصاصی",
      "جلسهٔ برنامه‌ریزی ماهانه",
      "بررسی کامل کارنامه و جمع‌بندی",
    ],
  },
];

const reviews = [
  [
    "قبلاً نمی‌دونستم از کجا شروع کنم. حالا برنامهٔ هفته‌ام مشخصه و هر شب با خیال راحت می‌خوابم که کارهای امروزم رو انجام دادم.",
    "نگار",
    "دوازدهم تجربی",
  ],
  [
    "گزارش روزانه باعث شد دیگه الکی وقتم هدر نره. مشاورم هر هفته با توجه به آزمون، برنامه‌م رو تغییر می‌ده.",
    "امیرعلی",
    "یازدهم ریاضی",
  ],
  [
    "تحلیل آزمون‌ها بهترین بخششه. فهمیدم اشتباه‌هام از بی‌دقتی بوده و برای مرورش وقت مشخص گرفتم.",
    "سارا",
    "دوازدهم انسانی",
  ],
];

const faqs = [
  [
    "مشاورم رو چطور انتخاب می‌کنم؟",
    "در فرم درخواست، پایه، رشته و هدف‌ت رو می‌نویسی. مشاور مناسب درخواستت رو بررسی می‌کنه و اگر مشاور مشخصی رو از قبل انتخاب کرده باشی، همون مشاور پرونده‌ات رو می‌گیره.",
  ],
  [
    "اگه برنامه با شرایطم جور نباشه چی؟",
    "برنامه هر هفته با گزارش‌های تو به‌روز می‌شه. اگر زمان‌بندی یا حجم دروس با شرایطت نخونه، در گفت‌وگو با مشاور اصلاحش می‌کنی.",
  ],
  [
    "تحلیل آزمون دقیقاً شامل چیه؟",
    "بعد از هر آزمون، مبحث‌های غلط و نزده بررسی می‌شن. خروجی این بررسی چند تمرین مشخص برای هفتهٔ بعد و زمان مرور برای همون مبحث‌هاست.",
  ],
  [
    "پشتیبانی و ارتباط با مشاور چطوریه؟",
    "گفت‌وگو با مشاور در پنل شخصی انجام می‌شه. گزارش‌های روزانه‌ات رو ثبت می‌کنی و مشاور با دیدن اون‌ها راهنمایی‌ات می‌کنه.",
  ],
  [
    "برای کدوم پایه‌ها و رشته‌هاست؟",
    "سمپا مشاوره برای پایه‌های دهم، یازدهم و دوازدهم در رشته‌های تجربی، ریاضی و انسانی آماده شده. هدف‌گذاری هر دانش‌آموز بر اساس پایه و آزمون‌های خودش انجام می‌شه.",
  ],
  [
    "چطور شروع کنم و هزینه چطور حساب می‌شه؟",
    "از دکمهٔ «درخواست مشاوره» حساب بساز، فرم کوتاه رو پر کن و طرح مورد نظرت رو انتخاب کن. جزئیات هزینه بعد از بررسی درخواست و انتخاب طرح مشخص می‌شه.",
  ],
];

const posts = [
  [
    "برای ریاضی چه کتابی بخرم؟",
    "اگر در حل مثال‌های کتاب مشکل داری، با درسنامه و تمرین تشریحی شروع کن. وقتی تونستی یک تیپ سؤال رو بدون راهنمایی حل کنی، ده تست آموزشی از همون مبحث بزن. برای تثبیت، اشتباه‌ها رو دو روز بعد دوباره حل کن. وقتی دقتت پایدار شد، سراغ تست‌های ترکیبی و زمان‌دار برو.",
  ],
  [
    "چطور آزمونم رو تحلیل کنم؟",
    "اول پاسخ‌های غلط و نزده رو بدون محدودیت زمان حل کن. سؤال‌هایی که هنوز در اون‌ها گیر می‌کنی به مرور نیاز دارن. سؤال‌هایی که این بار درست حل کردی رو بررسی کن تا علت اشتباه رو پیدا کنی. برای دو مورد پرتکرار، در برنامه بعدی زمان مشخص بذار.",
  ],
  [
    "چرا از برنامه عقب می‌افتم؟",
    "سه روز زمان واقعی مطالعه رو یادداشت کن. زمان استراحت و رفت‌وآمد رو جدا حساب کن. اگر یک پارت همیشه نیمه‌کاره می‌مونه، اون رو کوتاه‌تر کن و برای آخر هفته یک بازهٔ جبرانی بذار.",
  ],
];

type Tab = "week" | "exam" | "report";
const tabs: [Tab, string][] = [
  ["week", "برنامهٔ هفتگی"],
  ["exam", "تحلیل آزمون"],
  ["report", "گزارش مطالعه"],
];

type AuthMode = "" | "login" | "signup";
const authFromHash = (): AuthMode =>
  location.hash === "#/signup"
    ? "signup"
    : location.hash === "#/login"
      ? "login"
      : "";

function Auth({
  signup,
  onSwitch,
}: {
  signup: boolean;
  onSwitch: (signup: boolean) => void;
}) {
  const [mode, set] = useState(signup ? "ثبت‌نام" : "ورود"),
    [mail, enable] = useState<boolean>(),
    [email, setEmail] = useState(""),
    [proof, verify] = useState(""),
    [failed, fail] = useState(false);
  useEffect(() => {
    api("auth/features")
      .then((x) => enable(x.emailVerification))
      .catch(() => fail(true));
  }, []);
  const reg = mode === "ثبت‌نام",
    reset = mode === "رمز جدید",
    forgot = mode === "فراموشی رمز",
    confirm = mode === "تأیید ایمیل",
    start = reg && mail && !proof;
  if (mail === undefined)
    return <p>{failed ? "سرویس ورود در دسترس نیست." : "چند لحظه صبر کن…"}</p>;
  return (
    <>
      <Form
        key={mode + !!proof}
        label={start || forgot ? "ارسال کد" : mode}
        save={async (v) => {
          if (start || forgot) {
            await api(forgot ? "auth/password/forgot" : "auth/email/start", {
              email: v.email,
            });
            setEmail(v.email);
            set(forgot ? "رمز جدید" : "تأیید ایمیل");
            return;
          }
          if (confirm) {
            verify(
              (await api("auth/email/confirm", { email, code: digits(v.code) }))
                .emailProof,
            );
            set("ثبت‌نام");
            return;
          }
          if (reset) {
            await api("auth/password/reset", {
              email,
              password: v.password,
              code: digits(v.code),
            });
            set("ورود");
            return;
          }
          const data = await api(reg ? "auth/register" : "auth/login", {
            ...v,
            emailProof: proof || undefined,
            acceptTerms: reg || undefined,
            email: proof ? email : v.email,
          });
          sessionStorage.setItem(token, data.token);
          location.reload();
        }}
      >
        {reg && !start && <Field name="name" label="نام و نام خانوادگی" />}
        {confirm || reset || proof ? (
          <p>{email}</p>
        ) : (
          <Field name="email" label="ایمیل" type="email" value={email} />
        )}
        {(confirm || reset) && (
          <label>
            کد شش‌رقمی ایمیل
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
            />
          </label>
        )}
        {!confirm && !start && !forgot && (
          <Field
            name="password"
            label={reset ? "رمز تازه" : "رمز عبور"}
            type="password"
          />
        )}
        {reg && !start && (
          <label className="row">
            <input type="checkbox" required />
            با ایجاد حساب و ذخیرهٔ اطلاعات برای خدمات مشاوره موافقم.
          </label>
        )}
      </Form>
      <div className="row split">
        <button
          className="ghost"
          onClick={() => {
            verify("");
            const next = mode === "ورود";
            set(next ? "ثبت‌نام" : "ورود");
            onSwitch(next);
          }}
        >
          {mode === "ورود" ? "ساخت حساب" : "بازگشت به ورود"}
        </button>
        {mail && mode === "ورود" && (
          <button className="ghost" onClick={() => set("فراموشی رمز")}>
            رمزم یادم نیست
          </button>
        )}
      </div>
    </>
  );
}

export function Landing() {
  const [modal, setModal] = useState(""),
    [auth, setAuth] = useState<AuthMode>(() => authFromHash()),
    [tab, setTab] = useState<Tab>("week"),
    [coaches, list] = useState<{ uid: string; name: string; bio: string }[]>(
      [],
    ),
    [unavailable, fail] = useState(false);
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
    setModal("");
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
    api("coaches")
      .then((rows) => {
        list(rows);
        const coach = new URLSearchParams(location.search).get("coach");
        if (coach && rows.some((c: { uid: string }) => c.uid === coach)) {
          sessionStorage.setItem("preferred", coach);
          showAuth("signup");
        }
      })
      .catch(() => fail(true));
  }, []);
  const go = () => showAuth("signup");
  if (auth)
    return (
      <div className="landing">
        <header className="lp-header">
          <div className="wrap lp-header-in">
            <Brand />
            <button className="ghost lp-header-back" onClick={closeAuth}>
              بازگشت به صفحه اصلی
            </button>
            <div className="row">
              <Theme />
            </div>
          </div>
        </header>
        <main className="wrap auth-page">
          <section className="panel auth-card">
            <span className="kicker">
              <ShieldCheckIcon />
              {auth === "signup" ? "ساخت حساب" : "ورود به حساب"}
            </span>
            <h2>
              {auth === "signup"
                ? "حساب جدید بساز"
                : "به سمپا مشاوره خوش برگشتی"}
            </h2>
            <p>
              {auth === "signup"
                ? "اطلاعاتت رو وارد کن تا پروندهٔ مشاوره‌ات ساخته بشه."
                : "ایمیل و رمزت رو وارد کن تا وارد پنل شخصی‌ات بشی."}
            </p>
            <Auth
              key={auth}
              signup={auth === "signup"}
              onSwitch={switchAuth}
            />
          </section>
          <section className="auth-side">
            <span className="kicker">
              <StarsIcon />
              سمپا مشاوره
            </span>
            <h1>مسیرت رو از همین امروز منظم کن</h1>
            <p>
              با ساختن حساب، برنامهٔ هفتگی شخصی‌ات رو می‌بینی، هر روز گزارش
              می‌دی و مشاورت مسیرت رو پیگیری می‌کنه.
            </p>
            <ul className="lp-trust auth-benefits">
              <li>
                <CheckCircleIcon /> برنامهٔ هفتگی اختصاصی
              </li>
              <li>
                <CheckCircleIcon /> پیگیری روزانه با مشاور
              </li>
              <li>
                <CheckCircleIcon /> تحلیل آزمون و گزارش پیشرفت
              </li>
            </ul>
            <figure className="panel auth-review">
              <blockquote>
                «حالا برنامهٔ هفته‌ام مشخصه و می‌دونم هر روز دقیقاً چی کار کنم.»
              </blockquote>
              <figcaption>نگار • دوازدهم تجربی</figcaption>
            </figure>
          </section>
        </main>
      </div>
    );
  return (
    <div className="landing">
      <header className="lp-header">
        <div className="wrap lp-header-in">
          <Brand />
          <nav aria-label="منوی اصلی">
            <a href="#services">خدمات</a>
            <a href="#how">مسیر مشاوره</a>
            <a href="#preview">پنل دانش‌آموز</a>
            <a href="#plans">طرح‌ها</a>
            <a href="#faq">سوال‌ها</a>
          </nav>
          <div className="row">
            <Theme />
            <button className="ink" onClick={() => showAuth("login")}>
              ورود و ثبت‌نام
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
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
            <div className="row lp-hero-cta">
              <button className="primary" onClick={go}>
                درخواست مشاوره <ArrowLeftIcon />
              </button>
              <button className="ghost" onClick={() => setModal("نمونه برنامه")}>
                <Book2Icon />
                دیدن نمونه برنامه
              </button>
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
            <img src="/mentor.webp" alt="" fetchPriority="high" />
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
            <small>همراه تا روز کنکور</small>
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
              تحلیل آزمون و گزارش پیشرفت، همه‌چیز در یک پروندهٔ شخصی کنار هم
              قرار می‌گیره.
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
            <div className="lp-tabs" role="tablist" aria-label="نمای پنل دانش‌آموز">
              {tabs.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  className={tab === key ? "on" : ""}
                  onClick={() => setTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="lp-dash">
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
          {coaches.length ? (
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
                    ? "چند دقیقهٔ دیگه دوباره صفحه رو باز کن یا درخواستت رو ثبت کن."
                    : "درخواستت رو ثبت کن؛ با دونستن پایه، رشته و هدفت، مشاور مناسب برات معرفی می‌شه."}
                </p>
              </div>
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
            <h2>طرحی که به نیازت می‌خوره انتخاب کن</h2>
            <p>
              هر سه طرح با مشاور اختصاصی و برنامهٔ شخصی شروع می‌شن. هرچی جلوتر
              بری، امکانات بیشتری برای تحلیل و جمع‌بندی در اختیارت قرار می‌گیره.
            </p>
          </div>
          <div className="lp-plans">
            {plans.map((p) => (
              <article
                key={p.name}
                className={`panel lp-plan${p.featured ? " featured" : ""}`}
              >
                {p.featured && <span className="lp-badge">پیشنهاد سمپا</span>}
                <h3>{p.name}</h3>
                <p>{p.desc}</p>
                <ul>
                  {p.features.map((f) => (
                    <li key={f}>
                      <CheckCircleIcon />
                      {f}
                    </li>
                  ))}
                </ul>
                <button className={p.featured ? "primary" : ""} onClick={go}>
                  شروع مشاوره <ArrowLeftIcon />
                </button>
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
              نمونهٔ برنامهٔ یک هفته مرور کنکور تجربی رو باز کن، روزها رو عوض کن
              و ببین برنامهٔ سمپا چطور چیده می‌شه.
            </p>
          </div>
          <div className="row">
            <button onClick={() => setModal("نمونه برنامه")}>
              دیدن نمونه برنامه <ArrowLeftIcon />
            </button>
            <button className="lp-ghost-light" onClick={go}>
              درخواست مشاوره
            </button>
          </div>
        </section>

        <section className="lp-sec" id="reviews">
          <div className="lp-sec-head">
            <span className="kicker">
              <FireIcon />
              تجربهٔ دانش‌آموزان
            </span>
            <h2>وقتی برنامه منظم می‌شه، همه‌چیز عوض می‌شه</h2>
            <p>
              نظراتی از دانش‌آموزهایی که مسیر مطالعه‌شون رو با سمپا منظم‌تر
              کردن.
            </p>
          </div>
          <div className="lp-reviews">
            {reviews.map(([text, name, grade]) => (
              <figure key={name} className="panel lp-review">
                <StarsIcon className="lp-quote" />
                <blockquote>{text}</blockquote>
                <figcaption>
                  <b>{name}</b>
                  <small>{grade}</small>
                </figcaption>
              </figure>
            ))}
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
              اگر جواب سوالت رو اینجا پیدا نکردی، حساب بساز و در پنل با مشاور
              در میون بذار.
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
            {posts.map(([t, p]) => (
              <details key={t} className="panel">
                <summary>{t}</summary>
                <p>{p}</p>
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
              همین امروز درخواستت رو ثبت کن؛ مشاور مناسب پایه و رشته‌ات
              درخواستت رو بررسی می‌کنه و برنامه‌ات از همین هفته شروع می‌شه.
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
                سمپا مشاوره، همراه دانش‌آموزهای کنکوری از برنامه‌ریزی روزانه تا
                تحلیل آزمون و جمع‌بندی نهایی است.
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
              <button className="lp-link" onClick={() => setModal("نمونه برنامه")}>
                نمونه برنامه
              </button>
              <a href="https://sampanote.ir">سمپا نوت ↗</a>
            </div>
            <div>
              <h3>راهنما</h3>
              <a href="#read">مجلهٔ سمپا</a>
              <a href="#coaches">انتخاب مشاور</a>
              <a href="#preview">پنل دانش‌آموز</a>
              <a href="#reviews">تجربهٔ دانش‌آموزان</a>
            </div>
          </div>
          <div className="row split lp-foot-bottom">
            <small>© {fa(1405)} سمپا مشاوره</small>
            <small dir="ltr">
              <a href="https://www.figma.com/community/file/1166831539721848736">
                Solar Icons by 480 Design
              </a>{" "}
              ·{" "}
              <a href="https://creativecommons.org/licenses/by/4.0/">
                CC BY 4.0
              </a>
            </small>
          </div>
        </div>
      </footer>

      {modal && (
        <Modal title={modal} close={() => setModal("")}>
          <Suspense fallback={<p>دریافت برنامه…</p>}>
            <Sample />
          </Suspense>
          <button className="primary" onClick={go}>
            برنامهٔ شخصی می‌خوام
          </button>
        </Modal>
      )}
    </div>
  );
}
