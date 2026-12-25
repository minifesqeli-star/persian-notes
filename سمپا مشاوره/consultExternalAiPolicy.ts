import { z } from "zod";

// Deployment policy is read-only evidence from a verified operator, not user input.
// The current local features do not require or request any external provider.
const ref = z.string().trim().min(6).max(240);
const policySchema = z.object({
  version: ref,
  provider: z.literal("openai"),
  environment: z.enum(["production", "test", "staging"]),
  providerTermsReview: ref, supportedRegionReview: ref, legalReview: ref,
  privacyReview: ref, adultEligibilityProcessReview: ref, ownerApproval: ref,
  expiresAt: z.string().datetime(),
}).strict();
export type ExternalAiPolicy = z.infer<typeof policySchema>;
export function readExternalAiPolicy(raw: string | undefined, mode: ExternalAiPolicy["environment"], now: number) {
  let parsed: unknown;
  try { parsed = JSON.parse(raw || "null"); } catch { return null; }
  const result = policySchema.safeParse(parsed);
  if (!result.success || result.data.environment !== mode || !Number.isFinite(now) ||
    Date.parse(result.data.expiresAt) <= now) return null;
  return result.data;
}
export function externalAiSubjectEligible(policy: ExternalAiPolicy | null, evidence: unknown, now: number) {
  if (!policy || !evidence || typeof evidence !== "object" || !Number.isFinite(now)) return false;
  if (Date.parse(policy.expiresAt) <= now) return false;
  const e = evidence as Record<string, unknown>;
  // No birthdate/documents requested in this stage. No client setter exists.
  return e.policyVersion === policy.version && e.adultVerified === true &&
    e.regionEligible === true && typeof e.reviewRef === "string" && e.reviewRef.trim().length >= 6 &&
    e.expiresAt instanceof Date && Number.isFinite(e.expiresAt.valueOf()) && e.expiresAt.valueOf() > now;
}
