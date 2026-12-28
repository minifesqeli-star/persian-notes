import { normalize, orderState, totals, type Order, tiers } from "./adminData";

export const requested = "درخواست تسویه",
  available = "قابل درخواست",
  paid = "تسویه‌شده";
export const awaiting = (o: Order) => o.paid && o.payout > 0 && !o.settled;
export const settlementState = (o: Order) =>
  awaiting(o) ? (o.requested ? requested : available) : orderState(o);
export function summarize(rows: Order[]) {
  const sums = totals(rows);
  const queue = rows.filter((o) => awaiting(o) && o.requested);
  const pending = totals(queue).due;
  return {
    ...sums,
    settled: sums.payout - sums.due,
    available: sums.due - pending,
    pending,
    requests: queue.length,
    count: rows.filter((o) => o.paid && o.amount > 0&&o.upgradeState!=="review"&&o.paymentState!=="duplicate-review").length,
  };
}
export function filterOrders(
  rows: Order[],
  opts: {
    settlement: boolean;
    status: string;
    query: string;
    days: number;
    student: (id: string) => string;
    coach: (id: string) => string;
  },
) {
  const { settlement, status, days, query, student, coach } = opts;
  const since = Date.now() - days * 86400000;
  const key = normalize(query);
  return rows.filter((o) => {
    if (settlement && (!o.paid || !o.payout)) return false;
    if (days && Date.parse(o.at) < since) return false;
    if (
      status &&
      !(status === "تسویه‌نشده" ? awaiting(o) : settlementState(o) === status)
    )
      return false;
    return (
      !key ||
      normalize(
        [
          student(o.student),
          o.student,
          coach(o.coach),
          tiers[o.tier],
          { base: "پایه", smart: "هوشمند", all: "جامع" }[o.tier],
          o.ref,
          o.bankRef,
          o.receipt,
          o.number,
          o._id,
        ].join(" "),
      ).includes(key)
    );
  });
}
