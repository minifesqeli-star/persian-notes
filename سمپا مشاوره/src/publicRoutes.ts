export const publicSections = {
  features: {
    label: "امکانات",
    title: "امکانات مشاورهٔ تحصیلی سمپا",
    lead: "با برنامهٔ هفتگی، پیگیری روزانه، تحلیل آزمون و امکانات گفت‌وگو با مشاور آشنا شو و مراحل شروع مشاوره را ببین.",
  },
  "student-panel": {
    label: "نمونه پنل",
    title: "نمونهٔ تعاملی پنل دانش‌آموز",
    lead: "پیش از ثبت‌نام، با اطلاعات نمونه برنامهٔ هفتگی، گزارش روزانه، کارنامه و گفت‌وگوی پنل دانش‌آموز سمپا را امتحان کن.",
  },
  coaches: {
    label: "مشاوران",
    title: "مشاوران تحصیلی سمپا",
    lead: "فهرست مشاوران فعال سمپا و معرفی‌های تأییدشدهٔ آن‌ها را ببین و پیش از شروع مشاوره، با زمینهٔ فعالیت هر مشاور آشنا شو.",
  },
  faq: {
    label: "سؤالات متداول",
    title: "سؤالات متداول مشاورهٔ کنکور سمپا",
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
