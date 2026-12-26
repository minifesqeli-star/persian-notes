import curriculum from "../data/saie/curriculum-v1405.json";
import type { SaieField } from "../saieIntegrationProfile";

// Study prompts, not official chapter numbers or exam coverage.
const prompts: Record<string, string> = {
  "10-biology":
    "گوارش و جذب|تبادلات گازی|گردش مواد|تنظیم اسمزی|جذب و انتقال در گیاه",
  "11-biology":
    "تنظیم عصبی|حواس|دستگاه حرکتی|تنظیم شیمیایی|ایمنی|تقسیم یاخته|تولید مثل",
  "12-biology":
    "جریان اطلاعات در یاخته|انتقال اطلاعات در نسل‌ها|تغییر در اطلاعات وراثتی|تنفس یاخته‌ای|فتوسنتز|زیست‌فناوری|رفتار جانوران",
  "10-chemistry": "آرایش الکترونی|جدول تناوبی|مول و جرم مولی|گازها|غلظت محلول",
  "11-chemistry": "استوکیومتری|هیدروکربن‌ها|گرماشیمی|سرعت واکنش|پلیمرها",
  "12-chemistry": "اسید و باز|الکتروشیمی|ساختار مواد|تعادل شیمیایی",
  "10-physics": "اندازه‌گیری و چگالی|فشار|کار و انرژی|دما و گرما",
  "11-physics": "الکتریسیته ساکن|مدارهای الکتریکی|مغناطیس|القای الکترومغناطیسی",
  "12-physics": "حرکت بر خط راست|دینامیک|نوسان و موج|فیزیک اتمی و هسته‌ای",
  "10-math": "مثلثات|توان و ریشه|معادله و نامعادله|تابع|شمارش|آمار و احتمال",
  "11-math": "معادله درجه دوم|تابع|مثلثات|توابع نمایی و لگاریتمی|حد و پیوستگی",
  "12-math": "تابع|مثلثات|حد در بی‌نهایت|مشتق|کاربرد مشتق|احتمال",
  "11-calculus": "جبر و معادله|تابع|لگاریتم|مثلثات|حد و پیوستگی",
  "12-calculus": "مثلثات|حدهای نامتناهی|مشتق|کاربرد مشتق",
  "10-geometry": "ترسیم هندسی|قضیه تالس و تشابه|چندضلعی‌ها|تجسم فضایی",
  "11-geometry": "دایره|تبدیل‌های هندسی|روابط طولی مثلث",
  "12-geometry": "ماتریس‌ها|مقاطع مخروطی|بردارها",
  "discrete-math": "نظریه اعداد|گراف",
  statistics: "مجموعه‌ها|احتمال|آمار توصیفی و استنباطی",
  "10-human-math": "عبارت جبری|معادله درجه دوم|تابع|نمایش داده‌ها",
  "11-human-math": "استدلال ریاضی|تابع|آمار",
  "12-human-math": "احتمال|الگوهای خطی|الگوهای نمایی",
  "literary-arts": "وزن شعر|آرایه‌های ادبی|سبک‌شناسی",
  logic: "تعریف و مفهوم|قضیه|مغالطه‌ها",
  economics: "هزینه و درآمد|عرضه و تقاضا|تورم و قدرت خرید",
  psychology: "توجه و ادراک|حافظه|حل مسئله|تصمیم‌گیری",
  philosophy: "صورت‌بندی مسئله|مقایسه دیدگاه‌ها|نقد استدلال",
  sociology: "مفاهیم جامعه‌شناسی|تحلیل مثال اجتماعی|مقایسه مفاهیم",
  history: "خط زمانی رویدادها|علت و پیامد|تحلیل سند",
  geography: "نقشه‌خوانی|تحلیل نمودار|رابطه انسان و محیط",
  geology: "منابع معدنی|آب و خاک|زمین‌ساخت",
  persian: "قلمرو زبانی|قلمرو ادبی|قلمرو فکری",
  arabic: "ترجمه و تعریب|قواعد|درک مطلب",
  religion: "پیام آیات|ارتباط مفاهیم|پرسش تشریحی",
  "foreign-language": "واژگان|دستور زبان|درک متن",
  writing: "طرح اولیه|بازنویسی و ویرایش",
  lab: "فرضیه و متغیرها|تحلیل نتیجه آزمایش",
};
const grades: Record<number, string> = {
  10: "دهم",
  11: "یازدهم",
  12: "دوازدهم",
};
export const library = curriculum.books.map((b) => {
  const key = b.id.replace(/-(experimental|math$|science|human)$/, (s) =>
    s === "-math" && !/physics|lab/.test(b.id) ? s : "",
  );
  const hints =
    prompts[key] ||
    prompts[key.slice(3)] ||
    prompts[key.split("-")[1]] ||
    "مرور درس جاری|پاسخ به پرسش‌های درس";
  const units = [
    ...new Set([...b.topics.map((t) => t.title), ...hints.split("|")]),
  ];
  const subject = b.title.replace(/\s*\d+$/, "").trim();
  return {
    id: b.id,
    fields: b.fields as SaieField[],
    grade: b.grade,
    subject,
    units,
    title:
      subject +
      " | " +
      grades[b.grade] +
      " | " +
      subject +
      " · تمرین پیشنهادی (" +
      b.fields
        .map(
          (f) =>
            ({ math: "ریاضی", experimental: "تجربی", humanities: "انسانی" })[f],
        )
        .join("، ") +
      ")",
  };
});
export const normalize = (s: string) =>
  s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s‌]/g, "").toLowerCase();
