/**
 * The verification-code email.
 *
 * Written for mail clients, not browsers: a table layout with inline styles
 * only (Gmail strips <style>, Outlook's Word engine ignores flex/grid), no
 * external image — the logo is a dark rounded tile with the Persian «س», so
 * the message still looks intentional when images are blocked. `color-scheme:
 * light` stops Apple Mail / iOS from auto-inverting the card into an
 * unreadable dark block.
 *
 * Reading order matters more than decoration: greeting, what the code is for,
 * the code itself, how long it lives, then the "not you?" line.
 */
const FONT = "Tahoma, 'Segoe UI', Arial, sans-serif";
const MONO = "'SFMono-Regular', Consolas, 'Liberation Mono', 'Courier New', monospace";
function escapeHtml(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
export function verificationMessage(name, code, url) {
    const who = name.trim();
    /* the name is optional at signup, so greet without one rather than
       doubling the suffix («دوست عزیز عزیز،») */
    const greeting = who ? `${who} عزیز،` : 'سلام،';
    const text = [
        greeting,
        '',
        'کد تأیید ایمیل حساب شما در سمپا نوت:',
        '',
        `    ${code}`,
        '',
        'این کد ۱۵ دقیقه معتبر است.',
        '',
        'اگر این درخواست از شما نبود، این ایمیل را نادیده بگیرید؛ کسی به حساب شما دسترسی ندارد.',
        '',
        url,
        'سمپا نوت',
    ].join('\n');
    /* hidden inbox-preview line: what the notification shows before opening */
    const preheader = `کد تأیید سمپا نوت: ${code} — ۱۵ دقیقه معتبر است`;
    const filler = '&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;';
    const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>کد تأیید سمپا نوت</title>
</head>
<body style="margin:0;padding:0;background-color:#f2f1ee;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#f2f1ee;">${escapeHtml(preheader)}${filler}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#f2f1ee;">
  <tr>
    <td align="center" style="padding:32px 14px;">

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:480px;background-color:#ffffff;border:1px solid #e8e4de;border-radius:18px;">
        <!-- brand hairline -->
        <tr>
          <td style="height:5px;line-height:5px;font-size:0;background-color:#ff5b4f;background-image:linear-gradient(90deg,#ff5b4f 0%,#de1d8d 100%);border-radius:18px 18px 0 0;">&nbsp;</td>
        </tr>

        <!-- wordmark -->
        <tr>
          <td style="padding:26px 28px 0;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td dir="ltr" width="42" valign="middle" style="width:42px;">
                  <div style="width:42px;height:42px;background-color:#171717;border-radius:13px;color:#ffffff;font-family:${FONT};font-size:21px;font-weight:700;line-height:42px;text-align:center;">س</div>
                </td>
                <td valign="middle" style="padding-right:12px;">
                  <div style="font-family:${FONT};font-size:15px;font-weight:700;color:#171717;line-height:1.5;">سمپا نوت</div>
                  <div style="font-family:${FONT};font-size:11px;color:#98928a;line-height:1.7;">یادداشت‌های فارسی، مرتب و در دسترس</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- copy -->
        <tr>
          <td style="padding:22px 28px 0;">
            <p style="margin:0 0 8px;font-family:${FONT};font-size:14px;line-height:1.9;color:#26221d;">${escapeHtml(greeting)}</p>
            <p style="margin:0;font-family:${FONT};font-size:13px;line-height:2;color:#6b645c;">برای ساخت حساب در سمپا نوت، این کد را در صفحهٔ ثبت‌نام وارد کنید:</p>
          </td>
        </tr>

        <!-- the code -->
        <tr>
          <td style="padding:18px 28px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#faf8f5;border:1px dashed #ddd7cf;border-radius:14px;">
              <tr>
                <td align="center" style="padding:17px 10px;">
                  <div dir="ltr" style="font-family:${MONO};font-size:33px;font-weight:700;line-height:1.15;letter-spacing:9px;padding-left:9px;color:#171717;">${escapeHtml(code)}</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- lifetime -->
        <tr>
          <td align="center" style="padding:14px 28px 0;">
            <span style="display:inline-block;padding:5px 12px;background-color:#fdf0ec;border-radius:999px;font-family:${FONT};font-size:11px;color:#b8432e;">این کد ۱۵ دقیقه معتبر است</span>
          </td>
        </tr>

        <tr>
          <td style="padding:22px 28px 0;">
            <div style="height:1px;line-height:1px;font-size:0;background-color:#efeae4;">&nbsp;</div>
          </td>
        </tr>

        <!-- footer of the card -->
        <tr>
          <td style="padding:16px 28px 26px;">
            <p style="margin:0 0 10px;font-family:${FONT};font-size:12px;line-height:1.95;color:#8f8880;">اگر این درخواست از شما نبود، این ایمیل را نادیده بگیرید؛ کسی به حساب شما دسترسی ندارد.</p>
            <p style="margin:0;font-family:${FONT};font-size:12px;line-height:1.8;">
              <a href="${escapeHtml(url)}" style="color:#171717;text-decoration:none;border-bottom:1px solid #d9d3cb;">sampanote.ir</a>
            </p>
          </td>
        </tr>
      </table>

      <div style="padding:16px 8px 0;font-family:${FONT};font-size:11px;line-height:1.8;color:#a8a29a;text-align:center;">
        این ایمیل به درخواست ساخت حساب در sampanote.ir فرستاده شده است.
      </div>

    </td>
  </tr>
</table>
</body>
</html>`;
    return { subject: `کد تأیید ایمیل سمپا نوت: ${code}`, text, html };
}
