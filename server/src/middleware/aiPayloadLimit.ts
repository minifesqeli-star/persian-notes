import type { RequestHandler } from 'express';
import { ApiError } from './error.js';

/**
 * AI-specific size guard. The global Express JSON limit stays untouched so
 * non-AI endpoints keep their existing behavior. This runs after the body
 * parser and rejects oversized AI JSON before any provider work starts.
 */
export function aiPayloadLimit(maxBytes: number): RequestHandler {
  const limit = Math.max(1_024, Math.floor(maxBytes));
  return (req, _res, next) => {
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > limit) {
      next(new ApiError(413, 'حجم دادهٔ ارسالی برای این عملیات بیش از حد مجاز است.'));
      return;
    }

    if (req.body && !Buffer.isBuffer(req.body) && typeof req.body === 'object') {
      let size = 0;
      try {
        size = Buffer.byteLength(JSON.stringify(req.body), 'utf8');
      } catch {
        size = limit + 1;
      }
      if (size > limit) {
        next(new ApiError(413, 'حجم دادهٔ ارسالی برای این عملیات بیش از حد مجاز است.'));
        return;
      }
    }

    next();
  };
}
