import { env } from '../config/env.js';
const TIMEOUT_MS = 12_000;
/** `نام <no-reply@sampanote.ir>` → { name, email } (name optional) */
function parseFrom(raw) {
    const match = raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
    if (match) {
        const name = match[1].replace(/^"|"$/g, '').trim();
        return { name: name || 'سمپا نوت', email: match[2].trim() };
    }
    return { name: 'سمپا نوت', email: raw.trim() };
}
export function mailConfigured() {
    return Boolean(env.mail.resendKey || env.mail.brevoKey);
}
export async function sendMail(args) {
    if (!mailConfigured()) {
        if (env.mail.debug) {
            console.warn(`[mail:debug] (no provider configured — logged only)\n  to: ${args.to}\n  subject: ${args.subject}\n  text: ${args.text}`);
            return { ok: true };
        }
        return { ok: false, reason: 'not_configured' };
    }
    const from = parseFrom(env.mail.from);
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
                    from: env.mail.from,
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
                sender: { name: from.name, email: from.email },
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
    }
    catch (err) {
        /* network error / timeout: the caller shows a retry message, the user's
           address is never echoed back in the error */
        return { ok: false, reason: 'provider_error', detail: err.name };
    }
}
