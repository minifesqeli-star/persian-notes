import {
  AltArrowDownIcon,
  ArrowLeftIcon,
  CalendarDateIcon,
  ChartSquareIcon,
  ChatSquareIcon,
} from "@solar-icons/react/bold-duotone";
import { PLAN_NAMES } from "../planIdentity";
import { fa } from "./ui";

const week = [
  {
    icon: CalendarDateIcon,
    title: "تماس و برنامهٔ هفتگی",
    text: "مشاور در تماس هفتگی با توجه به کلاس‌ها و آزمون‌هایت برای هر روز برنامه می‌چیند. کل برنامه را از پنل دانلود کن.",
  },
  {
    icon: ChatSquareIcon,
    title: "گزارش روزانه و گفت‌وگو",
    text: "در «مسیر روز» کارهای امروزت را ببین، ساعت مطالعه و تعداد تست‌ها را ثبت کن و سؤال‌هایت را از مشاور بپرس.",
  },
  {
    icon: ChartSquareIcon,
    title: "بررسی نتیجهٔ آزمون",
    text: `با مشاور کارنامه‌ات را مرور می‌کنی. در طرح‌های «${PLAN_NAMES.smart}» و «${PLAN_NAMES.all}» برای خطاهای هر مبحث تمرین هم می‌گیری.`,
  },
];

// Prerender and failed capability lookups must not assume a payment order.
function startingSteps(purchaseFirst?: boolean) {
  if (purchaseFirst === true)
    return [
      [
        "حساب بساز و طرحت را انتخاب کن",
        "رشته‌ات را مشخص کن و مبلغ نهایی و شرایط خرید را در پنل ببین.",
      ],
      [
        "پرداخت کن و پرونده‌ات را تکمیل کن",
        "پس از تأیید پرداخت، هدف، منابع و ساعت‌های آزادت را ثبت کن.",
      ],
      [
        "مشاورت را انتخاب کن",
        "مشاوری را انتخاب کن که در رشته‌ات ظرفیت دارد. دوره از زمان شروع کار با مشاور حساب می‌شود.",
      ],
    ];
  if (purchaseFirst === false)
    return [
      [
        "حساب بساز و پرونده‌ات را تکمیل کن",
        "پایه، رشته، هدف و ساعت‌های آزادت را ثبت کن.",
      ],
      [
        "درخواست مشاوره بده",
        "مشاور مورد نظرت را مشخص کن. تیم سمپا بر اساس رشته و ظرفیت، درخواستت را بررسی می‌کند.",
      ],
      [
        "طرحت را فعال کن",
        "بعد از تعیین مشاور، مبلغ نهایی و شرایط خرید را در بخش مالی پنل ببین و پرداخت کن.",
      ],
    ];
  return [
    ["حساب بساز", "پایه و رشته‌ات را در پنل مشخص کن."],
    [
      "مراحل پنل را دنبال کن",
      "پنل برای تکمیل پرونده و انتخاب مشاور راهنمایی‌ات می‌کند. پیش از پرداخت، مبلغ نهایی و شرایط را ببین.",
    ],
    [
      "اولین برنامه‌ات را بگیر",
      "پس از تعیین مشاور و فعال شدن دوره، برنامهٔ هفتگی در پنلت قرار می‌گیرد.",
    ],
  ];
}

const questions = [
  [
    "کدام طرح برای من مناسب‌تر است؟",
    `برای برنامه‌ریزی و مرور کارنامه، «${PLAN_NAMES.base}» مناسب است. برای تحلیل اشتباهات و تمرین هدفمند، «${PLAN_NAMES.smart}» را ببین. اگر آزمون آمادگی و جلسهٔ رفع اشکال هم می‌خواهی، «${PLAN_NAMES.all}» را انتخاب کن.`,
    "/plans.html",
    "مقایسهٔ طرح‌ها",
  ],
  [
    "اگر از برنامه عقب افتادم چه کار کنم؟",
    "در گزارش روزانه بنویس کدام کارها مانده و چقدر وقت داشتی. مثلاً اگر روزهای کلاس به تست‌ها نمی‌رسی، با مشاور دربارهٔ جابه‌جایی تمرین‌ها یا کم کردن حجم آن روز صحبت کن.",
    "/study-plan.html",
    "راهنمای تنظیم برنامهٔ هفتگی",
  ],
  [
    "هزینهٔ ماه اول و تمدید چطور حساب می‌شود؟",
    "قیمت ماه اول برای اولین خریدِ واجد شرایط است. مبلغ نهایی را قبل از پرداخت در پنل می‌بینی. هزینهٔ دوره یکجا پرداخت می‌شود و تمدید خودکار نیست.",
    "/terms.html",
    "شرایط خرید و انصراف",
  ],
];

export function HomeOverview({ purchaseFirst }: { purchaseFirst?: boolean }) {
  const steps = startingSteps(purchaseFirst);
  return (
    <>
      <section className="sp-week-guide" aria-labelledby="week-heading">
        <div className="sp-container">
          <h2 className="sp-home-heading" id="week-heading">
            یک هفته با مشاور سمپا
          </h2>
          <ul>
            {week.map(({ icon: Icon, title, text }) => (
              <li key={title}>
                <Icon aria-hidden="true" />
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ul>
          <a className="sp-home-link" href="/features.html">
            همهٔ امکانات <ArrowLeftIcon aria-hidden="true" />
          </a>
        </div>
      </section>
      <section
        className="sp-start-guide sp-container"
        aria-labelledby="start-heading"
      >
        <div>
          <h2 className="sp-home-heading" id="start-heading">
            چطور شروع کنم؟
          </h2>
          <ol>
            {steps.map(([title, text], index) => (
              <li key={title}>
                <span aria-hidden="true">{fa(index + 1)}</span>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
        <aside className="sp-team-invite" aria-labelledby="team-heading">
          <h2 className="sp-home-heading" id="team-heading">
            مشاورت را بشناس
          </h2>
          <p>
            برای پایه‌های دهم تا دوازدهم در رشته‌های تجربی، ریاضی و انسانی
            مشاوره می‌دهیم. پیش از انتخاب، با سوابق مشاورها آشنا شو.
          </p>
          <a className="sp-btn sp-btn-lime" href="/coaches.html">
            دیدن مشاوران <ArrowLeftIcon aria-hidden="true" />
          </a>
          <img src="/mentor.webp" loading="lazy" decoding="async" alt="" />
        </aside>
      </section>
      <section className="sp-home-help" aria-labelledby="help-heading">
        <div className="sp-container">
          <h2 className="sp-home-heading" id="help-heading">
            قبل از انتخاب طرح
          </h2>
          <div className="sp-answers">
            {questions.map(([question, answer, href, label]) => (
              <details key={question}>
                <summary>
                  {question}
                  <AltArrowDownIcon aria-hidden="true" />
                </summary>
                <p>{answer}</p>
                <a className="sp-home-link" href={href}>
                  {label} <ArrowLeftIcon aria-hidden="true" />
                </a>
              </details>
            ))}
          </div>
          <a className="sp-home-link" href="/faq.html">
            همهٔ سؤال‌ها <ArrowLeftIcon aria-hidden="true" />
          </a>
        </div>
      </section>
      <div className="sp-home-end sp-container">
        <p>
          برای انتخاب طرح راهنمایی می‌خواهی؟{" "}
          <a href="/about.html#direct-support">ارتباط با پشتیبانی</a>
        </p>
        <a className="sp-btn sp-btn-primary" href="#plans">
          انتخاب طرح <ArrowLeftIcon aria-hidden="true" />
        </a>
      </div>
    </>
  );
}
