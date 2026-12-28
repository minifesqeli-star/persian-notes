import { match } from "./bank";
import { z } from "zod";
import { db, oid, id } from "../db";
import {
  Tx,
  Row,
  table,
  flags,
  permit,
  members,
  label,
  key,
  check,
  positive,
  natural,
  proof,
  hash,
} from "./store";
import { sum, elapsedRevenue, split } from "../../economy/math";
import { post, wire } from "./ledger";
import { open, sync } from "./work";
import { latest, target } from "./setup";

const period = z
  .object({
    title: label,
    start: z.string().datetime(),
    end: z.string().datetime(),
    operatingReserve: natural,
  })
  .strict();
const claim = z
  .object({
    period: key,
    title: label,
    kind: z.enum(["reimbursement", "expense", "obligation"]),
    category: z.enum([
      "server",
      "domain",
      "software",
      "advertising",
      "printing",
      "infrastructure",
      "operations",
      "tax",
      "refund",
      "other",
    ]),
    amount: positive,
    document: proof,
    evidence: proof,
    date: z.string().datetime(),
    order: key.optional(),
    legacy: id.optional(),
  })
  .strict();
const payment = target.extend({ amount: positive, receipt: proof });
export const financeOps = [
  "period.open",
  "period.review",
  "period.lock",
  "period.approve",
  "period.payable",
  "period.settle",
  "cost.create",
  "cost.submit",
  "cost.verify",
  "cost.approve",
  "cost.reject",
  "cost.pay",
  "payment.record",
  "payment.reverse",
  "dispute.open",
  "dispute.resolve",
];
function posting(
  t: Tx,
  period: string,
  kind: string,
  member: string,
  amount: bigint,
  ref: string,
  approval: string,
) {
  return post(
    t,
    period,
    ref,
    "allocation",
    kind + ":" + member,
    amount,
    member,
    "TOMAN",
    approval,
  );
}
async function costs(t: Tx, body: unknown) {
  if (t.op === "cost.create") {
    const c = claim.parse(body);
    const p = await open(t, c.period);
    check(p.version !== 2);
    const date = new Date(c.date);
    check(date <= t.at && date < p.end);
    if (c.kind !== "reimbursement") permit(t.uid, "money");
    if (c.legacy) {
      const old = await db("costs").findOne({ _id: oid(c.legacy) }, t.opts());
      check(old && String(old.amount) === c.amount && c.kind === "expense");
      await t.reference("legacy:" + c.legacy);
    }
    if (c.category === "refund") {
      check(c.order && c.kind === "obligation");
      const order = await db("orders").findOne(
        { number: c.order, paid: true },
        t.opts(),
      );
      const prior = await t.list("costs", {
        order: c.order,
        category: "refund",
        status: { $ne: "rejected" },
      });
      check(
        order &&
          sum(prior.map((x) => BigInt(x.amount))) + BigInt(c.amount) <=
            BigInt(order.amount),
      );
    }
    const member = c.kind === "reimbursement" ? t.uid : "";
    return {
      id: await t.add(
        "costs",
        hash(c.document.normalize("NFKC").toLowerCase()),
        { ...c, member, payer: t.uid, status: "draft" },
      ),
    };
  }
  const c = await t.need("costs", target.passthrough().parse(body).id);
  check(c.version !== 2);
  if (t.op === "cost.pay") {
    permit(t.uid, "pay");
    const { receipt } = target.extend({ receipt: proof }).parse(body);
    check(c.status === "payable" && c.kind !== "reimbursement");
    t.independent(c.approver);
    await match(t, receipt, t.op, c._id, BigInt(c.amount));
    await post(
      t,
      c.period,
      c._id,
      "obligations",
      "operating",
      BigInt(c.amount),
      "",
      "TOMAN",
      c.approval,
    );
    await t.edit("costs", c._id, { status: "paid", receipt, paidAt: t.at });
    return;
  }
  target.parse(body);
  await open(t, c.period);
  const status = t.op.split(".")[1];
  if (status === "submit") {
    check(c.by === t.uid && c.status === "draft");
    await t.edit("costs", c._id, { status: "submitted" });
    return;
  }
  permit(t.uid, "expense");
  t.independent(c.by);
  if (status === "reject") {
    check(["submitted", "verified"].includes(c.status));
    await t.edit("costs", c._id, { status: "rejected", reason: t.reason });
    return;
  }
  if (status === "verify") {
    check(c.status === "submitted");
    await t.edit("costs", c._id, { status: "verified", verifiedBy: t.uid });
    return;
  }
  check(c.status === "verified");
  await t.edit("costs", c._id, {
    status: "approved",
    approver: t.uid,
    approval: t.tx,
  });
  await t.notify(c.by, "cost.approved", c._id);
}
// Only verified purchases. A contract payout is deducted exactly once, regardless of its payment date.
async function orders(t: Tx, p: Row) {
  const until = new Date(Math.min(+t.at, +p.end));
  const purchases = db("orders").find(
    {
      paid: true,
      fiscal: { $exists: false },
      paymentState: { $nin: ["duplicate-review", "review"] },
      amount: { $gt: 0 },
      ref: { $type: "string" },
      at: { $lt: until },
      until: { $gt: p.start },
    },
    t.opts(),
  );
  const rows = [];
  for await (const o of purchases) {
    check(
      Number.isSafeInteger(o.amount) &&
        Number.isSafeInteger(o.days) &&
        Number.isSafeInteger(o.payout) &&
        o.payout >= 0 &&
        o.payout <= o.amount &&
        o.days > 0 &&
        +o.until > +o.at,
      "سفارش برای شناسایی درآمد نیاز به بررسی دارد.",
    );
    const amount = BigInt(o.amount);
    const initial = o.at >= p.start;
    const count = o.installments ?? 1;
    check(
      Number.isSafeInteger(count) &&
        count > 0 &&
        (!o.pricing || Number.isSafeInteger(o.pricing.list)),
      "مبلغ فهرست یا تعداد اقساط سفارش معتبر نیست.",
    );
    const gross = o.pricing
      ? (BigInt(o.pricing.list) + BigInt(count) - 1n) / BigInt(count)
      : amount;
    check(gross >= amount, "مبلغ ناخالص از وجه وصول‌شده کمتر است.");
    const earn = (end: Date) =>
      o.kind === "upgrade"
        ? (amount *
            BigInt(Math.min(+o.until - +o.at, Math.max(0, +end - +o.at)))) /
          BigInt(+o.until - +o.at)
        : elapsedRevenue(amount, o.days, o.at, end);
    const before = earn(p.start);
    const earned = earn(until);
    rows.push({
      order: o.number,
      price: amount,
      days: o.days,
      pricing: o.pricing ?? "order-snapshot",
      tier: o.tier,
      start: o.at,
      end: o.until,
      ref: o.ref,
      recognized: earned - before,
      deferred: amount - earned,
      contract: initial ? BigInt(o.payout) : 0n,
      collected: initial ? amount : 0n,
      gross: initial ? gross : 0n,
    });
  }
  return rows;
}
export async function preview(t: Tx, p: Row) {
  const tasks = await t.list("tasks", { period: p._id });
  const costs = await t.list("costs", { period: p._id, status: "approved" });
  const sales = await orders(t, p);
  const total = (kind: string) =>
    sum(costs.filter((c) => c.kind === kind).map((c) => BigInt(c.amount)));
  const collected = sum(sales.map((s) => s.collected));
  const contracts = sum(sales.map((s) => s.contract));
  const inputs = {
    recognized: sum(sales.map((s) => s.recognized)),
    expenses: total("expense"),
    obligations: total("obligation") + contracts,
    reimbursements: total("reimbursement"),
    operatingReserve: BigInt(p.operatingReserve),
    reserveBps: BigInt(p.policy.reserveBps),
  };
  const weights: Record<string, bigint> = {};
  const people = new Set<string>([
    p.policy.manager,
    ...Object.entries(members())
      .filter(([, roles]) => roles.some((r) => r !== "auditor"))
      .map(([uid]) => uid),
  ]);
  const memberTasks: Record<string, Record<string, string>[]> = {};
  for (const task of tasks)
    for (const m of task.participants) {
      people.add(m);
      (memberTasks[m] ??= []).push({
        id: task._id,
        status: task.status,
        code: task.code,
        microCP: task.allocated?.[m] ?? "0",
        book: task.book,
      });
      if (task.status === "approved")
        weights[m] = (weights[m] || 0n) + BigInt(task.allocated[m]);
    }
  const claims: Record<string, bigint> = {};
  for (const c of costs)
    if (c.member) {
      people.add(c.member);
      claims[c.member] = (claims[c.member] || 0n) + BigInt(c.amount);
    }
  const summary = split(inputs, weights);
  const previous = await t.list("statements", { status: { $ne: "settled" } });
  const balances: Record<string, bigint> = {};
  for (const st of previous)
    balances[st.member] = (balances[st.member] || 0n) + BigInt(st.remaining);
  const items = Array.from(people)
    .sort()
    .map((member) => {
      const activity = summary.shares[member] || 0n,
        management = p.policy.manager === member ? summary.manager : 0n,
        reimbursement = claims[member] || 0n;
      const due = activity + management + reimbursement;
      return {
        member,
        period: p._id,
        activities: memberTasks[member] || [],
        approvedMicroCP: weights[member] || 0n,
        activity,
        management,
        reimbursement,
        previous: balances[member] || 0n,
        deductions: 0n,
        due,
        remaining: due,
        paid: 0n,
        held: 0n,
        converted: 0n,
        cpPrice: summary.cpPrice,
      };
    });
  const { shares, ...totals } = summary;
  const snapshot = {
    ...totals,
    ...inputs,
    contracts,
    gross: sum(sales.map((s) => s.gross)),
    collected,
    receivables: 0n,
    deferred: sum(sales.map((s) => s.deferred)),
    refundLiability: sum(
      costs.filter((c) => c.category === "refund").map((c) => BigInt(c.amount)),
    ),
    pending: tasks.filter((r) => !["approved", "rejected"].includes(r.status))
      .length,
  };
  return { items, sales, tasks, costs, summary: snapshot, shares };
}
async function lock(t: Tx, p: Row) {
  check(
    p.status === "review" && t.at >= p.end,
    "برای قفل، دوره باید پایان یافته باشد.",
  );
  const { items, sales, tasks, costs, summary } = await preview(t, p);
  const period = p._id;
  for (const s of sales) {
    await t.add("revenue", period + ":" + s.order, { ...wire(s), period });
    await post(t, period, s.order, "operating", "deferred", s.collected);
    await post(t, period, s.order, "deferred", "revenue", s.recognized);
    await post(
      t,
      period,
      s.order,
      "contractExpense",
      "legacyPayable",
      s.contract,
    );
  }
  for (const c of costs) {
    if (c.kind !== "reimbursement") {
      const paid = c.kind === "expense";
      await post(
        t,
        period,
        c._id,
        "expense",
        paid ? "operating" : "obligations",
        BigInt(c.amount),
        "",
        "TOMAN",
        c.approval,
      );
      await t.edit("costs", c._id, { status: paid ? "paid" : "payable" });
    }
  }
  for (const task of tasks)
    if (task.status === "approved")
      await t.edit("tasks", task._id, { status: "locked" });
  for (const st of items)
    await t.add("statements", period + ":" + st.member, {
      ...wire(st),
      status: "locked",
      lock: t.tx,
    });
  await t.edit("periods", period, {
    status: "locked",
    lock: t.tx,
    lockedBy: t.uid,
    asOf: t.at,
    summary: wire(summary),
  });
}
async function publish(t: Tx, p: Row) {
  check(p.status === "approved");
  const period = p._id;
  for (const st of await t.list("statements", { period })) {
    await posting(
      t,
      period,
      "payroll",
      st.member,
      BigInt(st.activity),
      st._id,
      p.approval,
    );
    await posting(
      t,
      period,
      "management",
      st.member,
      BigInt(st.management),
      st._id,
      p.approval,
    );
    await post(
      t,
      period,
      st._id,
      "expense",
      "claim:" + st.member,
      BigInt(st.reimbursement),
      st.member,
      "TOMAN",
      p.approval,
    );
    await t.edit("statements", st._id, {
      status: st.due === "0" ? "settled" : "payable",
    });
    await t.notify(st.member, "payroll.published", st._id);
  }
  for (const cost of await t.list("costs", {
    period,
    kind: "reimbursement",
    status: "approved",
  }))
    await t.edit("costs", cost._id, { status: "payable" });
  await post(
    t,
    period,
    p._id,
    "allocation",
    "reservePayable",
    BigInt(p.summary.reserve),
    "",
    "TOMAN",
    p.approval,
  );
  await post(
    t,
    period,
    p._id,
    "allocation",
    "unallocated",
    BigInt(p.summary.unallocated),
    "",
    "TOMAN",
    p.approval,
  );
  await post(
    t,
    period,
    p._id,
    "allocation",
    "operatingReserve",
    BigInt(p.operatingReserve),
    "",
    "TOMAN",
    p.approval,
  );
  await t.edit("periods", period, { status: "payable", publishedAt: t.at });
}
export async function settle(t: Tx, period: string) {
  const rows = await t.list("statements", { period });
  const settled = rows.every((r) => r.remaining === "0");
  await t.edit("periods", period, { status: settled ? "settled" : "partial" });
  for (const task of await t.list("tasks", {
    period,
    status: settled ? "locked" : "settled",
  }))
    await t.edit("tasks", task._id, { status: settled ? "settled" : "locked" });
  for (const c of await t.list("costs", {
    period,
    kind: "reimbursement",
    status: { $in: ["payable", "paid"] },
  })) {
    const st = rows.find((s) => s.member === c.member)!;
    await t.edit("costs", c._id, {
      status: BigInt(st.paid) >= BigInt(st.reimbursement) ? "paid" : "payable",
    });
  }
}
export function available(st: Row) {
  // Cash first covers claims, then management, then work. Only unpaid activity compensation is convertible.
  return BigInt(st.remaining) - BigInt(st.held);
}
async function pay(t: Tx, body: unknown) {
  permit(t.uid, "pay");
  const reverse = t.op === "payment.reverse";
  const data = reverse
    ? target.extend({ receipt: proof }).parse(body)
    : payment.parse(body);
  const prior = reverse ? await t.need("payments", data.id) : null;
  const st = await t.need("statements", prior?.statement || data.id);
  const p = await t.need("periods", st.period);
  check(p.version !== 2);
  check(["payable", "partial", "settled"].includes(p.status));
  t.independent(st.member, p.approvedBy);
  const amount = BigInt(
    prior?.amount ?? (data as z.infer<typeof payment>).amount,
  );
  await match(t, data.receipt, t.op, data.id, amount);
  if (prior) {
    check(!prior.reversal && st.lastPayment === prior._id && st.held === "0");
    await t.reference("reverse:" + prior._id);
    for (const j of await t.list("journal", { tx: prior._id }))
      await post(
        t,
        p._id,
        st._id,
        j.credit,
        j.debit,
        BigInt(j.amount),
        st.member,
        "TOMAN",
        p.approval,
        j._id,
      );
  } else {
    check(amount <= available(st), "این مبلغ قابل پرداخت نیست.");
    let left = amount,
      paid = BigInt(st.paid);
    for (const [kind, total] of [
      ["claim", st.reimbursement],
      ["management", st.management],
      ["payroll", st.activity],
    ]) {
      const due = BigInt(total);
      const part = paid >= due ? 0n : due - paid < left ? due - paid : left;
      await post(
        t,
        p._id,
        st._id,
        kind + ":" + st.member,
        "operating",
        part,
        st.member,
        "TOMAN",
        p.approval,
      );
      left -= part;
      paid = paid >= due ? paid - due : 0n;
    }
    check(!left);
  }
  const delta = prior ? -amount : amount;
  const remaining = BigInt(st.remaining) - delta;
  check(remaining >= 0n && BigInt(st.paid) + delta >= 0n);
  await t.add("payments", t.tx, {
    period: p._id,
    statement: st._id,
    member: st.member,
    amount: String(amount),
    receipt: data.receipt,
    reversal: prior ? prior._id : null,
    previous: st.lastPayment || null,
  });
  await t.edit("statements", st._id, {
    paid: String(BigInt(st.paid) + delta),
    remaining: String(remaining),
    lastPayment: prior ? prior.previous : t.tx,
    status: remaining ? "partial" : "settled",
  });
  await settle(t, p._id);
  await t.notify(st.member, t.op, st._id);
}
export async function finance(t: Tx, body: unknown) {
  check(flags().v1 && flags().payroll);
  if (t.op.startsWith("cost.")) return costs(t, body);
  if (t.op.startsWith("payment.")) return pay(t, body);
  if (t.op === "dispute.open") {
    const data = target.extend({ text: proof }).parse(body);
    const st = await t.need("statements", data.id);
    check(st.member === t.uid && st.status !== "locked");
    return {
      id: await t.add("disputes", t.tx, {
        member: t.uid,
        statement: st._id,
        text: data.text,
        status: "open",
      }),
    };
  }
  if (t.op === "dispute.resolve") {
    permit(t.uid, "approve");
    const d = await t.need("disputes", target.parse(body).id);
    t.independent(d.member);
    check(d.status === "open");
    await t.edit("disputes", d._id, { status: "resolved", response: t.reason });
    await t.notify(d.member, "dispute.resolved", d._id);
    return;
  }
  if (t.op === "period.open") {
    check(
      !flags().finance2 && process.env.NODE_ENV !== "production",
      "دوره جدید را از ساختار مالی نسخه دو باز کنید.",
    );
    permit(t.uid, "lock");
    const input = period.parse(body);
    const start = new Date(input.start),
      end = new Date(input.end);
    check(start < end && +end - +start <= 93 * 86400000);
    const last = await table("periods").findOne(
      {},
      { ...t.opts(), sort: { end: -1 } },
    );
    check(
      !last ||
        (+last.end === +start &&
          ["payable", "partial", "settled"].includes(last.status)),
      "دوره‌ها باید پیوسته و دورهٔ قبل قابل پرداخت باشد.",
    );
    const policy = await latest(t, "policy");
    return {
      id: await t.add("periods", t.tx, {
        ...input,
        policy,
        start,
        end,
        status: "open",
      }),
    };
  }
  const p = await t.need("periods", target.parse(body).id);
  check(p.version !== 2);
  if (t.op === "period.review") {
    permit(t.uid, "lock");
    check(p.status === "open" && t.at >= p.end);
    if (flags().contribution) await sync(t, p);
    check(
      !(await table("costs").findOne(
        { period: p._id, status: { $in: ["submitted", "verified"] } },
        t.opts(),
      )),
      "هزینهٔ در انتظار بررسی دارید.",
    );
    await t.edit("periods", p._id, { status: "review" });
  } else if (t.op === "period.lock") {
    permit(t.uid, "lock");
    await lock(t, p);
  } else if (t.op === "period.approve") {
    permit(t.uid, "approve");
    t.independent(p.lockedBy);
    check(p.status === "locked");
    await t.edit("periods", p._id, {
      status: "approved",
      approval: t.tx,
      approvedBy: t.uid,
    });
  } else if (t.op === "period.payable") {
    permit(t.uid, "money");
    await publish(t, p);
  } else {
    permit(t.uid, "money");
    check(
      ["payable", "partial"].includes(p.status) &&
        !(await table("statements").findOne(
          { period: p._id, remaining: { $ne: "0" } },
          t.opts(),
        )),
    );
    await settle(t, p._id);
  }
}
