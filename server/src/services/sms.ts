import { env } from '../config/env.js';

/**
 * sms.ir Verify send. The mobile number goes without the leading zero, as
 * the provider examples show. The API key is server-only.
 */
export type SmsResult =
  | { ok: true }
  | { ok: false; reason: 'not_configured' | 'provider_error'; detail?: string };

export function smsConfigured(): boolean {
  return Boolean(env.sms.apiKey);
}

export async function sendVerificationSms(phone: string, code: string): Promise<SmsResult> {
  if (!smsConfigured()) {
    if (env.sms.debug) {
      console.warn(`[sms:debug] phone ${phone} code ${code}`);
      return { ok: true };
    }
    return { ok: false, reason: 'not_configured' };
  }

  try {
    const res = await fetch('https://api.sms.ir/v1/send/verify', {
      method: 'POST',
      headers: {
        'x-api-key': env.sms.apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        mobile: phone.replace(/^0/, ''),
        templateId: env.sms.templateId,
        parameters: [{ name: 'CODE', value: code }],
      }),
      signal: AbortSignal.timeout(12_000),
    });
    const body = (await res.json().catch(() => null)) as
      | { status?: number; message?: string }
      | null;
    if (!res.ok || body?.status !== 1) {
      return { ok: false, reason: 'provider_error', detail: `sms.ir ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: 'provider_error', detail: (err as Error).name };
  }
}
