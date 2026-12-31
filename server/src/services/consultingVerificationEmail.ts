import type { MailArgs } from './mailer.js';
import { passwordResetMessage, verificationMessage } from './verificationEmail.js';

const ORIGIN = 'https://sampastudy.ir';
const ART = ORIGIN + '/brand/email/v1';
const FONT = 'Tahoma, Arial, sans-serif';
const BRAND = 'سمپا مشاوره';
const PURPLE = '#281137';
const CREAM = '#FFF8FF';
const LIME = '#DDFA77';
const ACCENT = '#743295';

type Variant = 'verify' | 'reset';
const COPY = {
  verify: {
    title: 'تأیید ایمیل',
    subject: 'کد تأیید ایمیل سمپا مشاوره',
    lead: 'برای تکمیل ثبت‌نام، کد زیر رو وارد کن.',
    ignore: 'اگه درخواست ثبت‌نام ندادی، این ایمیل رو نادیده بگیر.',
  },
  reset: {
    title: 'بازیابی رمز عبور',
    subject: 'کد بازیابی رمز سمپا مشاوره',
    lead: 'برای تعیین رمز جدید، کد زیر رو وارد کن.',
    ignore: 'اگه درخواست بازیابی رمز ندادی، این ایمیل رو نادیده بگیر.',
  },
} as const;

/** Fixed public Consulting assets; never use a request hostname or a tracking URL. */
export function consultingCodeMessage(variant: Variant, code: string, ttlMs: number): Omit<MailArgs, 'to'> {
  if (!/^\d{6}$/.test(code)) throw new Error('Expected six-digit one-time code');
  const copy = COPY[variant];
  const minutes = new Intl.NumberFormat('fa-IR', { useGrouping: false }).format(ttlMs / 60_000);
  const expiry = `این کد تا ${minutes} دقیقه معتبره.`;
  const html = `<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${copy.subject}</title></head>
<body dir="rtl" style="margin:0;padding:0;background-color:#F4EDF7;color:${PURPLE};font-family:${FONT};">
<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#F4EDF7" style="width:100%;background-color:#F4EDF7;"><tr><td align="center" style="padding:18px 12px;">
  <!--[if mso]><table role="presentation" align="center" width="480" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
  <table role="presentation" width="100%" dir="rtl" align="center" border="0" cellpadding="0" cellspacing="0" bgcolor="${CREAM}" style="width:100%;max-width:480px;background-color:${CREAM};border:1px solid #E5D9EA;border-radius:20px;">
    <tr><td bgcolor="${PURPLE}" height="8" style="background-color:${PURPLE};font-size:0;line-height:8px;border-radius:20px 20px 0 0;">&nbsp;</td></tr>
    <tr><td align="center" style="padding:24px 18px 4px;"><img src="${ART}/wordmark.png" width="140" height="79" alt="${BRAND}" style="display:block;width:140px;height:79px;border:0;color:${PURPLE};font-size:19px;font-weight:bold;"></td></tr>
    <tr><td align="center" style="padding:0 18px 6px;font-size:13px;font-weight:700;color:${ACCENT};line-height:24px;">${BRAND}</td></tr>
    <tr><td align="center" style="padding:0 18px;"><img src="${ART}/mascot.jpg" width="160" height="160" alt="" style="display:block;width:160px;height:160px;max-width:100%;border:0;"></td></tr>
    <tr><td align="center" style="padding:0 20px 5px;"><h1 style="font-family:${FONT};font-size:25px;line-height:1.55;margin:0;color:${PURPLE};font-weight:bold;">${copy.title}</h1></td></tr>
    <tr><td align="center" style="padding:0 18px 20px;color:${PURPLE};font-size:15px;line-height:1.8;">${copy.lead}</td></tr>
    <tr><td style="padding:0 18px;">
      <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="${LIME}" style="width:100%;background-color:${LIME};border-radius:14px;">
        <tr><td align="center" dir="ltr" style="padding:13px 10px;font-family:Consolas,'Courier New',monospace;font-size:31px;line-height:1.5;letter-spacing:5px;font-weight:bold;color:${PURPLE};white-space:nowrap;"><span dir="ltr" style="unicode-bidi:isolate;">${code}</span></td></tr>
      </table>
    </td></tr>
    <tr><td align="center" style="padding:12px 18px 20px;font-size:13px;line-height:1.7;color:#614B6E;">${expiry}</td></tr>
    <tr><td style="padding:0 18px 22px;">
      <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#F1E7F5" style="width:100%;background-color:#F1E7F5;border-radius:12px;"><tr><td align="center" style="padding:12px;color:${PURPLE};font-size:13px;line-height:1.8;">${copy.ignore}</td></tr></table>
    </td></tr>
    <tr><td align="center" bgcolor="${PURPLE}" style="padding:18px 10px;background-color:${PURPLE};border-radius:0 0 20px 20px;color:${CREAM};font-size:13px;line-height:2.4;">
      <a href="${ORIGIN}/" style="color:${CREAM};text-decoration:underline;display:inline-block;padding:0 6px;">وب‌سایت</a>
      <a href="${ORIGIN}/about.html#direct-support" style="color:${CREAM};text-decoration:underline;display:inline-block;padding:0 6px;">پشتیبانی</a>
      <a href="${ORIGIN}/privacy.html" style="color:${CREAM};text-decoration:underline;display:inline-block;padding:0 6px;">حریم خصوصی</a>
    </td></tr>
  </table>
  <!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
  return {
    subject: copy.subject,
    text: `${BRAND}\n${copy.title}\n${copy.lead}\n\n${code}\n\n${expiry}\n${copy.ignore}\n\n${ORIGIN}/\nپشتیبانی: ${ORIGIN}/about.html#direct-support\nحریم خصوصی: ${ORIGIN}/privacy.html`,
    html,
    senderName: BRAND,
  };
}

/** The dedicated Express app selects the brand; callers cannot select it. */
export function authenticationCodeMessage(consulting: boolean, variant: Variant, name: string, code: string, ttlMs: number, publicUrl: string): Omit<MailArgs, 'to'> {
  if (consulting) return consultingCodeMessage(variant, code, ttlMs);
  return variant === 'verify' ? verificationMessage(name, code, publicUrl) : passwordResetMessage(name, code, publicUrl);
}
