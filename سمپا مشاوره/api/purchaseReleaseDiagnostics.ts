import {releasedV2Terms,ownerPublishedV2Terms,type OwnerPublication,type LegalReleaseEvidence} from "./legalReleasePolicy";

const legalReasons=[
 "LEGAL_RELEASE_EVIDENCE_REQUIRED","PUBLIC_SUPPLIER_CONTACT_REQUIRED","PUBLIC_SUPPLIER_APPROVAL_REQUIRED",
 "LEGAL_REVIEW_REQUIRED","OPERATIONAL_ACCEPTANCE_REQUIRED","POLICY_NOT_EFFECTIVE",
] as const;
type LegalReason=typeof legalReasons[number];
export type ReleaseBlocker="NEW_ORDERS_DISABLED"|"BOUND_PROVIDER_UNAVAILABLE"|"TARIFF_APPROVAL_REQUIRED"|"TRANSACTION_UNAVAILABLE"|"RELEASE_EVIDENCE_INVALID"|LegalReason;
type Inputs={now:()=>number;releaseEvidence:()=>LegalReleaseEvidence|undefined;ownerPublication?:()=>OwnerPublication|undefined;tariffApproval:()=>string|undefined;newOrdersEnabled:()=>boolean;provider:()=>unknown;transactionReady:()=>Promise<boolean>};
const legalReason=(e:unknown):ReleaseBlocker=>e instanceof Error&&legalReasons.includes(e.message as LegalReason)?e.message as LegalReason:"RELEASE_EVIDENCE_INVALID";

/** This is the only shared release evaluation. Public callers stop early,
 * as before; private diagnostic callers inspect all prerequisites. Neither
 * branch writes config, creates payment requests, or reveals evidence. */
export async function inspectPurchaseRelease(d:Inputs,full=false){
 const blockers:ReleaseBlocker[]=[];
 function blocked(reason:ReleaseBlocker){blockers.push(reason);return !full;}
 const result=()=>({available:false as const,blockers,terms:undefined});
 const approval=d.tariffApproval();
 if(!d.newOrdersEnabled()&&blocked("NEW_ORDERS_DISABLED"))return result();
 if(!d.provider()&&blocked("BOUND_PROVIDER_UNAVAILABLE"))return result();
 if((!approval||approval.length>120)&&blocked("TARIFF_APPROVAL_REQUIRED"))return result();
 let ready=false;
 try{ready=await d.transactionReady();}catch{}
 if(!ready&&blocked("TRANSACTION_UNAVAILABLE"))return result();
 try{
  const owner=d.ownerPublication?.();
  const terms=owner?ownerPublishedV2Terms(owner,d.now()):releasedV2Terms(d.releaseEvidence(),d.now());
  return blockers.length?result():{available:true as const,blockers,terms};
 }catch(e){blocked(legalReason(e));return result();}
}

/** Static localized explanations only, never raw environment or exception text. */
const releaseLabels:Record<ReleaseBlocker,string>={
 NEW_ORDERS_DISABLED:"پرچم انتشار سفارش‌های جدید فعال نیست",
 BOUND_PROVIDER_UNAVAILABLE:"درگاه زنده با اتصال تأییدشدهٔ مبلغ و سفارش در دسترس نیست",
 TARIFF_APPROVAL_REQUIRED:"مرجع تأیید تعرفه ثبت نشده یا نامعتبر است",
 TRANSACTION_UNAVAILABLE:"پایگاه داده از تراکنش اتمیک آماده پشتیبانی نمی‌کند",
 LEGAL_RELEASE_EVIDENCE_REQUIRED:"مدرک انتشار حقوقی ثبت نشده",
 PUBLIC_SUPPLIER_CONTACT_REQUIRED:"اطلاعات عمومی ارائه‌دهنده ناقص است",
 PUBLIC_SUPPLIER_APPROVAL_REQUIRED:"تأیید آدرس عمومی یا نسخهٔ سیاست تأیید نشده",
 LEGAL_REVIEW_REQUIRED:"بررسی حقوقی همین نسخه تأیید نشده",
 OPERATIONAL_ACCEPTANCE_REQUIRED:"تأیید آمادگی عملیاتی ثبت نشده",
 POLICY_NOT_EFFECTIVE:"بازه اعتبار سیاست انتشار برقرار نیست",
 RELEASE_EVIDENCE_INVALID:"ساختار مدرک انتشار معتبر نیست",
};
export const describeReleaseBlockers=(blockers:ReleaseBlocker[])=>blockers.map(code=>({code,label:releaseLabels[code]}));
