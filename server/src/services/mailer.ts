import { env } from '../config/env.js';

/**
 * Transactional mail, one HTTP call — no SDK dependency.
 *
 * Which provider runs is decided by whichever key exists:
 *   RESEND_API_KEY → api.resend.com
 *   BREVO_API_KEY  → api.brevo.com
 * Both were reachable from the production host (401 without a key), while
 * api.sendgrid.com answered 451 there.
 *
 * With no key at all the function reports `not_configured` instead of
 * pretending to send: callers turn that into an honest «ارسال ایمیل ممکن
 * نیست» message rather than telling the user to check an inbox that will
 * never receive anything. MAIL_DEBUG=1 prints the message (including the
 * verification code) to the server log so the flow can be completed before a
 * provider is connected — the log is server-side only, never a response.
 */

export type MailArgs = { to: string; subject: string; text: string; html: string; senderName?: string };
export type MailResult =
  | { ok: true }
  | { ok: false; reason: 'not_configured' | 'provider_error'; detail?: string };

const TIMEOUT_MS = 12_000;

/** `نام <no-reply@sampanote.ir>` → { name, email } (name optional) */
function parseFrom(raw: string): { name: string; email: string } {
  const match = raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (match) {
    const name = match[1].replace(/^"|"$/g, '').trim();
    return { name: name || 'سمپا نوت', email: match[2].trim() };
  }
  return { name: 'سمپا نوت', email: raw.trim() };
}

export function mailConfigured(): boolean {
  return Boolean(env.mail.resendKey || env.mail.brevoKey);
}

export async function sendMail(args: MailArgs): Promise<MailResult> {
  if (!mailConfigured()) {
    if (env.mail.debug) {
      console.warn(
        `[mail:debug] (no provider configured — logged only)\n  to: ${args.to}\n  subject: ${args.subject}\n  text: ${args.text}`,
      );
      return { ok: true };
    }
    return { ok: false, reason: 'not_configured' };
  }

  const from = parseFrom(env.mail.from);
  // Branding changes only the display name, never the configured provider-verified address.
  const senderName = args.senderName ?? from.name;
  const signal = AbortSignal.timeout(TIMEOUT_MS);

  try {
    if (env.mail.resendKey) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.mail.resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: args.senderName ? `${senderName} <${from.email}>` : env.mail.from,
          to: [args.to],
          subject: args.subject,
          text: args.text,
          html: args.html,
        }),
        signal,
      });
      if (!res.ok) {
        return { ok: false, reason: 'provider_error', detail: `resend ${res.status}` };
      }
      return { ok: true };
    }

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.mail.brevoKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: senderName, email: from.email },
        to: [{ email: args.to }],
        subject: args.subject,
        htmlContent: args.html,
        textContent: args.text,
      }),
      signal,
    });
    if (!res.ok) {
      return { ok: false, reason: 'provider_error', detail: `brevo ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    /* network error / timeout: the caller shows a retry message, the user's
       address is never echoed back in the error */
    return { ok: false, reason: 'provider_error', detail: (err as Error).name };
  }
}
