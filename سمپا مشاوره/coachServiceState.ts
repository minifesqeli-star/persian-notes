// Coach roster is a read model only. Existing billing and authorization remain
// unchanged until the owner approves service eligibility and migration gates.
export type CoachServiceState = "active" | "limited" | "archived" | "review";
export function describeCoachService(input: {
  closed?: boolean;
  accountPresent: boolean;
  accountBlocked: boolean;
  profileComplete: boolean;
  currentTiers: readonly unknown[];
  linkedEntitlement: boolean;
}): CoachServiceState {
  if (input.closed) return "archived";
  if (!input.accountPresent || input.accountBlocked) return "review";
  if (input.linkedEntitlement || input.currentTiers.some((tier) => tier === "base" || tier === "smart" || tier === "all"))
    return input.profileComplete ? "active" : "review";
  if (input.currentTiers.length) return "review";
  return "limited";
}
export const coachServiceLabels: Record<CoachServiceState, string> = {
  active: "دوره فعال",
  limited: "بدون دوره فعال",
  archived: "بایگانی",
  review: "نیازمند بررسی مدیریت",
};
// During incremental deployment an older API has no state; preserve its roster.
export const isWorkingCoachCase = (state?: CoachServiceState) => state === undefined || state === "active";
