import { createHash, createHmac } from 'node:crypto';
import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { Secret, TOTP } from 'otpauth';
import { env } from '../config/env.js';
import { ApiError } from '../middleware/error.js';
import { allowed, clearLimit } from './authLimits.js';

const Use = mongoose.model('AdminFactorUse', new mongoose.Schema({
  _id: String, expiresAt: { type: Date, expires: 0 },
}));
const production = env.nodeEnv === 'production';
const required = production || process.env.ADMIN_TOTP_REQUIRED === 'true' || !!process.env.ADMIN_TOTP_SECRETS;
const cookie = production ? '__Host-pn_admin' : 'pn_admin';
const duration = 15 * 60;
const options = { httpOnly: true, secure: production, sameSite: 'strict' as const, path: '/' };
type Actor = { id: string; email: string; role: string; passwordOnly?: boolean };

export function isOperator(me: Actor) {
  return me.role === 'admin' || env.adminEmails.includes(me.email.toLowerCase());
}

function key(me: Actor): string | undefined {
  try {
    const value = JSON.parse(process.env.ADMIN_TOTP_SECRETS || '{}')[me.email.toLowerCase()];
    return typeof value === 'string' && /^[A-Z2-7]{32}$/.test(value) ? value : undefined;
  } catch { return undefined; }
}

function binding(req: Request, secret: string) {
  // Both renewing the user session and rotating the factor invalidate the grant.
  return createHmac('sha256', secret).update(req.headers.authorization ?? '').digest('hex');
}

export function factorStatus(req: Request, me: Actor) {
  if (!required || (me.role === 'admin' && me.passwordOnly === true)) {
    return { verified: true, remaining: null };
  }
  const secret = key(me);
  if (!secret) return { verified: false, configured: false };
  const grant = req.headers.cookie?.split(';').map(x => x.trim())
    .find(x => x.startsWith(cookie + '='))?.slice(cookie.length + 1);
  if (grant) {
    try {
      const claims = jwt.verify(grant, env.jwtSecret, {
        algorithms: ['HS256'], audience: 'admin-factor', subject: me.id,
      }) as jwt.JwtPayload;
      if (claims.exp && claims.binding === binding(req, secret)) {
        return { verified: true, remaining: Math.max(1, claims.exp - Math.floor(Date.now() / 1000)) };
      }
    } catch { /* grant expired or session changed */ }
  }
  return { verified: false, configured: true };
}

export function endAdminSession(res: Response) {
  res.clearCookie(cookie, options);
}

export async function confirmFactor(req: Request, res: Response, me: Actor, token: string) {
  const secret = key(me);
  if (!secret) throw new ApiError(403, 'تأیید دومرحله‌ای برای این حساب پیکربندی نشده است.');
  if (!await allowed('adminCode', me.id)) throw new ApiError(429, 'کمی بعد دوباره تلاش کنید.');
  const totp = new TOTP({ secret: Secret.fromBase32(secret), period: 30, digits: 6, algorithm: 'SHA1' });
  const timestamp = Date.now();
  const delta = totp.validate({ token, timestamp, window: 1 });
  const invalid = new ApiError(400, 'کد معتبر نیست یا قبلاً استفاده شده است.');
  if (delta === null) throw invalid;
  const slot = Math.floor(timestamp / 30000) + delta;
  const id = createHash('sha256').update(secret + ':' + slot).digest('hex');
  try {
    await Use.create({ _id: id, expiresAt: new Date(timestamp + 180_000) });
  } catch (err) {
    if ((err as {code?:number}).code === 11000) throw invalid;
    throw err;
  }
  await clearLimit('adminCode', me.id);
  const grant = jwt.sign({ binding: binding(req, secret) }, env.jwtSecret, {
    algorithm: 'HS256', subject: me.id, audience: 'admin-factor', expiresIn: duration,
  });
  res.cookie(cookie, grant, { ...options, maxAge: duration * 1000 });
  res.json({ verified: true, remaining: duration });
}
