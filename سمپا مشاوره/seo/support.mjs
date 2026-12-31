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
    return '<aside class="reading-support" aria-labelledby="direct-support"><h2 id="direct-support">ایمیل پشتیبانی</h2><p>ایمیل پشتیبانی در حال حاضر در دسترس نیست. اگه وارد حسابت شدی، درخواستت رو از بخش پرونده ثبت کن. پول یا اطلاعات حساس رو به حساب‌های ناشناس نفرست.</p></aside>';
  if (email.length > 254 || !/^[a-zA-Z0-9][a-zA-Z0-9._+\-]*@[a-zA-Z0-9](?:[a-zA-Z0-9\-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9\-]*[a-zA-Z0-9])?)+$/.test(email))
    throw new Error("CONSULT_PUBLIC_SUPPORT_EMAIL must be a single approved public business email address");
  // Allow only literal email characters; no query, body, or student data in URL.
  return '<aside class="reading-support" aria-labelledby="direct-support"><h2 id="direct-support">ایمیل پشتیبانی</h2><p class="reading-support-contact"><a href="mailto:' + email + '" dir="ltr">' + email + '</a></p><p>توی ایمیلت بگو چه مشکلی داری. اگه شمارهٔ سفارش داری، اون رو هم بنویس. رمز عبور، کد تأیید، اطلاعات کارت و مدارک هویتی رو نفرست.</p></aside>';
}
