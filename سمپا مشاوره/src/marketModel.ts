export type Rate = { numerator: string; denominator: string };
export type MarketPoint = { at: string; price: Rate | null };
const micro = 1000000n;

export function parseSCM(raw: string) {
  const clean = raw
    .trim()
    .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
    .replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)))
    .replace(/[٫,]/g, ".");
  if (!/^(?:\d{1,5}(?:\.\d{0,6})?|\.\d{1,6})$/.test(clean)) return null;
  const [whole, fraction = ""] = clean.split(".");
  return BigInt(whole) * micro + BigInt(fraction.padEnd(6, "0"));
}
export function decimalSCM(tokens: bigint) {
  const n = String(tokens).padStart(7, "0");
  const fraction = n.slice(-6).replace(/0+$/, "");
  return n.slice(0, -6) + (fraction ? "." + fraction : "");
}
// Use the treasury ratio, never the displayed/rounded unit price.
export function toman(tokens: bigint, rate: Rate) {
  return (tokens * BigInt(rate.numerator)) / (micro * BigInt(rate.denominator));
}
export function displayRate(rate?: Rate | null) {
  if (!rate) return "—";
  const n = BigInt(rate.numerator),
    d = BigInt(rate.denominator);
  const scaled = (n * 10000n + d / 2n) / d;
  if (n > 0n && !scaled) return "کمتر از ۰٫۰۰۰۱";
  const fraction = (scaled % 10000n)
    .toString()
    .padStart(4, "0")
    .replace(/0+$/, "");
  return (
    (scaled / 10000n).toLocaleString("fa-IR") +
    (fraction ? "٫" + fraction.replace(/\d/g, (c) => "۰۱۲۳۴۵۶۷۸۹"[+c]) : "")
  );
}
export function changeBps(first: Rate, last: Rate) {
  const from = BigInt(first.numerator) * BigInt(last.denominator);
  const to = BigInt(last.numerator) * BigInt(first.denominator);
  return from ? ((to - from) * 10000n) / from : null;
}
export function marketTrend(
  history: MarketPoint[],
  days: number,
  asOf: number,
) {
  const cut = days ? asOf - days * 86400000 : -Infinity;
  // A null rate ends a pricing cycle. A new cycle has no growth baseline yet.
  const points: { time: number; rate: Rate }[] = [];
  for (const entry of history.slice().reverse()) {
    const time = Date.parse(entry.at);
    if (time < cut) continue;
    if (!entry.price) {
      points.length = 0;
      continue;
    }
    points.push({ time, rate: entry.price });
  }
  const first = points[0],
    last = points.at(-1);
  if (!first || !last) return { points: [], growth: null };
  // Subtract the baseline before converting to SVG coordinates.
  const scaled = points.map(
    (p) => (BigInt(p.rate.numerator) * 100000000n) / BigInt(p.rate.denominator),
  );
  let low = scaled[0],
    high = low;
  for (const n of scaled) {
    if (n < low) low = n;
    if (n > high) high = n;
  }
  const span = last.time - first.time;
  return {
    growth: points.length > 1 ? changeBps(first.rate, last.rate) : null,
    points: points.map((point, i) => ({
      ...point,
      x:
        points.length === 1
          ? 250
          : 9 +
            482 *
              (span
                ? (point.time - first.time) / span
                : i / (points.length - 1)),
      y:
        high === low
          ? 70
          : 126 - Number(((scaled[i] - low) * 11200n) / (high - low)) / 100,
    })),
  };
}
