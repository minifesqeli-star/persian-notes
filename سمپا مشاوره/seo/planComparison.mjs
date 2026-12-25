const escape = (text) => String(text ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;");
// Feature text comes from the same curated plans shown in the public homepage.
// The amount, dates and availability must remain linked to the active offer, not duplicated.
export function planComparison(plans) {
  if (!Array.isArray(plans) || plans.length !== 3 || plans.some(p=>!p.name || p.features?.length !== 3))
    throw new Error("Comparison requires three published plan descriptions");
  const [base, exam, close] = plans;
  const unspecified = "در توضیحات فعلی طرح ذکر نشده";
  // The top tier inherits these features only if its curated description expressly says so.
  const inherited = close.features[0] === "همهٔ خدمات همراه آزمون";
  const closeAt = i => inherited
    ? (i === 2 ? exam.features[i].replace(/، بدون آزمون آمادگی$/, "") : exam.features[i])
    : close.features[0];
  const rows = [
    ["تماس و برنامه",base.features[0],exam.features[0],closeAt(0)],
    ["پیگیری و بازبینی",base.features[1],exam.features[1],closeAt(1)],
    ["تحلیل آزمون",base.features[2],exam.features[2],closeAt(2)],
    ["آزمون آمادگی",unspecified,"در این طرح ارائه نمی‌شود",close.features[1]],
    ["جلسات رفع اشکال",unspecified,unspecified,close.features[2]],
  ];
  return '<div class="planCompare" role="region" aria-label="جدول مقایسه طرح‌ها">' +
    '<table role="table"><caption>مقایسه خدمات سه طرح مشاوره</caption><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">ویژگی</th>' +
    plans.map(p=>'<th scope="col" role="columnheader">'+escape(p.name)+'</th>').join("")+'</tr></thead><tbody role="rowgroup">'+
    rows.map(([label,...values])=>'<tr role="row"><th scope="row" role="rowheader">'+escape(label)+'</th>'+values.map(v=>'<td role="cell">'+escape(v)+'</td>').join("")+'</tr>').join("")+
    '<tr role="row"><th scope="row" role="rowheader">قیمت شروع، تمدید و مدت</th><td colspan="3" role="cell"><a href="/#plans">تعرفه و شرایط فعال هر طرح را بررسی کن</a></td></tr>'+
    '<tr role="row"><th scope="row" role="rowheader">پوشش و تعداد آزمون‌های مؤسسات</th><td colspan="3" role="cell">در محدوده خدمات و سفارش تأییدشده مشخص می‌شود؛ تعداد یا پوشش قطعی را پیش از خرید بررسی کن.</td></tr>'+
    '</tbody></table></div><p><small>مقایسهٔ طرح به معنی خرید یا رزرو قطعی نیست.</small></p>';
}
