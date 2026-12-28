// A read-only legacy capacity estimate, not a reservation or permission to sell.
// Legacy records do not contain approved per-field limits or valid reservations.
export type CapacityCoach = {
  uid: string;
  active: boolean;
  capacity: number;
  publicEligible?: boolean;
};
export type CapacityCase = { coach: string; student: string };
export type RegisteredCapacity = {
  eligibleRecordedCoaches: number;
  nominalRemaining: number;
  unverifiedActiveCoaches: number;
  readyForSale: false;
};
export function summarizeRegisteredCapacity(
  coaches: readonly CapacityCoach[], cases: readonly CapacityCase[],
): RegisteredCapacity {
  const occupied = new Map<string, Set<string>>();
  for (const row of cases) {
    if (!row.coach || !row.student) continue;
    if (!occupied.has(row.coach)) occupied.set(row.coach, new Set());
    occupied.get(row.coach)!.add(row.student);
  }
  // Duplicate coach records make the estimate unreliable; exclude them.
  const counts = new Map<string, number>();
  for (const coach of coaches) counts.set(coach.uid, (counts.get(coach.uid) || 0) + 1);
  let eligibleRecordedCoaches = 0, nominalRemaining = 0, unverifiedActiveCoaches = 0;
  for (const coach of coaches) {
    if (!coach.active) continue;
    if (
      !coach.uid || counts.get(coach.uid) !== 1 || coach.publicEligible !== true ||
      !Number.isSafeInteger(coach.capacity) || coach.capacity < 1 || coach.capacity > 500
    ) {
      unverifiedActiveCoaches++;
      continue;
    }
    eligibleRecordedCoaches++;
    nominalRemaining += Math.max(0, coach.capacity - (occupied.get(coach.uid)?.size || 0));
  }
  return { eligibleRecordedCoaches, nominalRemaining, unverifiedActiveCoaches, readyForSale: false };
}
