import { blocksNewPurchase, type PurchaseAggregateV2 } from "./purchaseAggregateV2";
import { purchaseJourney } from "./purchaseJourney";
import { readServiceV2 } from "./orderServiceV2";

// A minimal read model for a future staged authenticated adapter, not an
// endpoint. The adapter must supply the already authenticated student ID.
export function readStudentPurchase(state:PurchaseAggregateV2, studentId:string, now:number) {
  if(!studentId.trim() || !Number.isSafeInteger(now) || now<0) throw Error("INVALID_STUDENT_PURCHASE_SCOPE");
  const own=state.orders.filter(o=>o.studentId===studentId);
  const unresolved=own.filter(o=>blocksNewPurchase(o,now));
  if(unresolved.length>1) return {
    result:"conflict" as const, newPurchaseAllowed:false, order:null, journey:null,
    message:"چند سفارش بررسی‌نشده وجود دارد. برای جلوگیری از خرید تکراری با پشتیبانی پیگیری کن.",
  };
  // An outstanding order takes precedence over all completed history.
  const current=unresolved[0] ?? own.filter(o=>!o.duplicatePaymentOf).sort((a,b)=>b.createdAt-a.createdAt || a.id.localeCompare(b.id))[0] ?? own[0];
  return {
    result:"ready" as const,
    newPurchaseAllowed:unresolved.length===0,
    order:current ? {
      id:current.id, tier:current.quote.tier, state:readServiceV2(current,now).state,
      ...(current.activation ? { startsAt:current.activation.startsAt, endsAt:current.activation.endsAt } : {}),
    } : null,
    journey:purchaseJourney(current,now), message:null,
  };
}
