/** Public plan names are independent of stable internal billing tier keys. */
export const PLAN_NAMES = {base:"همراه پایه",smart:"همراه آزمون",all:"همراه نزدیک"} as const;
export type PlanKey=keyof typeof PLAN_NAMES;
const byLevel={1:"base",2:"smart",3:"all"} as const;
export function planNameForLevel(level:number) {
  if(level===0)return "بدون اشتراک فعال";
  if(level===1||level===2||level===3)return PLAN_NAMES[byLevel[level]];
  return "سطح دسترسی نامشخص";
}
/** Only show the expiry of a verified active order matching the server's
 * entitlement tier. A different tier or linked access is not expiry evidence. */
export function orderMatchingLevel<T extends {paid:boolean;tier:string;until?:string}>(orders:readonly T[],level:number,now:number) {
  if(level!==1&&level!==2&&level!==3)return undefined;
  return orders.filter(o=>o.paid===true&&o.tier===byLevel[level]&&!!o.until&&Date.parse(o.until)>now)
    .sort((a,b)=>Date.parse(b.until!)-Date.parse(a.until!))[0];
}
