import type { RequestHandler } from 'express';
import type { AuthRequest } from './auth.js';
import { ApiError } from './error.js';
import {
  consumeRateLimit,
  rateLimitIdentity,
  RateLimitIdentityError,
  RateLimitStorageError,
  type AiRateLimitCategory,
} from '../services/ai/rateLimit.js';

/**
 * Per-user limit for authenticated AI routes. If no user identity exists, the
 * client IP is used, so pre-auth boundaries are still protected. Storage
 * failure is fail-closed: expensive work does not run without a limit check.
 */
export function aiRateLimit(
  category: AiRateLimitCategory,
  options: { limit?: number; windowMs?: number } = {},
): RequestHandler {
  return async (req, res, next) => {
    const authReq = req as AuthRequest;
    const identity = rateLimitIdentity(
      authReq.user?.id,
      req.ip || req.socket.remoteAddress,
    );

    if (!identity) {
      next(new ApiError(400, 'شناسه درخواست برای اعمال محدودیت مشخص نیست.'));
      return;
    }

    try {
      const result = await consumeRateLimit({
        identity,
        category,
        limit: options.limit,
        windowMs: options.windowMs,
      });

      res.setHeader('X-RateLimit-Limit', String(result.limit));
      res.setHeader('X-RateLimit-Remaining', String(result.remaining));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(result.resetAt.getTime() / 1000)));

      if (!result.allowed) {
        res.setHeader('Retry-After', String(result.retryAfterSec));
        next(new ApiError(
          429,
          'تعداد درخواست‌های هوش مصنوعی بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.',
          { code: 'rate_limited', retryAfterSec: result.retryAfterSec },
        ));
        return;
      }

      next();
    } catch (err) {
      if (err instanceof RateLimitIdentityError) {
        next(new ApiError(400, 'شناسه درخواست برای اعمال محدودیت مشخص نیست.'));
        return;
      }
      if (err instanceof RateLimitStorageError) {
        res.setHeader('Retry-After', '60');
        next(new ApiError(
          503,
          'سرویس محدودیت درخواست موقتاً در دسترس نیست. لطفاً دوباره تلاش کنید.',
          { code: 'rate_limit_unavailable' },
        ));
        return;
      }
      next(new ApiError(503, 'سرویس محدودیت درخواست موقتاً در دسترس نیست.'));
    }
  };
}
