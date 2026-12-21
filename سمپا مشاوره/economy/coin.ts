import { supply, micro, ratio, min } from "./math";
export type Vault = {
  frozen: bigint;
  reserved: bigint;
  active: bigint;
  locked: bigint;
  cash: bigint;
  unallocated: bigint;
};
export const genesis = (): Vault => ({
  frozen: supply,
  reserved: 0n,
  active: 0n,
  locked: 0n,
  cash: 0n,
  unallocated: 0n,
});
export function valid(v: Vault) {
  return (
    Object.values(v).every((x) => x >= 0n) &&
    v.frozen + v.reserved + v.active + v.locked === supply &&
    v.active + v.locked > 0n === v.cash > 0n
  );
}
export function valuation(v: Vault) {
  return ratio(v.cash * micro, v.active + v.locked);
}
// Compare cash with the separately recorded redemption liability.
// A percentage is undefined with no outstanding redemption rights.
export function coverage(cash: bigint, liability: bigint) {
  return liability > 0n ? (cash * 100n) / liability : null;
}
export function quoteRelease(v: Vault, amount: bigint, initial: bigint) {
  const s = v.active + v.locked,
    denominator = s || micro,
    numerator = s ? v.cash : initial;
  if (numerator <= 0n || amount <= 0n || v.frozen <= 0n)
    return { amount: 0n, tokens: 0n };
  const tokens = min(v.frozen, (amount * denominator) / numerator);
  // A partial fill only consumes its backing. Sub-toman rounding stays in reserve.
  return {
    tokens,
    amount: (tokens * numerator + denominator - 1n) / denominator,
  };
}
export function quoteRedemption(v: Vault, tokens: bigint) {
  const eligible = v.active + v.locked;
  return eligible && tokens > 0n && tokens <= eligible
    ? (tokens * v.cash) / eligible
    : 0n;
}
export function move(
  v: Vault,
  op:
    "reserve" | "cancel" | "release" | "lock" | "unlock" | "recycle" | "inject",
  tokens: bigint,
  money = 0n,
) {
  const next = { ...v };
  if (!valid(v) || tokens < 0n || money < 0n) throw Error("invalid balances");
  switch (op) {
    case "reserve":
      next.frozen -= tokens;
      next.reserved += tokens;
      break;
    case "cancel":
      next.reserved -= tokens;
      next.frozen += tokens;
      break;
    case "release":
      if (!money || !tokens || money * (v.active + v.locked) < tokens * v.cash)
        throw Error("unbacked issue");
      next.reserved -= tokens;
      next.active += tokens;
      next.cash += money;
      break;
    case "lock":
      next.active -= tokens;
      next.locked += tokens;
      break;
    case "unlock":
      next.active += tokens;
      next.locked -= tokens;
      break;
    case "recycle":
      if (!money || quoteRedemption(v, tokens) !== money)
        throw Error("invalid redemption");
      next.locked -= tokens;
      next.frozen += tokens;
      next.cash -= money;
      break;
    case "inject":
      if (v.active + v.locked) next.cash += money;
      else next.unallocated += money;
  }
  if (!valid(next)) throw Error("supply constraint");
  return next;
}
