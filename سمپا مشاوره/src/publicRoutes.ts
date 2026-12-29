export const homeSearch = {
  title: "مشاوره کنکور آنلاین و برنامه‌ریزی درسی",
  lead: "مشاوره اختصاصی کنکور و امتحانات نهایی برای پایه‌های دهم، یازدهم و دوازدهم؛ برنامه هفتگی، پیگیری مطالعه، تحلیل آزمون و مقایسه هزینه طرح‌ها در سمپا.",
} as const;

export const publicSections = {
  features: {
    label: "امکانات",
    title: "امکانات پنل مشاوره کنکور و تحلیل آزمون",
    lead: "با برنامه‌ریزی اختصاصی کنکور، گزارش کار روزانه، تحلیل کارنامه آزمون و گفت‌وگو با مشاور آشنا شو. امکانات هر طرح و مسیر شروع را ببین.",
  },
  "student-panel": {
    label: "نمونه پنل",
    title: "پنل مشاوره کنکور؛ نمونه تعاملی برنامه درسی",
    lead: "پیش از ثبت‌نام، برنامه هفتگی، گزارش مطالعه و گفت‌وگو با مشاور را در پنل نمونه سمپا ببین و ثبت پاسخ‌های آزمون و کلید چهارگزینه‌ای را امتحان کن.",
  },
  coaches: {
    label: "مشاوران",
    title: "مشاور کنکور؛ معرفی مشاوران تحصیلی",
    lead: "مشاوران تحصیلی سمپا را بشناس، رشته‌های مشاوره و سوابق منتشرشده هر مشاور را بررسی کن و پیش از انتخاب با شرایط تخصیص و ظرفیت آشنا شو.",
  },
  download: {
    label: "دانلود برنامه",
    title: "دانلود برنامه و نصب نسخهٔ وب",
    lead: "نسخهٔ وب سمپا مشاوره را روی اندروید و ویندوز نصب کن، در آیفون با Safari وارد شو و به برنامهٔ درسی، گزارش مطالعه و گفت‌وگو با مشاور دسترسی داشته باش.",
  },
  faq: {
    label: "سؤالات متداول",
    title: "سؤالات متداول مشاوره کنکور و نحوه ثبت‌نام",
    lead: "پاسخ پرسش‌های رایج درباره انتخاب طرح مشاوره کنکور، زمان شروع دوره، پرداخت هزینه، ارتباط با مشاور، تغییر برنامه درسی و تحلیل آزمون را ببین.",
  },
} as const;

export type PublicSection = keyof typeof publicSections;
export type PublicPage = PublicSection | "home";
export const sectionKeys = Object.keys(publicSections) as PublicSection[];

export function publicPage(path: string): PublicPage {
  return sectionKeys.find((key) => path === "/" + key + ".html") ?? "home";
}

const legacySections = new Map([
  ["#services", "/features.html"],
  ["#preview", "/student-panel.html"],
  ["#how", "/features.html#how"],
  ["#coaches", "/coaches.html"],
  ["#faq", "/faq.html"],
  ["#read", "/guides.html"],
]);

export function legacyTarget(hash: string, search: string) {
  const section = legacySections.get(hash);
  if (!section) return;
  const [path, anchor] = section.split("#");
  return path + search + (anchor ? "#" + anchor : "");
}
