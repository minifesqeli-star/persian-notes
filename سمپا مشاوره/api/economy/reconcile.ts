import {
  Tx,
  enabled,
  table,
  transact,
  members,
  rights,
  permit,
  check,
  hash,
} from "./store";
import { decode } from "./treasury";
import { distribute, sum, supply } from "../../economy/math";
import { target } from "./setup";
import { z } from "zod";
export async function inspect(t: Tx) {
  const issues = new Set<string>();
  const verify = (condition: boolean, subject: string) => {
    if (!condition) issues.add(subject);
  };
  const balances = new Map<string, bigint>(),
    counts = new Set<string>();
  const amount = (account: string) => balances.get(account) || 0n;
  function add(k: string, v: bigint) {
    balances.set(k, amount(k) + v);
  }
  let lines = 0;
  const settlements = new Map<string, bigint>();
  for await (const j of table("journal").find({}, t.opts())) {
    lines++;
    const asset = j.asset === "MICRO_SCM" ? "coin:" : "cash:";
    verify(
      ["MICRO_SCM", "TOMAN"].includes(j.asset) &&
        j.debit !== j.credit &&
        !!j.approval &&
        !!j.tx,
      "journal",
    );
    const x = BigInt(j.amount);
    verify(x > 0n, "amount");
    add(asset + j.debit, x);
    add(asset + j.credit, -x);
    const identity = [j.tx, j.asset, j.ref, j.debit, j.credit].join("|");
    verify(!counts.has(identity), "duplicate");
    counts.add(identity);
  }
  for (const prefix of ["coin:", "cash:"])
    verify(
      sum(
        [...balances].filter(([a]) => a.startsWith(prefix)).map(([, v]) => v),
      ) === 0n,
      "balance:" + prefix,
    );
  const r = await t.get("treasury", "SCM");
  const pending = await t.list("requests", {
    status: { $in: ["reserved", "locked", "approved", "processing"] },
  });
  const processing = pending.filter((q) => q.status === "processing");
  verify(
    processing.length <= 1 &&
      (processing[0]?._id ?? null) === (r?.processing ?? null),
    "pending",
  );
  const holds = new Map<string, bigint>();
  for (const req of pending)
    if (req.kind === "conversion")
      holds.set(
        req.statement,
        (holds.get(req.statement) || 0n) + BigInt(req.amount),
      );
  if (r) {
    const v = decode(r);
    verify(
      amount("coin:fixedSupply") === -supply &&
        amount("coin:frozen") === v.frozen &&
        amount("coin:reserved") === v.reserved,
      "supply",
    );
    verify(
      amount("cash:scmCash") === v.cash + v.unallocated &&
        amount("cash:redemptionPayable") === -v.cash &&
        amount("cash:unallocatedReserve") === -v.unallocated,
      "reserve",
    );
    const byKind = (kind: string) =>
      sum(pending.filter((q) => q.kind === kind).map((q) => BigInt(q.tokens)));
    verify(
      byKind("conversion") + BigInt(r.performance ?? 0) === v.reserved &&
        byKind("redemption") === v.locked,
      "reservations",
    );
    const wallets = await t.list("wallets");
    verify(
      sum(wallets.map((w) => BigInt(w.performance ?? 0))) ===
        BigInt(r.performance ?? 0),
      "performance supply",
    );
    for (const w of wallets) {
      const active = BigInt(w.active),
        locked = BigInt(w.locked);
      verify(
        active >= 0n &&
          locked >= 0n &&
          BigInt(w.cost) >= 0n &&
          active === amount("coin:active:" + w._id) &&
          locked === amount("coin:locked:" + w._id) &&
          BigInt(w.received) - BigInt(w.redeemed) === active + locked,
        "wallet:" + w._id,
      );
    }
    verify(
      sum(wallets.map((w) => BigInt(w.active))) === v.active &&
        sum(wallets.map((w) => BigInt(w.locked))) === v.locked,
      "wallet totals",
    );
  } else
    verify(
      ![...balances.keys()].some((k) => k.startsWith("coin:")),
      "missing genesis",
    );
  // Cleared rows may arrive before the operator confirms the transfer.
  // Show those as pending, but never accept a settlement with no matching row.
  const cleared = new Map<string, string>();
  for await (const b of table("bank").find({}, t.opts())) {
    const { _id, digest, at: _at, ...row } = b;
    verify(
      digest === hash(row) && _id === hash(b.receipt.toLowerCase()),
      "bank-integrity",
    );
    cleared.set(_id, hash([b.kind, b.target, b.amount]));
  }
  const transfer = (
    ref: string,
    kind: string,
    target: string,
    amount: string,
  ) => {
    const k = hash(ref.trim().toLowerCase());
    verify(cleared.get(k) === hash([kind, target, amount]), "bank:" + target);
    cleared.delete(k);
  };
  for await (const q of table("requests").find(
    { status: { $in: ["completed", "recycled"] }, kind: { $ne: "genesis" } },
    t.opts(),
  ))
    transfer(q.receipt, q.kind, q._id, q.amount);
  for await (const cost of table("costs").find(
    { status: "paid", kind: "obligation" },
    t.opts(),
  ))
    transfer(cost.receipt, "cost.pay", cost._id, cost.amount);
  for await (const payment of table("payments").find({}, t.opts())) {
    transfer(
      payment.receipt,
      payment.reversal ? "payment.reverse" : "payment.record",
      payment.reversal || payment.statement,
      payment.amount,
    );
    settlements.set(
      payment.statement,
      (settlements.get(payment.statement) || 0n) +
        (payment.reversal ? -1n : 1n) * BigInt(payment.amount),
    );
  }
  const payroll = new Map<string, bigint>(),
    liability = new Map<string, bigint>();
  for await (const s of table("statements").find({}, t.opts())) {
    const due = BigInt(s.due),
      paid = BigInt(s.paid),
      remaining = BigInt(s.remaining),
      held = BigInt(s.held);
    verify(
      due ===
        BigInt(s.activity) + BigInt(s.management) + BigInt(s.reimbursement) &&
        due === remaining + paid + BigInt(s.converted) &&
        remaining >= held &&
        held === (holds.get(s._id) || 0n) &&
        paid === (settlements.get(s._id) || 0n),
      "statement:" + s._id,
    );
    payroll.set(
      s.period,
      (payroll.get(s.period) || 0n) + BigInt(s.gross ?? s.activity),
    );
    if (!["locked", "calculation", "approved"].includes(s.status))
      liability.set(s.member, (liability.get(s.member) || 0n) + remaining);
  }
  for (const [member, owed] of liability)
    verify(
      owed ===
        -sum(
          ["claim", "management", "payroll"].map((k) =>
            amount("cash:" + k + ":" + member),
          ),
        ),
      "payable:" + member,
    );
  for await (const p of table("periods").find(
    { summary: { $exists: true } },
    t.opts(),
  )) {
    const s = p.summary;
    if (p.version === 2) {
      const amounts = distribute(BigInt(s.net), {
        management: 3000n,
        operations: 500n,
        advisors: 6500n,
      });
      verify(
        ["management", "operations", "advisors"].every(
          (k) => BigInt(s[k]) === amounts[k],
        ) &&
          (payroll.get(p._id) ?? 0n) + BigInt(s.unallocated) ===
            amounts.advisors + BigInt(s.carry),
        "allocation:" + p._id,
      );
      continue;
    }
    verify(
      (payroll.get(p._id) || 0n) + BigInt(s.unallocated) ===
        BigInt(s.payroll) &&
        BigInt(s.payroll) === (BigInt(s.surplus) * 7n) / 10n &&
        BigInt(s.manager) + BigInt(s.reserve) ===
          BigInt(s.surplus) - BigInt(s.payroll),
      "allocation:" + p._id,
    );
  }
  for await (const task of table("tasks").find(
    { microCP: { $exists: true } },
    t.opts(),
  ))
    verify(
      sum((Object.values(task.allocated) as string[]).map((x) => BigInt(x))) ===
        BigInt(task.microCP),
      "allocation:" + task._id,
    );
  return {
    lines,
    bankPending: cleared.size,
    issues: [...issues].slice(0, 100),
    ok: !issues.size,
  };
}
export async function reconcile(t: Tx, body: unknown) {
  if (t.uid !== "system") permit(t.uid, "reconcile");
  const gate = await t.need("control", "gate");
  if (t.op === "reconcile.clear") {
    const { id } = target.parse(body);
    check(gate.halt && gate.incident === id);
    const last = await t.need("checks", id);
    t.independent(last.by);
    const result = await inspect(t);
    check(result.ok, "مغایرت هنوز رفع نشده است.");
    await t.edit("control", "gate", {
      halt: false,
      resolvedBy: t.uid,
      resolution: t.tx,
    });
    await t.add("checks", t.tx, { ...result, resolves: id });
    return result;
  }
  z.object({}).strict().parse(body);
  let result: Awaited<ReturnType<typeof inspect>>;
  try {
    result = await inspect(t);
  } catch (e) {
    if ((e as Error).name?.includes("Mongo")) throw e;
    result = {
      ok: false,
      lines: 0,
      bankPending: 0,
      issues: ["invalid-record"],
    };
  }
  await t.add("checks", t.tx, result);
  if (!result.ok) {
    if (!gate.halt)
      await t.edit("control", "gate", { halt: true, incident: t.tx });
    if (!gate.halt)
      for (const m of Object.keys(members()))
        if (rights(m).includes("reconcile"))
          await t.notify(m, "reconcile.failed", t.tx);
    console.error(
      JSON.stringify({
        event: "economy.reconciliation.failed",
        check: t.tx,
        count: result.issues.length,
      }),
    );
  }
  return result;
}
export async function inspectDaily() {
  if (!enabled()) return;
  if (!(await table("control").findOne({ schema: 1 }))) return;
  await transact(
    "system",
    "reconcile",
    "reconcile:" + Math.floor(Date.now() / 3600000),
    "تطبیق خودکار دفترها",
    {},
    (t) => reconcile(t, {}),
  );
}
