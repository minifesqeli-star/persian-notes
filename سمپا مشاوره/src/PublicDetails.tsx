import { coachFieldLabel } from "../coachRoster";
import { AnswerRow } from "./AnswerRow";
import { startingSteps } from "./HomeOverview";
import { PLAN_NAMES } from "../planIdentity";
import { LinkArrow } from "./LinkArrow";
import {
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
  DocumentTextIcon,
  LightbulbIcon,
  MedalStarIcon,
  QuestionCircleIcon,
  MicrophoneIcon,
  PaperclipIcon,
  ClipboardCheckIcon,
} from "@solar-icons/react/bold-duotone";
import { useEffect, useState } from "react";
import { Brand, api, fa } from "./ui";
import { DownloadPage } from "./Download";
import { publicSnapshot } from "./publicSnapshot";
import { faqs, buyerQuestions } from "./publicContent";
import {
  readPublicCoaches,
  publicCoachProfileHref,
  type PublicCoach,
} from "../publicCoach";
import type { PublicSection } from "./publicRoutes";
type DeskTab = "خانه" | "برنامه" | "گفت‌وگو" | "آزمون";
type ShowcaseTab = "week" | "exam" | "report";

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
    {
      day: "22",
      month: "آذر",
      name: "شنبه",
      sampleDay: true,
      minutes: sampleSteps.reduce((sum, step) => sum + step.minutes, 0),
      summary: "زیست‌شناسی، شیمی، ریاضی",
      done: sampleSteps.filter((step) => step.defaultDone).length,
      total: sampleSteps.length,
    },
    {
      day: "23",
      month: "آذر",
      name: "یک‌شنبه",
      sampleDay: false,
      minutes: 210,
      summary: "ریاضی، فیزیک",
      done: 0,
      total: 3,
    },
    {
      day: "24",
      month: "آذر",
      name: "دوشنبه",
      sampleDay: false,
      minutes: 150,
      summary: "زیست‌شناسی، مرور خطا",
      done: 0,
      total: 2,
    },
    {
      day: "25",
      month: "آذر",
      name: "سه‌شنبه",
      sampleDay: false,
      minutes: 180,
      summary: "شیمی، ریاضی",
      done: 0,
      total: 3,
    },
    {
      day: "26",
      month: "آذر",
      name: "چهارشنبه",
      sampleDay: false,
      minutes: 120,
      summary: "جمع‌بندی و تست زمان‌دار",
      done: 0,
      total: 2,
    },
  ],
  [
    {
      day: "29",
      month: "آذر",
      name: "شنبه",
      sampleDay: false,
      minutes: 195,
      summary: "فیزیک، زیست‌شناسی",
      done: 0,
      total: 3,
    },
    {
      day: "30",
      month: "آذر",
      name: "یک‌شنبه",
      sampleDay: false,
      minutes: 165,
      summary: "شیمی، ریاضی",
      done: 0,
      total: 3,
    },
    {
      day: "01",
      month: "دی",
      name: "دوشنبه",
      sampleDay: false,
      minutes: 180,
      summary: "آزمون آمادگی مبحثی",
      done: 0,
      total: 2,
    },
    {
      day: "02",
      month: "دی",
      name: "سه‌شنبه",
      sampleDay: false,
      minutes: 150,
      summary: "تحلیل آزمون و اصلاح برنامه",
      done: 0,
      total: 2,
    },
  ],
];

const samplePlanTotal = weekData
  .flat()
  .reduce((sum, day) => sum + day.total, 0);

const heatLevels = [
  0.14, 0.45, 0.72, 0.55, 0.9, 0.68, 0.25, 0.85, 0.95, 0.62, 0.38, 0.78, 0.5,
  0.16, 0.88, 0.7, 0.92, 0.44, 0.6, 0.84, 0.96, 0.52, 0.76, 0.3, 0.8, 0.94,
  0.66, 0.86, 0.48, 1.0,
];

function SampleAnswerSheet() {
  const [responses, setResponses] = useState([2, 1, 0, 3]);
  const [keys, setKeys] = useState([2, 4, 1, 3]);
  const [keyMode, setKeyMode] = useState(false);
  const values = keyMode ? keys : responses;
  return (
    <div className="sp-w-card sp-sample-sheet" data-key={keyMode}>
      <div role="group" aria-label="پاسخ‌نامه">
        <button type="button" aria-pressed={!keyMode} onClick={() => setKeyMode(false)}>پاسخ‌های من</button>
        <button type="button" aria-pressed={keyMode} onClick={() => setKeyMode(true)}>کلید صحیح</button>
      </div>
      {values.map((value, i) => (
        <AnswerRow key={i} index={i} value={value}
          onChange={(index, choice) => {
            const update = keyMode ? setKeys : setResponses;
            update(current => current.map((v, j) => j === index ? choice : v));
          }}
        />
      ))}
    </div>
  );
}

const examRows: [string, number, string][] = [
  ["زیست‌شناسی", 76, "۳۴ تست • ۲۶ درست"],
  ["فیزیک", 66, "۲۵ تست • ۱۷ درست"],
  ["شیمی", 64, "۳۰ تست • ۲۰ درست"],
  ["ریاضی", 58, "۲۵ تست • ۱۵ درست"],
];

const progressSubjects = [
  {
    name: "زیست‌شناسی",
    pct: 86,
    actual: 300,
    planned: 350,
    tests: 90,
    acc: 82,
  },
  { name: "شیمی", pct: 75, actual: 225, planned: 300, tests: 75, acc: 76 },
  { name: "ریاضی", pct: 67, actual: 200, planned: 300, tests: 65, acc: 71 },
  { name: "فیزیک", pct: 67, actual: 180, planned: 270, tests: 55, acc: 74 },
];

const deskTabs: Array<{
  id: DeskTab;
  icon: typeof HomeSmileIcon;
  sub: string;
}> = [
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

const services = [
  [CalendarDateIcon, "برنامهٔ هفتگی", "زمان‌بندی درس‌ها و دریافت PDF",
    "برنامهٔ هر روز را با ساعت کلاس‌ها و آزمون‌هایت تطبیق بده. نسخهٔ منتشرشده را دانلود کن و برنامه‌های قبلی را در تاریخچه ببین."],
  [ListCheckIcon, "مسیر امروز", "ثبت ساعت مطالعه، تست و تسلط",
    "هر بخش از برنامه را که تمام کردی، زمان واقعی مطالعه و تعداد تست‌ها را ثبت کن. برای بخش‌های نیمه‌تمام می‌توانی دلیل بنویسی."],
  [ChartSquareIcon, "روند مطالعه", "مقایسهٔ برنامه با عملکرد هر درس",
    "از گزارش‌های روزانه ببین برای هر درس چقدر وقت گذاشتی و چند تست زدی. یادداشت گزارش را هم در گفت‌وگو با مشاور می‌بینی."],
  [ChatSquareIcon, "گفت‌وگو و جلسه‌ها", "پیام صوتی، فایل و تقویم شمسی",
    "از بالای گفت‌وگو به فایل‌ها و پیام‌های سنجاق‌شده برگرد. زمان جلسه‌ها را به وقت ایران ببین و سؤال‌های آزمون را در همان پرونده بپرس."],
  [ClipboardCheckIcon, "آزمون و کارنامه", "ثبت پاسخ‌نامه و بررسی خطاها",
    "فایل کارنامه را برای مشاور بفرست یا پاسخ‌ها و کلید را وارد کن. برای آزمون با نمرهٔ منفی یک‌سوم، درصد و سؤال‌های غلط و نزده را جدا ببین."],
  [TargetIcon, "مرور هدفمند", "انتخاب مبحث برای تمرین بعدی",
    "با مشاورت مشخص کن کدام اشتباه‌ها نیاز به مرور دارند. در طرح‌های «" + PLAN_NAMES.smart + "» و «" + PLAN_NAMES.all + "» برای هر مبحث تمرین متناسب با خطاها می‌گیری."],
] as const;

const planScope = [
  [PLAN_NAMES.base, "برنامه و تماس هفتگی، مرور کارنامه"],
  [PLAN_NAMES.smart, "خدمات پایه، تحلیل تخصصی و تمرین"],
  [PLAN_NAMES.all, "تحلیل، آزمون آمادگی و رفع اشکال"],
];

const outcomes = [
  [
    "آشنایی با امکانات پنل",
    "قبل از شروع، با محیط پنل و ابزارهای برنامه‌ریزی آشنا شو.",
  ],
  [
    "تصمیم بر اساس دادهٔ واقعی",
    "درصدها، تداوم مطالعه و خطاهای پرتکرار کنار هم قرار می‌گیرند تا هفتهٔ بعد دقیق‌تر شود.",
  ],
  [
    "همراهی انسانی مشاور",
    "ساختار دقیق پنل در خدمت گفت‌وگوی واقعی تو و مشاور اختصاصی‌ات است.",
  ],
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

export type DetailsProps = { page: PublicSection; purchaseFirst?: boolean };

export default function PublicDetails({ page, purchaseFirst }: DetailsProps) {
  useEffect(() => {
    if (page === "features" && location.hash === "#how")
      document.getElementById("how")?.scrollIntoView();
  }, [page]);
  if (page === "download") return <DownloadPage />;
  if (page === "student-panel") return <PanelSample />;
  if (page === "coaches")
    return <CoachDirectory purchaseFirst={purchaseFirst === true} />;
  if (page === "faq")
    return (
      <section className="sp-sec" id="faq">
        <div className="sp-container">
          <div className="sp-faq-layout">
            <div
              className="sp-faq-sticky sp-sec-head"
              style={{ marginBottom: 0 }}
            >
              <span className="sp-eyebrow">
                <QuestionCircleIcon />
                سوال‌های پرتکرار
              </span>
              <h1>پرسش‌های متداول مشاوره کنکور</h1>
              <p>
                اگر قبل از خرید سؤالی داری، از{" "}
                <a href="/about.html">راه‌های پشتیبانی</a> استفاده کن.
              </p>
            </div>
            <div className="sp-faq-list">
              {(purchaseFirst
                ? [
                    [
                      "مشاوره از چه زمانی شروع می‌شود؟",
                      "اشتراک پس از تأیید پرداخت، تکمیل پرونده و تخصیص معتبر مشاور آغاز می‌شود. دوره از زمان پرداخت محاسبه نمی‌شود.",
                    ],
                    [
                      "هزینه را چطور می‌پردازم؟",
                      "مبلغ کامل دوره در پنل، طبق مبلغ و شرایط دقیق سفارش پرداخت می‌شود؛ تمدید خودکار نیست.",
                    ],
                    [
                      "اگر مشاور رشته‌ام ظرفیت نداشته باشد چه می‌شود؟",
                      "قبل از خرید، ظرفیت بررسی می‌شود. در صورت عدم تخصیص پس از پرداخت می‌توانی وضعیت را پیگیری یا درخواست بررسی استرداد کنی.",
                    ],
                    [
                      "خریدار زیر ۱۸ سال چه شرایطی دارد؟",
                      "خریدار بالغ یا ولی قانونی باید در مسیر بررسی خریدار جداگانه تأیید شود.",
                    ],
                    ...buyerQuestions,
                    ...faqs.filter(
                      ([q]) => !buyerQuestions.some(([title]) => title === q) &&
                        !/(شروع|پرداخت|خرید|مشاور|استرداد|لغو|تمدید)/.test(q),
                    ),
                  ]
                : purchaseFirst === false ? faqs : [
                    ["شروع مشاوره و هزینه‌ها", "قیمت و مدت هر طرح را در صفحهٔ اصلی ببین. ثبت‌نام به‌تنهایی به معنی شروع دوره نیست و تخصیص مشاور به ظرفیت رشته بستگی دارد."],
                    ...faqs.filter(([q]) => !/(شروع|پرداخت|خرید|انتخاب می‌کنم)/.test(q)),
                  ]
              ).map(([q, a]) => (
                <details className="sp-faq-item" key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  return (
    <>
      <section className="sp-container sp-services" id="services" aria-labelledby="services-title">
        <div className="sp-service-head">
          <div>
            <span>امکانات سمپا مشاوره</span>
            <h1 id="services-title">از برنامهٔ درسی تا کارنامهٔ آزمون</h1>
            <p>برنامهٔ هفتگی بگیر، مطالعه‌ات را ثبت کن و کارنامه را با مشاورت بررسی کن.</p>
            <a className="sp-btn sp-btn-lime" href="/student-panel.html">دیدن نمونهٔ پنل <LinkArrow /></a>
          </div>
          <img src="/mentor.webp" alt="شخصیت راهنمای سمپا مشاوره" decoding="async" />
        </div>
        <div className="sp-service-list">
          {services.map(([Icon, title, hint, body]) => (
            <article key={title}>
              <details>
                <summary>
                  <Icon aria-hidden="true" />
                  <span><strong>{title}</strong><small>{hint}</small></span>
                  <AltArrowDownIcon aria-hidden="true" />
                </summary>
                <p>{body}</p>
                {Icon === ClipboardCheckIcon && (
                  <figure className="sp-exam-example">
                    <a href="/sample-answer-sheet.png">
                      <img src="/sample-answer-sheet.png" width="1051" height="461"
                        loading="lazy" decoding="async" alt="کلید چهارگزینه‌ای آزمون زیست‌شناسی و محاسبه درصد در پنل سمپا" />
                    </a>
                    <figcaption>آزمون نمونه با یک پاسخ درست، یک غلط و دو نزده با نمرهٔ منفی یک‌سوم، ۱۶٫۷٪ می‌شود. <a href="/exam-percentage.html">محاسبهٔ درصد آزمون</a></figcaption>
                  </figure>
                )}
              </details>
            </article>
          ))}
        </div>
        <section className="sp-service-plans" aria-labelledby="plan-scope">
          <div>
            <h2 id="plan-scope">هر طرح چه خدماتی دارد؟</h2>
            <a href="/#plans">مقایسهٔ قیمت‌ها <LinkArrow /></a>
          </div>
          <dl>{planScope.map(([name, text]) => (
            <div key={name}><dt>{name}</dt><dd>{text}</dd></div>
          ))}</dl>
        </section>
      </section>
      <section className="sp-container sp-service-start" id="how">
        <h2>چطور شروع کنم؟</h2>
        <p>پذیرش بر اساس ظرفیت رشته است. در دورهٔ فعال پس از تخصیص مشاور برنامه می‌گیری.</p>
        <ol>
          {startingSteps(purchaseFirst).map(([title, body], i) => (
            <li key={title}>
              <span>{fa(i+1)}</span>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
        <a className="sp-home-link" href="/coaches.html">آشنایی با مشاوران <LinkArrow /></a>
      </section>
    </>
  );
}

function CoachDirectory({ purchaseFirst }: { purchaseFirst: boolean }) {
  const [attempt, retry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [coachCheckedAt, setCoachCheckedAt] = useState<number | null>(null);
  const [coaches, list] = useState<PublicCoach[]>([]);
  const [unavailable, fail] = useState(false);
  const [preview, setPreview] = useState(() => publicSnapshot("roster"));
  const snapshotTime = (at: number) =>
    new Date(at).toLocaleString("fa-IR", {
      dateStyle: "short",
      timeStyle: "short",
    });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    fail(false);
    api("coaches", undefined, controller.signal)
      .then((rows) => {
        if (!active) return;
        const publicRows = readPublicCoaches(rows);
        setPreview([]);
        list(publicRows);
        setCoachCheckedAt(Date.now());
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

  const go = () => location.assign("/app/signup/");
  return (
    <section className="sp-sec" id="coaches">
      <div className="sp-container">
        <div className="sp-sec-head">
          <span className="sp-eyebrow">
            <MedalStarIcon />
            تیم مشاوره
          </span>
          <h1 className="sp-single-title">مشاوران تحصیلی سمپا</h1>
          <p>
            {loading
              ? "رشته‌های مشاوره، تحصیلات و شیوهٔ پیگیری مشاوران را بررسی کن. پذیرش به ظرفیت هر رشته بستگی دارد."
              : unavailable
                ? "دریافت فهرست مشاورها موقتاً ممکن نشد."
                : coaches.length
                  ? purchaseFirst
                    ? "انتخاب مشاور پس از خرید و تکمیل پرونده"
                    : "انتخاب مشاور به ظرفیت بستگی دارد."
                  : "فعلاً مشاور فعالی در فهرست نیست."}
          </p>
        </div>

        {(loading || unavailable) && coaches.length > 0 && (
          <div className="sp-empty-card" aria-live="polite">
            <div>
              <p>
                فهرست قبلی صرفاً برای اطلاع نمایش داده شده است.
                {coachCheckedAt !== null && (
                  <> آخرین دریافت: {snapshotTime(coachCheckedAt)}.</>
                )}
              </p>
            </div>
            {unavailable && !loading && (
              <button
                type="button"
                className="sp-btn sp-btn-secondary sp-btn-sm"
                onClick={refreshCoaches}
              >
                تلاش مجدد
              </button>
            )}
          </div>
        )}
        {preview.length > 0 && (
          <div className="sp-coaches">
            {preview.map(({name, fields, education, uid}, i) => (
              <article key={uid ?? i} className="sp-coach">
                <h2 dir="auto">{name}</h2>
                {fields && <p>{fields}</p>}
                {education && <p>{education}</p>}
                {uid && <a href={"/coach/" + uid}>معرفی {name}</a>}
              </article>
            ))}
          </div>
        )}
        {loading && coaches.length === 0 ? (
          <div data-public-roster="">
            <a className="sp-home-link" href="/parent-checklist.html">راهنمای انتخاب مشاور <LinkArrow /></a>
          </div>
        ) : coaches.length ? (
          <div className="sp-coaches">
            {coaches.map((c) => (
              <article key={c.uid} className="sp-coach">
                <div className="sp-coach-avatar">
                  <span aria-hidden="true">{c.name.slice(0, 1).toUpperCase()}</span>
                  {c.profile?.photoPath && (
                    <img
                      src={c.profile.photoPath}
                      alt={"تصویر " + c.name + "، مشاور تحصیلی سمپا"}
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.hidden = true;
                      }}
                    />
                  )}
                </div>
                <div className="sp-coach-name">
                  <h3 dir="auto">{c.name}</h3>
                  <span className="sp-coach-reviewed">{c.profile?.education||"مشاور تحصیلی"}</span>
                </div>
                {!!c.serviceFields?.length && <span className="sp-coach-fields">
                  {c.serviceFields.map(field=><span key={field}>{coachFieldLabel(field)}</span>)}
                </span>}
                {c.profile ? (
                  <div className="sp-coach-details">
                    {c.profile.rank && (
                      <small className="sp-coach-rank">
                        رتبه {fa(c.profile.rank)}
                        {c.profile.rankContext && c.profile.rankContext !== "طبق معرفی رسمی سمپا" && <span> · {c.profile.rankContext}</span>}
                      </small>
                    )}
                    {c.profile.followUp && <small>{c.profile.followUp}</small>}
                  </div>
                ) : (
                  <p className="sp-coach-placeholder">
                    پذیرش بر اساس ظرفیت
                  </p>
                )}
                {!loading && !unavailable && publicCoachProfileHref(c) ? (
                  <a
                    className="sp-btn sp-btn-primary sp-btn-sm"
                    href={publicCoachProfileHref(c)}
                    aria-label={"معرفی مشاوران: " + c.name}
                  >
                    معرفی مشاوران <LinkArrow />
                  </a>
                ) : !purchaseFirst && !c.profile ? (
                  <button
                    type="button"
                    className="sp-btn sp-btn-secondary sp-btn-sm"
                    disabled={loading || unavailable}
                    onClick={() => {
                      if (loading || unavailable) return;
                      sessionStorage.setItem("preferred", c.uid);
                      go();
                    }}
                  >
                    انتخاب مشاور <LinkArrow />
                  </button>
                ) : null}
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
              <button
                type="button"
                className="sp-btn sp-btn-secondary sp-btn-sm"
                onClick={refreshCoaches}
              >
                تلاش مجدد
              </button>
              <button
                type="button"
                className="sp-btn sp-btn-primary sp-btn-sm"
                onClick={go}
              >
                ثبت درخواست
                <LinkArrow />
              </button>
            </div>
          </div>
        ) : (
          <div className="sp-empty-card">
            <div>
              <h3>در حال حاضر مشاور فعالی در فهرست نیست</h3>
              <p>
                می‌توانی دوباره تلاش کنی یا برای اطلاع از ظرفیت، درخواستت را ثبت
                کنی.
              </p>
              <button
                type="button"
                className="sp-btn sp-btn-secondary sp-btn-sm"
                onClick={refreshCoaches}
              >
                تلاش مجدد
              </button>
            </div>
            <button
              type="button"
              className="sp-btn sp-btn-primary sp-btn-sm"
              onClick={go}
            >
              ثبت درخواست
              <LinkArrow />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function PanelSample() {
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
  const visibleSteps = sampleSteps.filter(
    (s) => !(hideDone && doneMap[s.key] && doneCount < sampleSteps.length),
  );

  return (
    <>
      <section className="sp-hero">
        <div className="sp-hero-dots" aria-hidden="true" />
        <div className="sp-hero-container">
          <div className="sp-hero-grid">
            <div className="sp-hero-copy">
              <span className="sp-hero-eyebrow">
                <StarsIcon />
                مشاوره و برنامه‌ریزی کنکور
              </span>
              <h1 className="sp-preview-title">نمونهٔ <span className="sp-hero-mark">پنل دانش‌آموز</span></h1>
              <p className="sp-hero-lead">
                پنل را با داده‌های نمونه امتحان کن.
              </p>
              <div className="sp-hero-ctas">
                <a className="sp-btn sp-btn-primary" href="/#plans">
                  مقایسه طرح‌های مشاوره
                  <LinkArrow />
                </a>
              </div>
            </div>

            {/* ── Real Desk.tsx Interactive Replica ── */}
            <div
              className={"sp-desk-stage" + (heroExpanded ? " is-expanded" : "")}
            >
              <img
                className="sp-mascot-perch"
                src="/mascot.webp"
                alt="ماسکات رسمی سمپا"
                width="720"
                height="460"
                decoding="async"
              />
              <div className="sp-desk-halo">
                <div
                  className="sp-desk-frame"
                  aria-label="آشنایی تعاملی با پنل دانش‌آموز؛ اعداد و اطلاعات نمونه‌اند"
                >
                  {/* Real Desk header */}
                  <div className="sp-desk-header">
                    <div className="sp-desk-brand">
                      <Brand />
                      <span>{deskTab}</span>
                      <small className="sp-desk-live">داده‌های نمونه</small>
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
                    <aside
                      className="sp-desk-aside"
                      aria-label="منوی نمونه پنل"
                    >
                      <small className="sp-desk-aside-label">پنل شخصی</small>
                      {deskTabs.map(({ id, icon: Icon }) => (
                        <button
                          key={id}
                          type="button"
                          className={deskTab === id ? "active" : ""}
                          aria-current={deskTab === id ? "page" : undefined}
                          onClick={() => {
                            setDeskTab(id);
                            setHeroExpanded(true);
                          }}
                        >
                          <Icon />
                          {id}
                        </button>
                      ))}
                    </aside>

                    <div
                      id="hero-panel-details"
                      className="sp-desk-main sp-pane-anim"
                      key={deskTab}
                    >
                      {deskTab === "خانه" && (
                        <>
                          {/* Real Highlights / studyStats */}
                          <div className="sp-w-studystats">
                            <div className="sp-w-sstat">
                              <span className="sp-w-sstat-ico">
                                <ClockCircleIcon />
                              </span>
                              <span>
                                <b>
                                  {fa(Math.floor(totalMinutes / 60))} س{" "}
                                  {fa(totalMinutes % 60)} د
                                </b>
                                <small>مطالعهٔ روز</small>
                              </span>
                            </div>
                            <div className="sp-w-sstat">
                              <span className="sp-w-sstat-ico">
                                <FireIcon />
                              </span>
                              <span>
                                <b>۵ روز</b>
                                <small>تداوم مطالعه</small>
                              </span>
                            </div>
                            <div className="sp-w-sstat">
                              <span className="sp-w-sstat-ico">
                                <ChartSquareIcon />
                              </span>
                              <span>
                                <b>
                                  {fa(
                                    Math.round(
                                      (doneCount / sampleSteps.length) * 100,
                                    ),
                                  )}
                                  ٪
                                </b>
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
                                  {fa(doneCount)} از {fa(sampleSteps.length)}{" "}
                                  فعالیت روز منتخب انجام شده
                                </span>
                              </div>
                              <span
                                className="sp-w-cover-btn"
                                aria-hidden="true"
                              >
                                <DownloadIcon />
                                دریافت برنامه
                              </span>
                              <CompletionRing
                                done={doneCount}
                                count={sampleSteps.length}
                                label="پیشرفت روز"
                                cover
                              />
                            </div>

                            <div className="sp-w-trackbody">
                              <div className="sp-w-trackover">
                                <CompletionRing
                                  done={doneCount}
                                  count={sampleSteps.length}
                                  label="پیشرفت فعالیت‌های روز منتخب"
                                />
                                <div className="sp-w-tracktotals">
                                  <b>
                                    {fa(doneCount)} از {fa(sampleSteps.length)}{" "}
                                    فعالیت انجام شده
                                  </b>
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

                              <ol
                                className="sp-w-path"
                                aria-label="فعالیت‌های روز"
                              >
                                {visibleSteps.map((s, idx) => {
                                  const done = !!doneMap[s.key];
                                  const nextKey = sampleSteps.find(
                                    (st) => !doneMap[st.key],
                                  )?.key;
                                  const active = !done && s.key === nextKey;
                                  const state = done
                                    ? "done"
                                    : active
                                      ? "active"
                                      : "pending";
                                  const isOpen = openStep === s.key;
                                  return (
                                    <li key={s.key} data-state={state}>
                                      <button
                                        type="button"
                                        className="sp-w-step"
                                        aria-expanded={isOpen}
                                        onClick={() =>
                                          setOpenStep(isOpen ? "" : s.key)
                                        }
                                      >
                                        <span
                                          className="sp-w-node"
                                          aria-hidden="true"
                                        >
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
                                          {done
                                            ? "انجام شد"
                                            : active
                                              ? "پیش رو"
                                              : "در انتظار"}
                                        </span>
                                        <AltArrowDownIcon
                                          className="sp-w-arrow"
                                          aria-hidden="true"
                                        />
                                      </button>
                                      {isOpen && (
                                        <div className="sp-w-detail">
                                          <span>{s.note}</span>
                                          <button
                                            type="button"
                                            className={
                                              "sp-w-toggle-btn" +
                                              (done ? "" : " is-primary")
                                            }
                                            onClick={() =>
                                              setDoneMap((prev) => ({
                                                ...prev,
                                                [s.key]: !prev[s.key],
                                              }))
                                            }
                                          >
                                            {done
                                              ? "برگشت به ناتمام"
                                              : "ثبت به‌عنوان انجام‌شده"}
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
                              <span>
                                <CalendarDateIcon />
                                ۲۲ آذر تا ۲ دی
                              </span>
                              <h3>نمای هفتگی برنامه</h3>
                              <span>
                                برای دیدن هر روز روی همان ردیف کلیک کن
                              </span>
                            </div>
                            <CompletionRing
                              done={doneCount}
                              count={samplePlanTotal}
                              label="پیشرفت کل برنامه"
                              cover
                            />
                          </div>
                          <div className="sp-w-weekwrap">
                            <div
                              className="sp-w-weeks"
                              role="group"
                              aria-label="هفتهٔ برنامه"
                            >
                              {[0, 1].map((w) => (
                                <button
                                  key={w}
                                  type="button"
                                  aria-pressed={heroWeek === w}
                                  onClick={() => {
                                    setHeroWeek(w as 0 | 1);
                                    setPickedDay(0);
                                  }}
                                >
                                  {w === 0 ? "هفتهٔ اول" : "هفتهٔ دوم"}
                                  <small>
                                    {w === 0
                                      ? "۲۲ تا ۲۶ آذر"
                                      : "۲۹ آذر تا ۲ دی"}
                                  </small>
                                </button>
                              ))}
                            </div>
                            <div className="sp-w-weeklist">
                              {weekData[heroWeek].map((d, i) => (
                                <button
                                  key={d.day + d.month}
                                  type="button"
                                  className="sp-w-dayrow"
                                  data-sample-day={
                                    d.sampleDay ? "true" : undefined
                                  }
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
                                    <small>
                                      {fa(d.sampleDay ? doneCount : d.done)}/
                                      {fa(d.total)}
                                    </small>
                                    <i>
                                      <i
                                        style={{
                                          width: `${Math.round(((d.sampleDay ? doneCount : d.done) / d.total) * 100)}%`,
                                        }}
                                      />
                                    </i>
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {deskTab === "گفت‌وگو" && (
                        <div className="sp-w-card">
                          <div
                            className="sp-w-cover"
                            style={{ paddingBlock: 16 }}
                          >
                            <div className="sp-w-cover-info">
                              <span>
                                <ChatSquareIcon />
                                گفت‌وگوی مستقیم پرونده
                              </span>
                              <h3>ارتباط با مشاور اختصاصی</h3>
                            </div>
                          </div>
                          <div className="sp-w-thread">
                            <div className="sp-w-bubble own">
                              امروز زیست و شیمی تموم شد، ولی سر تست‌های زمان‌دار
                              ریاضی یکم زمان کم آوردم. فایل ویس توضیح هم
                              می‌ذارم.
                              <small>
                                <CheckReadIcon />
                                ۲۰:۱۵ • خوانده شد
                              </small>
                            </div>
                            <div className="sp-w-bubble">
                              دمت گرم که دقیق گزارش دادی. فردا یه بازهٔ ۴۵
                              دقیقه‌ای تمرین زمان‌دار با بررسی اشتباه‌ها به
                              برنامه‌ات اضافه می‌کنم تا سرعتت متعادل بشه.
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
                            <span
                              className="sp-w-compose-icons"
                              aria-hidden="true"
                            >
                              <PaperclipIcon />
                              <MicrophoneIcon />
                            </span>
                          </div>
                        </div>
                      )}

                      {deskTab === "آزمون" && <SampleAnswerSheet />}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="sp-hero-preview-toggle"
                    aria-expanded={heroExpanded}
                    aria-controls="hero-panel-details"
                    onClick={() => {
                      if (heroExpanded) {
                        setDeskTab("خانه");
                        setHeroExpanded(false);
                      } else setHeroExpanded(true);
                    }}
                  >
                    {heroExpanded ? "نمایش خلاصهٔ پنل" : "نمایش کامل پنل"}
                    <AltArrowDownIcon aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="sp-dark-band" id="preview">
        <div className="sp-container">
          <div className="sp-sec-head is-center">
            <span className="sp-eyebrow sp-eyebrow-dark">
              <DocumentTextIcon />
              آشنایی با پنل دانش‌آموز
            </span>
            <h2 className="sp-dark-title">سه نمای پنل دانش‌آموز</h2>
            <p>
              اعداد و تاریخ‌ها نمونه‌اند و به پروندهٔ واقعی دانش‌آموزان تعلق ندارند.
            </p>
          </div>

          <div
            className="sp-showcase-tabs"
            role="tablist"
            aria-label="نمای پنل دانش‌آموز"
          >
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
                  const target =
                    showcaseTabs[
                      (next + showcaseTabs.length) % showcaseTabs.length
                    ][0];
                  setTab(target);
                  document.getElementById("lp-" + target)?.focus();
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div
            className="sp-showcase-frame"
            role="tabpanel"
            id="lp-pane"
            aria-labelledby={"lp-" + tab}
          >
            <div
              className="sp-pane-anim"
              key={tab}
              style={{ display: "grid", gap: 14 }}
            >
              {tab === "week" && (
                <div className="sp-w-card">
                  <div className="sp-w-cover">
                    <div className="sp-w-cover-info">
                      <span>
                        <CalendarDateIcon />
                        ۲۲ آذر تا ۲ دی
                      </span>
                      <h3>برنامهٔ دوهفته‌ای — دوازدهم تجربی</h3>
                      <span>۲ از ۱۳ فعالیت تکمیل شده</span>
                    </div>
                    <span className="sp-w-cover-btn" aria-hidden="true">
                      <DownloadIcon />
                      دریافت برنامه
                    </span>
                    <CompletionRing
                      done={weekData[0][0].done}
                      count={samplePlanTotal}
                      label="پیشرفت کل"
                      cover
                    />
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
                          <small>
                            {w === 0 ? "۲۲ تا ۲۶ آذر" : "۲۹ آذر تا ۲ دی"}
                          </small>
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
                            <strong>
                              {d.name}
                              {d.sampleDay && <em>روز منتخب</em>}
                            </strong>
                            <small>
                              {fa(d.minutes)} دقیقه · {d.summary}
                            </small>
                          </span>
                          <span className="sp-w-dayprog">
                            <small>
                              {fa(d.done)}/{fa(d.total)}
                            </small>
                            <i>
                              <i
                                style={{
                                  width: `${Math.round((d.done / d.total) * 100)}%`,
                                }}
                              />
                            </i>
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
                            <span>
                              {meta} • {fa(pct)}٪
                            </span>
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
                        <LightbulbIcon
                          style={{
                            color: "#c7821c",
                            width: 20,
                            height: 20,
                            flexShrink: 0,
                            marginTop: 2,
                          }}
                        />
                        <span>
                          پیشنهاد مشاور: این هفته فصل ۳ شیمی را مرور کن و ۳۰ تست
                          زمان‌دار از مبحث‌های دارای خطای تکرارشونده بزن.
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
                    <img
                      src="/mentor.webp"
                      alt=""
                      aria-hidden="true"
                      width="224"
                      height="224"
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                  <div
                    className="sp-w-card"
                    style={{ padding: 18, display: "grid", gap: 14 }}
                  >
                    <div className="sp-w-heat">
                      {heatLevels.map((op, i) => (
                        <i key={i} style={{ opacity: op }} />
                      ))}
                    </div>
                    <div style={{ display: "grid", gap: 10 }}>
                      {progressSubjects.map((sub) => (
                        <div className="sp-w-bar-item" key={sub.name}>
                          <div className="sp-w-bar-head">
                            <b>
                              {sub.name} • {fa(sub.pct)}٪
                            </b>
                            <span>
                              {fa(sub.actual)} از {fa(sub.planned)} دقیقه
                            </span>
                          </div>
                          <div className="sp-w-progress">
                            <i style={{ width: sub.pct + "%" }} />
                          </div>
                          <small
                            style={{
                              fontSize: "0.75rem",
                              color: "var(--sp-muted)",
                            }}
                          >
                            {fa(sub.tests)} تست • دقت پاسخ‌های ثبت‌شده{" "}
                            {fa(sub.acc)}٪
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
              <div className="sp-outcome" key={title}>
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
    </>
  );
}
