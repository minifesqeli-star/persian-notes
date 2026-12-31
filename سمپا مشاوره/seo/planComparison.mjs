const escape = (text) => String(text ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;");
export const llmsTariffHeading = "## تعرفه‌های جاری طرح‌های سمپا مشاوره";
export const llmsTariffFallback = "\n"+llmsTariffHeading+"\n\nتعرفهٔ جاری در این پاسخ قابل تأیید نیست. [مقایسهٔ طرح‌ها](https://sampastudy.ir/plans.html)\n";
// Feature text comes from the same curated plans shown in the public homepage.
// The amount, dates and availability must remain linked to the active offer, not duplicated.
export function planComparison(plans) {
  if (!Array.isArray(plans) || plans.length !== 3 || plans.some(p=>!p.name || p.features?.length !== 3))
    throw new Error("Comparison requires three published plan descriptions");
  const [base, exam, close] = plans;
  const unavailable = "ارائه نمی‌شود";
  // The top tier inherits these features only if its curated description expressly says so.
  const inherited = close.features[0] === "همهٔ خدمات همراه آزمون";
  const examInheritsBase = exam.features[0] === "همهٔ امکانات همراه پایه";
  const examAt = i => examInheritsBase
    ? [base.features[0], exam.features[2], exam.features[1]][i]
    : exam.features[i];
  const closeAt = i => inherited ? examAt(i) : close.features[0];
  const rows = [
    ["تماس و برنامه",base.features[0],examAt(0),closeAt(0)],
    ["پیگیری و بازبینی",base.features[1],examAt(1),closeAt(1)],
    ["تحلیل آزمون",base.features[2],examAt(2),closeAt(2)],
    ["آزمون آمادگی",unavailable,unavailable,close.features[1]],
    ["جلسات رفع اشکال",unavailable,unavailable,close.features[2]],
  ];
  return '<div class="planCompare" role="region" aria-label="جدول مقایسه طرح‌ها">' +
    '<table role="table"><caption>مقایسه خدمات سه طرح مشاوره</caption><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">ویژگی</th>' +
    plans.map(p=>'<th scope="col" role="columnheader">'+escape(p.name)+'</th>').join("")+'</tr></thead><tbody role="rowgroup">'+
    rows.map(([label,...values])=>'<tr role="row"><th scope="row" role="rowheader">'+escape(label)+'</th>'+values.map(v=>'<td role="cell">'+escape(v)+'</td>').join("")+'</tr>').join("")+
    '<tr role="row" id="current-prices"><th scope="row" role="rowheader">قیمت شروع، تمدید و مدت</th>'+["base","smart","all"].map(tier=>'<td role="cell" data-plan-price-tier="'+tier+'" id="plan-'+tier+'">تعرفهٔ جاری قابل تأیید نیست</td>').join("")+'</tr>'+
    '<tr role="row"><th scope="row" role="rowheader">پوشش و تعداد آزمون‌های مؤسسات</th><td colspan="3" role="cell">تعداد و مؤسسات تحت پوشش را پیش از خرید در سفارش بررسی کن.</td></tr>'+
    '</tbody></table></div><p><a href="/#plans">مشاهدهٔ طرح‌ها در صفحهٔ اصلی</a></p><p><small>مقایسهٔ طرح به معنی خرید یا رزرو قطعی نیست.</small></p>';
}
