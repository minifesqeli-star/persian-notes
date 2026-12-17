import type { Request, Response, NextFunction } from 'express';
import { factorStatus, isOperator } from '../services/adminFactor.js';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User, type UserRole } from '../models/User.js';

export interface AuthRequest extends Request {
  user?: { id: string; email: string; role: UserRole; passwordOnly?: boolean };
}

/* The token payload — `ver` carries the user's tokenVersion so sessions can
 * be invalidated server-side (logout / password change bumps it). */
interface TokenPayload {
  sub: string;
  email: string;
  ver: number;
  amr?: string[];
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    /* algorithm is PINNED: without it, a token forged as alg:none or a
     * public-key confusion variant could pass jwt.verify */
    const payload = jwt.verify(token, env.jwtSecret, {
      algorithms: ['HS256'],
    }) as TokenPayload;
    if (typeof payload.sub !== 'string' || typeof payload.ver !== 'number') return null;
    return payload;
  } catch {
    return null;
  }
}

/* one generic message for «no/expired session» — never a hint about why */
const SESSION_DEAD = 'برای ادامه باید وارد حساب خود شوید.';

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: SESSION_DEAD });
  }
  const payload = verifyToken(header.slice(7));
  if (!payload) {
    return res.status(401).json({ error: SESSION_DEAD });
  }
  try {
    const passwordLogin = req.app.enabled('consulting password admin') &&
      Array.isArray(payload.amr) && payload.amr.includes('pwd');
    const query = User.findById(payload.sub).select('email tokenVersion role blocked');
    if (passwordLogin) query.select('+consultPasswordOnlyFor emailVerified');
    const user = await query;
    if (!user || user.tokenVersion !== payload.ver) {
      /* unknown user OR a token issued before a logout/password change —
         same generic message, session is truly dead */
      return res.status(401).json({ error: SESSION_DEAD });
    }
    /* admin block: the account is disabled entirely and its tokens are dead
       (the block action also bumps tokenVersion, so this is a second fence) */
    if (user.blocked) {
      return res.status(403).json({ error: 'حساب شما توسط مدیر مسدود شده است.' });
    }
    req.user = { id: String(user._id), email: user.email, role: user.role };
    if (passwordLogin && user.role === 'admin' && user.emailVerified &&
        user.email === payload.email && user.consultPasswordOnlyFor === user.email) {
      req.user.passwordOnly = true;
    }
    next();
  } catch {
    return res.status(401).json({ error: SESSION_DEAD });
  }
}

/**
 * Admin gate — mount AFTER requireAuth on every /api/admin route.
 *
 * Authorization is the DB flag (`User.role`), with `ADMIN_EMAILS` as the
 * BOOTSTRAP: a listed email is promoted to `role:'admin'` on its first
 * admin call, so a fresh deployment has a way in without editing the
 * database by hand. Removing an email from the list does NOT demote the
 * account — demotion stays an explicit admin action in the panel.
 */
export async function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  const me = req.user;
  if (!me) return res.status(401).json({ error: SESSION_DEAD });

  if (!isOperator(me)) return res.status(403).json({ error: 'این بخش فقط برای مدیران سیستم است.' });
  if (!factorStatus(req, me).verified) {
    return res.status(403).json({ error: 'تأیید دومرحله‌ای لازم است.', code: 'ADMIN_FACTOR_REQUIRED' });
  }
  try {
    if (me.role !== 'admin') {
      /* bootstrap promotion — persisted, so later calls skip this path */
      await User.updateOne({ _id: me.id, role: { $ne: 'admin' } }, { $set: { role: 'admin' } });
      req.user = { ...me, role: 'admin' };
    }
    next();
  } catch {
    return res.status(403).json({ error: 'این بخش فقط برای مدیران سیستم است.' });
  }
}
