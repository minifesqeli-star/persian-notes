// Only an operations-approved PUBLIC business address may be set at build time.
// Never fall back to owner/admin account credentials, phone numbers or a home address.
// Owner-confirmed public business contact, not an authentication credential.
export const PUBLIC_SUPPORT_EMAIL = "sampaforstudy@gmail.com";
export function configuredSupportContact(value) {
  return supportContactBlock(value === undefined ? PUBLIC_SUPPORT_EMAIL : value);
}
export function supportContactBlock(value) {
  const email = typeof value === "string" ? value.trim() : "";
  if (!email)
    return '<aside class="reading-support" aria-labelledby="direct-support"><h2 id="direct-support">ایمیل پشتیبانی</h2><p>نشانی رسمی پشتیبانی مستقل از ورود هنوز در سایت اعلام نشده است. این صفحه در وضعیت فعلی درخواست ثبت نمی‌کند و شماره پیگیری صادر نمی‌کند. اگر به حساب دسترسی داری از مسیر پرونده استفاده کن. تا زمان مشخص شدن راه ارتباط، از ارسال وجه یا اطلاعات حساس به حساب‌های ناشناس خودداری کن.</p></aside>';
  if (email.length > 254 || !/^[a-zA-Z0-9][a-zA-Z0-9._+\-]*@[a-zA-Z0-9](?:[a-zA-Z0-9\-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9\-]*[a-zA-Z0-9])?)+$/.test(email))
    throw new Error("CONSULT_PUBLIC_SUPPORT_EMAIL must be a single approved public business email address");
  // Allow only literal email characters; no query, body, or student data in URL.
  return '<aside class="reading-support" aria-labelledby="direct-support"><h2 id="direct-support">ایمیل پشتیبانی</h2><p class="reading-support-contact"><a href="mailto:' + email + '" dir="ltr">' + email + '</a></p><p>موضوع و در صورت وجود شمارهٔ سفارش را بنویس. رمز عبور، کد یک‌بارمصرف، اطلاعات کارت یا مدارک هویتی را نفرست.</p></aside>';
}
