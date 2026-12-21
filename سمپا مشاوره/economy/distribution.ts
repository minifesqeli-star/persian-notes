// SCM values are decimal strings in millionths, just like the wallet ledger.
export type EarningsRow = { member: string; amount: string };
export type Distribution = {
  mine: string;
  members: number;
  active: number;
  ahead: number;
  tied: number;
  total: string | null;
  rows?: EarningsRow[];
};

export function describeDistribution(
  amounts: ReadonlyMap<string, bigint>,
  viewer: string,
  detailed: boolean,
): Distribution {
  const mine = amounts.get(viewer) ?? 0n;
  let total = 0n,
    active = 0,
    ahead = 0,
    tied = 0;
  for (const [member, amount] of amounts) {
    total += amount;
    if (amount > 0n) active++;
    if (member === viewer) continue;
    if (amount > mine) ahead++;
    if (amount === mine) tied++;
  }
  // With exactly one other recipient, a total discloses their exact award.
  const others = active - Number(mine > 0n);
  return {
    mine: String(mine),
    members: amounts.size,
    active,
    ahead,
    tied,
    total: detailed || others !== 1 ? String(total) : null,
    ...(detailed
      ? {
          rows: [...amounts]
            .sort(([a, x], [b, y]) =>
              x === y ? a.localeCompare(b) : x > y ? -1 : 1,
            )
            .map(([member, amount]) => ({ member, amount: String(amount) })),
        }
      : {}),
  };
}

// Keep the raw amounts exact. Round only the label and the SVG geometry.
export function shareLabel(amount: bigint, total: bigint) {
  if (!amount || !total) return "۰٪";
  if (amount === total) return "۱۰۰٪";
  const hundredths = (amount * 10000n + total / 2n) / total;
  if (!hundredths) return "کمتر از ۰٫۰۱٪";
  if (hundredths === 10000n) return "بیش از ۹۹٫۹۹٪";
  return (Number(hundredths) / 100).toLocaleString("fa-IR") + "٪";
}
