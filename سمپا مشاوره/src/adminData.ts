import type { Student, Coach } from "./types";
import { PLAN_NAMES } from "../planIdentity";
import type { RegisteredAccount } from "../studentLifecycle";
export type AdminStudent = Student & {
  profileComplete?: boolean;
  accountPresent?: boolean;
  accountBlocked?: boolean;
  registeredAt?: string;
};
export const tiers = PLAN_NAMES;
export type Tier = keyof typeof tiers;
export type Offer = {
  tier: Tier;
  amount: number;
  share: number;
  days: number;
  enabled: boolean;
};
export type Order = {
  coupon?: string;
  requested?: string;
  installments?: number;
  _id: string;
  student: string;
  coach: string;
  number: string;
  tier: Tier;
  amount: number;
  payout: number;
  at: string;
  paid: boolean;
  until?: string;
  settled?: string;
  receipt?: string;
  ref?: string;
};
export type AdminData = {
  cases: AdminStudent[];
  registeredAccounts?: RegisteredAccount[];
  publishedPlanCases?: number | null;
  coaches: Coach[];
  orders: Order[];
  offers: Offer[];
  stats: number[];
};
export const orderState = (o: Order) =>
  !o.paid
    ? "در انتظار پرداخت"
    : !o.amount
      ? "رایگان"
      : o.settled || !o.payout
        ? "تسویه‌شده"
        : "در انتظار تسویه";
export const date = (v: string) =>
  new Date(v).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" });
export function totals(orders: Order[]) {
  let income = 0,
    payout = 0,
    due = 0;
  for (const o of orders)
    if (o.paid) {
      income += o.amount;
      payout += o.payout;
      if (!o.settled) due += o.payout;
    }
  return { income, payout, due, net: income - payout };
}
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\s‌]/g, "")
    .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)));
export function csv(rows: (string | number)[][]) {
  return (
    "\ufeff" +
    rows
      .map((row) =>
        row
          .map((cell) => {
            const s = String(cell).replaceAll('"', '""');
            return (
              '"' + (/^[\s\u0000-\u001F]*[=+@-]/.test(s) ? "'" : "") + s + '"'
            );
          })
          .join(","),
      )
      .join("\r\n")
  );
}
