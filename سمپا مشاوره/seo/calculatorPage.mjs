export const calculatorPage = {
  slug:"exam-percentage", type:"WebPage",
  title:"محاسبه درصد کنکور و آزمون با نمره منفی",
  description:"درصدگیری آنلاین تست و آزمون با نمره منفی یک‌سوم؛ تعداد درست، غلط و نزده را وارد کن و درصد خام را رایگان و بدون ثبت‌نام حساب کن.",
  lead:"محاسبه با نمرهٔ منفی یک‌سوم، رایگان و بدون ثبت‌نام.",
  body:`<form id="exam-percent-tool" class="examPercentTool" aria-label="محاسبه درصد آزمون">
    <div class="examPercentReadout" aria-label="نتیجه محاسبه">
      <div class="examReadoutPercent"><small>درصد آزمون</small><strong data-percent dir="ltr">—٪</strong></div>
      <div class="examReadoutTotal"><small>مجموع سؤال‌ها</small><strong data-total dir="ltr">—</strong></div>
    </div>
    <div class="examPercentFields">
      <label for="correct-count"><span class="examFieldLabel"><svg class="examMark correct" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/></svg>درست</span><input id="correct-count" inputmode="numeric" dir="ltr" type="text" placeholder="۰" maxlength="5" autocomplete="off"></label>
      <label for="wrong-count"><span class="examFieldLabel"><svg class="examMark wrong" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/></svg>غلط</span><input id="wrong-count" inputmode="numeric" dir="ltr" type="text" placeholder="۰" maxlength="5" autocomplete="off"></label>
      <label for="blank-count"><span class="examFieldLabel"><svg class="examMark blank" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.5 12h7"/></svg>نزده</span><input id="blank-count" inputmode="numeric" dir="ltr" type="text" placeholder="۰" maxlength="5" autocomplete="off"></label>
    </div><div class="examPercentActions">
      <button class="primary examCalcPrimary" type="submit" data-calculate><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2.8" width="14" height="18.4" rx="3"/><path d="M8.5 7h7M8.5 11h.01M12 11h.01m3.5 0h.01M8.5 15h.01M12 15h.01m3.5 0h.01M8.5 18h.01M12 18h3.5"/></svg>محاسبه درصد</button>
      <button class="examCalcReset" type="reset"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8a8 8 0 1 1-1 6M5 8V3m0 5h5"/></svg>پاک کردن</button>
    </div>
    <p class="examPercentAnnouncement" role="status" data-result></p><p id="exam-percent-error" role="alert" data-error hidden></p>
  </form><noscript><p>برای ابزار تعاملی JavaScript لازم است؛ فرمول محاسبه در ادامه آمده.</p></noscript><script type="module" src="/percent-calculator.mjs"></script>`,
  sections:[
    ["فرمول درصد در این ابزار","درصد = ۱۰۰ × (تعداد درست − تعداد غلط ÷ ۳) ÷ مجموع سؤال‌های درست، غلط و نزده. این فرمول فقط برای آزمون چهارگزینه‌ای با کسر یک‌سوم نمره پاسخ غلط است؛ مقررات آزمون خودت را بررسی کن."],
    ["نمونه محاسبه","در یک آزمون ۲۰ سؤالی با ۱۲ پاسخ درست، ۳ غلط و ۵ نزده، نمره خالص ۱۱ از ۲۰ و درصد ۵۵ است. اگر ضریب نمره منفی متفاوت باشد، این نتیجه معتبر نیست."],
    ["بعد از دیدن درصد چه کنیم؟",'درصد کل به‌تنهایی دلیل خطا را مشخص نمی‌کند. پاسخ‌های غلط و نزده را مبحث‌به‌مبحث بررسی کن و برای مرور و تمرین بعدی تصمیم بگیر. <a href="/exam-analysis.html">راهنمای تحلیل آزمون</a> را بخوان.'],
    ["حریم خصوصی ابزار","محاسبه روی همین صفحه انجام می‌شود و این ابزار تعداد پاسخ‌ها را به سرور نمی‌فرستد یا ذخیره نمی‌کند."]
  ]
};
