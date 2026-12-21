import { distribution } from "./distribution";
import { match } from "./bank";
import { z } from "zod";
import {
  Tx,
  Row,
  permit,
  rights,
  members,
  check,
  table,
  flags,
  basis,
  positive,
  proof,
  hash,
} from "./store";
import { target } from "./setup";
import { post, wire } from "./ledger";
import { available, settle } from "./finance";
import {
  consent,
  decode,
  treasury,
  initialize,
  encode,
  wallet,
  snapshot,
} from "./treasury";
import {
  coverage,
  valuation,
  move,
  quoteRelease,
  quoteRedemption,
} from "../../economy/coin";
import { bps, min, supply, sum } from "../../economy/math";

export const coinOps = [
  "scm.genesisPropose",
  "scm.genesisApprove",
  "scm.preference",
  "scm.conversion",
  "scm.redemption",
  "scm.reserve",
  "scm.approve",
  "scm.process",
  "scm.confirm",
  "scm.fail",
  "scm.cancel",
];
const converting = target.extend({ percent: basis, consent: z.literal(true) });
const redeeming = z
  .object({ tokens: positive, consent: z.literal(true) })
  .strict();
const transfer = target.extend({
  receipt: proof,
  evidence: proof,
  amount: positive,
});
export async function quote(t: Tx, kind: string, body: unknown) {
  const { v, config } = await treasury(t);
  check(flags().wallet);
  if (kind === "conversion") {
    check(flags().conversion);
    const data = converting.parse(body);
    const st = await t.need("statements", data.id);
    check(
      st.member === t.uid && ["partial", "payable"].includes(st.status),
      "صورت‌حساب قابل تبدیل نیست.",
      403,
    );
    const limit = min(
      available(st),
      BigInt(st.activity) - BigInt(st.converted) - BigInt(st.held),
    );
    const requested = (limit * BigInt(data.percent)) / bps;
    const result = quoteRelease(v, requested, BigInt(config.initialToman));
    check(
      result.amount && result.tokens,
      "مبلغ یا موجودی آزاد خزانه کافی نیست.",
    );
    const info = wire({
      ...result,
      statement: st._id,
      period: st.period,
      percent: data.percent,
      price: valuation(v),
      requested,
      cashRemainder: limit - result.amount,
      policy: hash(config),
    });
    return { ...info, quote: hash(info) };
  }
  check(kind === "redemption" && flags().redemption);
  const { tokens } = redeeming.parse(body);
  const w = await wallet(t, t.uid);
  check(BigInt(tokens) <= BigInt(w.active), "موجودی قابل بازخرید کافی نیست.");
  const amount = quoteRedemption(v, BigInt(tokens));
  check(amount > 0n, "مبلغ کمتر از یک تومان است.");
  const info = wire({
    amount,
    tokens,
    period: "",
    price: valuation(v),
    policy: hash(config),
  });
  return { ...info, quote: hash(info) };
}
async function request(t: Tx, kind: string, body: unknown) {
  const { v } = await treasury(t);
  const { quote: expected, ...data } = z
    .object({ quote: z.string().length(64) })
    .passthrough()
    .parse(body);
  const q = await quote(t, kind, data);
  check(
    expected === q.quote,
    "نرخ یا موجودی تغییر کرده، دوباره پیش‌نمایش بگیرید.",
  );
  const member = t.uid,
    tokens = BigInt(q.tokens);
  if (kind === "conversion") {
    const st = await t.need("statements", q.statement);
    await t.edit("statements", st._id, {
      held: String(BigInt(st.held) + BigInt(q.amount)),
    });
    await t.edit("treasury", "SCM", encode(move(v, "reserve", tokens)));
    await post(
      t,
      q.period,
      t.tx,
      "reserved",
      "frozen",
      tokens,
      member,
      "MICRO_SCM",
    );
  } else {
    const w = await wallet(t, member);
    await t.edit("wallets", member, {
      active: String(BigInt(w.active) - tokens),
      locked: String(BigInt(w.locked) + tokens),
    });
    await t.edit("treasury", "SCM", encode(move(v, "lock", tokens)));
    await post(
      t,
      "",
      t.tx,
      "locked:" + member,
      "active:" + member,
      tokens,
      member,
      "MICRO_SCM",
    );
    for (const uid of Object.keys(members()))
      if (rights(uid).includes("scmApprove"))
        await t.notify(uid, "scm.requested", t.tx);
  }
  return {
    id: await t.add("requests", t.tx, {
      ...q,
      member,
      kind,
      status: kind === "conversion" ? "reserved" : "locked",
      consentAt: t.at,
    }),
  };
}
async function withdraw(t: Tx, req: Row, failed: boolean) {
  const { v, r } = await treasury(t);
  if (failed) {
    permit(t.uid, "pay");
    check(req.status === "processing" && r.processing === req._id);
    t.independent(req.member);
    check(
      !(await table("bank").findOne(
        { target: req._id, kind: req.kind },
        t.opts(),
      )),
      "انتقال قطعی ثبت شده است و نمی‌توان درخواست را ناموفق اعلام کرد.",
    );
    await t.edit("treasury", "SCM", { processing: null });
  } else {
    if (t.uid !== req.by) permit(t.uid, "scmApprove");
    check(
      ["reserved", "locked", "approved", "proposed"].includes(req.status) &&
        req.kind !== "genesis",
    );
  }
  const tokens = BigInt(req.tokens || 0),
    member = req.member;
  if (req.kind === "conversion") {
    const st = await t.need("statements", req.statement);
    check(BigInt(st.held) >= BigInt(req.amount));
    await t.edit("statements", st._id, {
      held: String(BigInt(st.held) - BigInt(req.amount)),
    });
    await t.edit("treasury", "SCM", encode(move(v, "cancel", tokens)));
    await post(
      t,
      req.period,
      req._id,
      "frozen",
      "reserved",
      tokens,
      member,
      "MICRO_SCM",
    );
  } else if (req.kind === "redemption") {
    const w = await wallet(t, member);
    check(BigInt(w.locked) >= tokens);
    await t.edit("wallets", member, {
      active: String(BigInt(w.active) + tokens),
      locked: String(BigInt(w.locked) - tokens),
    });
    await t.edit("treasury", "SCM", encode(move(v, "unlock", tokens)));
    await post(
      t,
      "",
      req._id,
      "active:" + member,
      "locked:" + member,
      tokens,
      member,
      "MICRO_SCM",
    );
  }
  await t.edit("requests", req._id, {
    status: failed ? "failed" : "cancelled",
    reason: t.reason,
  });
}
async function confirm(t: Tx, req: Row, data: z.infer<typeof transfer>) {
  const { r, v } = await treasury(t);
  permit(t.uid, "pay");
  check(
    req.status === "processing" &&
      r.processing === req._id &&
      data.amount === req.amount,
    "مرجع و مبلغ انتقال را بررسی کنید.",
  );
  t.independent(req.approvedBy, req.member);
  await match(t, data.receipt, req.kind, req._id, BigInt(req.amount));
  const member = req.member || "",
    amount = BigInt(req.amount),
    tokens = BigInt(req.tokens || 0);
  const w = await wallet(t, member);
  const period = req.period,
    ref = req._id,
    approval = req.approval;
  let next;
  if (req.kind === "conversion") {
    next = move(v, "release", tokens, amount);
    const st = await t.need("statements", req.statement);
    check(BigInt(st.held) >= amount && BigInt(st.remaining) >= amount);
    const remaining = BigInt(st.remaining) - amount;
    await t.edit("statements", st._id, {
      remaining: String(remaining),
      held: String(BigInt(st.held) - amount),
      converted: String(BigInt(st.converted) + amount),
      status: remaining ? "partial" : "settled",
    });
    await settle(t, period);
    const patch = {
      active: String(BigInt(w.active) + tokens),
      cost: String(BigInt(w.cost) + amount),
      received: String(BigInt(w.received) + tokens),
    };
    if (!w._id) await t.add("wallets", member, { ...w, ...patch });
    else await t.edit("wallets", member, patch);
    await post(
      t,
      period,
      ref,
      "payroll:" + member,
      "operating",
      amount,
      member,
      "TOMAN",
      approval,
    );
    await post(
      t,
      period,
      ref,
      "scmCash",
      "redemptionPayable",
      amount,
      member,
      "TOMAN",
      approval,
    );
    await post(
      t,
      period,
      ref,
      "active:" + member,
      "reserved",
      tokens,
      member,
      "MICRO_SCM",
      approval,
    );
    await t.notify(member, "scm.converted", ref);
  } else if (req.kind === "redemption") {
    check(BigInt(w.locked) >= tokens && v.cash >= amount);
    next = move(v, "recycle", tokens, amount);
    const basis =
      (BigInt(w.cost) * tokens) / (BigInt(w.active) + BigInt(w.locked));
    await t.edit("wallets", member, {
      locked: String(BigInt(w.locked) - tokens),
      redeemed: String(BigInt(w.redeemed) + tokens),
      cost: String(BigInt(w.cost) - basis),
      realized: String(BigInt(w.realized) + amount - basis),
    });
    await post(
      t,
      "",
      ref,
      "redemptionPayable",
      "scmCash",
      amount,
      member,
      "TOMAN",
      approval,
    );
    await post(
      t,
      "",
      ref,
      "frozen",
      "locked:" + member,
      tokens,
      member,
      "MICRO_SCM",
      approval,
    );
    await t.notify(member, "scm.paid", ref);
  } else {
    check(req.kind === "reserve");
    next = move(v, "inject", 0n, amount);
    await post(
      t,
      period,
      ref,
      "reservePayable",
      "operating",
      amount,
      "",
      "TOMAN",
      approval,
    );
    await post(
      t,
      period,
      ref,
      "scmCash",
      next.cash === v.cash ? "unallocatedReserve" : "redemptionPayable",
      amount,
      "",
      "TOMAN",
      approval,
    );
    for (const uid of Object.keys(members()))
      await t.notify(uid, "scm.reserve", ref);
  }
  await t.edit("treasury", "SCM", { ...encode(next), processing: null });
  await t.edit("requests", ref, {
    status: req.kind === "redemption" ? "recycled" : "completed",
    paidAt: t.at,
    paidBy: t.uid,
    receipt: data.receipt,
    evidence: data.evidence,
  });
  await snapshot(t, v, next, req, data.receipt);
}
export async function coins(t: Tx, body: unknown) {
  if (t.op.startsWith("scm.genesis")) return initialize(t, body);
  const { v, r } = await treasury(t);
  if (t.op === "scm.preference") {
    check(flags().wallet && flags().conversion);
    const data = z
      .object({ percent: basis, consent: z.literal(true) })
      .strict()
      .parse(body);
    await t.add("preferences", t.tx, { ...data, member: t.uid });
    return;
  }
  if (["scm.conversion", "scm.redemption"].includes(t.op))
    return request(t, t.op.slice(4), body);
  const { id } = target.passthrough().parse(body);
  if (t.op === "scm.reserve") {
    permit(t.uid, "reserve");
    check(flags().reserve);
    target.parse(body);
    const p = await t.need("periods", id);
    check(
      ["payable", "partial", "settled"].includes(p.status) &&
        BigInt(p.summary.reserve) > 0n,
    );
    check(
      !(await table("requests").findOne(
        {
          period: id,
          kind: "reserve",
          status: { $nin: ["failed", "cancelled"] },
        },
        t.opts(),
      )),
      "سهم دوره یک‌بار قابل تخصیص است.",
    );
    return {
      id: await t.add("requests", t.tx, {
        kind: "reserve",
        period: id,
        status: "proposed",
        amount: p.summary.reserve,
      }),
    };
  }
  const req = await t.need("requests", id);
  if (t.op === "scm.confirm") return confirm(t, req, transfer.parse(body));
  target.parse(body);
  if (t.op === "scm.cancel" || t.op === "scm.fail")
    return withdraw(t, req, t.op === "scm.fail");
  check(
    req.kind !== "genesis" &&
      flags()[req.kind as "conversion" | "redemption" | "reserve"],
  );
  permit(t.uid, "scmApprove");
  t.independent(req.by);
  if (t.op === "scm.approve") {
    check(["proposed", "reserved", "locked"].includes(req.status));
    await t.edit("requests", id, {
      status: "approved",
      approval: t.tx,
      approvedBy: t.uid,
    });
    return;
  }
  check(
    t.op === "scm.process" && req.status === "approved" && !r.processing,
    "ابتدا انتقال در حال پردازش را تعیین تکلیف کنید.",
  );
  if (req.kind !== "reserve") {
    const current = valuation(v);
    const valid =
      current && req.price
        ? BigInt(current.numerator) * BigInt(req.price.denominator) ===
          BigInt(current.denominator) * BigInt(req.price.numerator)
        : !current && !req.price;
    check(
      valid,
      "نرخ تغییر کرده است. درخواست را لغو کنید و با رضایت جدید ادامه دهید.",
    );
  }
  // Serialize verified cash changes while an external payment is in flight.
  await t.edit("treasury", "SCM", { processing: id });
  await t.edit("requests", id, {
    status: "processing",
    processingAt: t.at,
    processingBy: t.uid,
  });
}
export async function balances(t: Tx, period?: string) {
  if (!flags().scm) return null;
  const vdoc = await t.get("treasury", "SCM");
  const v = vdoc ? decode(vdoc) : null;
  const finance = rights(t.uid).some((p) =>
    ["reserve", "audit", "pay"].includes(p),
  );
  const requests = await table("requests")
    .find(finance ? {} : { member: t.uid }, t.opts())
    .sort({ at: -1 })
    .limit(250)
    .toArray();
  const prices = await table("prices")
    .find({}, { ...t.opts(), projection: { reference: 0, by: 0, reason: 0 } })
    .sort({ at: -1 })
    .limit(5000)
    .toArray();
  const w = await wallet(t, t.uid);
  const preference = await table("preferences").findOne(
    { member: t.uid },
    { ...t.opts(), sort: { at: -1 } },
  );
  const price = v && valuation(v);
  const value = price
    ? ((BigInt(w.active) + BigInt(w.locked)) * BigInt(price.numerator)) /
      (BigInt(price.denominator) * 1000000n)
    : null;
  const latestCheck = await table("checks").findOne(
    {},
    { ...t.opts(), sort: { at: -1 } },
  );
  const pending = await table("requests")
    .find({ status: "processing" }, t.opts())
    .toArray();
  const committed = sum(
    pending.filter((q) => q.kind === "redemption").map((q) => BigInt(q.amount)),
  );
  let flow;
  if (v && finance) {
    const [totals] = await table("journal")
      .aggregate(
        [
          {
            $match: {
              asset: "TOMAN",
              $or: [{ debit: "scmCash" }, { credit: "scmCash" }],
            },
          },
          {
            $group: {
              _id: null,
              deposits: {
                $sum: {
                  $cond: [
                    { $eq: ["$debit", "scmCash"] },
                    { $toDecimal: "$amount" },
                    0,
                  ],
                },
              },
              outflows: {
                $sum: {
                  $cond: [
                    { $eq: ["$credit", "scmCash"] },
                    { $toDecimal: "$amount" },
                    0,
                  ],
                },
              },
              backed: {
                $sum: {
                  $cond: [
                    { $eq: ["$credit", "redemptionPayable"] },
                    { $toDecimal: "$amount" },
                    0,
                  ],
                },
              },
            },
          },
        ],
        t.opts(),
      )
      .toArray();
    const outflows = BigInt(totals?.outflows?.toString() || "0");
    const liability = BigInt(totals?.backed?.toString() || "0") - outflows;
    flow = {
      deposits: totals?.deposits?.toString() || "0",
      outflows,
      liability,
      coverage: coverage(v.cash, liability),
      pending: await table("requests").countDocuments(
        {
          kind: "redemption",
          status: { $in: ["locked", "approved", "processing"] },
        },
        t.opts(),
      ),
    };
  }
  const transactions = await table("journal")
    .find({ member: t.uid, asset: "MICRO_SCM" }, t.opts())
    .sort({ at: -1 })
    .limit(250)
    .toArray();
  return {
    flow,
    distribution:
      v && (finance || flags().wallet)
        ? await distribution(t, finance, period)
        : undefined,
    configured: !!consent() && (!vdoc || vdoc.policyHash === hash(consent())),
    total: supply,
    price,
    v,
    requests,
    prices,
    committed,
    free: v ? v.cash - committed : 0n,
    check: latestCheck?.ok,
    checkedAt: latestCheck?.at,
    wallet: flags().wallet
      ? {
          ...w,
          transactions,
          value,
          change: value === null ? null : value - BigInt(w.cost),
          percent: preference?.percent || "0",
        }
      : null,
  };
}
