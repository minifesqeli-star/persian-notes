import type { RequestHandler } from 'express';

// Reject operator and prototype keys before any route builds a database query.
// Dots may be meaningful inside rich note metadata, but never in query keys.
function validKeys(root: unknown, query: boolean) {
  const queue = [{ value: root, depth: 0 }];
  while (queue.length) {
    const { value, depth } = queue.pop()!;
    if (value === null || typeof value !== 'object') continue;
    if (depth > 100) return false;
    for (const [k, child] of Object.entries(value)) {
      if (k.startsWith('$') || k.includes('\0') || (query && /[.\[\]]/.test(k)) ||
          ['__proto__', 'prototype', 'constructor'].includes(k)) return false;
      if (child && typeof child === 'object') queue.push({ value: child, depth: depth + 1 });
    }
  }
  return true;
}

export const publicInput: RequestHandler = (req, res, next) => {
  if (!validKeys(req.query, true) || !validKeys(req.body, false) ||
      Object.values(req.query).some(value => typeof value !== 'string')) {
    res.status(400).json({ error: 'ساختار ورودی معتبر نیست.' });
    return;
  }
  next();
};
