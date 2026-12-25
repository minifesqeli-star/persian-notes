export const calculatorPage = {
  slug:"exam-percentage", type:"WebPage",
  title:"محاسبه درصد آزمون با نمره منفی",
  lead:"تعداد سؤال‌های درست، غلط و نزده را وارد کن تا درصد چهارگزینه‌ای با نمره منفی یک‌سوم روی همین دستگاه محاسبه شود. نیاز به ثبت‌نام نیست.",
  body:`<form id="exam-percent-tool" class="examPercentTool" aria-label="محاسبه درصد آزمون">
    <div class="examPercentFields">
      <label for="correct-count">تعداد درست<input id="correct-count" inputmode="numeric" dir="ltr" type="text" value="0" maxlength="5"></label>
      <label for="wrong-count">تعداد غلط<input id="wrong-count" inputmode="numeric" dir="ltr" type="text" value="0" maxlength="5"></label>
      <label for="blank-count">تعداد نزده<input id="blank-count" inputmode="numeric" dir="ltr" type="text" value="0" maxlength="5"></label>
    </div><div class="row"><button class="primary" type="button" data-calculate>محاسبه درصد</button><button type="reset">پاک کردن</button></div>
    <p role="status" data-result></p><p role="alert" data-error hidden></p>
  </form><noscript><p>برای ابزار تعاملی JavaScript لازم است؛ فرمول محاسبه در ادامه آمده.</p></noscript><script type="module" src="/percent-calculator.mjs"></script>`,
  sections:[
    ["فرمول درصد در این ابزار","درصد = ۱۰۰ × (تعداد درست − تعداد غلط ÷ ۳) ÷ مجموع سؤال‌های درست، غلط و نزده. این فرمول فقط برای آزمون چهارگزینه‌ای با کسر یک‌سوم نمره پاسخ غلط است؛ مقررات آزمون خودت را بررسی کن."],
    ["نمونه محاسبه","در یک آزمون ۲۰ سؤالی با ۱۲ پاسخ درست، ۳ غلط و ۵ نزده، نمره خالص ۱۱ از ۲۰ و درصد ۵۵ است. اگر ضریب نمره منفی متفاوت باشد، این نتیجه معتبر نیست."],
    ["بعد از دیدن درصد چه کنیم؟",'درصد کل به‌تنهایی دلیل خطا را مشخص نمی‌کند. پاسخ‌های غلط و نزده را مبحث‌به‌مبحث بررسی کن و برای مرور و تمرین بعدی تصمیم بگیر. <a href="/exam-analysis.html">راهنمای تحلیل آزمون</a> را بخوان.'],
    ["حریم خصوصی ابزار","محاسبه روی همین صفحه انجام می‌شود و این ابزار تعداد پاسخ‌ها را به سرور نمی‌فرستد یا ذخیره نمی‌کند."]
  ]
};
