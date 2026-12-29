import {createHash} from "node:crypto";
import {ownerPolicyV2,ownerPolicyV2Text} from "../legalPolicyV2";
import type {ApprovedTerms} from "./purchaseQuotePolicy";
const digest=(s:string)=>createHash("sha256").update(s,"utf8").digest("hex");
export const ownerPolicyV2Digest=digest(ownerPolicyV2Text);
const requireEvidence=(ok:unknown,code:string)=>{if(!ok)throw Error(code);};
const id=(s:unknown):s is string=>typeof s==="string"&&s.trim().length>0&&s.length<=160;
const time=(n:number)=>Number.isSafeInteger(n)&&n>=0;
type SupplierContact={name:string;publicBusinessAddress:string;publicContact:string};
export type LegalReleaseEvidence={
 policyDigest:string;
 supplier:SupplierContact;
 approvedPublicAddressRef:string;
 legalReview:{ref:string;reviewedDigest:string;approvedAt:number};
 operationalReadiness:{ref:string;policyDigest:string;verifiedAt:number};
 effectiveAt:number;
 expiresAt:number;
};
/** Provider identification is a separate section, never the first sentence.
 * No contact/address is guessed or persisted here. The owner must designate
 * a public business address through a separate approved record. */
export function assembleV2Contract(supplier:SupplierContact){
 requireEvidence(id(supplier.name)&&typeof supplier.publicBusinessAddress==="string"&&supplier.publicBusinessAddress.trim().length>=5&&supplier.publicBusinessAddress.length<=500&&id(supplier.publicContact),"PUBLIC_SUPPLIER_CONTACT_REQUIRED");
 const content=ownerPolicyV2Text+"\n\nاطلاعات ارائه‌دهنده و راه شکایت\n"+supplier.name.trim()+"\n"+supplier.publicBusinessAddress.trim()+"\n"+supplier.publicContact.trim();
 return {version:ownerPolicyV2.version,content,contentDigest:digest(content)};
}
/** Only call with independently reviewed and recorded server-owned evidence.
 * Owner text approval is not legal review or proof of operational execution.
 * No policy checkbox, public route, production activation or migration occurs here. */
export function releasedV2Terms(evidence:LegalReleaseEvidence|undefined,now:number):ApprovedTerms{
 if(!evidence)throw Error("LEGAL_RELEASE_EVIDENCE_REQUIRED");
 const contract=assembleV2Contract(evidence.supplier);
 requireEvidence(evidence.policyDigest===ownerPolicyV2Digest&&id(evidence.approvedPublicAddressRef),"PUBLIC_SUPPLIER_APPROVAL_REQUIRED");
 requireEvidence(id(evidence.legalReview?.ref)&&evidence.legalReview.reviewedDigest===contract.contentDigest&&
  time(evidence.legalReview.approvedAt)&&evidence.legalReview.approvedAt<=now,"LEGAL_REVIEW_REQUIRED");
 requireEvidence(id(evidence.operationalReadiness?.ref)&&evidence.operationalReadiness.policyDigest===ownerPolicyV2Digest&&
  time(evidence.operationalReadiness.verifiedAt)&&evidence.operationalReadiness.verifiedAt<=now,"OPERATIONAL_ACCEPTANCE_REQUIRED");
 requireEvidence(time(now)&&time(evidence.effectiveAt)&&time(evidence.expiresAt)&&evidence.effectiveAt<=now&&now<evidence.expiresAt,"POLICY_NOT_EFFECTIVE");
 return Object.freeze({...contract,approvalRef:evidence.legalReview.ref,validFrom:evidence.effectiveAt,validUntil:evidence.expiresAt});
}
/** Management-published terms, without claiming external legal or operations approval.
 * Public supplier identity and a usable public contact/registry reference remain distinct
 * from the old optional independent review records. The registry link is a reference,
 * not a claim that the link alone satisfies any statutory disclosure obligation. */
export const publicSupplierRegistryUrl="https://trustseal.enamad.ir/?id=9400097&Code=jPnd9ovlThYBfBO2PrDAn176w64iVfCD";
export type OwnerPublication={name:string;publicContact:string;publicBusinessAddress?:string;registryUrl:string};
export function ownerPublishedV2Terms(publication:OwnerPublication|undefined,now:number):ApprovedTerms{
 requireEvidence(publication&&id(publication.name)&&id(publication.publicContact)&&publication.registryUrl===publicSupplierRegistryUrl,"PUBLIC_SUPPLIER_CONTACT_REQUIRED");
 const p=publication!;
 const address=p.publicBusinessAddress;
 requireEvidence(address===undefined||(typeof address==="string"&&address.trim().length>=5&&address.length<=500),"PUBLIC_SUPPLIER_CONTACT_REQUIRED");
 requireEvidence(time(now)&&time(now+30*60_000),"POLICY_NOT_EFFECTIVE");
 const content=ownerPolicyV2Text+"\n\nاطلاعات ارائه‌دهنده و راه شکایت\n"+p.name.trim()+"\n"+(address?"نشانی کسب‌وکار: "+address.trim()+"\n":"")+"استعلام اطلاعات ثبتی و نشانی عمومی: "+p.registryUrl+"\n"+p.publicContact.trim();
 // This is the short validity window of a newly issued quote, not invented dates of review or approval.
 return Object.freeze({version:ownerPolicyV2.version,content,contentDigest:digest(content),approvalRef:"management-published:"+ownerPolicyV2.version,validFrom:now,validUntil:now+30*60_000});
}
/** Proposed owner policy formula; legal entitlement and delivered-day count
 * must be independently reviewed. Evaluates amount only, never pays money. */
export function unusedPeriodRefund(amountToman:number,usedDays:number,fullRefundRequired:boolean){
 requireEvidence(Number.isSafeInteger(amountToman)&&amountToman>=0&&amountToman<=1_000_000_000&&Number.isSafeInteger(usedDays)&&usedDays>=0&&usedDays<=ownerPolicyV2.limits.periodDays,"INVALID_REFUND_INPUT");
 if(fullRefundRequired||usedDays===0)return amountToman;
 return Math.floor(amountToman*(ownerPolicyV2.limits.periodDays-usedDays)/ownerPolicyV2.limits.periodDays);
}
