import { describeDistribution } from "../../economy/distribution";
import { members, table, type Tx } from "./store";

export async function distribution(t: Tx, detailed: boolean, period?: string) {
  const roster = Object.keys(members());
  const empty = () => new Map(roster.map((id) => [id, 0n]));
  const lifetime = empty();
  const wallets = await table("wallets")
    .find({}, { ...t.opts(), projection: { received: 1 } })
    .toArray();
  for (const w of wallets) {
    const received = BigInt(w.received ?? 0);
    if (received) lifetime.set(w._id, received);
  }
  const all = describeDistribution(lifetime, t.uid, detailed);
  if (!period) return { all };

  // Attribute a confirmed release to its payroll period. Returning a cancelled
  // reservation to frozen supply and redeeming a coin are not new earnings.
  const earned = empty();
  const entries = table("journal").find(
    {
      period,
      asset: "MICRO_SCM",
      credit: "reserved",
      op: "scm.confirm",
    },
    { ...t.opts(), projection: { member: 1, amount: 1, debit: 1, _id: 0 } },
  );
  for await (const row of entries) {
    if (!row.member || row.debit !== "active:" + row.member) continue;
    earned.set(row.member, (earned.get(row.member) ?? 0n) + BigInt(row.amount));
  }
  return { all, period: describeDistribution(earned, t.uid, detailed) };
}
