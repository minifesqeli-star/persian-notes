import { randomUUID } from "node:crypto";
import { ApiError, db } from "./db";
import { openSeats, publicName, tracks, type Track } from "../purchase";

/** A short database lease, so the last seat is decided by one request at a time. */
export async function exclusive<T>(key: string, work: () => Promise<T>) {
  const token = randomUUID();
  for (let attempt = 0; ; attempt++) {
    const now = new Date();
    try {
      await db("locks").updateOne(
        { key, until: { $lt: now } },
        { $set: { token, until: new Date(+now + 10000) } },
        { upsert: true },
      );
      break;
    } catch (e) {
      if ((e as { code?: number }).code !== 11000) throw e;
      if (attempt >= 60)
        throw new ApiError(503, "ظرفیت در حال بررسی است. دوباره تلاش کن.");
      await new Promise((r) => setTimeout(r, 50));
    }
  }
  try {
    return await work();
  } finally {
    await db("locks").updateOne(
      { key, token },
      { $set: { until: new Date(0) } },
    );
  }
}

/** Paid students without a coach and unexpired checkouts both hold a seat. */
export async function seats(except?: string) {
  const [coaches, used, held] = await Promise.all([
    db("coaches").find({ active: true, published: true }).toArray(),
    db("cases")
      .aggregate([
        { $match: { coach: { $ne: "" } } },
        { $group: { _id: "$coach", n: { $sum: 1 } } },
      ])
      .toArray(),
    db("orders")
      .find(
        {
          coach: "",
          $or: [
            { paid: true, until: { $exists: false } },
            { paid: false, reservedUntil: { $gt: new Date() } },
          ],
        },
        {
          projection: { number: 1, field: 1, duplicate: 1, refund: 1, paid: 1 },
        },
      )
      .toArray(),
  ]);
  const counts = new Map(used.map((u) => [u._id, u.n as number]));
  const pending: Record<string, number> = {};
  for (const o of held)
    if (o.number !== except && !o.duplicate && o.refund?.status !== "paid")
      pending[o.field] = (pending[o.field] || 0) + 1;
  return openSeats(
    coaches.map((c) => ({
      publicName: c.publicName,
      published: c.published,
      active: c.active,
      fields: c.fields,
      capacity: c.capacity,
      used: counts.get(c.uid) || 0,
    })),
    pending,
  );
}
export async function requireSeat(field: Track, except?: string) {
  if ((await seats(except))[field] < 1)
    throw new ApiError(
      409,
      "ظرفیت رشتهٔ " +
        field +
        " الان تکمیل است. وجهی از تو دریافت نشد. از پشتیبانی بخواه وقتی جا باز شد خبرت کند.",
    );
}
export async function publicCoaches() {
  const [rows, used] = await Promise.all([
    db("coaches")
      .find({ active: true, published: true })
      .project({
        uid: 1,
        publicName: 1,
        published: 1,
        bio: 1,
        fields: 1,
        capacity: 1,
      })
      .toArray(),
    db("cases")
      .aggregate([
        { $match: { coach: { $ne: "" } } },
        { $group: { _id: "$coach", n: { $sum: 1 } } },
      ])
      .toArray(),
  ]);
  const counts = new Map(used.map((u) => [u._id, u.n as number]));
  return rows
    .filter((c) => publicName(c))
    .map((c) => ({
      uid: c.uid,
      name: publicName(c),
      bio: c.bio,
      fields: tracks.filter((t) => c.fields?.includes(t)),
      open: c.capacity > (counts.get(c.uid) || 0),
    }));
}
