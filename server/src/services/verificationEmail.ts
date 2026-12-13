import type { MailArgs } from './mailer.js';

/**
 * The one-time-code emails: account verification and password recovery.
 *
 * Both variants share one shell — the same logotype header, the same mascot
 * hero, the same row of code tiles, the same blue footer — so a second mail
 * from سمپا نوت is instantly recognizable. Only the copy changes, which is why
 * it lives in `COPY` below instead of a second template.
 *
 * Built for mail clients, not browsers: table layout, inline styles only (Gmail
 * strips <style>, Outlook's Word engine ignores flex/grid), and every image is
 * an absolute https URL from /brand/email/ (Outlook blocks data URIs). `alt` on
 * each <img> keeps the message readable with images blocked.
 * `color-scheme: light` stops Apple Mail / iOS from auto-inverting the card
 * into an unreadable dark block.
 *
 * Persian copy is set in Lalezar, the site's display face. Gmail strips the
 * @font-face block, so the stack falls back to Tahoma there — the layout does
 * not depend on the webfont being present.
 *
 * Reading order: greeting, what the code is for, the code, how long it lives,
 * then the "not you?" line.
 */

const FONT = "'Lalezar', 'Vazirmatn', Tahoma, Arial, sans-serif";
const LATIN = "'Segoe UI', Tahoma, Arial, sans-serif";
const MONO = "'SFMono-Regular', Consolas, 'Liberation Mono', 'Courier New', monospace";
const FONT_URL =
  'https://sampanote.ir/vendor/cdn.jsdelivr.net/fontsource/fonts/lalezar@latest/arabic-400-normal.woff2';

/* Hosted art. Versioned folder: the files never change under a name, so the
   long cache rule in nginx stays honest. */
const ART = 'https://sampanote.ir/brand/email/v3';

const C = {
  page: '#F2F2EC',
  card: '#FFFFFF',
  ink: '#007AFF',
  body: '#4A4A42',
  muted: '#7C7C72',
  line: '#EAEAE0',
  tile: '#F4F4EE',
  soft: '#F6F6F1',
  footer: '#007AFF',
  footMuted: '#DCEBFF',
  footLine: '#4FA6FF',
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

type Variant = 'verify' | 'reset';

const COPY: Record<
  Variant,
  {
    title: string;
    subject: (code: string) => string;
    lead: string; // html: may carry the accent <strong>
    textLead: string;
    ignore: string;
    footer: string;
    preheader: (code: string) => string;
  }
> = {
  verify: {
    title: 'کد تأیید سمپا نوت',
    subject: (code) => `کد تأیید ایمیل سمپا نوت: ${code}`,
    lead: 'برای تکمیل ثبت‌نام در سمپا نوت، <strong style="font-weight:700;color:' + C.ink + '">کد تأیید</strong> زیر را وارد کنید.',
    textLead: 'برای تکمیل ثبت‌نام در سمپا نوت، کد تأیید زیر را وارد کنید:',
    ignore: 'اگر شما درخواست ثبت‌نام نداده‌اید، این ایمیل را نادیده بگیرید.',
    footer: 'این ایمیل به درخواست ساخت حساب در sampanote.ir فرستاده شده است.',
    preheader: (code) => `کد تأیید سمپا نوت: ${code} — ۱۵ دقیقه معتبر است`,
  },
  reset: {
    title: 'کد بازیابی رمز سمپا نوت',
    subject: (code) => `کد بازیابی رمز سمپا نوت: ${code}`,
    lead: 'برای تعیین رمز عبور تازه، <strong style="font-weight:700;color:' + C.ink + '">کد بازیابی</strong> زیر را وارد کنید.',
    textLead: 'برای تعیین رمز عبور تازه، کد بازیابی زیر را وارد کنید:',
    ignore: 'اگر درخواست بازیابی رمز از شما نبود، رمز فعلی شما تغییر نمی‌کند؛ این ایمیل را نادیده بگیرید.',
    footer: 'این ایمیل به درخواست بازیابی رمز در sampanote.ir فرستاده شده است.',
    preheader: (code) => `کد بازیابی رمز سمپا نوت: ${code} — ۱۵ دقیقه معتبر است`,
  },
};

/** Six separate rounded tiles, one digit each — easy to read aloud, easy to
 *  copy. Spacers are table cells, because flexbox is not available here. */
function codeTiles(code: string): string {
  const digits = code.replace(/\s+/g, '').split('');
  const cells = digits
    .map(
      (d) => `<td style="padding:0 4px;">
        <div dir="ltr" style="width:52px;height:64px;background-color:${C.tile};border-radius:15px;font-family:${MONO};font-size:31px;font-weight:700;line-height:64px;text-align:center;color:${C.ink};">${escapeHtml(d)}</div>
      </td>`,
    )
    .join('');
  /* dir=ltr: the digits are a number, so the tiles must read left to right
     even inside a right-to-left message. */
  return `<table role="presentation" dir="ltr" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;">
    <tr>${cells}</tr>
  </table>`;
}

function socialFooter(url: string): string {
  const link = (href: string, label: string) =>
    `<a href="${escapeHtml(href)}" style="color:${C.footMuted};text-decoration:none;font-family:${FONT};font-size:13px;">${escapeHtml(label)}</a>`;
  const icon = (file: string, href: string, label: string) =>
    `<td style="padding:0 4px;">
      <a href="${escapeHtml(href)}" style="text-decoration:none;"><img src="${ART}/${file}.png" width="30" height="30" alt="${escapeHtml(label)}" style="display:block;border:0;width:30px;height:30px;"></a>
    </td>`;

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:${C.footer};border-radius:22px;">
    <tr>
      <td style="padding:24px 26px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
          <tr>
            <!-- logotype on the right (RTL start), socials in their own cell on the left -->
            <td align="right" dir="ltr" valign="middle">
              <img src="${ART}/wordmark-white.png" width="170" height="29" alt="سمپا نوت" style="display:block;border:0;width:170px;height:29px;">
              <div style="font-family:${LATIN};font-size:10px;letter-spacing:.4px;color:${C.footMuted};padding-top:6px;text-align:right;">Your Learning Companion</div>
            </td>
            <td width="1" style="width:1px;padding:0 20px;">
              <div style="width:1px;height:46px;background-color:${C.footLine};line-height:1px;font-size:0;">&nbsp;</div>
            </td>
            <td align="right" dir="ltr" valign="middle">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="right">
                <tr>${icon('tg', 'https://t.me/sampanote', 'تلگرام')}${icon('ig', 'https://instagram.com/sampanote', 'اینستاگرام')}${icon('yt', 'https://youtube.com/@sampanote', 'یوتیوب')}</tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:0 26px;">
        <div style="height:1px;line-height:1px;font-size:0;background-color:${C.footLine};">&nbsp;</div>
      </td>
    </tr>
    <tr>
      <td align="right" style="padding:16px 26px 22px;font-family:${FONT};font-size:13px;line-height:1.9;color:${C.footMuted};">
        <a href="${escapeHtml(url)}" style="color:${C.footMuted};text-decoration:none;">&#8599; وب‌سایت سمپا نوت</a>
        <span style="color:${C.footLine};padding:0 7px;">|</span>
        ${link(`${url}/help`, 'پشتیبانی')}
        <span style="color:${C.footLine};padding:0 7px;">|</span>
        ${link(`${url}/settings`, 'مدیریت ایمیل‌ها')}
        <span style="color:${C.footLine};padding:0 7px;">|</span>
        ${link(`${url}/help/account`, 'حریم خصوصی')}
      </td>
    </tr>
  </table>`;
}

function codeMessage(variant: Variant, _name: string, code: string, url: string): Omit<MailArgs, 'to'> {
  const copy = COPY[variant];

  const text = [
    'سلام!',
    '',
    copy.textLead,
    '',
    `    ${code}`,
    '',
    'این کد ۱۵ دقیقه معتبر است.',
    '',
    copy.ignore,
    '',
    `${url}`,
    'سمپا نوت',
  ].join('\n');

  /* hidden inbox-preview line: what the notification shows before opening */
  const preheader = copy.preheader(code);
  const filler = '&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;';

  const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(copy.title)}</title>
<style>
@font-face{font-family:'Lalezar';src:url('${FONT_URL}') format('woff2');font-weight:400;font-style:normal;font-display:swap;}
</style>
</head>
<body style="margin:0;padding:0;background-color:${C.page};">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${C.page};">${escapeHtml(preheader)}${filler}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:${C.page};">
  <tr>
    <td align="center" style="padding:28px 12px 20px;">

      <!-- card -->
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:${C.card};border:1px solid ${C.line};border-radius:30px;">

        <!-- logotype: the SAMPA wordmark, on the right -->
        <tr>
          <td align="right" style="padding:32px 40px 14px;background-image:url('${ART}/blobs-top.png');background-repeat:no-repeat;background-position:top left;">
            <img src="${ART}/wordmark-blue.png" width="268" height="45" alt="سمپا نوت" style="display:block;border:0;width:268px;height:45px;margin-right:0;">
            <div dir="ltr" style="font-family:${LATIN};font-size:11px;letter-spacing:.5px;color:${C.muted};padding-top:8px;text-align:right;">Your Learning Companion</div>
          </td>
        </tr>

        <!-- hero: copy on the left, mascot on the right -->
        <tr>
          <td style="padding:10px 34px 0 40px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" dir="ltr" style="width:100%;">
              <tr>
                <td width="240" valign="middle" style="width:240px;">
                  <div dir="rtl" style="font-family:${FONT};font-size:38px;font-weight:400;line-height:1.3;color:${C.ink};">سلام!</div>
                  <div dir="rtl" style="font-family:${FONT};font-size:16px;line-height:1.95;color:${C.body};padding-top:8px;">${copy.lead}</div>
                </td>
                <td valign="middle" align="right" style="padding-left:12px;">
                  <img src="${ART}/mascot.jpg" width="270" height="259" alt="ایجنت سمپا" style="display:block;border:0;width:270px;height:259px;">
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- the code -->
        <tr>
          <td align="center" style="padding:14px 24px 0;">
            ${codeTiles(code)}
          </td>
        </tr>

        <!-- lifetime -->
        <tr>
          <td align="center" style="padding:18px 24px 0;font-family:${FONT};font-size:14px;line-height:1.9;color:${C.body};">
            این کد تا <strong style="font-weight:700;color:${C.ink};">۱۵ دقیقه</strong> معتبر است.
            <img src="${ART}/clock.png" width="17" height="17" alt="" style="display:inline-block;vertical-align:-3px;border:0;width:17px;height:17px;margin-right:6px;">
          </td>
        </tr>

        <!-- "not you?" -->
        <tr>
          <td style="padding:22px 40px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:${C.soft};border-radius:18px;">
              <tr>
                <td dir="rtl" style="padding:18px 22px;font-family:${FONT};font-size:13.5px;line-height:1.9;color:${C.body};text-align:right;">${escapeHtml(copy.ignore)}</td>
                <td width="1" valign="middle" style="width:1px;padding:0;">
                  <div style="width:1px;height:34px;background-color:${C.line};line-height:1px;font-size:0;">&nbsp;</div>
                </td>
                <td width="60" align="center" valign="middle" style="width:60px;padding:0 18px 0 0;">
                  <img src="${ART}/shield.png" width="30" height="30" alt="" style="display:block;border:0;width:30px;height:30px;">
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- footer block -->
        <tr>
          <td style="padding:26px 20px 0;">
            ${socialFooter(url)}
          </td>
        </tr>

        <!-- sign-off -->
        <tr>
          <td align="center" style="padding:16px 24px 30px;font-family:${FONT};font-size:13.5px;line-height:1.9;color:${C.muted};background-image:url('${ART}/blobs-bottom.png');background-repeat:no-repeat;background-position:bottom left;">
            <span style="color:${C.ink};">&#9829;</span> از اینکه همراه سمپا هستید، خوشحالیم.
          </td>
        </tr>
      </table>

      <div style="padding:16px 12px 0;font-family:${FONT};font-size:12px;line-height:1.8;color:#A5A59A;text-align:center;">
        ${escapeHtml(copy.footer)}
      </div>

    </td>
  </tr>
</table>
</body>
</html>`;

  return { subject: copy.subject(code), text, html };
}

export function verificationMessage(name: string, code: string, url: string): Omit<MailArgs, 'to'> {
  return codeMessage('verify', name, code, url);
}

export function passwordResetMessage(name: string, code: string, url: string): Omit<MailArgs, 'to'> {
  return codeMessage('reset', name, code, url);
}
