/** Public search intent inventory. This is a local release report, not a crawl
 * or proof of indexing. Private authenticated fragments are never listed. */
const intent = {
  "": "معرفی خدمت و شروع مشاوره",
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
  "retrieval-practice": "آشنایی با یادآوری فعال؛ در انتظار بازبینی",
  "spaced-practice": "آشنایی با فاصله‌گذاری؛ در انتظار بازبینی",
  "generation-effect": "روش هدفمند استفاده از پاسخنامه؛ در انتظار بازبینی",
  "selective-highlighting": "هایلایت انتخابی و مرور؛ در انتظار بازبینی",
  "self-explanation": "توضیح مطالب برای خود و تشخیص فهم؛ در انتظار بازبینی",
  "interleaved-practice": "مقایسه تمرین ترکیبی و دسته‌ای؛ در انتظار بازبینی",
};
export function buildSeoInventory(pages, origin) {
  const urls = new Set();
  return pages.map(p => {
    if (!Object.hasOwn(intent, p.slug)) throw Error("Missing documented search intent: " + p.slug);
    const url = origin + (p.slug ? "/" + p.slug + ".html" : "/");
    if (urls.has(url)) throw Error("Duplicate inventory URL: " + url);
    urls.add(url);
    return { url, title: p.title, intent: intent[p.slug], indexable: p.indexable !== false,
      state: p.indexable === false ? "review_pending" : "local_build_only" };
  });
}
