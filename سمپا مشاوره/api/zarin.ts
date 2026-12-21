import { z } from "zod";
import { handle, ApiError, db } from "./db";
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
  if (!r.ok) throw new ApiError(502, "ارتباط با درگاه برقرار نشد.");
  return (await r.json()).data;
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
export const verify = handle(async (req, res) => {
  if (!direct() || req.query.Status !== "OK")
    return res.redirect("/?payment=cancelled");
  const number = z.string().uuid().parse(req.query.order),
    a = authority.parse(req.query.Authority);
  const order = await db("orders").findOne({ number, authority: a });
  if (!order) throw new ApiError(404, "سفارش یافت نشد");
  if (!order.paid) {
    const result = await post("verify", {
      authority: a,
      amount: order.amount * 10,
    });
    if (![100, 101].includes(result?.code) || !result.ref_id)
      throw new ApiError(409, "درگاه پرداخت را تأیید نکرد.");
    await db("orders").updateOne(
      { number, authority: a, paid: false },
      {
        $set: {
          paid: true,
          ref: "zp_" + result.ref_id,
          at: new Date(),
          until: new Date(Date.now() + order.days * 86400000),
        },
        $unset: { checkoutStudent: "" },
      },
    );
  }
  res.redirect("/?payment=verified");
});
