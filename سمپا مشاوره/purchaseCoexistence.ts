import type {readStudentPurchase} from "./purchaseReadModel";

export type LegacyServiceSnapshot={state:"not-present"|"active"|"expired"|"unknown"};
type V2View=ReturnType<typeof readStudentPurchase>;
/**
 * A read-only rollout decision. Legacy entitlement is supplied by its
 * existing approved authority, not inferred from payment records here.
 * The rollout switch controls starting NEW V2 orders only; existing
 * records/rights are never deleted or rewritten by this model.
 */
export function purchaseCoexistence(input:{legacy:LegacyServiceSnapshot;v2:V2View;newV2OrdersEnabled:boolean}) {
  const {legacy,v2}=input;
  const legacyActive=legacy.state==="active";
  const v2Active=v2.result==="ready"&&v2.journey?.state==="active";
  const unknown=legacy.state==="unknown"||v2.result==="conflict";
  const overlap=legacyActive&&v2Active;
  return {
    existingAccess:legacyActive?"legacy-existing" as const:v2Active?"v2-existing" as const:"none" as const,
    // Preserve the existing legacy service if duplicate entitlement evidence
    // needs support review; never stack the two or auto-revoke either.
    needsReview:unknown||overlap,
    showV2Order:v2.result==="conflict"||v2.order!==null,
    allowNewV2Purchase:input.newV2OrdersEnabled&&!unknown&&!overlap&&!legacyActive&&v2.newPurchaseAllowed,
    legacyPreserved:legacyActive,
    v2ActivePreserved:v2Active,
    autoMigration:false as const,
  };
}
