/** Build exactly one contact field for the existing verified-channel recovery API. */
export function recoveryContact(value: string, phoneEnabled: boolean):
  { email: string } | { phone: string } {
  const raw = value.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) return { email: raw };
  if (!raw) throw Error("راه ارتباطی حسابت را وارد کن.");
  const ascii = raw.replace(/[۰-۹٠-٩]/g, c => String("۰۱۲۳۴۵۶۷۸۹".includes(c)
    ? "۰۱۲۳۴۵۶۷۸۹".indexOf(c) : "٠١٢٣٤٥٦٧٨٩".indexOf(c)));
  if (!/^[+\d\s()-]+$/.test(ascii)) throw Error("ایمیل یا شماره موبایل معتبر نیست.");
  let phone = ascii.replace(/\D/g, "");
  if (phone.startsWith("0098")) phone = phone.slice(4);
  else if (phone.startsWith("98")) phone = phone.slice(2);
  if (phone.length===10 && phone.startsWith("9")) phone="0"+phone;
  if (!/^09\d{9}$/.test(phone)) throw Error("ایمیل یا شماره موبایل معتبر نیست.");
  if (!phoneEnabled) throw Error("بازیابی پیامکی اکنون در دسترس نیست؛ از ایمیل تأییدشده یا پشتیبانی استفاده کن.");
  return { phone };
}
