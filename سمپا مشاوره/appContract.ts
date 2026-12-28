// Stable native-consumer discovery contract. Hints are not permissions:
// every actual operation must continue to be checked by its existing server route.
export const APP_CONTRACT_VERSION = 1 as const;
export type AppSurface = "student" | "coach" | "management";
export function appContract(input: {
  managementRole: boolean; activeCoach: boolean; hasProfile: boolean; closed: boolean;
  serviceLevel?: number; serverAt: string;
}) {
  const role: AppSurface = input.activeCoach ? "coach" : "student";
  const surfaces: AppSurface[] = [role];
  if (input.managementRole) surfaces.push("management");
  const accountState = input.activeCoach ? "coach-roster"
    : input.closed ? "archived"
      : !input.hasProfile ? "registered"
        : input.serviceLevel === undefined ? "service-unknown"
          : input.serviceLevel > 0 ? "service-active" : "service-limited";
  return {
    contractVersion: APP_CONTRACT_VERSION,
    serverAt: input.serverAt,
    language: "fa-IR",
    direction: "rtl",
    surfaceHints: surfaces,
    accountState,
    // These are UX hints only; no client-supplied state grants access.
    studentServiceTier: !input.activeCoach && typeof input.serviceLevel === "number" &&
      Number.isInteger(input.serviceLevel) && input.serviceLevel >= 0 && input.serviceLevel <= 3 ? input.serviceLevel : null,
    managementRequiresServerFactor: true,
    localStudyAnalysis: true,
    localPlanSuggestion: true,
    externalAiRequiresSeparateEligibility: true,
    purchaseFirstV2Live: false,
  } as const;
}
