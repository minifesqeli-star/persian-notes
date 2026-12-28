import { z } from "zod";
import jalali from "jalaali-js";
import { Tx, Row, check, key, permit, proof, table } from "./store";
import { post, wire } from "./ledger";
import { financialPreview, accounts } from "./financeReports";
import { match } from "./bank";
import { sync } from "./work";
import { allocateRewards, provision, freezePaid } from "./rewards";
import { issue } from "./statementPdf";
import { inspect } from "./reconcile";

import { sum } from "../../economy/math";

const periodSchema = z
  .object({
    year: z.number().int().min(1300).max(1499),
    month: z.number().int().min(1).max(12),
    due: z.string().datetime(),
    refundDays: z.number().int().min(0).max(365),
    calls: z.enum(["pending", "actualWithEvidence"]),
  })
  .strict();
function first(y: number, m: number) {
  const { gy, gm, gd } = jalali.toGregorian(y, m, 1);
  return new Date(Date.UTC(gy, gm - 1, gd) - 210 * 60000);
}
export async function begin(t: Tx, body: unknown) {
  permit(t.uid, "lock");
  const { year, month, due, refundDays, calls } = periodSchema.parse(body);
  const start = first(year, month),
    end = month === 12 ? first(year + 1, 1) : first(year, month + 1);
  const prev = await table("periods").findOne(
    {},
    { ...t.opts(), sort: { end: -1 } },
  );
  check(
    !prev ||
      (prev.version === 2
        ? prev.status === "closed" && +prev.end === +start
        : prev.status === "settled" && prev.end <= start),
    "دوره پیشین باید تسویه شده و دوره‌های جدید پیوسته باشند.",
  );
  check(Date.parse(due) >= +end, "تاریخ سررسید باید پس از پایان ماه باشد.");
  await provision(t);
  return {
    id: await t.add("periods", t.tx, {
      version: 2,
      year: String(year),
      quarter: Math.ceil(month / 3),
      month,
      start,
      end,
      due,
      title: year + "/" + String(month).padStart(2, "0"),
      status: "open",
      policy: { refundDays, calls, version: "30/5/65-v2", unit: "TOMAN" },
    }),
  };
}
export async function mutable(t: Tx, k: string, review = false) {
  const p = await t.need("periods", k);
  check(
    p.version === 2 &&
      (p.status === "open" || (review && p.status === "review")),
    "دوره غیرقابل تغییر است. برای اصلاح از دورهٔ باز استفاده کن.",
  );
  return p;
}
async function calculate(t: Tx, p: Row) {
  permit(t.uid, "lock");
  check(p.status === "review");
  const period = p._id;
  const tasks = await t.list("tasks", { period });
  check(
    tasks.every((a) => ["approved", "rejected"].includes(a.status)),
    "فعالیت تعیین‌تکلیف نشده وجود دارد.",
  );
  check(
    !(await t.list("costs", { period, status: "submitted" })).length,
    "هزینهٔ در انتظار بررسی دارید.",
  );
  const { sales, summary } = await financialPreview(t, p);
  check(
    BigInt(summary.net) >= 0n,
    "مانده منفی است. ذخیره یا اصلاحات باید تعیین تکلیف شوند.",
  );
  const reversed = new Set(
    (await t.list("adjustments", { period, kind: "reverseDeduction" })).map(
      (r) => r.original,
    ),
  );
  const deductions = (
    await t.list("adjustments", { period, kind: "deduction" })
  ).filter((d) => !reversed.has(d._id));
  for (const d of deductions)
    check(summary.byMember[d.member], "کسورات بدون کارکرد مجاز نیست.");
  for (const [member, amount] of Object.entries(summary.byMember)) {
    const entries = tasks.filter(
      (a) =>
        a.status === "approved" &&
        !a.frozen &&
        BigInt(a.scm?.[member] ?? 0) > 0n,
    );
    const units = sum(entries.map((a) => BigInt(a.scm[member])));
    if (!units) continue;
    const lines = [];
    for (const a of entries) {
      const c = await table("contracts").findOne(
        {
          member,
          start: { $lte: a.performed },
          end: { $gt: a.performed },
          status: { $ne: "void" },
          book: a.book,
        },
        t.opts(),
      );
      check(c, "قرارداد امضا شده با تاریخ و نرخ‌نامهٔ معتبر لازم است.");
      lines.push({
        task: a._id,
        title: a.rate.title,
        code: a.code,
        date: a.performed,
        units: a.scm[member],
        contract: c.number,
        identity: c.identity,
        book: a.book,
      });
    }
    const items = deductions.filter((d) => d.member === member);
    const deduction = sum(items.map((d) => BigInt(d.amount))),
      due = BigInt(String(amount)) - deduction;
    check(due >= 0n, "کسورات از حق‌الزحمه بیشتر است.");
    await t.add(
      "statements",
      period + ":" + member,
      wire({
        period,
        member,
        version: 2,
        gross: amount,
        deduction,
        deductions: items.map((x) => ({ title: x.title, amount: x.amount })),
        lines,
        units,
        value: summary.value,
        activity: due,
        management: "0",
        reimbursement: "0",
        due,
        remaining: due,
        converted: "0",
        paid: "0",
        held: "0",
        status: "calculation",
      }),
    );
  }
  for (const s of sales) {
    await t.reference("verified:" + s.reference);
    await t.add("revenue", "sale:" + s.order, { ...s, period });
  }
  for (const a of tasks)
    if (a.status === "approved")
      await t.edit("tasks", a._id, { status: "locked" });
  await t.add("valuations", period, {
    period,
    units: summary.units,
    budget: summary.budget,
    value: summary.value,
  });
  await t.edit("periods", period, {
    status: "calculation",
    summary,
    lockedBy: t.uid,
    calculatedAt: t.at,
  });
}
async function publish(t: Tx, p: Row) {
  permit(t.uid, "money");
  check(p.status === "approved");
  const period = p._id,
    s = p.summary;
  const entry = async (
    a: string,
    b: string,
    n: string,
    ref = period,
    member = "",
  ) => {
    const x = BigInt(n);
    await post(
      t,
      period,
      ref,
      x > 0n ? a : b,
      x > 0n ? b : a,
      x < 0n ? -x : x,
      member,
      "TOMAN",
      p.approval,
    );
  };
  for (const row of await t.list("revenue", { period }))
    await entry("gateway", "sale", row.total, row.order);
  await entry("sale", "bank", s.refunds);
  await entry("bank", "sale", s.corrections);
  await entry("sale", "vat", s.vat);
  await entry("sale", "taxReserve", s.reserve);
  for (const k of ["management", "operations", "advisors"])
    await entry("sale", k, s[k]);
  for (const st of await t.list("statements", { period })) {
    await entry("advisors", "payroll:" + st.member, st.due, st._id, st.member);
    await entry("advisors", "withholding", st.deduction, st._id, st.member);
    if (st.due === "0") await freezePaid(t, p, st);
    await t.edit("statements", st._id, {
      status: st.due === "0" ? "settled" : "pending",
    });
    await t.notify(st.member, "payroll.published", st._id);
  }
  await t.edit("periods", period, { status: "pending", publishedAt: t.at });
}
export async function advance(t: Tx, body: unknown) {
  const period = z.object({ period: key }).strict().parse(body).period;
  const p = await t.need("periods", period);
  check(p.version === 2);
  if (t.op === "f2.review") {
    permit(t.uid, "lock");
    check(p.status === "open" && t.at >= p.end, "ماه مالی هنوز تمام نشده است.");
    await sync(t, p);
    check(
      !(await table("tasks").findOne(
        { period, status: { $in: ["draft", "assigned", "inProgress"] } },
        t.opts(),
      )),
      "پیش از رفتن به بررسی، فعالیت‌های ناتمام را تحویل دهید یا رد کنید.",
    );
    await t.edit("periods", period, { status: "review" });
  } else if (t.op === "f2.calculate") await calculate(t, p);
  else if (t.op === "f2.approve") {
    permit(t.uid, "approve");
    check(p.status === "calculation");
    t.independent(p.lockedBy);
    for (const st of await t.list("statements", { period })) {
      t.independent(st.member);
      await issue(t, p, st, "approved");
      await t.edit("statements", st._id, {
        status: "approved",
        approvedBy: t.uid,
        approvedAt: t.at,
      });
    }
    await t.edit("periods", period, {
      status: "approved",
      approval: t.tx,
      approvedBy: t.uid,
      approvedAt: t.at,
    });
  } else if (t.op === "f2.publish") await publish(t, p);
  else if (t.op === "f2.settle") {
    permit(t.uid, "money");
    check(
      p.status === "pending" &&
        (await t.list("statements", { period })).every(
          (s) => s.status === "settled" && s.remaining === "0",
        ),
      "همهٔ مبالغ باید تسویه شوند.",
    );
    await t.edit("periods", period, { status: "settled", settledAt: t.at });
    for (const a of await t.list("tasks", { period, status: "locked" }))
      await t.edit("tasks", a._id, { status: a.frozen ? "frozen" : "settled" });
  } else {
    permit(t.uid, "approve");
    check(
      p.status === "settled" && (await inspect(t)).ok,
      "دوره تسویه نشده یا دفتر مغایرت دارد.",
    );
    const ledger = await accounts(t, period);
    check(!ledger.sale, "مغایرت تخصیص فروش");
    await t.edit("periods", period, {
      status: "closed",
      closedAt: t.at,
      closedBy: t.uid,
    });
  }
}
export async function payAdvisor(t: Tx, body: unknown) {
  permit(t.uid, "pay");
  const d = z.object({ id: key, receipt: proof }).strict().parse(body);
  const st = await t.need("statements", d.id),
    p = await t.need("periods", st.period);
  check(
    p.version === 2 &&
      p.status === "pending" &&
      st.status === "pending" &&
      BigInt(st.remaining) > 0n,
  );
  t.independent(st.member, p.approvedBy);
  await match(t, d.receipt, "payment.record", d.id, BigInt(st.remaining));
  const b = await table("bank").findOne({ receipt: d.receipt }, t.opts());
  check(
    b && Date.parse(b.posted) >= +p.approvedAt,
    "زمان سند بانکی نامعتبر است.",
  );
  await t.add("payments", t.tx, {
    version: 2,
    statement: d.id,
    period: p._id,
    member: st.member,
    amount: st.remaining,
    receipt: d.receipt,
    posted: b.posted,
  });
  await post(
    t,
    p._id,
    d.id,
    "payroll:" + st.member,
    "bank",
    BigInt(st.remaining),
    st.member,
    "TOMAN",
    p.approval,
  );
  await freezePaid(t, p, st);
  const paid = {
    status: "settled",
    paid: st.due,
    remaining: "0",
    receipt: d.receipt,
    paidAt: b.posted,
  };
  await t.edit("statements", d.id, paid);
  await issue(t, p, { ...st, ...paid }, "paid");
  await t.notify(st.member, t.op, d.id);
}
export async function hold(t: Tx, body: unknown) {
  permit(t.uid, "review");
  const { id, frozen } = z
    .object({ id: key, frozen: z.boolean() })
    .strict()
    .parse(body);
  const a = await t.need("tasks", id),
    p = await mutable(t, a.period, true);
  t.independent(...a.participants);
  check(a.status === "approved" && !!a.frozen !== frozen);
  await t.edit("tasks", id, {
    frozen,
    history: [
      ...a.history,
      {
        actor: t.uid,
        at: t.at,
        status: frozen ? "frozen" : "released",
        reason: t.reason,
      },
    ],
  });
  await allocateRewards(t, p);
}
