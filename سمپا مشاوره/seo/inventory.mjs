/** Public search intent inventory. This is a local release report, not a crawl
 * or proof of indexing. Private authenticated fragments are never listed. */
const intent = {
  "": "معرفی خدمت و شروع مشاوره",
  download: "دسترسی به برنامه و راهنمای نصب نسخهٔ وب سمپا",
  features: "امکانات پنل و مراحل شروع خدمت",
  "student-panel": "تجربهٔ تعاملی پنل با داده‌های نمونه",
  coaches: "مشاهدهٔ مشاوران فعال مجموعه",
  faq: "پاسخ به پرسش‌های پیش از ثبت‌نام و خرید",
  consulting: "آشنایی با روند مشاورهٔ آنلاین",
  plans: "مقایسهٔ طرح‌ها و شرایط خرید",
  about: "شناخت مجموعه و راه‌های پشتیبانی",
  privacy: "درک پردازش اطلاعات و حقوق کاربر",
  terms: "بررسی شرایط خدمت، پرداخت و انصراف",
  guides: "یافتن راهنماهای مطالعه",
  "daily-study": "تعیین زمان مطالعهٔ متناسب با ظرفیت",
  "parent-checklist": "انتخاب و پیگیری مشاوره توسط والدین",
  "exam-analysis": "روش تحلیل آزمون",
  "exam-percentage": "محاسبهٔ درصد آزمون",
  "study-plan": "ساخت و بازبینی برنامهٔ مطالعه",
  "math-books": "انتخاب منابع ریاضی متناسب با سطح",
  "daily-test-count": "تعیین حجم تست روزانه بر اساس سطح و ظرفیت",
  "finals-konkur-plan": "هماهنگی تمرین تشریحی و تستی در یک برنامه",
  "study-report": "ثبت گزارش کار روزانه و پیگیری برنامه",
  "retrieval-practice": "آشنایی با یادآوری فعال؛ در انتظار بازبینی",
  "spaced-practice": "آشنایی با فاصله‌گذاری؛ در انتظار بازبینی",
  "generation-effect": "روش هدفمند استفاده از پاسخنامه؛ در انتظار بازبینی",
  "selective-highlighting": "هایلایت انتخابی و مرور؛ در انتظار بازبینی",
  "self-explanation": "توضیح مطالب برای خود و تشخیص فهم؛ در انتظار بازبینی",
  "interleaved-practice": "مقایسه تمرین ترکیبی و دسته‌ای؛ در انتظار بازبینی",
};
// Keyword-to-canonical ownership. These are qualitative query clusters,
// not search volumes or meta keywords. Each page serves a distinct intent.
export const keywordMap = Object.freeze({
  "": ["مشاوره کنکور آنلاین","مشاوره تحصیلی کنکور","مشاوره کنکور تجربی، ریاضی و انسانی","مشاوره کنکور و نهایی","مشاوره کنکور ۱۴۰۶"],
  download: ["دانلود برنامه سمپا مشاوره","نصب سمپا در اندروید","نصب سمپا در ویندوز","سمپا برای آیفون"],
  features: ["امکانات مشاوره کنکور","برنامه اختصاصی با مشاور","پیگیری روزانه و تحلیل آزمون"],
  "student-panel": ["پنل مشاوره کنکور","پنل دانش آموزی","نمونه برنامه درسی"],
  coaches: ["مشاور کنکور","انتخاب مشاور تحصیلی","مشاور کنکور تجربی","مشاور کنکور ریاضی","مشاور کنکور انسانی"],
  faq: ["سوالات متداول مشاوره کنکور","شرایط شروع مشاوره","تحلیل آزمون در مشاوره"],
  consulting: ["ثبت نام مشاوره کنکور آنلاین","چگونه مشاوره کنکور بگیریم","شروع مشاوره تحصیلی"],
  plans: ["هزینه مشاوره کنکور","قیمت مشاوره کنکور آنلاین","تعرفه مشاوره تحصیلی","مقایسه پکیج مشاوره"],
  about: ["پشتیبانی سمپا مشاوره","ایمیل پشتیبانی سمپا","درباره سمپا"],
  privacy: ["حریم خصوصی سمپا مشاوره","امنیت اطلاعات دانش آموز"],
  terms: ["شرایط استفاده سمپا مشاوره","شرایط انصراف و پرداخت"],
  guides: ["راهنمای مطالعه کنکور","مجله کنکور","روش برنامه ریزی درسی"],
  "daily-study": ["روزی چند ساعت درس بخوانیم","ساعت مطالعه کنکور","محاسبه زمان خالص مطالعه"],
  "parent-checklist": ["راهنمای والدین برای انتخاب مشاور کنکور","معیار انتخاب مشاور خوب برای فرزند"],
  "exam-analysis": ["تحلیل آزمون کنکور","تحلیل آزمون ماز","تحلیل آزمون قلم چی","تحلیل غلط‌ها و نزده‌ها"],
  "exam-percentage": ["محاسبه درصد کنکور با نمره منفی","درصدگیری آنلاین تست","فرمول درصد آزمون","محاسبه درصد ماز"],
  "study-plan": ["برنامه ریزی هفتگی کنکور","جدول برنامه ریزی درسی","نمونه برنامه هفتگی کنکور","جبران عقب افتادگی"],
  "math-books": ["منابع ریاضی کنکور","کتاب تست ریاضی کنکور","انتخاب منبع ریاضی بر اساس سطح"],
  "daily-test-count": ["روزی چند تست برای کنکور بزنیم","تعداد تست روزانه کنکور","تعداد تست دانش آموز متوسط","زمان حل و تحلیل تست"],
  "finals-konkur-plan": ["برنامه ریزی همزمان کنکور و امتحانات نهایی","برنامه تشریحی و تستی","برنامه ریزی دوازدهم و نهایی"],
  "study-report": ["گزارش کار روزانه کنکور","نمونه فرم گزارش کار مشاور","ثبت ساعت مطالعه و تعداد تست"],
  "retrieval-practice": ["یادآوری فعال در مطالعه"],
  "spaced-practice": ["مرور فاصله دار"],
  "generation-effect": ["اثر تولید در یادگیری"],
  "selective-highlighting": ["روش صحیح هایلایت کتاب"],
  "self-explanation": ["روش خودتوضیحی در مطالعه"],
  "interleaved-practice": ["مطالعه ترکیبی و دسته ای"],
});
export function buildSeoInventory(pages, origin) {
  const urls = new Set(), primary = new Set();
  return pages.map(p => {
    if (!Object.hasOwn(intent, p.slug)) throw Error("Missing documented search intent: " + p.slug);
    const url = origin + (p.slug ? "/" + p.slug + ".html" : "/");
    if (urls.has(url)) throw Error("Duplicate inventory URL: " + url);
    urls.add(url);
    const terms=keywordMap[p.slug];
    if(!terms?.length||primary.has(terms[0])) throw Error("Missing or repeated primary keyword for "+p.slug);
    primary.add(terms[0]);
    return { url, title: p.title, intent: intent[p.slug], primaryKeyword: terms[0], relatedKeywords: terms.slice(1), indexable: p.indexable !== false,
      state: p.indexable === false ? "review_pending" : "local_build_only" };
  });
}
