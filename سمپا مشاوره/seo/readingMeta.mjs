const escape = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
/** Do not invent a named author, reviewer, approval or date. */
export function readingEditorial(page) {
  if (page.type !== "Article") return "";
  const drafted = page.indexable === false && /^\d{4}-\d{2}-\d{2}$/.test(page.draftedAt || "");
  // Public readers need the known publisher and source information, not
  // empty workflow fields. Keep missing-review details on editorial drafts.
  const reviewNotice = page.indexable === false
    ? '<span>نویسنده و بازبین نام‌برده: ثبت نشده‌اند.</span><span>تاریخ آخرین بازبینی: ثبت نشده.</span>'
    : "";
  return '<aside class="reading-editorial reading-editorial-meta" aria-label="اطلاعات تحریریه"><p><span>ناشر: سمپا مشاوره</span>'+reviewNotice+
    (drafted ? '<span>تاریخ تهیهٔ پیش‌نویس: <time datetime="'+escape(page.draftedAt)+'">'+escape(page.draftedAt)+'</time>.</span>' : "") +
    (page.sources?.length ? '<span>منابع در پایان مقاله آمده‌اند.</span>' : page.originalExample ? '<span>راهنمای عملی با مثال فرضی</span>' : '<span>در این راهنما منبع مستقلی ذکر نشده است.</span>')+'</p></aside>';
}
export function readingContents(body, collapsedLabel = "") {
  const links=[];
  const withAnchors=body.replace(/<h2>([^<]+)<\/h2>/g,(_,label)=>{
    const id="reading-section-"+(links.length+1);
    links.push('<li><a href="#'+id+'">'+label+'</a></li>');
    return '<h2 id="'+id+'">'+label+'</h2>';
  });
  const contents=links.length?(collapsedLabel?'<details class="reading-contents" aria-label="'+escape(collapsedLabel)+'"><summary>'+escape(collapsedLabel)+'</summary><ol>'+links.join("")+'</ol></details>':'<nav class="reading-contents" aria-label="فهرست مطالب"><p>فهرست مطالب</p><ol>'+links.join("")+'</ol></nav>'):"";
  return {body:withAnchors,contents};
}
export function legalVersionNotice(slug) {
  if (!["terms","privacy"].includes(slug)) return "";
  if (slug === "privacy") return '<aside class="reading-editorial reading-legal-status" aria-label="راهنمای حریم خصوصی"><p>این اطلاعیه دربارهٔ نحوهٔ فعلی استفاده از اطلاعات در سمپا مشاوره است. برای چاپ یا ذخیرهٔ آن از گزینهٔ چاپ مرورگر استفاده کن.</p></aside>';
  return '<aside class="reading-editorial reading-legal-status" aria-label="وضعیت نسخه"><p>وضعیت: نسخهٔ حقوقی نهایی تأیید نشده است.</p><p>متن پیشنهادی مسیر جدید در ۴ دی ۱۴۰۵ به تأیید مدیریت رسیده است؛ تاریخ تصویب حقوقی نهایی و پذیرش اجرای آن هنوز ثبت نشده. مسیر جدید هنوز منتشر نشده است. برای چاپ یا ذخیره PDF از گزینهٔ چاپ مرورگر استفاده کن.</p></aside>';
}
