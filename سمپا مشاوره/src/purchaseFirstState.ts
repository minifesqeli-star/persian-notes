import {intakeGrades,type IntakeGrade} from "../studentIntake";
import type { StudyField, ServiceTier } from "../orderServiceV2";
export type PurchaseState = "conflict" | "registered" | "awaiting-payment" | "payment-expired" | "duplicate-review" | "failed" | "cancelled" | "refund-pending" | "refunded" | "profile-pending" | "advisor-pending" | "active" | "expired";
export type PurchaseView = { state: PurchaseState; orderId?: string; tier?: ServiceTier; field?: StudyField; grade?:IntakeGrade; amountToman?: number; complimentary?:boolean; startsAt?: number; endsAt?: number; linkExpiresAt?:number; paymentRequestState?:"none"|"requesting"|"tracked"|"verifying"|"verified"|"review" };
export type PurchaseMode = {mode:"legacy"|"v2";newOrdersEnabled:boolean;buyerApproved:boolean;buyerAuthorityAttested?:boolean;duplicatePayments?:{orderId:string;amountToman:number;at:number}[];buyerAuthorityMode?:"self-declaration"|"independent-review";newPurchaseAllowed:boolean;buyerStatus?:"not-requested"|"pending"|"approved"|"declined"|"expired";view:PurchaseView|null};
export const fieldNames:Record<StudyField,string> = {experimental:"تجربی",math:"ریاضی",humanities:"انسانی"};
const fields = new Set(Object.keys(fieldNames));
const states = new Set<PurchaseState>(["registered","awaiting-payment","payment-expired","duplicate-review","failed","cancelled","refund-pending","refunded","profile-pending","advisor-pending","active","expired"]);
const tiers = new Set(["base","smart","all"]);
const num = (v:unknown): v is number => typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
const id = (v:unknown):v is string=>typeof v==="string"&&!!v.trim()&&v.length<=160;
export function readPurchaseMode(raw:unknown):PurchaseMode|undefined {
 if(!raw||typeof raw!=="object")return;
 const v=raw as {mode?:unknown;newOrdersEnabled?:unknown;buyerApproved?:unknown;buyerAuthorityAttested?:unknown;buyerAuthorityMode?:unknown;buyerStatus?:PurchaseMode["buyerStatus"];view?:{result?:unknown;newPurchaseAllowed?:unknown;duplicatePayments?:unknown;order?:{id?:unknown;tier?:ServiceTier;field?:StudyField;grade?:IntakeGrade;state?:unknown;amountToman?:unknown;complimentary?:unknown;startsAt?:unknown;endsAt?:unknown;linkExpiresAt?:unknown;paymentRequestState?:PurchaseView["paymentRequestState"]}|null;journey?:{state?:PurchaseState}|null}|null};
 if(v.mode!=="v2"&&v.mode!=="legacy")return;
 if(typeof v.newOrdersEnabled!=="boolean"||typeof v.buyerApproved!=="boolean")return;
 if(v.mode==="legacy")return {mode:"legacy",newOrdersEnabled:false,buyerApproved:false,newPurchaseAllowed:false,view:null};
 const duplicates=Array.isArray(v.view?.duplicatePayments)?v.view!.duplicatePayments.filter((r):r is {orderId:string;amountToman:number;at:number}=>!!r&&typeof r==="object"&&id(r.orderId)&&num(r.amountToman)&&num(r.at)):[];
 const base={mode:"v2" as const,duplicatePayments:duplicates,newOrdersEnabled:v.newOrdersEnabled,buyerApproved:v.buyerApproved,buyerAuthorityAttested:v.buyerAuthorityAttested===true,buyerAuthorityMode:v.buyerAuthorityMode==="self-declaration"?"self-declaration" as const:"independent-review" as const,newPurchaseAllowed:v.view?.newPurchaseAllowed===true,buyerStatus:["not-requested","pending","approved","declined","expired"].includes(v.buyerStatus||"")?v.buyerStatus:undefined};
 const w=v.view;
 const conflict={...base,newPurchaseAllowed:false,view:{state:"conflict" as const}};
 if(!w||w.result!=="ready")return conflict;
 const state=w.journey?.state||(!w.order?"registered":undefined),o=w.order;
 if(!state||!states.has(state))return conflict;
 if(state==="registered")return o?conflict:{...base,view:{state}};
 if(!o||!id(o.id)||!tiers.has(o.tier||"")||!fields.has(o.field||"")||o.grade!==undefined&&!intakeGrades.includes(o.grade))return conflict;
 if(state==="active"&&(!num(o.startsAt)||!num(o.endsAt)||o.endsAt-o.startsAt!==30*86400000))return conflict;
 return {...base,view:{state,orderId:o.id,tier:o.tier,field:o.field,grade:o.grade,amountToman:num(o.amountToman)?o.amountToman:undefined,...(o.complimentary===true?{complimentary:true}:{}),startsAt:num(o.startsAt)?o.startsAt:undefined,endsAt:num(o.endsAt)?o.endsAt:undefined,linkExpiresAt:num(o.linkExpiresAt)?o.linkExpiresAt:undefined,paymentRequestState:["none","requesting","tracked","verifying","verified","review"].includes(o.paymentRequestState||"")?o.paymentRequestState:undefined}};
}
export type QuoteEnvelope={checkoutReady?:boolean;quote:{vatToman?:number;vatAdded?:boolean;id:string;tier:ServiceTier;field:StudyField;grade?:IntakeGrade;coupon?:{code:string;percent:number};complimentary?:boolean;amountToman:number;listAmountToman:number;discountToman:number;periodDays:30;expiresAt:number;termsVersion:string;termsDigest:string;introductory:boolean};terms:{version:string;content:string;contentDigest:string}};
export function readPurchaseQuote(raw:unknown,tier:ServiceTier,field:StudyField,now:number):QuoteEnvelope {
 const a=raw as QuoteEnvelope,q=a?.quote,t=a?.terms;
 if(!q||!t||q.tier!==tier||q.field!==field||!id(q.id)||!num(q.amountToman)||(q.amountToman===0?(q.complimentary!==true||q.coupon?.percent!==100||!/^[A-Z0-9_-]{3,30}$/.test(q.coupon.code)||!(q.listAmountToman>0)):q.complimentary===true||q.coupon?.percent===100)||!num(q.listAmountToman)||!num(q.discountToman)||(q.vatToman!==undefined&&(!num(q.vatToman)||q.vatToman>q.amountToman||typeof q.vatAdded!=="boolean"))||q.amountToman+q.discountToman!==q.listAmountToman+(q.vatAdded?q.vatToman??0:0)||q.periodDays!==30||!num(q.expiresAt)||q.expiresAt<=now||!id(q.termsVersion)||!id(t.version)||t.version!==q.termsVersion||!/^[a-f0-9]{64}$/.test(q.termsDigest)||q.termsDigest!==t.contentDigest||typeof t.content!=="string"||!t.content.trim()||typeof q.introductory!=="boolean")throw Error("مبلغ یا شرایط سفارش معتبر نیست. دوباره درخواست بده.");
 return {...(typeof a.checkoutReady==="boolean"?{checkoutReady:a.checkoutReady}:{}),quote:{...(q.vatToman!==undefined?{vatToman:q.vatToman,vatAdded:q.vatAdded}:{}),id:q.id,tier:q.tier,field:q.field,grade:q.grade,coupon:q.coupon,...(q.complimentary===true?{complimentary:true}:{}),amountToman:q.amountToman,listAmountToman:q.listAmountToman,discountToman:q.discountToman,periodDays:q.periodDays,expiresAt:q.expiresAt,termsVersion:q.termsVersion,termsDigest:q.termsDigest,introductory:q.introductory},terms:{version:t.version,content:t.content,contentDigest:t.contentDigest}};
}
export async function verifyTermsContent(terms:QuoteEnvelope["terms"]):Promise<void> {
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(terms.content));
 const digest=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
 if(digest!==terms.contentDigest)throw Error("نسخهٔ شرایط سفارش قابل تأیید نیست. مبلغ را دوباره بررسی کن.");
}
export function safePaymentUrl(raw:unknown):string {
 if(typeof raw!=="string")throw Error("آدرس درگاه دریافت نشد.");
 const u=new URL(raw,location.origin);
 if(u.protocol!=="https:"||u.username||u.password)throw Error("آدرس درگاه معتبر نیست.");
 return u.href;
}
