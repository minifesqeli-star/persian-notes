import { z } from "zod";
import { handle, ApiError, db } from "./db";

export const direct = () => !!process.env.CONSULT_ZARIN_MERCHANT?.trim();
const sandbox = () => process.env.CONSULT_ZARIN_SANDBOX === "true";
const authority = z.string().regex(/^[A-Za-z0-9]{36}$/);
const requestTimeout = 12_000;
const provider = () =>
  sandbox() ? "sandbox.zarinpal.com" : "payment.zarinpal.com";

async function post(action: "request" | "verify" | "inquiry", data: object) {
  const r = await fetch(
    "https://" + provider() + "/pg/v4/payment/" + action + ".json",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        merchant_id: process.env.CONSULT_ZARIN_MERCHANT?.trim(),
        ...data,
      }),
      signal: AbortSignal.timeout(requestTimeout),
      redirect: "error",
    },
  );
  const reply = await r.json().catch(() => null);
  if (!r.ok || !reply?.data || ![100, 101].includes(reply.data.code)) {
    const code = reply?.errors?.code ?? reply?.data?.code;
    console.warn(
      "Zarinpal",
      action,
      r.status,
      Number.isInteger(code) ? code : "invalid response",
    );
    throw new Error("Gateway request not confirmed");
  }
  return reply.data;
}

// Use the documented StartPay endpoint, including for previously stored
// www.zarinpal.com links. The authority is never supplied by the browser.
export function paymentLink(a: string) {
  return "https://" + provider() + "/pg/StartPay/" + authority.parse(a);
}

export async function begin(number: string, amount: number) {
  try {
    const result = await post("request", {
      amount: amount * 10,
      currency: "IRR",
      description: "اشتراک سمپا مشاوره",
      callback_url: "https://sampastudy.ir/api/payments/zarin?order=" + number,
    });
    if (result.code !== 100) throw Error();
    const a = authority.parse(result.authority);
    return {
      authority: a,
      checkoutUrl: paymentLink(a),
    };
  } catch {
    throw new ApiError(
      502,
      "لینک پرداخت ساخته نشد. سبد خریدت محفوظ است. دوباره تلاش کن.",
    );
  }
}

export const release = {
  $set: { paymentState: "failed" },
  $unset: {
    checkoutStudent: "",
    introStudent: "",
    checkoutUrl: "",
    nextCheck: "",
    checkingUntil: "",
  },
} as const;

// Reclaim only a reservation for which no URL or authority was ever issued
// to the browser. The URL writer uses the same state as its compare-and-set.
export async function clearUnsent(student: string) {
  await db("orders").updateOne(
    {
      checkoutStudent: student,
      paid: false,
      authority: { $exists: false },
      checkoutUrl: { $exists: false },
      at: { $lt: new Date(Date.now() - 60_000) },
    },
    release,
  );
}

type Status = "verified" | "pending" | "failed" | "cancelled" | "unknown";

export async function reconcile(
  number: string,
  fromBank = false,
): Promise<Status> {
  if (!direct()) return "pending";
  const now = new Date();
  const order = await db("orders").findOneAndUpdate(
    {
      number,
      paid: false,
      authority: { $type: "string" },
      paymentState: { $ne: "failed" },
      $or: [
        { checkingUntil: { $exists: false } },
        { checkingUntil: { $lte: now } },
      ],
    },
    {
      $set: {
        checkingUntil: new Date(+now + 45_000),
        nextCheck: new Date(+now + 60_000),
      },
      $inc: { checks: 1 },
    },
    { returnDocument: "after", includeResultMetadata: false },
  );
  if (!order) {
    const row = await db("orders").findOne({ number });
    return row?.paid
      ? "verified"
      : row?.paymentState === "failed"
        ? "failed"
        : "pending";
  }
  const match = {
    number,
    paid: false,
    authority: order.authority,
    checkingUntil: order.checkingUntil,
  };
  try {
    const a = authority.parse(order.authority);
    // Browser parameters are hints only. Only a terminal bank inquiry can
    // release an issued link, and only verify can grant a subscription.
    if (!fromBank) {
      const result = await post("inquiry", { authority: a });
      if (result.code !== 100) return "pending";
      if (["FAILED", "REVERSED"].includes(result.status)) {
        const closed = await db("orders").updateOne(match, release);
        return closed.matchedCount ? "failed" : "pending";
      }
      if (result.status === "IN_BANK") {
        await db("orders").updateOne(match, {
          $set: { paymentState: "checking" },
        });
        return "pending";
      }
      if (!["PAID", "VERIFIED"].includes(result.status)) return "pending";
    }
    await db("orders").updateOne(match, {
      $set: { paymentState: "verifying" },
    });
    const result = await post("verify", {
      authority: a,
      amount: order.amount * 10,
    });
    if (
      !/^[1-9]\d*$/.test(String(result.ref_id)) ||
      (typeof result.ref_id === "number" &&
        !Number.isSafeInteger(result.ref_id))
    )
      return "pending";
    const paid = await db("orders").updateOne(match, {
      $set: {
        paid: true,
        paymentState: "paid",
        ref: "zp_" + result.ref_id,
        at: new Date(),
        until: new Date(Date.now() + order.days * 86400000),
      },
      $unset: {
        checkoutStudent: "",
        checkoutUrl: "",
        checkingUntil: "",
        nextCheck: "",
      },
    });
    return paid.matchedCount ? "verified" : "pending";
  } catch {
    console.warn("Zarinpal confirmation pending");
    return "pending";
  } finally {
    const delay = Math.min(60, 2 ** Math.min(6, order.checks - 1));
    await db("orders").updateOne(
      match,
      order.checks < 12
        ? {
            $unset: { checkingUntil: "" },
            $set: { nextCheck: new Date(Date.now() + delay * 60_000) },
          }
        : { $unset: { checkingUntil: "", nextCheck: "" } },
    );
  }
}

export async function checkDuePayments() {
  if (!direct()) return;
  const rows = await db("orders")
    .find(
      {
        paid: false,
        nextCheck: { $lte: new Date() },
        authority: { $type: "string" },
      },
      { projection: { number: 1 } },
    )
    .sort({ nextCheck: 1 })
    .limit(12)
    .toArray();
  for (let i = 0; i < rows.length; i += 3)
    await Promise.all(rows.slice(i, i + 3).map((row) => reconcile(row.number)));
}

export const verify = handle(async (req, res) => {
  const query = z
    .object({
      order: z.string().uuid(),
      Authority: authority,
      Status: z.enum(["OK", "NOK"]),
    })
    .safeParse(req.query);
  let status: Status = "unknown";
  if (query.success && direct()) {
    const { order: number, Authority: a, Status } = query.data;
    try {
      const row = await db("orders").findOne({ number, authority: a });
      if (row?.paid) status = "verified";
      else if (row && Status === "OK") status = await reconcile(number, true);
      else if (row) {
        status = "cancelled";
        await db("orders").updateOne(
          { number, paid: false, paymentState: "ready" },
          { $set: { nextCheck: new Date(), paymentState: "checking" } },
        );
      }
    } catch {
      status = "pending";
    }
  }
  res.redirect("/?payment=" + status);
});
