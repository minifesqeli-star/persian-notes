import { normalizeContactPhone } from "./authContactNormalization";
/** Build exactly one contact field for the existing verified-channel recovery API. */
export function recoveryContact(value: string, phoneEnabled: boolean):
  { email: string } | { phone: string } {
  const raw = value.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) return { email: raw };
  if (!raw) throw Error("راه ارتباطی حسابت را وارد کن.");
  const phone=normalizeContactPhone(raw);
  if (!/^09\d{9}$/.test(phone)) throw Error("ایمیل یا شماره موبایل معتبر نیست.");
  if (!phoneEnabled) throw Error("بازیابی پیامکی اکنون در دسترس نیست؛ از ایمیل تأییدشده یا پشتیبانی استفاده کن.");
  return { phone };
}
