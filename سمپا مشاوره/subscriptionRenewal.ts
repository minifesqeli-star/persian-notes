
import type { PlanKey } from "./planIdentity";
export const DAY_MS=86_400_000;
export const RENEWAL_LEAD_DAYS=5;
export type RenewalDue={cycleId:string;tier:PlanKey;issuedAt:number;dueAt:number;amountToman:number;periodDays:number;status:"upcoming"|"available";priceChanged?:boolean};
export type SubscriptionSummary={endsAt:number;remainingDays:number};
export function remainingDays(endsAt:number,now:number) {
  return Number.isSafeInteger(endsAt)&&endsAt>0&&Number.isSafeInteger(now)&&now>=0?Math.max(0,Math.ceil((endsAt-now)/DAY_MS)):null;
}
export function renewalWindow(endsAt:number,now:number) {
  const days=remainingDays(endsAt,now);
  return days!==null&&days>0&&endsAt-now<=RENEWAL_LEAD_DAYS*DAY_MS;
}
export function knownRenewalOffer(value:unknown,expectedTier:PlanKey,v2:boolean) {
  const offer=value&&typeof value==="object"?value as {tier?:unknown;amount?:unknown;days?:unknown;enabled?:unknown}:undefined;
  return !!offer&&offer.tier===expectedTier&&offer.enabled===true&&typeof offer.amount==="number"&&Number.isSafeInteger(offer.amount)&&offer.amount>0&&offer.amount<=1_000_000_000&&typeof offer.days==="number"&&Number.isSafeInteger(offer.days)&&offer.days>=1&&offer.days<=366&&(!v2||offer.days===30);
}
