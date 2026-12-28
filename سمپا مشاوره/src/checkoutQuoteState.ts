// Bind an accepted quote to the exact current cart and request generation.
// Never use a previous server response after cart details or retry change.
export type CheckoutQuote = {
  vat?: number; policy?:string; tier: string; installments: 1; amount: number; discount: number;
  days: number; firstMonth?: boolean; list?: number;
};
export type CheckoutInput = { tier: string; code: string; attempt: number };
export const checkoutKey = (input: CheckoutInput) =>
  JSON.stringify([input.tier, input.code, input.attempt]);
export function decodeCheckoutQuote(raw: unknown, input: CheckoutInput): CheckoutQuote {
  if (!raw || typeof raw !== "object") throw Error("مبلغ معتبر دریافت نشد.");
  const q = raw as Partial<CheckoutQuote>;
  const integer = (value: unknown, min: number, max: number): value is number =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
  if (
    !["base", "smart", "all"].includes(input.tier) || q.tier !== input.tier ||
    q.installments !== 1 ||
    !integer(q.amount, 0, 1_000_000_000) || !integer(q.days, 1, 366) ||
    !integer(q.discount, 0, 100) ||
    (q.firstMonth != null && typeof q.firstMonth !== "boolean") ||
    (q.firstMonth && !integer(q.list, 1, 1_000_000_000))
  ) throw Error("مبلغ یا مدت طرح با انتخاب فعلی سازگار نیست. دوباره محاسبه کن.");
  return { ...(integer(q.vat,0,q.amount)&&typeof q.policy==="string"?{vat:q.vat,policy:q.policy}:{}), tier: q.tier, installments: q.installments, amount: q.amount, discount: q.discount,
    days: q.days, firstMonth: q.firstMonth, list: q.list };
}
export type QuoteSnapshot = { key: string; quote: CheckoutQuote };
export function currentCheckoutQuote(snapshot: QuoteSnapshot | undefined, key: string) {
  return snapshot?.key === key ? snapshot.quote : undefined;
}
