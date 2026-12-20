export const supply = 10_000_000_000n;
export const micro = 1_000_000n;
export const bps = 10_000n;
export const sum = (values: bigint[]) => values.reduce((a, b) => a + b, 0n);
export const min = (a: bigint, b: bigint) => (a < b ? a : b);
export const max = (a: bigint, b: bigint) => (a > b ? a : b);
export const ratio = (a: bigint, b: bigint) =>
  b
    ? {
        numerator: String(a),
        denominator: String(b),
        value: String(a / b),
        remainder: String(a % b),
      }
    : null;
// Largest remainder, stable tie break by identifier. No rounding loss.
export function distribute(
  amount: bigint,
  weights: Record<string, bigint>,
): Record<string, bigint> {
  const total = sum(Object.values(weights));
  if (amount < 0n || Object.values(weights).some((x) => x < 0n))
    throw Error("negative allocation");
  if (!total) return {};
  const rows = Object.entries(weights)
    .map(([id, w]) => ({
      id,
      amount: (amount * w) / total,
      left: (amount * w) % total,
    }))
    .sort((a, b) =>
      a.left === b.left ? (a.id < b.id ? -1 : 1) : a.left > b.left ? -1 : 1,
    );
  let rest = amount - sum(rows.map((r) => r.amount));
  return Object.fromEntries(
    rows.map((r) => [r.id, r.amount + (rest-- > 0n ? 1n : 0n)]),
  );
}
export type MoneyInputs = {
  recognized: bigint;
  expenses: bigint;
  obligations: bigint;
  reimbursements: bigint;
  operatingReserve: bigint;
  reserveBps: bigint;
};
export function split(x: MoneyInputs, weights: Record<string, bigint>) {
  if (Object.values(x).some((v) => v < 0n) || x.reserveBps > 3000n)
    throw Error("invalid money inputs");
  const net =
    x.recognized -
    x.expenses -
    x.obligations -
    x.reimbursements -
    x.operatingReserve;
  const surplus = max(net, 0n),
    deficit = max(-net, 0n);
  const payroll = (surplus * 7000n) / bps,
    management = surplus - payroll;
  const reserve = (surplus * x.reserveBps) / bps,
    manager = management - reserve;
  const cp = sum(Object.values(weights)),
    shares = distribute(payroll, weights);
  return {
    surplus,
    deficit,
    payroll,
    management,
    reserve,
    manager,
    cp,
    shares,
    unallocated: cp ? 0n : payroll,
    cpPrice: ratio(payroll * micro, cp),
  };
}
export function elapsedRevenue(
  price: bigint,
  days: number,
  start: Date,
  end: Date,
) {
  if (days <= 0 || price < 0n) throw Error("invalid order");
  const served = max(
    0n,
    min(BigInt(days), (BigInt(+end) - BigInt(+start)) / 86400000n),
  );
  return (price * served) / BigInt(days);
}
