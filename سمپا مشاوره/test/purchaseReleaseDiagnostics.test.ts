import {test} from "node:test";
import assert from "node:assert/strict";
import {inspectPurchaseRelease} from "../api/purchaseReleaseDiagnostics";
import {assembleV2Contract,ownerPolicyV2Digest,type LegalReleaseEvidence} from "../api/legalReleasePolicy";
const now=Date.now();
const supplier={name:"Fixture supplier",publicBusinessAddress:"Fixture public address",publicContact:"fixture-public-contact"};
const terms=assembleV2Contract(supplier);
const evidence:LegalReleaseEvidence={supplier,policyDigest:ownerPolicyV2Digest,approvedPublicAddressRef:"fixture-address",legalReview:{ref:"private fixture reference",reviewedDigest:terms.contentDigest,approvedAt:now-1},operationalReadiness:{ref:"fixture-operational",policyDigest:ownerPolicyV2Digest,verifiedAt:now-1},effectiveAt:now-1,expiresAt:now+1};
const base={now:()=>now,releaseEvidence:()=>evidence,tariffApproval:()=>"fixture",newOrdersEnabled:()=>true,provider:()=>({}),transactionReady:async()=>true};
test("purchase release diagnostics shares same gate and returns checked reasons only",async()=>{
 const entered=await inspectPurchaseRelease(base,true);
 assert.equal(entered.available,true);
 assert.equal(entered.terms?.contentDigest,terms.contentDigest);
 assert.deepEqual(entered.blockers,[]);
 const blocked={...base,newOrdersEnabled:()=>false,provider:()=>undefined,tariffApproval:()=>undefined,transactionReady:async()=>false,releaseEvidence:()=>undefined};
 const quick=await inspectPurchaseRelease(blocked);assert.deepEqual(quick.blockers,["NEW_ORDERS_DISABLED"]);assert.equal(quick.terms,undefined);
 const full=await inspectPurchaseRelease(blocked,true);assert.deepEqual(full.blockers,["NEW_ORDERS_DISABLED","BOUND_PROVIDER_UNAVAILABLE","TARIFF_APPROVAL_REQUIRED","TRANSACTION_UNAVAILABLE","LEGAL_RELEASE_EVIDENCE_REQUIRED"]);assert.equal(full.available,false);assert.equal(full.terms,undefined);
});
test("purchase release diagnostic never leaks malformed private evidence or bypasses legal review",async()=>{
 const malformed={...base,releaseEvidence:()=>({secret:"secret private record"} as unknown as LegalReleaseEvidence)};
 const result=await inspectPurchaseRelease(malformed,true);assert.deepEqual(result.blockers,["RELEASE_EVIDENCE_INVALID"]);assert.equal(result.terms,undefined);
 const legal=await inspectPurchaseRelease({...base,releaseEvidence:()=>({...evidence,legalReview:{...evidence.legalReview,reviewedDigest:"not same"}})},true);
 assert.deepEqual(legal.blockers,["LEGAL_REVIEW_REQUIRED"]);assert.equal(legal.terms,undefined);
 const expired=await inspectPurchaseRelease({...base,now:()=>now+2},true);
 assert.deepEqual(expired.blockers,["POLICY_NOT_EFFECTIVE"]);assert.equal(expired.available,false);
});
