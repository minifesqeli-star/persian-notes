/** User-facing fallback codes, not raw provider errors. */
export function saieFallbackLabel(value:unknown){
 const labels:Record<string,string>={"local-default":"حالت محلی انتخاب شده است.","missing-provider":"سرویس بیرونی تنظیم نشده است.","not-approved":"مجوز استفادهٔ بیرونی تأیید نشده است.","no-budget":"سقف استفادهٔ مدل تکمیل شده است.","busy":"سرویس بیرونی موقتاً در دسترس نیست.","circuit-open":"سرویس بیرونی موقتاً در دسترس نیست.","timeout":"زمان پاسخ مدل تمام شد.","malformed":"پاسخ مدل معتبر نبود.","no-evidence":"داده یا گروه مستقلِ هم‌اولویت کافی نیست."};
 return typeof value==="string"&&labels[value]?labels[value]:"پیشنهاد بیرونی آماده نشد.";
}
