import { z } from "zod";
import { bps, distribute, min, max, ratio, sum, micro } from "./math";

// Unit of account matches the existing order, bank and journal records. Never use floating point for money.
export const money = z.string().regex(/^(0|[1-9]\d{0,16})$/);
const rate = money.refine((n) => BigInt(n) <= bps);
export const taxPolicy = z
  .object({
    year: z.string().regex(/^1[34]\d\d$/),
    stage: z.string().trim().min(2).max(100),
    status: z.enum(["undetermined", "exempt", "liable"]),
    effective: z.string().datetime(),
    vatStart: z.string().datetime().nullable(),
    vatBps: rate,
    pricing: z.enum(["inclusive", "exclusive"]),
    exemption: money,
    brackets: z
      .array(z.object({ until: money.nullable(), bps: rate }).strict())
      .max(24),
    evidence: z.string().trim().min(6).max(200),
  })
  .strict()
  .superRefine((p, c) => {
    if (p.status === "liable" && !p.vatStart)
      c.addIssue({ code: "custom", message: "تاریخ شروع الزامی است." });
    let last = 0n,
      prev = 0n;
    p.brackets.forEach((b, i) => {
      if (
        (b.until === null) !== (i === p.brackets.length - 1) ||
        (b.until !== null && BigInt(b.until) <= last) ||
        BigInt(b.bps) < prev
      )
        c.addIssue({
          code: "custom",
          message: "طبقات مالیاتی باید صعودی و طبقه آخر بدون سقف باشد.",
        });
      last = BigInt(b.until || 0);
      prev = BigInt(b.bps);
    });
  });
export type Policy = z.infer<typeof taxPolicy>;
export const scenario1405 = {
  year: "1405",
  vatBps: "1000",
  exemption: "280000000",
  status: "undetermined",
  stage: "نیازمند تأیید قانونی",
  pricing: "inclusive",
  vatStart: null,
  brackets: [],
} as const;
export const taxpayer = {
  kind: "شخص حقیقی انفرادی",
  activity: "خدمات مشاوره تحصیلی",
  intacode: "3090230",
};
export const rounded = (n: bigint, d: bigint) => (n + d / 2n) / d;
export function pricing(
  list: bigint,
  base: bigint,
  at: number,
  p?: Policy & { _id: string },
  simulate = false,
) {
  if (base <= 0n || list < base) throw Error("invalid price");
  const applies =
    p &&
    Date.parse(p.effective) <= at &&
    (simulate ||
      (p.status === "liable" && p.vatStart && Date.parse(p.vatStart) <= at));
  const r = applies ? BigInt(p!.vatBps) : 0n,
    mode = p?.pricing ?? "inclusive";
  const vat = rounded(base * r, mode === "inclusive" ? bps + r : bps);
  const total = base + (mode === "exclusive" ? vat : 0n);
  if (total > 1000000000n)
    throw Error("مبلغ با مالیات از سقف درگاه بالاتر است.");
  return {
    version: 2,
    unit: "TOMAN",
    policy: p?._id ?? "pending",
    year: p?.year,
    mode,
    list: String(list),
    discount: String(list - base),
    base: String(base),
    vatBps: String(r),
    vat: String(vat),
    total: String(total),
  };
}
export type Price = ReturnType<typeof pricing>;
export function refundedVat(sale: Price, refunded: bigint) {
  if (refunded < 0n || refunded > BigInt(sale.total))
    throw Error("invalid refund");
  return rounded(BigInt(sale.vat) * refunded, BigInt(sale.total));
}
// Only incurred, documented compensation is deductible. Never feed an estimated pool into its own reserve.
export function incomeTax(
  p: Pick<Policy, "brackets" | "exemption">,
  netSales: bigint,
  cost: bigint,
  compensation: bigint,
) {
  const taxable = max(netSales - cost - compensation - BigInt(p.exemption), 0n);
  let subtotal = 0n,
    prev = 0n;
  for (const band of p.brackets) {
    const end =
      band.until === null ? taxable : min(taxable, BigInt(band.until));
    subtotal += (end - prev) * BigInt(band.bps);
    prev = end;
    if (prev === taxable) break;
  }
  return {
    taxable,
    estimate: !taxable ? 0n : p.brackets.length ? rounded(subtotal, bps) : null,
  };
}
export const shares = { management: 3000n, operations: 500n, advisors: 6500n };
export function allocation(
  valid: bigint,
  vat: bigint,
  reserve: bigint,
  eligible: Record<string, bigint>,
  carry = 0n,
) {
  if (sum(Object.values(shares)) !== bps) throw Error("invalid policy");
  const net = valid - vat - reserve;
  const pools = distribute(max(net, 0n), shares) as typeof shares;
  const budget = pools.advisors + carry;
  const units = sum(Object.values(eligible)),
    value = ratio(budget * micro, units);
  return {
    ...pools,
    carry,
    budget,
    net,
    shortfall: max(-net, 0n),
    units,
    value,
    gross: distribute(budget, eligible),
    unallocated: units ? 0n : budget,
  };
}
