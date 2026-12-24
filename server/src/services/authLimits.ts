import { createHmac } from 'node:crypto';
import { Redis } from 'ioredis';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { ApiError } from '../middleware/error.js';

const schema = new mongoose.Schema({
  _id: String, count: Number, until: { type: Date, expires: 0 },
});
const Bucket = mongoose.model('AuthLimit', schema);
const windowMs = 15 * 60_000;
const caps = { login: 10, signupMail: 12, signupSms: 12, resetMail: 8, adminCode: 6, loginAddress: 30, loginNetwork: 120 };
type Limit = keyof typeof caps;
let connection: Redis | undefined;
function store() {
  const url = process.env.AUTH_REDIS_URL;
  if (!url) return;
  if (!connection) {
    connection = new Redis(url, { maxRetriesPerRequest: 1, connectTimeout: 2000, commandTimeout: 3000 });
    connection.on('error', () => { /* handled at the call site, never log the URL */ });
  }
  return connection;
}
function key(scope: Limit, value: string) {
  return 'pn:auth:' + scope + ':' + createHmac('sha256', env.jwtSecret).update(value).digest('hex');
}

// Fixed window starting at the first event. TTL cleanup may lag on MongoDB,
// so an expired bucket is reset within the same atomic update.
async function increment(id: string) {
  const redis = store();
  if (redis) {
    return Number(await redis.eval(`
      local n = redis.call('INCR', KEYS[1])
      if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
      return n`, 1, id, windowMs));
  }
  const now = new Date();
  const expired = { $lte: [{ $ifNull: ['$until', now] }, now] };
  const update = () => Bucket.findOneAndUpdate({ _id: id }, [{ $set: {
    count: { $cond: [expired, 1, { $add: ['$count', 1] }] },
    until: { $cond: [expired, new Date(+now + windowMs), '$until'] },
  } }], {
    upsert: true, returnDocument: 'after',
    // Opt in only for this server-defined pipeline in the Mongoose 9 runtime.
    ...(mongoose.version.startsWith('9.') ? { updatePipeline: true } : {}),
  }).lean();
  const row = await update().catch(err => {
    if (err?.code === 11000) return update();
    throw err;
  });
  return row?.count ?? Infinity;
}

export async function allowed(scope: Limit, value: string) {
  try {
    return await increment(key(scope, value)) <= caps[scope];
  } catch {
    // Don't silently switch stores or erase the counter during a Redis outage.
    throw new ApiError(503, 'بررسی تعداد درخواست‌ها موقتاً ممکن نیست. کمی بعد دوباره تلاش کنید.');
  }
}
export async function clearLimit(scope: Limit, value: string) {
  const id = key(scope, value);
  const redis = store();
  if (redis) await redis.del(id);
  else await Bucket.deleteOne({ _id: id });
}
export function closeLimits() {
  connection?.disconnect();
  connection = undefined;
}
