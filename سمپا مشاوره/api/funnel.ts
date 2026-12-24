import { createHash } from "node:crypto";
import { db } from "./db";

export const funnelKinds = [
  "order_created",
  "verified_purchase",
  "coach_assigned",
  "first_plan",
] as const;
export async function funnelIndexes() {
  await db("funnel").createIndex({ kind: 1, key: 1 }, { unique: true });
  await db("funnel").createIndex({ kind: 1, at: -1 });
}
/** First-party counts only. The key is a one-way hash and is counted once. */
export async function track(
  kind: (typeof funnelKinds)[number],
  subject: string,
) {
  const key = createHash("sha256")
    .update(kind + "." + subject)
    .digest("hex");
  await db("funnel")
    .updateOne(
      { kind, key },
      { $setOnInsert: { at: new Date() } },
      { upsert: true },
    )
    .catch(() => console.warn("funnel count unavailable"));
}
export async function funnel(days = 28) {
  const rows = await db("funnel")
    .aggregate([
      { $match: { at: { $gte: new Date(Date.now() - days * 86400000) } } },
      { $group: { _id: "$kind", n: { $sum: 1 } } },
    ])
    .toArray();
  return Object.fromEntries(
    funnelKinds.map((k) => [k, rows.find((r) => r._id === k)?.n || 0]),
  );
}
