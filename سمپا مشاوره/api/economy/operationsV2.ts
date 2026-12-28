import { z } from "zod";
import {
  Tx,
  check,
  key,
  label,
  natural,
  positive,
  permit,
  proof,
  table,
  rights,
} from "./store";
import {
  taxPolicy,
  pricing,
  refundedVat,
  incomeTax,
} from "../../economy/taxEngine";
import { post, wire } from "./ledger";
import { confirmed, accounts, total } from "./financeReports";
import { file, upload, manageContract } from "./evidence";
import { advance, begin, payAdvisor, hold, mutable } from "./periodsV2";
import { db, id } from "../db";

const date = z.string().datetime();
const tax = z.enum(["pending", "accepted", "rejected"]);
const ref = z.object({ id: key }).strict(),
  byPeriod = z.object({ period: key }).strict();
const amount = byPeriod.extend({ amount: positive });
const documented = amount.extend({ evidence: proof });
const bank = amount.extend({ receipt: proof, date });
const expense = bank.extend({
  title: label,
  category: z.enum([
    "server",
    "domain",
    "software",
    "apps",
    "gateway",
    "sms",
    "advertising",
    "content",
    "legal",
    "other",
  ]),
  payer: label,
  supplier: label,
  invoice: label,
  file,
  inputVat: natural,
});
const recon = bank.extend({
  order: key,
  reference: proof,
  fee: natural,
  settled: natural,
  evidence: proof,
  tax,
});
const year = z.string().regex(/^1[34]\d\d$/);
export async function estimate(t: Tx, body: unknown) {
  permit(t.uid, "simulate");
  const d = z
    .object({
      policy: taxPolicy,
      list: positive,
      base: positive,
      sales: natural,
      cost: natural,
      compensation: natural,
    })
    .strict()
    .parse(body);
  check(BigInt(d.base) <= BigInt(d.list));
  return wire({
    sale: pricing(
      BigInt(d.list),
      BigInt(d.base),
      Date.parse(d.policy.effective),
      { ...d.policy, _id: "simulation" },
      true,
    ),
    income: incomeTax(
      d.policy,
      BigInt(d.sales),
      BigInt(d.cost),
      BigInt(d.compensation),
    ),
  });
}
const ops = [
  "tariff",
  "open",
  "review",
  "calculate",
  "approve",
  "publish",
  "pay",
  "settle",
  "close",
  "hold",
  "expense",
  "accept",
  "reject",
  "tax",
  "reserve",
  "assessment",
  "refund",
  "correction",
  "deduction",
  "contract",
  "terminate",
  "reconcile",
  "withdraw",
  "taxPaid",
  "dispute",
  "resolve",
  "classify",
  "release",
  "exclude",
  "reverseDeduction",
];
export const v2Ops = ops.map((op) => "f2." + op);
export async function execute(t: Tx, body: unknown) {
  const op = t.op.slice(3);
  if (op === "tariff") {
    permit(t.uid, "policy");
    const input = z
      .object({
        tier: z.enum(["base", "smart", "all"]),
        amount: z.number().int().positive().max(900000000),
        days: z.number().int().min(1).max(366),
        enabled: z.boolean(),
      })
      .strict()
      .parse(body);
    const prev = await db("offers").findOne({ tier: input.tier }, t.opts());
    await db("offers").updateOne(
      { tier: input.tier },
      { $set: { ...input, share: 0, version: t.tx } },
      { ...t.opts(), upsert: true },
    );
    return { previous: prev?.amount ?? null, tariff: input };
  }
  if (op === "open") return begin(t, body);
  if (
    ["review", "calculate", "approve", "publish", "settle", "close"].includes(
      op,
    )
  )
    return advance(t, body);
  if (op === "pay") return payAdvisor(t, body);
  if (op === "exclude") {
    permit(t.uid, "review");
    const a = await t.need("tasks", ref.parse(body).id);
    await mutable(t, a.period, true);
    t.independent(...a.participants);
    check(["draft", "assigned", "inProgress"].includes(a.status));
    await t.edit("tasks", a._id, {
      status: "rejected",
      history: [
        ...a.history,
        { actor: t.uid, at: t.at, status: "rejected", reason: t.reason },
      ],
    });
    for (const m of a.participants) await t.notify(m, "task.rejected", a._id);
    return;
  }
  if (op === "hold") return hold(t, body);
  if (op === "contract" || op === "terminate") return manageContract(t, body);
  if (op === "tax") {
    permit(t.uid, "policy");
    const d = taxPolicy.parse(body);
    const effectiveAt = new Date(d.effective);
    check(effectiveAt >= t.at, "نسخه جدید باید از زمان آینده اعمال شود.");
    const jy = new Intl.DateTimeFormat("en-US-u-ca-persian", {
      timeZone: "Asia/Tehran",
      year: "numeric",
    }).format(effectiveAt);
    check(jy.startsWith(d.year), "سال سیاست با تاریخ شروع سازگار نیست.");
    return { id: await t.add("taxPolicies", t.tx, { ...d, effectiveAt }) };
  }
  if (op === "dispute") {
    const d = ref.extend({ text: proof }).parse(body);
    const s = await t.need("statements", d.id);
    check(
      s.member === t.uid && s.version === 2 && s.status !== "calculation",
      "صورت‌حساب در دسترس نیست.",
      403,
    );
    return {
      id: await t.add("disputes", t.tx, {
        version: 2,
        statement: s._id,
        period: s.period,
        member: t.uid,
        text: d.text,
        status: "open",
      }),
    };
  }
  if (op === "resolve") {
    permit(t.uid, "approve");
    const d = await t.need("disputes", ref.parse(body).id);
    check(d.version === 2 && d.status === "open");
    t.independent(d.member);
    await t.edit("disputes", d._id, {
      status: "resolved",
      response: t.reason,
      resolvedBy: t.uid,
    });
    return;
  }
  if (op === "expense") {
    permit(t.uid, "money");
    const { file: bytes, ...d } = expense.parse(body);
    const p = await mutable(t, d.period, true);
    check(
      BigInt(d.inputVat) <= BigInt(d.amount) &&
        new Date(d.date) >= p.start &&
        new Date(d.date) < p.end &&
        new Date(d.date) <= t.at,
    );
    await t.reference("invoice:" + d.supplier + ":" + d.invoice);
    await t.reference(d.receipt);
    const attachment = await upload(t, bytes);
    return {
      id: await t.add("costs", t.tx, {
        ...d,
        version: 2,
        kind: "expense",
        attachment,
        status: "submitted",
        tax: "pending",
      }),
    };
  }
  if (op === "accept" || op === "reject" || op === "classify") {
    permit(t.uid, "expense");
    const d = ref.extend({ tax: tax.default("pending") }).parse(body);
    const c = await t.need("costs", d.id);
    check(c.version === 2);
    await mutable(t, c.period, true);
    t.independent(c.by);
    if (op === "classify") {
      check(
        c.status === "approved" && c.tax === "pending" && d.tax !== "pending",
      );
      await t.edit("costs", d.id, { tax: d.tax, taxBy: t.uid });
      if (d.tax === "accepted")
        await post(t, c.period, d.id, "vat", "operations", BigInt(c.inputVat));
      return;
    }
    check(c.status === "submitted");
    await t.edit("costs", d.id, {
      status: op === "accept" ? "approved" : "rejected",
      tax: d.tax,
      approver: t.uid,
      decision: t.reason,
    });
    if (op === "accept") {
      await post(t, c.period, d.id, "operations", "bank", BigInt(c.amount));
      if (d.tax === "accepted")
        await post(t, c.period, d.id, "vat", "operations", BigInt(c.inputVat));
    }
    return;
  }
  if (op === "reconcile") {
    permit(t.uid, "reconcile");
    const d = recon.parse(body);
    const postingPeriod = await mutable(t, d.period, true);
    const [s] = await confirmed(t, d.order);
    check(
      s &&
        s.paidAt < postingPeriod.end &&
        s.reference === d.reference &&
        new Date(d.date) >= s.paidAt &&
        new Date(d.date) <= t.at,
      "مرجع پرداخت یا تاریخ تطبیق ندارد.",
    );
    const delta = BigInt(d.settled) + BigInt(d.fee) - BigInt(s.total),
      bankDelta = BigInt(d.amount) - BigInt(d.settled);
    const matched = !delta && !bankDelta;
    check(
      !(await t.list("reconciliation", { order: d.order, status: "matched" }))
        .length,
      "قبلاً تطبیق شده است.",
    );
    if (matched) {
      await t.reference(d.receipt);
      await t.reference("gateway:" + d.order);
      await post(t, d.period, d.order, "bank", "gateway", BigInt(d.amount));
      await post(t, d.period, d.order, "operations", "gateway", BigInt(d.fee));
    }
    return {
      id: await t.add(
        "reconciliation",
        t.tx,
        wire({
          ...d,
          kind: "zibal",
          reportedFee: d.fee,
          fee: matched ? d.fee : "0",
          expected: s.total,
          delta,
          bankDelta,
          status: matched ? "matched" : "mismatch",
        }),
      ),
      matched,
    };
  }
  const p = await mutable(t, byPeriod.passthrough().parse(body).period, true);
  const save = async (d: object) => ({
    id: await t.add(
      "adjustments",
      t.tx,
      wire({ ...d, kind: op, reason: t.reason, year: p.year, version: 2 }),
    ),
  });
  if (op === "reverseDeduction") {
    permit(t.uid, "approve");
    const d = byPeriod.extend({ original: key, evidence: proof }).parse(body);
    const original = await t.need("adjustments", d.original);
    check(original.kind === "deduction" && original.period === p._id);
    await t.reference("reverseDeduction:" + d.original);
    return save({
      ...d,
      member: original.member,
      signed: -BigInt(original.amount),
    });
  }
  if (op === "deduction") {
    permit(t.uid, "money");
    const d = documented.extend({ member: id, title: label }).parse(body);
    check(rights(d.member).includes("advise"));
    await t.reference(
      "deduction:" + d.period + ":" + d.member + ":" + d.evidence,
    );
    return save(d);
  }
  if (op === "refund") {
    permit(t.uid, "pay");
    const d = bank.extend({ order: key, evidence: proof }).parse(body);
    const [s] = await confirmed(t, d.order);
    check(
      s &&
        s.paidAt < p.end &&
        new Date(d.date) >= s.paidAt &&
        new Date(d.date) <= t.at,
    );
    const before = total(
      await t.list("adjustments", { kind: "refund", order: d.order }),
      "amount",
    );
    const after = before + BigInt(d.amount);
    check(after <= BigInt(s.total), "استرداد از دریافتی بیشتر است.");
    await t.reference(d.receipt);
    return save({ ...d, vat: refundedVat(s, after) - refundedVat(s, before) });
  }
  if (op === "correction") {
    permit(t.uid, "approve");
    const d = documented
      .extend({
        original: key,
        direction: z.enum(["increase", "decrease"]),
        vat: natural,
      })
      .parse(body);
    const source = await t.need("periods", d.original);
    check(
      source.status === "closed" &&
        source.end <= p.start &&
        BigInt(d.vat) <= BigInt(d.amount),
    );
    await t.reference("correction:" + d.evidence);
    const sign = d.direction === "increase" ? 1n : -1n;
    return save({
      ...d,
      signed: sign * BigInt(d.amount),
      signedVat: sign * BigInt(d.vat),
    });
  }
  if (op === "reserve" || op === "assessment") {
    permit(t.uid, "approve");
    const d = byPeriod
      .extend({
        amount: natural,
        year,
        evidence: proof,
        direction: z.enum(["increase", "decrease"]).default("increase"),
      })
      .parse(body);
    check(d.year <= p.year);
    const history = await t.list("adjustments", { taxYear: d.year });
    check(
      !history.some((a) => a.kind === "assessment"),
      "مالیات قطعی این سال قبلاً ثبت شده است.",
    );
    const previous = total(history, "signed", "reserve");
    await t.reference(op + ":" + d.evidence);
    if (op === "reserve") {
      const signed = BigInt(d.amount) * (d.direction === "increase" ? 1n : -1n);
      check(previous + signed >= 0n);
      return save({ ...d, signed, taxYear: d.year });
    }
    check(d.year < p.year, "عملکرد سال باید پایان یافته باشد.");
    const actual = BigInt(d.amount),
      release = previous > actual ? previous - actual : 0n;
    const shortfall = actual > previous ? actual - previous : 0n;
    await post(
      t,
      p._id,
      t.tx,
      "taxReserve",
      "incomePayable",
      previous - release,
    );
    await post(t, p._id, t.tx, "incomeTaxExpense", "incomePayable", shortfall);
    return save({ ...d, taxYear: d.year, previous, release, shortfall });
  }
  if (op === "release") {
    permit(t.uid, "approve");
    const d = documented.extend({ original: key }).parse(body);
    const old = await t.need("periods", d.original);
    check(
      old.version === 2 &&
        old.status === "closed" &&
        old.summary.unallocated === d.amount,
    );
    await t.reference("carry:" + d.original);
    return save(d);
  }
  permit(t.uid, "pay");
  const d = bank
    .extend({
      account: z.enum(["management", "vat", "incomePayable", "withholding"]),
      evidence: proof,
    })
    .parse(body);
  check(
    (op === "withdraw") === (d.account === "management") &&
      new Date(d.date) <= t.at,
  );
  const balances = await accounts(t);
  check(
    (balances[d.account] ?? 0n) >= BigInt(d.amount),
    "موجودی یا بدهی کافی نیست.",
  );
  await t.reference(d.receipt);
  await post(t, p._id, t.tx, d.account, "bank", BigInt(d.amount));
  return save(d);
}
