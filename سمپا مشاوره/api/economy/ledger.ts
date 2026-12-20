import { Tx, check } from "./store";
export function wire<T>(obj: T): any {
  return JSON.parse(
    JSON.stringify(obj, (_, v) => (typeof v === "bigint" ? String(v) : v)),
  );
}
export async function post(
  t: Tx,
  period: string,
  ref: string,
  debit: string,
  credit: string,
  amount: bigint,
  member = "",
  asset: "TOMAN" | "MICRO_SCM" = "TOMAN",
  approval = t.tx,
  reversal = "",
) {
  if (!amount) return;
  check(amount > 0n && debit !== credit);
  return t.add("journal", t.tx + ":" + t.index++, {
    tx: t.tx,
    period,
    ref,
    debit,
    credit,
    amount: String(amount),
    asset,
    member,
    approval,
    reversal,
    op: t.op,
    reason: t.reason,
  });
}
