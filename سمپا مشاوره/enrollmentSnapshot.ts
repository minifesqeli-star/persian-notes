import type { LifecycleStatus } from "./studentLifecycle";
type SnapshotRow = {
  student: string;
  profile?: { profileComplete?: boolean };
  lifecycle: { status: LifecycleStatus; billing: { status: string } };
};
type SnapshotOrder = { student: string; paid: boolean; amount: number;kind?:string };
/** Read-only current cohort counts; this is not a conversion rate or attribution report. */
export function enrollmentSnapshot(rows: readonly SnapshotRow[], orders: readonly SnapshotOrder[]) {
  const people = [...new Map(rows.map((row) => [row.student,row])).values()];
  const known = new Set(people.map((row)=>row.student));
  const paidEver = new Set(orders.filter((o)=>known.has(o.student)&&o.kind!=="upgrade"&&o.paid===true&&Number.isFinite(o.amount)&&o.amount>0).map(o=>o.student));
  const activeAccess = people.filter(row => row.lifecycle.status==="active");
  return {
    accountsAndCases: people.length,
    everPaid: paidEver.size,
    completeProfiles: people.filter(row=>row.profile?.profileComplete===true).length,
    activePaidService: activeAccess.filter(row=>row.lifecycle.billing.status==="active-paid").length,
    activeGrantedService: activeAccess.filter(row=>row.lifecycle.billing.status==="active-grant").length,
    waitingProfile: people.filter(row=>row.lifecycle.status==="paid-profile-pending").length,
    waitingCoach: people.filter(row=>row.lifecycle.status==="subscribed-awaiting-counselor").length,
  };
}
