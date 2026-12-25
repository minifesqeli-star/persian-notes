/** Read-only, aggregate-only compatibility report. It never converts an
 * existing order, derives consent/payment evidence, extends entitlement, or
 * writes data. Inputs are explicitly projected metadata, not customer records. */
type LegacyMetadata = { schemaVersion?: unknown; paid?: unknown; amount?: unknown; until?: unknown; tier?: unknown };
export type LegacyBucket = "legacy-paid-active" | "legacy-paid-expired" |
  "legacy-grant-active" | "legacy-grant-expired" | "legacy-unconfirmed" |
  "v2-separate-storage" | "review-required";
const buckets: LegacyBucket[] = ["legacy-paid-active", "legacy-paid-expired",
  "legacy-grant-active", "legacy-grant-expired", "legacy-unconfirmed",
  "v2-separate-storage", "review-required"];
function epoch(value: unknown): number {
  return value instanceof Date ? value.valueOf() :
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) ? Date.parse(value) : NaN;
}
export function legacyPurchaseBucket(input: LegacyMetadata, now: number): LegacyBucket {
  if (!input || typeof input !== "object" || !Number.isSafeInteger(now) || now < 0) return "review-required";
  if (input.schemaVersion === 2) return "v2-separate-storage";
  if (input.schemaVersion !== undefined && input.schemaVersion !== 1) return "review-required";
  if (!["base","smart","all"].includes(String(input.tier)) || typeof input.paid !== "boolean" ||
    typeof input.amount !== "number" || !Number.isSafeInteger(input.amount) || input.amount < 0)
    return "review-required";
  if (!input.paid) return "legacy-unconfirmed";
  const until=epoch(input.until);
  if (!Number.isFinite(until)) return "review-required";
  return input.amount === 0
    ? until > now ? "legacy-grant-active" : "legacy-grant-expired"
    : until > now ? "legacy-paid-active" : "legacy-paid-expired";
}
export function summarizeLegacyPurchases(rows: readonly LegacyMetadata[], now: number) {
  const count=Object.fromEntries(buckets.map(b=>[b,0])) as Record<LegacyBucket, number>;
  for (const row of rows) count[legacyPurchaseBucket(row,now)]++;
  return { total: rows.length, count, automaticConversions: 0 as const, releaseApproved: false as const };
}
