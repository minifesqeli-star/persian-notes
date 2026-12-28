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
  firstMonth?: number|null;
  share: number;
  days: number;
  enabled: boolean;
};
export type Order = {
  kind?:string;
  upgradeState?:string;
  upgradeCycleId?:string;
  upgradeFrom?:Tier;
  paymentState?: string;
  retryExpiredAt?:string;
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
  bankRef?: string;
};
export function paymentReferences(o: Order): [string, string][] {
  if (!o.paid) return [];
  const rows: [string, string][] = [];
  if (o.ref?.startsWith("zibal_"))
    rows.push(["کد پیگیری زیبال", o.ref.slice(6)]);
  const bank =
    o.bankRef || (o.ref?.startsWith("zp_") || o.ref?.startsWith("zb_") ? o.ref.slice(3) : undefined);
  if (bank) rows.push(["شمارهٔ مرجع بانک", bank]);
  return rows;
}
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
  o.paymentState==="duplicate-review"?"پرداخت اضافه؛ بررسی بازگشت وجه":(o.paymentState==="expired"||o.retryExpiredAt&&o.paymentState!=="failed")&&!o.paid?"منقضی؛ پرداخت تأیید نشده":
  o.kind==="upgrade"&&o.upgradeState==="review"?"ارتقا نیازمند بررسی":!o.paid
    ? o.paymentState === "failed"
      ? "ناموفق"
      : o.paymentState === "verifying" || o.paymentState === "checking"
        ? "در حال بررسی"
        : "در انتظار پرداخت"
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
    if (o.paid&&o.upgradeState!=="review"&&o.paymentState!=="duplicate-review") {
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
