import type { ClientSession } from "mongoose";
import { pricing, taxPolicy } from "../../economy/taxEngine";
import { table, check, finance2 } from "./store";

export async function activePolicy(at: number, session?: ClientSession) {
  if (!finance2()) return;
  const policy = await table("taxPolicies").findOne(
    { effectiveAt: { $lte: new Date(at) } },
    { session, sort: { effectiveAt: -1 } },
  );
  if (!policy) return;
  const {
    year,
    stage,
    status,
    effective,
    vatStart,
    vatBps,
    pricing: mode,
    exemption,
    brackets,
    evidence,
  } = policy;
  return {
    ...taxPolicy.parse({
      year,
      stage,
      status,
      effective,
      vatStart,
      vatBps,
      pricing: mode,
      exemption,
      brackets,
      evidence,
    }),
    _id: policy._id,
  };
}
export async function orderPrice(
  list: number,
  base: number,
  at = Date.now(),
  session?: ClientSession,
) {
  if (!finance2()) return;
  check(
    Number.isSafeInteger(list) &&
      Number.isSafeInteger(base) &&
      base > 0 &&
      base <= list,
  );
  return pricing(
    BigInt(list),
    BigInt(base),
    at,
    await activePolicy(at, session),
  );
}
export async function displayedOffers<
  T extends { amount?: number; firstMonth?: number | null },
>(offers: T[]) {
  if (!finance2()) return offers;
  const now = Date.now(),
    p = await activePolicy(now);
  const total = (a: number) =>
    Number(pricing(BigInt(a), BigInt(a), now, p).total);
  return offers.map((o) => ({
    ...o,
    amount: total(o.amount!),
    firstMonth: o.firstMonth ? total(o.firstMonth) : o.firstMonth,
  }));
}
