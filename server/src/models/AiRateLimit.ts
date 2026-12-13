import mongoose from 'mongoose';

/**
 * One bucket per (category, identity, window start). The key already contains
 * the time window, so incrementing is a single atomic upsert. The TTL index
 * removes expired buckets; it is a cleanup mechanism, not the reset logic.
 */
const aiRateLimitSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    count: { type: Number, required: true, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
);

aiRateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AiRateLimit = mongoose.model('AiRateLimit', aiRateLimitSchema);
