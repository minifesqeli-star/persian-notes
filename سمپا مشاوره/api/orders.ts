import type { Document, Filter } from "mongodb";
import { db } from "./db";
import { track } from "./funnel";

const day = 86400000;
async function payout(order: Document, coach: string) {
  const owner = await db("coaches").findOne({ uid: coach });
  const share = owner?.commission ?? order.pricing?.share ?? 0;
  return Math.floor((order.amount * share) / 100);
}

/**
 * The only place that turns a pending order into a paid one. Repeating the
 * same confirmation changes nothing. The period starts now only when the
 * student already has a coach, otherwise it waits for the assignment.
 */
export async function confirmPaid(filter: Filter<Document>, ref: string) {
  const order = await db("orders").findOne(filter);
  if (!order || order.paid) return order;
  const now = new Date();
  const record = order.student
    ? await db("cases").findOne({ student: order.student })
    : null;
  const coach: string = order.coach || record?.coach || "";
  const starts = coach !== "" || order.coach === undefined;
  const other =
    order.student &&
    (await db("orders").findOne({
      student: order.student,
      paid: true,
      _id: { $ne: order._id },
      duplicate: { $ne: true },
      "refund.status": { $ne: "paid" },
      $or: [{ until: { $gt: now } }, { until: { $exists: false } }],
    }));
  await db("orders").updateOne(
    { _id: order._id, paid: false },
    {
      $set: {
        paid: true,
        ref,
        at: now,
        paidAt: now,
        ...(other
          ? { duplicate: true }
          : starts
            ? {
                startedAt: now,
                until: new Date(+now + order.days * day),
                ...(coach && !order.coach
                  ? { coach, payout: await payout(order, coach) }
                  : {}),
              }
            : {}),
      },
      $unset: { checkoutStudent: "", reservedUntil: "", failed: "" },
    },
  );
  if (!other) await track("verified_purchase", order.number);
  return db("orders").findOne({ _id: order._id });
}

/** Frees the seat and the first-month price so the student can try again. */
export async function closePending(
  filter: Filter<Document>,
  failed: "cancelled" | "failed" | "expired",
) {
  return db("orders").updateOne(
    { ...filter, paid: false },
    {
      $set: { failed, failedAt: new Date() },
      $unset: { checkoutStudent: "", introStudent: "", reservedUntil: "" },
    },
  );
}

/** Starts a purchased period on the day a coach is assigned. */
export async function startWaiting(student: string, coach: string) {
  const order = await db("orders").findOne(
    {
      student,
      coach: "",
      paid: true,
      until: { $exists: false },
      duplicate: { $ne: true },
      "refund.status": { $ne: "paid" },
    },
    { sort: { at: 1 } },
  );
  if (!order) return;
  const now = new Date();
  await db("orders").updateOne(
    { _id: order._id, coach: "", until: { $exists: false } },
    {
      $set: {
        coach,
        payout: await payout(order, coach),
        // Payroll reads "at" as the first day of service. paidAt keeps the payment.
        at: now,
        startedAt: now,
        until: new Date(+now + order.days * day),
      },
    },
  );
  await track("coach_assigned", order.number);
}
