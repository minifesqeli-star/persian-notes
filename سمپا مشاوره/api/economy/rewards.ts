import { distribute, min, sum, supply } from "../../economy/math";
import { genesis } from "../../economy/coin";
import { encode, decode, wallet } from "./treasury";
import { post } from "./ledger";
import { Tx, Row, check, rights } from "./store";

// Performance holds use the existing reserved bucket, never the cash-backed redemption balances.
export async function provision(t: Tx) {
  const vault = await t.get("treasury", "SCM");
  if (vault) {
    decode(vault);
    check(
      !vault.processing && !BigInt(vault.reserved) && !BigInt(vault.locked),
      "ابتدا درخواست‌های قبلی خزانه را تعیین تکلیف کنید.",
    );
    return;
  }
  await t.add("treasury", "SCM", {
    ...encode(genesis()),
    policyHash: "internal-v2",
    performance: "0",
  });
  await post(t, "", t.tx, "frozen", "fixedSupply", supply, "", "MICRO_SCM");
}
export async function allocateRewards(t: Tx, p: Row) {
  const tasks = await t.list("tasks", { period: p._id, status: "approved" });
  const vault = await t.need("treasury", "SCM"),
    v = decode(vault);
  const pool = v.frozen + BigInt(vault.performance ?? 0);
  const weights: Record<string, bigint> = {};
  for (const a of tasks) {
    check(
      a.performed >= p.start && a.performed < p.end,
      "فعالیت خارج از دوره است.",
    );
    for (const m of a.participants) {
      check(rights(m).includes("advise"), "عضو باید نقش مشاور داشته باشد.");
      weights[a._id + ":" + m] = a.frozen ? 0n : BigInt(a.allocated[m]);
    }
  }
  const total = sum(Object.values(weights));
  check(!total || pool > 0n, "موجودی آزاد خزانه کافی نیست.");
  const parts = distribute(min(total, pool), weights);
  const balances: Record<string, bigint> = {};
  for (const a of tasks) {
    const earned: Record<string, string> = {};
    for (const m of a.participants) {
      const n = parts[a._id + ":" + m] ?? 0n,
        delta = n - BigInt(a.scm?.[m] ?? 0);
      earned[m] = String(n);
      balances[m] = (balances[m] ?? 0n) + n;
      if (delta)
        await post(
          t,
          p._id,
          a._id + ":" + m,
          delta > 0n ? "reserved" : "frozen",
          delta > 0n ? "frozen" : "reserved",
          delta > 0n ? delta : -delta,
          m,
          "MICRO_SCM",
        );
    }
    await t.edit("tasks", a._id, { scm: earned });
  }
  const reserved = sum(Object.values(balances));
  check(v.reserved === BigInt(vault.performance ?? 0));
  await t.edit("treasury", "SCM", {
    ...encode({ ...v, frozen: pool - reserved, reserved }),
    performance: String(reserved),
  });
  for (const [member, amount] of Object.entries(balances)) {
    const w = await wallet(t, member);
    if (await t.get("wallets", member))
      await t.edit("wallets", member, { performance: String(amount) });
    else await t.add("wallets", member, { ...w, performance: String(amount) });
  }
}
export async function freezePaid(t: Tx, p: Row, s: Row) {
  const row = await t.need("treasury", "SCM"),
    v = decode(row),
    amount = BigInt(s.units);
  const w = await t.need("wallets", s.member);
  check(
    amount > 0n && amount === BigInt(w.performance) && amount <= v.reserved,
  );
  await t.edit("wallets", s.member, {
    performance: "0",
    returned: String(BigInt(w.returned ?? 0) + amount),
  });
  await t.edit("treasury", "SCM", {
    ...encode({
      ...v,
      reserved: v.reserved - amount,
      frozen: v.frozen + amount,
    }),
    performance: String(v.reserved - amount),
  });
  await post(
    t,
    p._id,
    s._id,
    "frozen",
    "reserved",
    amount,
    s.member,
    "MICRO_SCM",
  );
}
