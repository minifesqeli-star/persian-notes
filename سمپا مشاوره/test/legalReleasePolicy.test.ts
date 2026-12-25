import test from "node:test";
import assert from "node:assert/strict";
import {ownerPolicyV2,ownerPolicyV2Text} from "../legalPolicyV2";
import {issueReleasedPurchaseQuote} from "../api/purchaseQuotePolicy";
import {createCapacityState} from "../capacityV2";
import {assembleV2Contract,ownerPolicyV2Digest,releasedV2Terms,unusedPeriodRefund,type LegalReleaseEvidence} from "../api/legalReleasePolicy";
const now=Date.UTC(2026,11,25,14);
const supplier={name:"ارائه‌دهنده نمونه",publicBusinessAddress:"نشانی کسب‌وکار آزمایشی",publicContact:"support@fixture.invalid"};
const contract=assembleV2Contract(supplier);
const fixture:LegalReleaseEvidence={policyDigest:ownerPolicyV2Digest,supplier,approvedPublicAddressRef:"fixture-address-approval",legalReview:{ref:"fixture-legal",reviewedDigest:contract.contentDigest,approvedAt:now-1},operationalReadiness:{ref:"fixture-ops",policyDigest:ownerPolicyV2Digest,verifiedAt:now-1},effectiveAt:now-1,expiresAt:now+60000};
test("owner acceptance is versioned without declaring final legal or operational approval",()=>{
 assert.equal(ownerPolicyV2.status,"management-approved");
 assert.equal(ownerPolicyV2.limits.assignmentBusinessDays,2);
 assert.equal(ownerPolicyV2.limits.educationRetentionDays,90);
 assert.doesNotMatch(ownerPolicyV2Text.split("\n")[1],/مالکیت|سالار حقی/);
 assert.throws(()=>releasedV2Terms(undefined,now),/LEGAL_RELEASE_EVIDENCE_REQUIRED/);
 assert.throws(()=>assembleV2Contract({...supplier,publicBusinessAddress:""}),/PUBLIC_SUPPLIER_CONTACT_REQUIRED/);
});
test("release uses exact independently reviewed digest and public business identity separated from introduction",()=>{
 assert.equal(releasedV2Terms(fixture,now).contentDigest,contract.contentDigest);
 assert.match(contract.content,/اطلاعات ارائه‌دهنده و راه شکایت\nارائه‌دهنده نمونه/);
 assert.throws(()=>releasedV2Terms({...fixture,supplier:{...supplier,publicBusinessAddress:"نشانی متفاوت آزمایشی"}},now),/LEGAL_REVIEW_REQUIRED/);
 assert.throws(()=>releasedV2Terms({...fixture,operationalReadiness:{...fixture.operationalReadiness,ref:""}},now),/OPERATIONAL_ACCEPTANCE_REQUIRED/);
 assert.throws(()=>releasedV2Terms({...fixture,expiresAt:now},now),/POLICY_NOT_EFFECTIVE/);
});
test("refund calculation uses only paid amount, documented unused period, and full-right override",()=>{
 assert.equal(unusedPeriodRefund(1790000,0,false),1790000);
 assert.equal(unusedPeriodRefund(1790000,15,false),895000);
 assert.equal(unusedPeriodRefund(1790000,30,false),0);
 assert.equal(unusedPeriodRefund(1790000,30,true),1790000);
 assert.throws(()=>unusedPeriodRefund(1790000,31,false),/INVALID_REFUND_INPUT/);
});

test("new purchase quote binds approved contract text only after real release evidence is supplied",()=>{
 const input={
   id:"quote-fixture",studentId:"student-fixture",field:"math" as const,tier:"smart" as const,now,quoteLifetimeMs:30000,
   tariff:{tier:"smart" as const,periodDays:30 as const,listAmountToman:2490000,firstAmountToman:1790000,active:true,version:"fixture-tariff",approvalRef:"fixture-price"},
   buyer:{studentId:"student-fixture",decisionId:"fixture-eligible",status:"approved" as const,validUntil:now+60000},
   firstPurchase:{studentId:"student-fixture",status:"eligible" as const,reviewRef:"fixture-first"},
   capacity:createCapacityState("fixture-capacity",[{id:"fixture-coach",eligible:true,approvedFields:["math"],approvedLimit:1}]),
 };
 assert.throws(()=>issueReleasedPurchaseQuote({...input,releaseEvidence:undefined}),/LEGAL_RELEASE_EVIDENCE_REQUIRED/);
 const quote=issueReleasedPurchaseQuote({...input,releaseEvidence:fixture});
 assert.equal(quote.termsDigest,contract.contentDigest);
 assert.equal(quote.termsVersion,ownerPolicyV2.version);
 assert.equal(quote.amountToman,1790000);
});
