import { z } from "zod";
import { supply, micro } from "./math";
import { rates } from "./rates";

const proof = z.string().trim().min(6).max(500);
const approval = z.object({
  legal: proof, accounting: proof, ownerApproval: proof, genesisAuthorization: proof,
  reserveOwnership: proof, redemptionTerms: proof, unallocated: z.literal("segregated"),
  valuation: z.literal("onProcessing"), initialToman: z.string().regex(/^[1-9]\d{0,16}$/),
  environment: z.enum(["production", "test", "staging"]),
}).strict();
// Invalid or incomplete deployment configuration must remain disabled,
// not crash the read-only finance screen or accidentally initialize a wallet.
export function readScmApproval(raw: string | undefined, mode: "production" | "test" | "staging") {
  let parsed: unknown;
  try { parsed = JSON.parse(raw || "null"); } catch { return null; }
  const result = approval.safeParse(parsed);
  return result.success && result.data.environment === mode ? result.data : null;
}
export function referenceRatebookReadiness() {
  return {
    totalWholeScm: String(supply / micro),
    referenceCount: rates.length,
    referencePointSum: String(rates.reduce((total, rate) => total + BigInt(rate.cp), 0n)),
    unitsPending: rates.filter((rate) => rate.unit === "pending").length,
  };
}
