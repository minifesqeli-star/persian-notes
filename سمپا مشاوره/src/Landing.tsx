import { lazy, Suspense } from "react";
const Sample = lazy(() => import("./Sample"));
import { useState, useEffect } from "react";
import {
  ArrowLeftIcon,
  CalendarIcon,
  ChatSquareIcon,
  GraphUpIcon,
  CheckCircleIcon,
  StarsIcon,
  Book2Icon,
  ClockCircleIcon,
} from "@solar-icons/react/bold-duotone";
import { Brand, Theme, Modal, Form, Field, api, digits, token, fa } from "./ui";
const tools = [
  [
    CalendarIcon,
    "برنامهٔ شخصی",
    "ساعت کلاس، زمان استراحت و هدفت رو کنار هم می‌ذاریم تا برنامه‌ات قابل اجرا باشه.",
  ],
  [
    ChatSquareIcon,
    "پیگیری روزانه",
    "زمان مطالعه و تعداد تست‌هات رو ثبت کن. مشاورت گزارش رو می‌بینه و باهات در ارتباطه.",
  ],
  [
    GraphUpIcon,
    "تحلیل آزمون",
    "با بررسی پاسخ‌ها و مبحث‌های هر آزمون، برای مرور و تمرین هفتهٔ بعد تصمیم بگیر.",
  ],
] as const;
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
function Auth({ signup }: { signup: boolean }) {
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
            set(mode === "ورود" ? "ثبت‌نام" : "ورود");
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
  const [modal, open] = useState(""),
    [coaches, list] = useState<{ uid: string; name: string; bio: string }[]>(
      [],
    ),
    [unavailable, fail] = useState(false);
  useEffect(() => {
    api("coaches")
      .then((rows) => {
        list(rows);
        const coach = new URLSearchParams(location.search).get("coach");
        if (coach && rows.some((c: { uid: string }) => c.uid === coach)) {
          sessionStorage.setItem("preferred", coach);
          open("ثبت‌نام");
        }
      })
      .catch(() => fail(true));
  }, []);
  const go = () => open("ثبت‌نام");
  return (
    <div className="wrap">
      <header>
        <Brand />
        <nav>
          <a href="#services">خدمات مشاوره</a>
          <a href="#coaches">مشاورها</a>
          <a href="#plans">طرح‌ها</a>
          <a href="#read">مجلهٔ سمپا</a>
        </nav>
        <div className="row">
          <Theme />
          <button className="ink" onClick={() => open("ورود")}>
            ورود و ثبت‌نام
          </button>
        </div>
      </header>
      <main>
        <section className="hero">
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
              از هر آزمون برای قدم بعدی کمک بگیر.
            </p>
            <div className="row">
              <button className="primary" onClick={go}>
                درخواست مشاوره <ArrowLeftIcon />
              </button>
              <button className="ghost" onClick={() => open("نمونه برنامه")}>
                <Book2Icon />
                دیدن نمونه برنامه
              </button>
            </div>
          </article>
          <div className="scene" aria-hidden="true">
            <div className="orbit"></div>
            <StarsIcon className="spark" />
            <img src="/mentor.webp" alt="" fetchPriority="high" />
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
        <div className="grid" id="services">
          {tools.map(([Icon, t, p]) => (
            <article key={t} className="panel">
              <div className="row">
                <span className="tile">
                  <Icon />
                </span>
                <h2>{t}</h2>
              </div>
              <p>{p}</p>
            </article>
          ))}
        </div>
        <section className="band" id="coaches">
          <div>
            <h2>مشاورت رو انتخاب کن</h2>
            <p>
              {unavailable
                ? "دریافت فهرست مشاورها ممکن نشد."
                : coaches.length
                  ? "در فرم درخواست، مشاور مورد نظرت رو مشخص کن."
                  : "با ثبت پایه، رشته و هدفت، برای انتخاب مشاور درخواست بده."}
            </p>
          </div>
          <button onClick={go}>
            ثبت درخواست <ArrowLeftIcon />
          </button>
        </section>
        <div className="grid">
          {coaches.map((c) => (
            <article key={c.uid} className="panel">
              <h3>{c.name}</h3>
              <p>{c.bio}</p>
              <button
                onClick={() => {
                  sessionStorage.setItem("preferred", c.uid);
                  go();
                }}
              >
                انتخاب مشاور
              </button>
            </article>
          ))}
        </div>
        <section id="plans">
          <h2>طرح‌های مشاوره</h2>
          <div className="grid">
            {["پایه", "هوشمند", "جامع"].map((p, i) => (
              <article className="panel stack" key={p}>
                <h3>{p}</h3>
                {[
                  "برنامه و گزارش روزانه",
                  "دستیار و تحلیل هوشمند",
                  "آزمون آمادگی",
                ]
                  .slice(0, i + 1)
                  .map((s) => (
                    <span key={s} className="row">
                      <CheckCircleIcon />
                      {s}
                    </span>
                  ))}
                <button onClick={go}>شروع مشاوره</button>
              </article>
            ))}
          </div>
        </section>
        <section id="read">
          <h2>مجلهٔ سمپا</h2>
          {posts.map(([t, p]) => (
            <details key={t}>
              <summary>{t}</summary>
              <p>{p}</p>
            </details>
          ))}
        </section>
        <footer className="row split">
          <Brand />
          <small dir="ltr">
            <a href="https://www.figma.com/community/file/1166831539721848736">
              Solar Icons by 480 Design
            </a>{" "}
            ·{" "}
            <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
          </small>
          <a href="https://sampanote.ir">سمپا نوت ↗</a>
        </footer>
      </main>
      {modal && (
        <Modal title={modal} close={() => open("")}>
          {modal === "نمونه برنامه" ? (
            <>
              <Suspense fallback={<p>دریافت برنامه…</p>}>
                <Sample />
              </Suspense>
              <button className="primary" onClick={go}>
                برنامهٔ شخصی می‌خوام
              </button>
            </>
          ) : (
            <Auth signup={modal === "ثبت‌نام"} />
          )}
        </Modal>
      )}
    </div>
  );
}
