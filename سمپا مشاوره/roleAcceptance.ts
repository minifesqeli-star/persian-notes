/** Offline acceptance checklist. It consumes reviewer attestations, never
 * credentials or live session data and cannot grant access. */
export const roleAcceptanceGates = [
  "unique-credentials-rotated",
  "admin-mfa-reviewed",
  "coach-mfa-reviewed",
  "secure-recovery-reviewed",
  "session-end-reviewed",
  "synthetic-role-matrix-passed",
  "sensitive-action-audit-reviewed",
] as const;
type Gate=typeof roleAcceptanceGates[number];
type Attestation={gate:Gate; candidateCommit:string; environment:"staging"; verified:boolean; reviewReference:string};
export function roleAcceptance(candidateCommit:string, evidence:readonly Attestation[]) {
  const validCommit=/^[0-9a-f]{40}$/i.test(candidateCommit);
  const missing=roleAcceptanceGates.filter(gate=> !validCommit || evidence.filter(row=>row.gate===gate).length!==1 ||
    !evidence.some(row=>row.gate===gate && row.candidateCommit===candidateCommit && row.environment==="staging" &&
      row.verified===true && typeof row.reviewReference==="string" &&
      /^[A-Za-z0-9_-]{6,80}$/.test(row.reviewReference)));
  return {missing, checklistComplete:missing.length===0, releaseApproved:false as const};
}
