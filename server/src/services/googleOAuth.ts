import { env } from '../config/env.js';

/**
 * Google Sign-In — server side, authorization-code flow.
 *
 * Why this flow and not ID-token verification in the browser:
 * the ID-token flow verifies the JWT against Google's published keys at
 * `www.googleapis.com/oauth2/v3/certs`, and that host answers **403** from this
 * server's network. A token minted in the browser could therefore never be
 * verified here, and every sign-in failed with «تأیید نشد».
 *
 * The token endpoint (`oauth2.googleapis.com/token`) IS reachable, so the
 * browser sends a one-time authorization CODE instead. The code is useless
 * without the client secret, which never leaves this server, and Google
 * returns the account's ID token over that TLS back channel. Reading the
 * claims from that response is the standard trusted-back-channel model — the
 * authenticity comes from the TLS connection to Google, not from a public key
 * we cannot fetch.
 *
 * Everything is still checked: audience, issuer, expiry and a Google-verified
 * email. Nothing about identity is taken from the request body except the
 * code, and the code is single-use.
 */

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
const CLOCK_SKEW_SECONDS = 60;

type TokenResponse = {
  id_token?: string;
  error?: string;
  error_description?: string;
};

export type GoogleIdentity = { sub: string; email: string; name: string; picture: string | null };

export function googleConfigured(): boolean {
  return Boolean(env.google.clientId && env.google.clientSecret);
}

/** Exchange a one-time authorization code for the signed-in identity. */
export async function exchangeGoogleCode(code: string, redirectUri: string): Promise<GoogleIdentity> {
  const body = new URLSearchParams({
    code,
    client_id: env.google.clientId,
    client_secret: env.google.clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body,
    signal: AbortSignal.timeout(12_000),
  });

  const payload = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok || !payload.id_token) {
    /* the detail stays in the server log; the user gets one generic message */
    throw new Error(payload.error || payload.error_description || `token-${res.status}`);
  }

  return readClaims(payload.id_token, env.google.clientId);
}

function readClaims(idToken: string, clientId: string): GoogleIdentity {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('malformed');

  const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
    aud?: string;
    iss?: string;
    exp?: number;
    iat?: number;
  };

  if (!claims.iss || !ISSUERS.has(claims.iss)) throw new Error('issuer');
  if (claims.aud !== clientId) throw new Error('audience');

  const now = Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== 'number' || claims.exp + CLOCK_SKEW_SECONDS < now) throw new Error('expired');
  if (typeof claims.iat === 'number' && claims.iat - CLOCK_SKEW_SECONDS > now) throw new Error('future');

  const email = String(claims.email ?? '').trim().toLowerCase();
  /* Google says whether IT verified the address; without that flag the token
     proves nothing about the inbox, so it is not accepted as identity. */
  if (!claims.sub || !email || claims.email_verified !== true) throw new Error('email');

  return {
    sub: String(claims.sub),
    email,
    name: String(claims.name ?? '').trim() || email.split('@')[0],
    picture: typeof claims.picture === 'string' ? claims.picture : null,
  };
}
