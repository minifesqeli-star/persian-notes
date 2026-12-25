const escape = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
/** Do not invent a named author, reviewer, approval or date. */
export function readingEditorial(page) {
  if (page.type !== "Article") return "";
  const drafted = page.indexable === false && /^\d{4}-\d{2}-\d{2}$/.test(page.draftedAt || "");
  return '<aside class="reading-editorial" aria-label="اطلاعات تحریریه"><p>ناشر: سمپا مشاوره</p><p>نویسنده و بازبین نام‌برده: ثبت نشده‌اند.</p><p>تاریخ آخرین بازبینی: ثبت نشده.'+
    (drafted ? ' تاریخ تهیهٔ پیش‌نویس: <time datetime="'+escape(page.draftedAt)+'">'+escape(page.draftedAt)+'</time>.' : "") +
    '</p>'+(page.sources?.length ? '<p>منابع در پایان مقاله آمده‌اند.</p>' : '<p>منبع مستقل برای این راهنما در صفحه ثبت نشده است.</p>')+'</aside>';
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
  return '<aside class="reading-editorial" aria-label="وضعیت نسخه"><p>وضعیت: نسخهٔ حقوقی نهایی تأیید نشده است.</p><p>متن پیشنهادی مسیر جدید در ۴ دی ۱۴۰۵ به تأیید مدیریت رسیده است؛ تاریخ تصویب حقوقی نهایی و پذیرش اجرای آن هنوز ثبت نشده. مسیر جدید هنوز منتشر نشده است. برای چاپ یا ذخیره PDF از گزینهٔ چاپ مرورگر استفاده کن.</p></aside>';
}
