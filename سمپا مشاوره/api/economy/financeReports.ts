import { db } from "../db";

import { allocation, incomeTax, type Price } from "../../economy/taxEngine";
import { sum } from "../../economy/math";
import { Tx, Row, check, table } from "./store";
import { wire } from "./ledger";

export type Sale = Price & {
  order: string;
  reference: string;
  paidAt: Date;
  provider: string;
  track: string;
  bankRef: string;
};

export async function confirmed(
  t: Tx,
  number?: string,
  cutoff?: Date,
  excluded: string[] = [],
) {
  // Assignment creates a service mirror in consult_orders. Its original purchase, not the mirror, is the source.
  const result: Sale[] = [];
  const filter = number
    ? { number }
    : {
        number: { $nin: excluded },
        ...(cutoff ? { at: { $lt: cutoff } } : {}),
      };
  const ordinary = db("orders").find(
    {
      ...filter,
      paid: true,
      ref: { $type: "string" },
      fiscal: { $exists: true },
      paymentState: {
        $nin: ["duplicate-review", "review", "failed", "expired"],
      },
      $or: [
        { purchaseVersion: { $ne: 2 } },
        { kind: "upgrade", upgradeState: "applied" },
      ],
    },
    t.opts(),
  );
  function add(
    f: Price,
    order: string,
    reference: string,
    amount: number,
    paidAt: Date,
    provider: string,
    track = "",
    bankRef = "",
  ) {
    check(
      f?.version === 2 &&
        !!reference &&
        Number.isSafeInteger(amount) &&
        String(amount) === f.total &&
        Number.isFinite(+paidAt),
      "مغایرت مبلغ یا تأیید پرداخت",
    );
    result.push({ ...f, order, reference, paidAt, provider, track, bankRef });
  }
  for await (const o of ordinary)
    add(
      o.fiscal,
      o.number,
      o.ref,
      o.amount,
      o.at,
      o.provider || o.paymentProvider,
      o.trackId || o.upgradeTrackId || o.zibalTrackId,
      o.bankRef,
    );
  const remaining = await db("purchase_v2_orders")
    .find(
      {
        id: number ?? { $nin: excluded },
        ...(cutoff
          ? { "payment.confirmation.verifiedAt": { $lt: +cutoff } }
          : {}),
        "quote.fiscal": { $exists: true },
        "payment.confirmation": { $exists: true },
        "payment.state": { $in: ["verified", "refund-pending", "refunded"] },
      },
      {
        ...t.opts(),
        projection: { id: 1, quote: 1, "payment.confirmation": 1 },
      },
    )
    .toArray();
  const tracks = new Map<string, string>();
  for (let offset = 0; offset < remaining.length; offset += 1000) {
    const orderIds = remaining.slice(offset, offset + 1000).map((x) => x.id);
    for await (const row of db("purchase_v2_attempts").find(
      { orderId: { $in: orderIds }, phase: "verified" },
      {
        ...t.opts(),
        projection: { orderId: 1, trackId: 1, "evidence.verificationId": 1 },
      },
    ))
      tracks.set(row.orderId + ":" + row.evidence?.verificationId, row.trackId);
  }
  for (const o of remaining) {
    const c = o.payment.confirmation;
    check(c.amountToman === o.quote.amountToman);
    add(
      o.quote.fiscal,
      o.id,
      c.verificationId,
      c.amountToman,
      new Date(c.verifiedAt),
      "zibal-v2",
      tracks.get(o.id + ":" + c.verificationId),
    );
  }
  return result;
}
export async function availableSales(t: Tx, p: Row) {
  const already = await table("revenue").distinct(
    "order",
    { version: 2 },
    t.opts(),
  );
  const cutoff = new Date(Math.min(+p.end, +t.at + 1));
  return confirmed(t, undefined, cutoff, already);
}
export function total(rows: any[], field: string, kind?: string) {
  return sum(
    rows
      .filter((r) => !kind || r.kind === kind)
      .map((r) => BigInt(r[field] ?? 0)),
  );
}
export function eligibleTasks(tasks: Row[]) {
  const weights: Record<string, bigint> = {};
  for (const a of tasks)
    if (a.status === "approved" && !a.frozen) {
      for (const [member, n] of Object.entries(a.scm ?? {}))
        if (BigInt(String(n)) > 0n)
          weights[member] = (weights[member] ?? 0n) + BigInt(String(n));
    }
  return weights;
}
export async function financialPreview(t: Tx, p: Row) {
  const f = { period: p._id },
    sales = await availableSales(t, p);
  const changes = await t.list("adjustments", f),
    costs = await t.list("costs", { ...f, version: 2, status: "approved" }),
    recon = await t.list("reconciliation", f);
  const tasks = await t.list("tasks", f);
  const gross = total(sales, "list"),
    discount = total(sales, "discount"),
    collected = total(sales, "total");
  const refunds = total(changes, "amount", "refund"),
    corrections = total(changes, "signed", "correction");
  const valid = collected - refunds + corrections,
    vat =
      total(sales, "vat") -
      total(changes, "vat", "refund") +
      total(changes, "signedVat", "correction");
  const reserve =
    total(changes, "signed", "reserve") -
    total(changes, "release", "assessment");
  const credit = total(
    costs.filter((c) => c.tax === "accepted"),
    "inputVat",
  );
  const fees = total(recon, "fee");
  const expenses = total(costs, "amount") - credit + fees;
  const deductible =
    total(
      costs.filter((c) => c.tax === "accepted"),
      "amount",
    ) -
    credit +
    total(
      recon.filter((r) => r.tax === "accepted"),
      "fee",
    );
  const weights = eligibleTasks(tasks);
  const { gross: byMember, ...pools } = allocation(
    valid,
    vat,
    reserve,
    weights,
    total(changes, "amount", "release"),
  );
  const vatDue = vat - credit;
  const compensation = pools.budget - pools.unallocated;
  const profit = valid - vat - expenses - compensation;
  return wire({
    sales,
    summary: {
      gross,
      byMember,
      discount,
      collected,
      refunds,
      corrections,
      valid,
      vat,
      netSales: valid - vat,
      reserve,
      credit,
      fees,
      expenses,
      deductible,
      profit,
      vatDue,
      compensation,
      ...pools,
    },
  });
}
export const fields = [
  "gross",
  "discount",
  "collected",
  "refunds",
  "corrections",
  "valid",
  "vat",
  "netSales",
  "reserve",
  "credit",
  "fees",
  "expenses",
  "deductible",
  "profit",
  "vatDue",
  "compensation",
  "net",
  "management",
  "operations",
  "advisors",
  "units",
  "unallocated",
];
export async function reports(t: Tx, p: Row, summary: Row) {
  const periods = await t.list("periods", { version: 2, year: p.year });
  const year: Row[] = [];
  for (const x of periods)
    year.push({
      ...x,
      summary:
        x._id === p._id
          ? summary
          : (x.summary ?? (await financialPreview(t, x)).summary),
    });
  const summaryFor = (rows: Row[]) =>
    Object.fromEntries(
      fields.map((k) => [k, sum(rows.map((x) => BigInt(x.summary[k] ?? 0)))]),
    );
  const annual = summaryFor(year);
  const policy = await table("taxPolicies").findOne(
    { year: p.year, effectiveAt: { $lte: t.at } },
    { ...t.opts(), sort: { effectiveAt: -1 } },
  );
  const approved = total(
    await t.list("statements", {
      version: 2,
      period: {
        $in: year
          .filter((x) =>
            ["approved", "pending", "settled", "closed"].includes(x.status),
          )
          .map((x) => x._id),
      },
    }),
    "gross",
  );
  const tax = policy
    ? incomeTax(policy as any, annual.netSales, annual.deductible, approved)
    : null;
  return wire({
    annual,
    quarter: summaryFor(year.filter((x) => x.quarter === p.quarter)),
    tax,
    approved,
  });
}
export async function accounts(t: Tx, period?: string) {
  const ledger: Record<string, bigint> = {};
  for await (const j of table("journal").find(
    { asset: "TOMAN", ...(period ? { period } : {}), op: /^f2\./ },
    t.opts(),
  )) {
    check(j.debit !== j.credit && BigInt(j.amount) > 0n);
    ledger[j.credit] = (ledger[j.credit] ?? 0n) + BigInt(j.amount);
    ledger[j.debit] = (ledger[j.debit] ?? 0n) - BigInt(j.amount);
  }
  check(sum(Object.values(ledger)) === 0n);
  return ledger;
}
export async function varianceQueue(t: Tx) {
  const query = {
    fiscal: { $exists: true },
    $or: [
      { paid: false },
      { paymentState: { $in: ["review", "duplicate-review"] } },
    ],
  };
  const issues = await db("orders")
    .find(query, {
      ...t.opts(),
      projection: {
        _id: 0,
        number: 1,
        amount: 1,
        paymentState: 1,
        at: 1,
        ref: 1,
        retryExpiredAt: 1,
      },
    })
    .sort({ at: -1 })
    .limit(150)
    .toArray();
  for await (const o of db("purchase_v2_orders")
    .find(
      {
        "quote.fiscal": { $exists: true },
        "payment.state": { $nin: ["verified"] },
      },
      t.opts(),
    )
    .limit(150))
    issues.push({
      number: o.id,
      amount: o.quote.amountToman,
      paymentState:
        o.payment.state === "pending" && o.quote.expiresAt < +t.at
          ? "expired"
          : o.payment.state,
      at: new Date(o.createdAt),
    } as any);
  return issues;
}
