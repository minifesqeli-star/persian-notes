import type { PurchaseAggregateV2 } from "./purchaseAggregateV2";
import type { CapacityHold, CapacityState } from "./capacityV2";
import type { OrderServiceV2 } from "./orderServiceV2";

export type PurchaseHeader = Readonly<{
  version:number; capacityVersion:number; policyVersion:string;
  coaches:CapacityState["coaches"]; orderCount:number; holdCount:number;
}>;
const check = (v:unknown, message:string)=>{if(!v) throw Error(message);};
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function validVersion(value:number) { return Number.isSafeInteger(value)&&value>=0; }

export function joinPurchasePartitions(header:PurchaseHeader, orders:readonly OrderServiceV2[], holds:readonly CapacityHold[]): PurchaseAggregateV2 {
  check(validVersion(header.version)&&validVersion(header.capacityVersion)&&header.capacityVersion<=header.version,"INVALID_PARTITION_VERSION");
  check(header.orderCount===orders.length&&header.holdCount===holds.length&&orders.length===holds.length,"PARTITION_COUNT_MISMATCH");
  const orderIds=new Set(orders.map(o=>o.id));
  const quoteIds=new Set(orders.map(o=>o.quote.id));
  const holdIds=new Set(holds.map(h=>h.id));
  check(orderIds.size===orders.length&&quoteIds.size===orders.length&&holdIds.size===holds.length,"DUPLICATE_PARTITION_RECORD");
  const byHold=new Map(holds.map(h=>[h.id,h]));
  const referenced=new Set<string>();
  for (const order of orders) {
    const hold=byHold.get(order.reservation.id);
    check(hold&&hold.orderId===order.id&&hold.studentId===order.studentId&&hold.field===order.quote.field&&!referenced.has(hold.id),"PARTITION_LINK_MISMATCH");
    referenced.add(order.reservation.id);
  }
  return {version:header.version, orders:[...orders],
    capacity:{version:header.capacityVersion,policyVersion:header.policyVersion,coaches:header.coaches,holds:[...holds]}};
}
export function splitPurchasePartitions(state:PurchaseAggregateV2) {
  const header:PurchaseHeader={version:state.version,capacityVersion:state.capacity.version,
    policyVersion:state.capacity.policyVersion,coaches:state.capacity.coaches,orderCount:state.orders.length,holdCount:state.capacity.holds.length};
  // Validate referential integrity before any write is constructed.
  joinPurchasePartitions(header,state.orders,state.capacity.holds);
  return {header,orders:state.orders,holds:state.capacity.holds};
}
function changed<T extends {id:string}>(before:readonly T[],after:readonly T[]) {
  const old=new Map(before.map(x=>[x.id,x]));
  const next=new Set(after.map(x=>x.id));
  check(before.every(x=>next.has(x.id)),"PURCHASE_HISTORY_REMOVAL_NOT_ALLOWED");
  return after.filter(x=>!old.has(x.id)||!same(old.get(x.id),x));
}
export function purchasePartitionDelta(before:PurchaseAggregateV2,after:PurchaseAggregateV2) {
  const previous=splitPurchasePartitions(before),next=splitPurchasePartitions(after);
  check(next.header.version===previous.header.version+1,"INVALID_PARTITION_VERSION");
  check(next.header.capacityVersion===previous.header.capacityVersion||next.header.capacityVersion===previous.header.capacityVersion+1,"INVALID_CAPACITY_VERSION");
  check(next.header.policyVersion===previous.header.policyVersion&&same(next.header.coaches,previous.header.coaches),"POLICY_CHANGE_REQUIRES_SEPARATE_APPROVAL");
  const orders=changed(previous.orders,next.orders),holds=changed(previous.holds,next.holds);
  check(holds.length===0?next.header.capacityVersion===previous.header.capacityVersion:next.header.capacityVersion===previous.header.capacityVersion+1,"CAPACITY_CHANGE_VERSION_MISMATCH");
  return {header:next.header,orders,holds};
}
