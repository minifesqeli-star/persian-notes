import { z } from "zod";
import mongoose from "mongoose";
import { id } from "../db";
import { Tx, positive, key, proof, table, hash, check, rights } from "./store";

// Written only by the separate, offline bank reconciler. The HTTP process
// must have find-only access to this collection in production.
const bankRow = z
  .object({
    receipt: proof,
    target: key,
    kind: z.enum([
      "payment.record",
      "payment.reverse",
      "cost.pay",
      "conversion",
      "redemption",
      "reserve",
    ]),
    amount: positive,
    unit: z.literal("TOMAN"),
    posted: z.string().datetime(),
    verifiedBy: id,
    sourceDocument: proof,
    status: z.literal("cleared"),
  })
  .strict();
export async function importCleared(input: unknown) {
  const rows = z.array(bankRow).min(1).max(5000).parse(input);
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(
      async () => {
        // Serialize against confirmation/failure and import the entire batch or none.
        const gate = await table("control").updateOne(
          { _id: "gate", schema: 1 },
          { $inc: { bankSequence: 1 } },
          { session },
        );
        check(gate.matchedCount, "مهاجرت اقتصادی اجرا نشده است.", 503);
        for (const row of rows) {
          const _id = hash(row.receipt.toLowerCase());
          const digest = hash(row);
          const existing = await table("bank").findOne({ _id }, { session });
          if (existing) {
            check(
              existing.digest === digest,
              "سند بانکی تکراری با اطلاعات متفاوت.",
            );
            continue;
          }
          check(Date.parse(row.posted) <= Date.now());
          check(
            rights(row.verifiedBy).some((p) =>
              ["audit", "reconcile"].includes(p),
            ),
            "تطبیق‌دهندهٔ بانک مجاز نیست.",
            403,
          );
          if (["conversion", "redemption", "reserve"].includes(row.kind)) {
            const request = await table("requests").findOne(
              { _id: row.target },
              { session },
            );
            check(
              request &&
                request.kind === row.kind &&
                request.status === "processing" &&
                request.amount === row.amount &&
                Date.parse(row.posted) >= +request.processingAt,
              "سند با انتقال در حال پردازش تطبیق ندارد.",
            );
          }
          await table("bank").insertOne(
            { _id, ...row, digest, at: new Date() },
            { session },
          );
        }
      },
      {
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
        readPreference: "primary",
      },
    );
  } finally {
    await session.endSession();
  }
}
export async function match(
  t: Tx,
  receipt: string,
  kind: string,
  target: string,
  amount: bigint,
) {
  const row = await t.get("bank", hash(receipt.trim().toLowerCase()));
  check(
    row &&
      row.kind === kind &&
      row.target === target &&
      row.amount === String(amount) &&
      row.unit === "TOMAN" &&
      row.status === "cleared" &&
      row.verifiedBy !== t.uid,
    "انتقال قطعی مطابق با سند مستقل بانک پیدا نشد.",
  );
  await t.reference(receipt);
}
