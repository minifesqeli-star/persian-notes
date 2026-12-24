import { z } from "zod";
import { handle, ApiError, db } from "./db";
import { closePending, confirmPaid } from "./orders";
export const direct = () => !!process.env.CONSULT_ZARIN_MERCHANT;
const host = () =>
  process.env.CONSULT_ZARIN_SANDBOX === "true"
    ? "sandbox.zarinpal.com"
    : "payment.zarinpal.com";
const authority = z.string().regex(/^[A-Za-z0-9]{36}$/);
async function post(action: string, data: object) {
  const r = await fetch(
    "https://" + host() + "/pg/v4/payment/" + action + ".json",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        merchant_id: process.env.CONSULT_ZARIN_MERCHANT,
        ...data,
      }),
      signal: AbortSignal.timeout(12000),
      redirect: "error",
    },
  );
  const body = await r.json().catch(() => null);
  // Rejections arrive as an error code, sometimes with a non-2xx status.
  if (typeof body?.errors?.code === "number") return { code: body.errors.code };
  if (!r.ok || !body) throw new ApiError(502, "ارتباط با درگاه برقرار نشد.");
  return body.data;
}
export async function begin(number: string, amount: number) {
  const result = await post("request", {
    amount: amount * 10,
    currency: "IRR",
    description: "اشتراک سمپا مشاوره",
    callback_url: "https://sampastudy.ir/api/payments/zarin?order=" + number,
  });
  if (result?.code !== 100)
    throw new ApiError(502, "درگاه این سفارش را نپذیرفت.");
  const a = authority.parse(result.authority);
  await db("orders").updateOne(
    { number, paid: false },
    { $set: { authority: a } },
  );
  return (
    "https://" +
    (host().startsWith("sandbox") ? host() : "www.zarinpal.com") +
    "/pg/StartPay/" +
    a
  );
}
/** Asks the provider. Anything it does not state clearly stays pending. */
export async function check(order: {
  number: string;
  authority?: string;
  amount: number;
}): Promise<"paid" | "failed" | "pending"> {
  if (!direct() || !order.authority) return "pending";
  const filter = { number: order.number, authority: order.authority };
  let result;
  try {
    result = await post("verify", {
      authority: order.authority,
      amount: order.amount * 10,
    });
  } catch {
    return "pending";
  }
  if ([100, 101].includes(result?.code) && result.ref_id) {
    await confirmPaid(filter, "zp_" + result.ref_id);
    return "paid";
  }
  // -51 is the provider's explicit "payment was not successful".
  if (result?.code === -51) {
    await closePending(filter, "failed");
    return "failed";
  }
  return "pending";
}
export const verify = handle(async (req, res) => {
  if (!direct()) return res.redirect("/?payment=cancelled");
  const number = z.string().uuid().safeParse(req.query.order),
    a = authority.safeParse(req.query.Authority);
  if (!number.success || !a.success) return res.redirect("/?payment=cancelled");
  const order = await db("orders").findOne({
    number: number.data,
    authority: a.data,
  });
  if (req.query.Status !== "OK") {
    // The return address is not proof. Only the provider's answer can fail an
    // order, while a cancelled visit just stays open for a later check.
    if (order && !order.paid) {
      await db("orders").updateOne(
        { _id: order._id, paid: false },
        { $set: { returnedAt: new Date() } },
      );
    }
    return res.redirect("/?payment=cancelled");
  }
  if (!order) throw new ApiError(404, "سفارش یافت نشد");
  const state = order.paid
    ? "paid"
    : await check({
        number: order.number,
        authority: order.authority,
        amount: order.amount,
      });
  res.redirect("/?payment=" + (state === "paid" ? "verified" : state));
});
