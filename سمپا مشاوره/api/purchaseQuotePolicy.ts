import {createHash} from "node:crypto";
import {availableForField,type CapacityState} from "../capacityV2";
import type {ServerQuote,ServiceTier,StudyField} from "../orderServiceV2";
import {releasedV2Terms,type LegalReleaseEvidence} from "./legalReleasePolicy";

export type ApprovedTariff=Readonly<{tier:ServiceTier;periodDays:30;listAmountToman:number;firstAmountToman:number|null;
  active:boolean;version:string;approvalRef:string}>;
export type ApprovedTerms=Readonly<{version:string;content:string;contentDigest:string;approvalRef:string;validFrom:number;validUntil:number}>;
export type BuyerDecision=Readonly<{studentId:string;decisionId:string;status:"approved"|"pending"|"declined";validUntil:number}>;
export type FirstPurchaseEvidence=Readonly<{studentId:string;status:"eligible"|"ineligible"|"unknown";reviewRef:string}>;
const validId=(x:unknown):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=160;
const money=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=1_000_000_000;
const time=(n:number)=>Number.isSafeInteger(n)&&n>=0;
function need(v:unknown,code:string):asserts v {if(!v)throw Error(code);}

/**
 * Prepare an immutable quote only from owner-approved server-side tariff,
 * terms, capacity, and recorded eligibility evidence. This does not decide
 * legal eligibility, publish tariffs, reserve a slot or charge anything.
 * No current production terms or policies are invented by this module.
 */
type QuoteInputs={
  id:string;studentId:string;field:StudyField;tier:ServiceTier;now:number;quoteLifetimeMs:number;
  tariff:ApprovedTariff;terms:ApprovedTerms;buyer:BuyerDecision;
  firstPurchase:FirstPurchaseEvidence;capacity:CapacityState;
};
function pricedQuote(input:Omit<QuoteInputs,"buyer">,buyerValidUntil?:number):ServerQuote {
  const {id,studentId,field,tier,now,tariff,terms,firstPurchase,capacity}=input;
  need(validId(id)&&validId(studentId)&&time(now)&&Number.isSafeInteger(input.quoteLifetimeMs)&&
    input.quoteLifetimeMs>0&&input.quoteLifetimeMs<=30*60_000,"INVALID_QUOTE_POLICY");
  need(tariff.active&&tariff.tier===tier&&tariff.periodDays===30&&validId(tariff.version)&&validId(tariff.approvalRef)&&
    money(tariff.listAmountToman)&&(tariff.firstAmountToman===null||
    (money(tariff.firstAmountToman)&&tariff.firstAmountToman<=tariff.listAmountToman)),"TARIFF_APPROVAL_REQUIRED");
  need(validId(terms.version)&&validId(terms.approvalRef)&&typeof terms.content==="string"&&terms.content.trim().length>0&&
    terms.contentDigest===createHash("sha256").update(terms.content,"utf8").digest("hex")&&
    time(terms.validFrom)&&time(terms.validUntil)&&terms.validFrom<=now&&now<terms.validUntil,"TERMS_APPROVAL_REQUIRED");
  need(availableForField(capacity,field,now)>0,"CAPACITY_UNAVAILABLE");
  need(firstPurchase.studentId===studentId&&validId(firstPurchase.reviewRef)&&
    ["eligible","ineligible","unknown"].includes(firstPurchase.status),"FIRST_PURCHASE_EVIDENCE_REQUIRED");
  // Do not guess whether a customer is entitled to the advertised first price.
  need(tariff.firstAmountToman===null||firstPurchase.status!=="unknown","FIRST_PURCHASE_REVIEW_REQUIRED");
  const introductory=tariff.firstAmountToman!==null&&firstPurchase.status==="eligible";
  const amountToman=introductory?tariff.firstAmountToman!:tariff.listAmountToman;
  const expiresAt=Math.min(now+input.quoteLifetimeMs,terms.validUntil,buyerValidUntil??Number.MAX_SAFE_INTEGER);
  need(time(expiresAt)&&expiresAt>now,"INVALID_QUOTE_POLICY");
  return Object.freeze({id,studentId,field,tier,periodDays:30,pricingVersion:tariff.version,
    termsVersion:terms.version,termsDigest:terms.contentDigest,listAmountToman:tariff.listAmountToman,
    discountToman:tariff.listAmountToman-amountToman,amountToman,introductory,issuedAt:now,expiresAt});
}

/** An informational quote is not checkout authority. The runtime does not persist it
 * as a checkout quote; a new quote after real confirmation is required. */
export function previewPurchaseQuote(input:Omit<QuoteInputs,"buyer">):ServerQuote{return pricedQuote(input);}
export function issuePurchaseQuote(input:QuoteInputs):ServerQuote{
 const {buyer,...quote}=input;
 need(buyer.studentId===input.studentId&&validId(buyer.decisionId)&&buyer.status==="approved"&&time(buyer.validUntil)&&input.now<buyer.validUntil,"BUYER_NOT_CONFIRMED");
 return pricedQuote(quote,buyer.validUntil);
}

/** V2 release adapter entry: a checkout quote cannot be built from mere
 * management approval. Legal and operational evidence must be verified by
 * the server-side release operator before calling this method. */
export function issueReleasedPurchaseQuote(input:Omit<Parameters<typeof issuePurchaseQuote>[0],"terms">&{releaseEvidence:LegalReleaseEvidence|undefined}):ServerQuote {
  const {releaseEvidence,...quote}=input;
  return issuePurchaseQuote({...quote,terms:releasedV2Terms(releaseEvidence,quote.now)});
}
