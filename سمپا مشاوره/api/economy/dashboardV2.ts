import { db } from "../db";
import { Tx, Row, check, flags, table, rights, permit, key } from "./store";
import {
  accounts,
  reports,
  financialPreview,
  varianceQueue,
  eligibleTasks,
} from "./financeReports";
import { wire } from "./ledger";
import { scenario1405, taxpayer } from "../../economy/taxEngine";
import { sum } from "../../economy/math";
import { readProtected } from "./evidence";
import { z } from "zod";
import { makePdf } from "./statementPdf";

export async function dashboard(t: Tx, p: Row | null) {
  const perms = rights(t.uid),
    admin = perms.includes("read"),
    scope = admin ? {} : { member: t.uid };
  const period = p?._id,
    filter = { period };
  const gate = await t.need("control", "gate");
  const current = p?.version === 2;
  const entries = current ? await t.list("tasks", filter) : [];
  const preview =
    current && !p.summary ? await financialPreview(t, p) : undefined;
  const summary = p?.summary ?? preview?.summary;
  const sales =
    admin && current
      ? (preview?.sales ?? (await t.list("revenue", filter)))
      : [];
  const matches = admin ? await t.list("reconciliation", {}) : [];
  const deposits = new Map(
    matches.filter((m) => m.status === "matched").map((m) => [m.order, m]),
  );
  const refunded = new Map<string, bigint>();
  if (admin && sales.length)
    for (const r of await t.list("adjustments", {
      kind: "refund",
      order: { $in: sales.map((s: Row) => s.order) },
    }))
      refunded.set(r.order, (refunded.get(r.order) ?? 0n) + BigInt(r.amount));
  const roster = await t.list("contracts", scope);
  const contracts = roster.map(({ private: secret, ...c }) => ({
    ...c,
    status: c.status === "active" && c.end <= t.at ? "expired" : c.status,
  }));
  const statements = await t.list("statements", {
    ...scope,
    ...(!admin ? { status: { $nin: ["calculation", "locked"] } } : {}),
  });
  const documents = await table("documents")
    .find(scope, { ...t.opts(), projection: { data: 0 } })
    .toArray();
  const payments = await t.list("payments", scope);
  const vault = await t.get("treasury", "SCM");
  const w = await t.get("wallets", t.uid);
  const tasks =
    admin || (perms.includes("review") && !perms.includes("advise"))
      ? entries
      : entries
          .filter((a) => a.participants.includes(t.uid))
          .map((a) => ({
            ...a,
            participants: [t.uid],
            shares: undefined,
            allocated: { [t.uid]: a.allocated?.[t.uid] ?? "0" },
            scm: { [t.uid]: a.scm?.[t.uid] ?? "0" },
          }));
  const units = (list: Row[]) =>
    sum(list.map((a) => BigInt(a.allocated?.[t.uid] ?? 0)));
  const mine = statements.find(
    (s) => s.period === period && s.member === t.uid,
  );
  const pending = entries.filter((a) =>
    ["submitted", "underReview"].includes(a.status),
  );
  const earned = eligibleTasks(entries)[t.uid] ?? 0n;
  const estimate =
    current && !mine ? (summary.byMember[t.uid] ?? "0") : undefined;
  return wire({
    finance2: true,
    version: p?.version,
    year: p?.year,
    quarter: p?.quarter,
    due: p?.due,
    halt: gate.halt,
    flags: { ...flags(), scm: false, wallet: false },
    contracts,
    documents,
    statements: admin
      ? statements
      : statements.map((s) => ({
          ...s,
          value: s.value ? { value: s.value.value } : undefined,
        })),
    payments,
    tasks,
    disputes: await t.list("disputes", scope),
    personal: {
      units: mine?.units ?? earned,
      pending: units(pending),
      held: units(entries.filter((a) => a.frozen)),
      returned: w?.returned ?? "0",
      balance: w?.performance ?? "0",
      estimate,
      value:
        current && (mine || estimate !== undefined)
          ? summary?.value
            ? { value: summary.value.value }
            : null
          : undefined,
    },
    ...(admin
      ? {
          incident: perms.includes("reconcile") ? gate.incident : undefined,
          checks:
            perms.includes("reconcile") || perms.includes("audit")
              ? await table("checks")
                  .find({}, t.opts())
                  .sort({ at: -1 })
                  .limit(12)
                  .toArray()
              : [],
          offers: await db("offers").find({}, t.opts()).toArray(),
          summary: current ? summary : undefined,
          sales: sales.map((s: Row) => {
            const deposit = deposits.get(s.order);
            return {
              ...s,
              fee: deposit?.fee,
              settled: deposit?.settled,
              receipt: deposit?.receipt,
              refunded: refunded.get(s.order) ?? 0n,
            };
          }),
          issues: await varianceQueue(t),
          ledger: await accounts(t),
          costs: await t.list("costs", filter),
          adjustments: await t.list("adjustments", filter),
          matches,
          policies: await table("taxPolicies")
            .find({}, t.opts())
            .sort({ effectiveAt: -1 })
            .toArray(),
          scenario: scenario1405,
          taxpayer,
          report: current ? await reports(t, p!, summary) : undefined,
          vault: vault
            ? {
                frozen: String(vault.frozen),
                circulation:
                  BigInt(vault.active) +
                  BigInt(vault.locked) +
                  BigInt(vault.performance ?? 0),
              }
            : null,
          journal: await t.list("journal", filter),
          audit: perms.includes("audit")
            ? await table("audit")
                .find(
                  {},
                  {
                    ...t.opts(),
                    projection: { input: 0, fingerprint: 0, result: 0 },
                  },
                )
                .sort({ sequence: -1 })
                .limit(300)
                .toArray()
            : [],
          approvals: await t.list("bank", {
            kind: "payment.record",
            target: {
              $in: statements
                .filter((s) => s.period === period)
                .map((s) => s._id),
            },
          }),
        }
      : { costs: [], audit: [], journal: [] }),
  });
}
export async function fetchFile(t: Tx, kind: string, raw: unknown) {
  const id = key.parse(raw);
  check(["attachments", "documents", "contracts"].includes(kind));
  const r = await t.need(kind as "attachments" | "documents" | "contracts", id);
  if (kind === "contracts") permit(t.uid, "pay");
  else
    check(
      r.member === t.uid ||
        rights(t.uid).includes("money") ||
        rights(t.uid).includes("audit"),
      "دسترسی ندارید.",
      403,
    );
  return {
    bytes: readProtected(id, kind === "contracts" ? r.private : r.data),
    type:
      kind === "contracts" ? "application/json" : r.type || "application/pdf",
  };
}
export const reportNames = {
  gross: "فروش ناخالص",
  discount: "تخفیف",
  collected: "کل دریافتی",
  refunds: "استرداد",
  corrections: "اصلاح فروش",
  netSales: "فروش بدون ارزش افزوده",
  vat: "ارزش افزوده فروش",
  credit: "اعتبار خرید",
  vatDue: "خالص ارزش افزوده",
  reserve: "تغییر ذخیره",
  net: "قابل تخصیص",
  management: "سهم مدیریت",
  operations: "عملیات",
  advisors: "بودجه مشاوران",
  fees: "کارمزد",
  expenses: "هزینه‌های واقعی",
  deductible: "هزینه پذیرفته",
  compensation: "حق‌الزحمه ناخالص",
  profit: "سود پیش از مالیات بر درآمد",
  unallocated: "تخصیص‌نیافته",
};
export async function exportReport(t: Tx, raw: unknown) {
  permit(t.uid, "read");
  const { period, scope, format } = z
    .object({
      period: key,
      scope: z.enum(["month", "quarter", "year"]),
      format: z.enum(["pdf", "csv"]),
    })
    .strict()
    .parse(raw);
  const p = await t.need("periods", period);
  check(p.version === 2);
  const periods = (await t.list("periods", { version: 2, year: p.year }))
    .filter(
      (q) =>
        scope === "year" ||
        (scope === "quarter" && p.quarter === q.quarter) ||
        q._id === period,
    )
    .sort((a, b) => +a.start - +b.start);
  const rows: string[][] = [
    ["دوره", "وضعیت", "موضوع", "مبلغ تومان", "شناسه یا شرح", "مرجع", "تاریخ"],
  ];
  const totals: Record<string, bigint> = {};
  for (const q of periods) {
    const live = q.summary ? null : await financialPreview(t, q),
      s = q.summary ?? live.summary;
    const add = (
      name: string,
      amount: string,
      desc = "",
      ref = "",
      at?: string,
    ) =>
      rows.push([
        q.title,
        q.status,
        name,
        String(amount),
        String(desc),
        String(ref),
        at ? new Date(at).toISOString().slice(0, 10) : "",
      ]);
    for (const [k, label] of Object.entries(reportNames)) {
      add(label, s[k]);
      totals[label] = (totals[label] ?? 0n) + BigInt(s[k]);
    }
    const f = { period: q._id };
    for (const r of live?.sales ?? (await t.list("revenue", f))) {
      add("فروش", r.total, r.order, r.reference, r.paidAt);
      add("مالیات فروش سفارش", r.vat, r.order, r.policy, r.paidAt);
      if (r.track) add("شناسه درگاه", r.total, r.order, r.track, r.paidAt);
    }
    for (const r of await t.list("reconciliation", f)) {
      add(
        r.status === "matched" ? "واریز درگاه" : "مغایرت واریز درگاه",
        r.amount,
        r.order,
        r.receipt,
        r.date,
      );
      if (r.status === "matched")
        add("کارمزد درگاه", r.fee, r.order, r.evidence, r.date);
    }
    for (const r of await t.list("costs", { ...f, status: "approved" }))
      add(
        "هزینه " + r.tax,
        r.amount,
        r.title + " / " + r.supplier,
        r.invoice,
        r.date,
      );
    const labels: Record<string, string> = {
      deduction: "کسورات",
      reverseDeduction: "برگشت کسورات",
      assessment: "مالیات قطعی",
      reserve: "تغییر ذخیره",
      refund: "استرداد",
      correction: "سند اصلاحی",
      withdraw: "برداشت مدیریت",
      taxPaid: "پرداخت قانونی",
      release: "انتقال بودجه",
    };
    for (const r of await t.list("adjustments", f))
      add(
        labels[r.kind] ?? r.kind,
        r.signed ?? r.amount,
        r.order ?? r.original ?? r.account ?? r.taxYear ?? r.title,
        r.evidence ?? r.receipt,
        r.date ?? r.at,
      );
    for (const r of await t.list("statements", f)) {
      const name = r.lines[0].identity + " / " + r.lines[0].contract;
      add("ناخالص مشاور", r.gross, name, r._id);
      add("کسورات", r.deduction, name);
      add("پرداختنی", r.due, name);
      if (r.receipt) add("رسید پرداخت", r.paid, name, r.receipt, r.paidAt);
    }
    for (const r of await t.list("journal", f))
      if (r.asset === "TOMAN")
        add("دفتر کل", r.amount, r.debit + " / " + r.credit, r.ref, r.at);
  }
  for (const [label, n] of Object.entries(totals))
    rows.push([p.year, "جمع", label, String(n), "", "", ""]);
  if (format === "csv") {
    const safe = (s: string) =>
      '"' +
      (
        (/^\s*[=+@-]/.test(s) && !/^-[0-9]+$/.test(s) ? "'" : "") + s
      ).replaceAll('"', '""') +
      '"';
    return {
      type: "text/csv; charset=utf-8",
      bytes: Buffer.from(
        "\uFEFF" + rows.map((r) => r.map(safe).join(",")).join("\r\n"),
      ),
    };
  }
  return {
    type: "application/pdf",
    bytes: await makePdf(
      "گزارش مالی داخلی",
      [
        "برای بررسی حسابدار • اظهارنامه رسمی نیست • واحد تومان",
        ...rows.map((r) => r.filter(Boolean).join("   |   ")),
      ],
      p.title,
    ),
  };
}
