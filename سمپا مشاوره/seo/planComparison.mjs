const escape = (text) => String(text ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;");
// Feature text comes from the same curated plans shown in the public homepage.
// The amount, dates and availability must remain linked to the active offer, not duplicated.
export function planComparison(plans) {
  if (!Array.isArray(plans) || plans.length !== 3 || plans.some(p=>!p.name || p.features?.length !== 3))
    throw new Error("Comparison requires three published plan descriptions");
  const [base, exam, close] = plans;
  const unspecified = "در توضیحات فعلی طرح ذکر نشده";
  const rows = [
    ["تماس و برنامه",base.features[0],exam.features[0],close.features[0]],
    ["پیگیری و بازبینی",base.features[1],exam.features[1],close.features[0]],
    ["تحلیل آزمون",base.features[2],exam.features[2],close.features[0]],
    ["آزمون آمادگی",unspecified,"در این طرح ارائه نمی‌شود",close.features[1]],
    ["جلسات رفع اشکال",unspecified,unspecified,close.features[2]],
  ];
  return '<div class="planCompare" role="region" aria-label="جدول مقایسه طرح‌ها" tabindex="0">' +
    '<table><caption>مقایسه بر اساس توضیحات فعلی خدمات</caption><thead><tr><th scope="col">ویژگی</th>' +
    plans.map(p=>'<th scope="col">'+escape(p.name)+'</th>').join("")+'</tr></thead><tbody>'+
    rows.map(([label,...values])=>'<tr><th scope="row">'+escape(label)+'</th>'+values.map(v=>'<td>'+escape(v)+'</td>').join("")+'</tr>').join("")+
    '<tr><th scope="row">قیمت شروع، تمدید و مدت</th><td colspan="3"><a href="/#plans">تعرفه و شرایط فعال هر طرح را بررسی کن</a></td></tr>'+
    '<tr><th scope="row">پوشش و تعداد آزمون‌های مؤسسات</th><td colspan="3">در محدوده خدمات و سفارش تأییدشده مشخص می‌شود؛ تعداد یا پوشش قطعی را پیش از خرید بررسی کن.</td></tr>'+
    '</tbody></table></div><p><small>در صورت محدودیت عرض صفحه، جدول را در همان کادر حرکت بده. مقایسه طرح به معنی خرید یا رزرو قطعی نیست.</small></p>';
}
