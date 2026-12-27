export const homeSearch = {
  title: "مشاوره کنکور آنلاین و برنامه‌ریزی درسی",
  lead: "مشاوره اختصاصی کنکور و امتحانات نهایی برای پایه‌های دهم، یازدهم و دوازدهم؛ برنامه هفتگی، پیگیری مطالعه، تحلیل آزمون و مقایسه هزینه طرح‌ها در سمپا.",
} as const;

export const publicSections = {
  features: {
    label: "امکانات",
    title: "امکانات مشاوره کنکور؛ برنامه هفتگی و تحلیل آزمون",
    lead: "با برنامه‌ریزی اختصاصی کنکور، گزارش کار روزانه، تحلیل کارنامه آزمون و گفت‌وگو با مشاور آشنا شو. امکانات هر طرح و مسیر شروع را ببین.",
  },
  "student-panel": {
    label: "نمونه پنل",
    title: "پنل مشاوره کنکور؛ نمونه تعاملی برنامه درسی",
    lead: "پیش از ثبت‌نام، با اطلاعات نمونه برنامهٔ هفتگی، گزارش روزانه، کارنامه و گفت‌وگوی پنل دانش‌آموز سمپا را امتحان کن.",
  },
  coaches: {
    label: "مشاوران",
    title: "مشاور کنکور؛ معرفی مشاوران تحصیلی",
    lead: "مشاوران فعال سمپا را بشناس؛ سوابق تأییدشده، زمینه فعالیت، پایه و رشته را بررسی کن. پذیرش و تخصیص به ظرفیت مشاور بستگی دارد.",
  },
  faq: {
    label: "سؤالات متداول",
    title: "سؤالات متداول مشاوره کنکور و نحوه ثبت‌نام",
    lead: "پاسخ پرسش‌های مربوط به انتخاب مشاور، شروع دوره، هزینهٔ طرح‌ها، تغییر برنامه و تحلیل آزمون در سمپا مشاوره.",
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
