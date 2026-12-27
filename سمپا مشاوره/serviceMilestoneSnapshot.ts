type ExistingOrder = { _id: string; student: string; amount: number; paid: boolean; at: string;kind?:string };
/** Observed positive payments, not inferred renewals or campaign attribution. */
export function repeatPositivePurchases(roster: readonly string[], orders: readonly ExistingOrder[], now: number) {
  const known=new Set(roster), byStudent=new Map<string,Set<string>>();
  for (const o of orders) {
    if (!known.has(o.student) || o.kind==="upgrade" || !o._id || o.paid!==true || !Number.isSafeInteger(o.amount) || o.amount<=0 ||
        !Number.isFinite(Date.parse(o.at)) || Date.parse(o.at)>now) continue;
    if(!byStudent.has(o.student))byStudent.set(o.student,new Set());
    byStudent.get(o.student)!.add(o._id);
  }
  return [...byStudent.values()].filter(ids=>ids.size>=2).length;
}
