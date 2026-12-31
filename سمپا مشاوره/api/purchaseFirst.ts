import {recordActivity} from "./adminActivity";
import {confirmedIntake,intakeDraftSchema,intakeGradeSchema} from "./studentIntake";
import {intakeGradeText,normalizeIntakeExams,retainLegacyIntakeExams,type IntakeGrade,type StudentIntake} from "../studentIntake";
import { coachServiceFields } from "../coachRoster";
import {finance2} from "./economy/store";
import {orderPrice} from "./economy/pricing";
import {paymentLinkExpiry,paymentLinkLive,PAYMENT_LINK_MS} from "../paymentRecovery";
import {legacyUpgradeProvider} from "./zibal";
import mongoose, {type ClientSession} from "mongoose";
import {randomUUID,randomBytes,createHash} from "node:crypto";
import {Router,type Request,type Response} from "express";
import {z} from "zod";
import {buyerAuthorityVersion,buyerAuthorityStatement} from "../buyerAuthority";
import {User} from "../../server/src/models/User.js";
import {db,ApiError,type Req} from "./db";
import {enabled as bridgeEnabled} from "./bridge";
import {firstMonthPrice} from "./launchPricing";
import {readApprovedCoachProfile} from "../coachPublicProfile";
import {readPublicCoaches} from "../publicCoach";
import {hasCompleteProfile} from "../studentLifecycle";
import {createCapacityState,availableForField,type CapacityState,type CapacityHold} from "../capacityV2";
import {type PurchaseAggregateV2,beginPurchase,confirmPurchase,completePurchaseProfile,activatePurchase,failPurchase,requestPurchaseRefund,blocksNewPurchase,releaseCheckout,recordDuplicatePurchase,confirmComplimentaryPurchase,cancelComplimentaryPurchase} from "../purchaseAggregateV2";
import {serviceAuthorized,serviceAuthorizedAt,type OrderServiceV2,type ServerQuote,type StudyField,type ServiceTier,type VerifiedPaymentEvidence} from "../orderServiceV2";
import {readStudentPurchase} from "../purchaseReadModel";
import {issuePurchaseQuote,previewPurchaseQuote,type BuyerDecision} from "./purchaseQuotePolicy";
import {publicSupplierRegistryUrl,type OwnerPublication,type LegalReleaseEvidence} from "./legalReleasePolicy";
import {inspectPurchaseRelease,describeReleaseBlockers} from "./purchaseReleaseDiagnostics";
import {zibalConfig,zibalClient} from "./zibal";
import type {ZibalSettlement} from "./zibalPurchase";

const fields=z.enum(["experimental","math","humanities"]),tiers=z.enum(["base","smart","all"]);
const uid=z.string().regex(/^[a-f0-9]{24}$/),rid=z.string().uuid();
const DAY=86400000;
const fieldNames={experimental:"تجربی",math:"ریاضی",humanities:"انسانی"} as const;
const startSchema=z.object({quoteId:rid,displayedAmountToman:z.number().int().nonnegative().max(1000000000),termsVersion:z.string().max(160),termsDigest:z.string().regex(/^[a-f0-9]{64}$/),confirmed:z.literal(true),buyerAuthorityConfirmed:z.literal(true).optional()}).strict();
const orderInput=z.object({orderId:rid}).strict();
const reviewRef=z.string().trim().min(1).max(120).refine(v=>!/@|https?:|www\.|\d{7,}|[۰-۹]{7,}/i.test(v));
const buyerType=z.enum(["self-adult","guardian"]);
type BuyerRow={studentId:string;buyerType:z.infer<typeof buyerType>|"unclassified";status:"pending"|"approved"|"declined";requestedAt:number;decisionId?:string;reviewRef?:string;validUntil?:number;reviewedAt?:number;actor?:string};
type QuoteRow={quote:ServerQuote;terms:{version:string;content:string;contentDigest:string};offerShare:number;buyerDecisionId?:string;buyerAuthorityVersion?:typeof buyerAuthorityVersion};
type Attempt={id:string;orderId:string;phase:"requesting"|"tracked"|"verifying"|"verified"|"review";createdAt:number;updatedAt:number;trackId?:string;url?:string;evidence?:VerifiedPaymentEvidence;nextCheckAt?:number;checkingUntil?:number;checkLeaseId?:string;appliedAt?:number;sweepStoppedAt?:number;noTrackReleasedAt?:number;lastOutcome?:string;lastStatus?:number};
type VerifiedProvider={request:(id:string,amount:number)=>Promise<{trackId:string;url:string}>;verify:(id:string,trackId:string,amount:number)=>Promise<string|undefined>;inspect?:(id:string,trackId:string,amount:number)=>Promise<ZibalSettlement>};
type RuntimeDependencies={now:()=>number;releaseEvidence:()=>LegalReleaseEvidence|undefined;ownerPublication?:()=>OwnerPublication|undefined;tariffApproval:()=>string|undefined;newOrdersEnabled:()=>boolean;humanitiesCoach:()=>string|undefined;provider:()=>VerifiedProvider|undefined;legacyUpgradeProvider?:()=>VerifiedProvider|undefined;transactionReady:()=>Promise<boolean>;selfDeclaration?:()=>boolean};
const ids=()=>randomUUID();
const complimentaryCode=/^S100-[A-F0-9]{24}$/;
const couponHash=(v:string)=>createHash("sha256").update(v).digest("hex");
function need(v:unknown,code:string):asserts v{if(!v)throw Error(code);}
const c=(name:string)=>db("purchase_v2_"+name);
const options=(session?:ClientSession)=>session?{session}:{};
function publicOrder(order:OrderServiceV2|undefined){return order?{id:order.id,tier:order.quote.tier,field:order.quote.field,...(order.quote.grade?{grade:order.quote.grade}:{}),amountToman:order.quote.amountToman,...(order.payment.state==="complimentary"||order.payment.state==="complimentary-cancelled"?{complimentary:true}:{}),createdAt:order.createdAt,...(order.activation?{startsAt:order.activation.startsAt,endsAt:order.activation.endsAt}:{})}:null;}
function studentView(orders:OrderServiceV2[],studentId:string,now:number) {
  const v=readStudentPurchase({version:0,orders,capacity:createCapacityState("view",[])},studentId,now);
  const duplicates=orders.filter(o=>o.duplicatePaymentOf&&"confirmation" in o.payment).map(o=>({orderId:o.id,amountToman:o.quote.amountToman,at:"confirmation" in o.payment?o.payment.confirmation.verifiedAt:o.createdAt}));
  return {...v,duplicatePayments:duplicates,order:v.order?{...v.order,...publicOrder(orders.find(o=>o.id===v.order?.id))}:null};
}
function gradeField(grade:unknown):StudyField|undefined{
  if(typeof grade!=="string")return undefined;
  const value=grade.replace(/ي/g,"ی").replace(/ك/g,"ک");
  const matches=(Object.keys(fieldNames) as StudyField[]).filter(f=>value.includes(fieldNames[f]));
  return matches.length===1?matches[0]:undefined;
}
function isConfirmed(order:OrderServiceV2){return ["verified","refund-pending","refunded","complimentary"].includes(order.payment.state);}
function openOrder(orders:OrderServiceV2[],now:number){return orders.find(o=>blocksNewPurchase(o,now));}
async function ownOrders(studentId:string,session?:ClientSession){return await c("orders").find({studentId},{projection:{_id:0},...options(session)}).sort({createdAt:-1}).toArray() as unknown as OrderServiceV2[];}
async function buyer(studentId:string,session?:ClientSession){return await c("buyers").findOne({studentId},options(session)) as unknown as BuyerRow|null;}
function approvedBuyer(b:BuyerRow|null,now:number):b is BuyerRow&{decisionId:string;validUntil:number}{return !!b&&b.status==="approved"&&["self-adult","guardian"].includes(b.buyerType)&&!!b.decisionId&&Number.isSafeInteger(b.validUntil)&&b.validUntil!>now;}
async function caseFor(studentId:string,session?:ClientSession){return db("cases").findOne({student:studentId},options(session));}
async function legacyConflict(studentId:string,orders:OrderServiceV2[],session?:ClientSession) {
  const prior=await db("orders").findOne({student:studentId,purchaseVersion:{$ne:2}},{projection:{_id:1},...options(session)});
  const profile=await caseFor(studentId,session);
  const linked=bridgeEnabled()&&await db("links").findOne({uid:studentId,until:{$gt:new Date()}},options(session));
  return !!prior||!!linked||(!orders.length&&!!profile?.coach);
}
export async function initPurchaseFirstIndexes(){
  await c("complimentary_grants").createIndex({id:1},{unique:true});
  await c("complimentary_grants").createIndex({codeHash:1},{unique:true});
  await c("complimentary_grants").createIndex({studentId:1,expiresAt:1});
  await c("orders").createIndex({id:1},{unique:true});
  await c("orders").createIndex({"quote.id":1},{unique:true});
  await c("orders").createIndex({studentId:1,createdAt:-1});
  await c("orders").createIndex({"payment.confirmation.verificationId":1},{unique:true,sparse:true});
  await c("holds").createIndex({id:1},{unique:true});
  await c("holds").createIndex({coachId:1,status:1,expiresAt:1});
  await c("quotes").createIndex({"quote.id":1},{unique:true});
  await c("quotes").createIndex({studentId:1});
  await c("intake_drafts").createIndex({studentId:1,orderId:1},{unique:true});
  await c("intake_drafts").createIndex({expiresAt:1},{expireAfterSeconds:0});
  await c("buyers").createIndex({studentId:1},{unique:true});
  await c("buyer_decisions").createIndex({decisionId:1},{unique:true});
  await c("buyer_attestations").createIndex({decisionId:1},{unique:true});
  await c("buyer_attestations").createIndex({orderId:1},{unique:true});
  await c("attempts").createIndex({orderId:1},{unique:true});
  await c("attempts").createIndex({trackId:1},{unique:true,sparse:true});
  await c("attempts").createIndex({phase:1,nextCheckAt:1,checkingUntil:1});
  // The lock is a small singleton; orders/holds are separate documents.
  await c("lock").createIndex({key:1},{unique:true});
  await c("lock").updateOne({key:"capacity"},{$setOnInsert:{key:"capacity",revision:0}},{upsert:true}).catch(async e=>{if((e as {code?:number}).code!==11000||!await c("lock").findOne({key:"capacity"}))throw e;});
}
async function transaction<T>(run:(s:ClientSession)=>Promise<T>):Promise<T>{
  const s=await mongoose.startSession();
  try {
    let value:T|undefined;
    await s.withTransaction(async()=>{
      // Serialize capacity/reservation/activation/legacy assignment changes.
      const lock=await c("lock").updateOne({key:"capacity"},{$inc:{revision:1}},{session:s});
      need(lock.matchedCount===1,"TRANSACTION_REQUIRED");
      value=await run(s);
    },{readConcern:{level:"snapshot"},writeConcern:{w:"majority"}});
    return value as T;
  }finally{await s.endSession();}
}
async function ownOrder(studentId:string,orderId:string,session?:ClientSession){const row=await c("orders").findOne({studentId,id:orderId},{projection:{_id:0},...options(session)});need(row,"ORDER_NOT_FOUND");return row as unknown as OrderServiceV2;}
async function capacitySnapshot(d:RuntimeDependencies,studentId:string,orders:OrderServiceV2[],session:ClientSession,now:number):Promise<CapacityState>{
  const records=await db("coaches").find({active:true},{session}).toArray();
  const eligible=await User.find({_id:{$in:records.map(r=>r.uid).filter(x=>typeof x==="string"&&/^[a-f0-9]{24}$/.test(x))},blocked:{$ne:true},$or:[{role:"user"},{role:{$exists:false}}]}).select("_id").session(session).lean();
  const idsAllowed=new Set(eligible.map(x=>String(x._id)));
  const profile=await caseFor(studentId,session);
  const ownPreviousCoach=orders.length&&profile?.coach?String(profile.coach):"";
  const coaches=[];
  for(const row of records){
    const approved=readApprovedCoachProfile(row.publicProfile);
    if(!approved||!idsAllowed.has(String(row.uid))||!Number.isSafeInteger(row.capacity)||row.capacity<1||row.capacity>500)continue;
    // A previous counselor is preserved on renewal; changes use separate
    // reviewed reassignment, avoiding automatic exposure of private history.
    const allowedFields=(Object.keys(fieldNames) as StudyField[]).filter(f=>approved.fields.includes(fieldNames[f])&&coachServiceFields(row.name,approved.fields).includes(fieldNames[f])&&(f!=="humanities"||row.uid===d.humanitiesCoach()));
    if(!allowedFields.length||ownPreviousCoach&&row.uid!==ownPreviousCoach)continue;
    const occupied=await db("cases").countDocuments({coach:row.uid,...(ownPreviousCoach===row.uid?{student:{$ne:studentId}}:{})},{session});
    coaches.push({id:String(row.uid),eligible:true,approvedFields:allowedFields,approvedLimit:Math.max(0,row.capacity-occupied)});
  }
  const holds=await c("holds").find({status:{$in:["held","paid","paid-waiting"]}},{projection:{_id:0},session}).toArray() as unknown as CapacityHold[];
  return {...createCapacityState("live-coach-roster-v2",coaches),holds};
}
async function aggregate(d:RuntimeDependencies,studentId:string,session:ClientSession,now:number){
  const orders=await ownOrders(studentId,session);
  return {version:0,orders,capacity:await capacitySnapshot(d,studentId,orders,session,now)} satisfies PurchaseAggregateV2;
}
async function persist(before:PurchaseAggregateV2,after:PurchaseAggregateV2,s:ClientSession){
  if(before===after)return;
  for(const order of after.orders){if(before.orders.find(o=>o.id===order.id)===order)continue;await c("orders").replaceOne({id:order.id},order as any,{upsert:true,session:s});}
  for(const hold of after.capacity.holds){if(before.capacity.holds.find(h=>h.id===hold.id)===hold)continue;await c("holds").replaceOne({id:hold.id},hold as any,{upsert:true,session:s});}
}
function message(e:unknown){const code=e instanceof Error?e.message:"";const messages:Record<string,string>={
  ORDER_NOT_FOUND:"سفارش در دسترس نیست.",QUOTE_UNAVAILABLE:"پیشنهاد را دوباره دریافت کن.",QUOTE_EXPIRED:"مهلت پیشنهاد پایان یافته.",PRICE_CHANGED:"مبلغ تغییر کرده؛ پیشنهاد را دوباره بررسی کن.",TERMS_REQUIRED:"نسخه شرایط را بررسی و تأیید کن.",BUYER_NOT_CONFIRMED:"تأیید خریدار یا سرپرست هنوز ثبت نشده.",CAPACITY_UNAVAILABLE:"ظرفیت مناسب فعلاً قابل رزرو نیست.",SELECTED_COACH_UNAVAILABLE:"مشاور انتخابی فعلاً ظرفیت ندارد.",STUDENT_PURCHASE_UNRESOLVED:"نتیجه پرداخت قبلی از زیبال هنوز دریافت نشده است.",PAYMENT_REQUIRED:"پرداخت هنوز تأیید نشده است.",PROFILE_REQUIRED:"پرونده تحصیلی را تکمیل کن.",PROFILE_EVIDENCE_REQUIRED:"پرونده کامل و رشته منطبق ثبت نشده است.",FIELD_MISMATCH:"پایه و رشته پرونده باید با سفارش یکسان باشد.",COUPON_INVALID:"کد تخفیف معتبر نیست یا اعتبارش پایان یافته است.",PAYMENT_REVIEW_REQUIRED:"نتیجه پرداخت در حال بررسی است.",PAYMENT_ALREADY_REQUESTED:"درخواست پرداخت ثبت شده و لغو خودکار ممکن نیست.",ACTIVE_SERVICE_REFUND_REQUIRES_APPROVED_POLICY:"استرداد دوره آغازشده نیازمند بررسی پشتیبانی است.",LEGACY_EXISTING:"حساب از مسیر اشتراک فعلی استفاده می‌کند.",V2_CLOSED:"خرید از مسیر جدید هنوز فعال نیست.",ORDER_NOT_AWAITING_PAYMENT:"سفارش در انتظار پرداخت نیست.",BUYER_REQUEST_REQUIRED:"درخواست بررسی خریدار ثبت نشده.",ASSIGNMENT_CONFLICT:"تغییر مشاور نیازمند بررسی جداگانه است.",RENEWAL_REVIEW_REQUIRED:"تمدید با مشاور دیگر نیازمند بررسی جداگانه است.",PAYMENT_REFERENCE_ALREADY_RECORDED:"مرجع پرداخت قبلاً ثبت شده است.",
};return {code:Object.hasOwn(messages,code)?code:"PURCHASE_REVIEW_REQUIRED",message:messages[code]||"نتیجه عملیات هنوز دریافت نشده است."};}
export function purchaseProfileError(e:unknown){return new ApiError(409,message(e).message);}
function response(res:Response,e:unknown){if(e instanceof z.ZodError)return res.status(400).json({code:"INVALID_INPUT",message:"اطلاعات را دوباره بررسی کن.",error:"اطلاعات را دوباره بررسی کن."});const m=message(e);return res.status(m.code==="ORDER_NOT_FOUND"?404:m.code==="PURCHASE_REVIEW_REQUIRED"?503:409).json({...m,error:m.message});}
export function createPurchaseFirstRuntime(d:RuntimeDependencies){
  // This is an explicit management policy choice, not an identity decision.
  const selfDeclaration=()=>d.selfDeclaration?.()===true;
  async function verifiedAccount(studentId:string,s:ClientSession){
    return !!await User.exists({_id:studentId,blocked:{$ne:true},$or:[{phoneVerified:true},{emailVerified:true}]}).session(s);
  }
  async function recordedAttestation(order:OrderServiceV2,s?:ClientSession){
    return await c("buyer_attestations").findOne({studentId:order.studentId,orderId:order.id,decisionId:order.buyerEligibilityDecisionId,quoteId:order.quote.id,termsDigest:order.terms.contentDigest,termsVersion:order.terms.version,amountToman:order.quote.amountToman,acceptedAt:order.terms.acceptedAt,version:buyerAuthorityVersion,statement:buyerAuthorityStatement,source:"self-declaration"},options(s));
  }
  async function orderAuthority(order:OrderServiceV2,s:ClientSession,match=true){
    if(await recordedAttestation(order,s))return order.buyerEligibilityDecisionId;
    const b=await buyer(order.studentId,s);need(approvedBuyer(b,d.now())&&(!match||b.decisionId===order.buyerEligibilityDecisionId),"BUYER_NOT_CONFIRMED");return b.decisionId;
  }
  async function released(){
    return (await inspectPurchaseRelease(d)).terms;
  }
  async function releaseDiagnostics(){
    const {available,blockers}=await inspectPurchaseRelease(d,true);
    return {available,blockers:describeReleaseBlockers(blockers)};
  }
  async function state(studentId:string,session?:ClientSession){
    const now=d.now(),orders=await ownOrders(studentId,session);
    const legacy=await legacyConflict(studentId,orders,session);
    const gate=!!await released();
    const mode=orders.length||gate&&!legacy?"v2":"legacy";
    const view=mode==="v2"?studentView(orders,studentId,now):null;
    const upgradePending=!!await db("orders").findOne({student:studentId,kind:"upgrade",checkoutStudent:studentId},{projection:{_id:1},...options(session)});
    const attempt=view?.order?await c("attempts").findOne({orderId:view.order.id},{projection:{_id:0,phase:1,createdAt:1},...options(session)}):null;
    const b=await buyer(studentId,session);
    const current=orders.find(o=>o.id===view?.order?.id);
    const attested=!!(current&&await recordedAttestation(current,session));
    const buyerApproved=approvedBuyer(b,now);
    const buyerStatus=buyerApproved?"approved":b?.status==="approved"?"expired":b?.status||"not-requested";
    return {mode,newOrdersEnabled:mode==="v2"&&gate&&!legacy,buyerApproved,buyerStatus,buyerAuthorityAttested:attested,buyerAuthorityMode:selfDeclaration()?"self-declaration":"independent-review",view:view?{...view,newPurchaseAllowed:view.newPurchaseAllowed&&!upgradePending,order:view.order?{...view.order,paymentRequestState:attempt?.phase||"none",linkExpiresAt:attempt?paymentLinkExpiry(attempt.createdAt):undefined}:null}:null};
  }
  async function requireNewContext(studentId:string,s:ClientSession){
    const terms=await released();need(terms,"V2_CLOSED");
    const now=d.now(),orders=await ownOrders(studentId,s);need(!await legacyConflict(studentId,orders,s),"LEGACY_EXISTING");need(!openOrder(orders,now),"STUDENT_PURCHASE_UNRESOLVED");need(!await db("orders").findOne({student:studentId,kind:"upgrade",checkoutStudent:studentId},{session:s}),"STUDENT_PURCHASE_UNRESOLVED");
    const b=await buyer(studentId,s);
    return {terms,b,orders,now};
  }
  async function eligibility(studentId:string,field:StudyField){
    return transaction(async s=>{
      need(await released(),"V2_CLOSED");
      const now=d.now(),orders=await ownOrders(studentId,s);
      need(!await legacyConflict(studentId,orders,s),"LEGACY_EXISTING");
      return {field,available:availableForField(await capacitySnapshot(d,studentId,orders,s,now),field,now)>0};
    });
  }
  async function createComplimentary(actor:string,input:{studentId:string;tier:ServiceTier;hours:number;confirmed:true}){
    return transaction(async s=>{
      const {studentId,tier}=input,now=d.now();
      need(actor!==studentId&&await verifiedAccount(studentId,s)&&!await db("coaches").findOne({uid:studentId},{session:s})&&await User.exists({_id:studentId,role:{$ne:"admin"}}).session(s),"BUYER_NOT_CONFIRMED");
      await requireNewContext(studentId,s);
      need(await db("offers").findOne({tier,enabled:true,days:30},{session:s}),"QUOTE_UNAVAILABLE");
      // One outstanding grant per account; don't silently replace or extend.
      need(!await c("complimentary_grants").findOne({studentId,expiresAt:{$gt:now},redeemedAt:{$exists:false}},{session:s}),"COUPON_INVALID");
      const code="S100-"+randomBytes(12).toString("hex").toUpperCase(),id=ids(),expiresAt=now+input.hours*3600000;
      need(!await db("coupons").findOne({code},{session:s}),"COUPON_INVALID");
      await c("complimentary_grants").insertOne({id,codeHash:couponHash(code),studentId,tier,percent:100,createdBy:actor,issuedAt:now,expiresAt},{session:s});
      return {id,code,tier,expiresAt,percent:100,maxUses:1};
    });
  }
  async function grantFor(studentId:string,tier:ServiceTier,hash:string,now:number,s:ClientSession){
    return c("complimentary_grants").findOne({codeHash:hash,studentId,tier,percent:100,expiresAt:{$gt:now},redeemedAt:{$exists:false}},{session:s});
  }
  async function quote(studentId:string,input:{tier:ServiceTier;field:StudyField;grade:IntakeGrade;code?:string}){
    return transaction(async s=>{
      const {terms,b,orders,now}=await requireNewContext(studentId,s);
      const offer=await db("offers").findOne({tier:input.tier,enabled:true},{session:s});need(offer&&offer.days===30&&Number.isSafeInteger(offer.amount)&&Number.isSafeInteger(offer.share)&&offer.share>=0&&offer.share<=100,"QUOTE_UNAVAILABLE");
      const priorPaid=orders.some(isConfirmed)||!!await db("orders").findOne({student:studentId,paid:true},{session:s});
      const approval=d.tariffApproval()!;
      const pricingInput={id:ids(),studentId,field:input.field,tier:input.tier,now,quoteLifetimeMs:10*60000,tariff:{tier:input.tier,active:true,periodDays:30 as const,version:String(offer._id)+":"+offer.amount+":"+approval,approvalRef:approval,listAmountToman:offer.amount,firstAmountToman:firstMonthPrice({tier:input.tier,amount:offer.amount,days:offer.days})},firstPurchase:{studentId,status:priorPaid?"ineligible" as const:"eligible" as const,reviewRef:"verified-order-history-v2"},capacity:await capacitySnapshot(d,studentId,orders,s,now),terms};
      const confirmed=approvedBuyer(b,now),declaration=selfDeclaration();
      if(declaration)need(await verifiedAccount(studentId,s),"BUYER_NOT_CONFIRMED");
      const priced=confirmed&&!declaration?issuePurchaseQuote({...pricingInput,buyer:{studentId,decisionId:b.decisionId,status:"approved",validUntil:b.validUntil} satisfies BuyerDecision}):previewPurchaseQuote(pricingInput);
      const special=!!input.code&&complimentaryCode.test(input.code)&&!!await c("complimentary_grants").findOne({codeHash:couponHash(input.code)},{projection:{_id:1},session:s});
      const grant=special?await grantFor(studentId,input.tier,couponHash(input.code!),now,s):null;
      const coupon=input.code&&!special?await db("coupons").findOne({code:input.code,expires:{$gt:new Date(now)}},{session:s}):null;
      if(input.code)need(special?grant:coupon&&Number.isInteger(coupon.percent)&&coupon.percent>=1&&coupon.percent<=95,"COUPON_INVALID");
      const discounted=grant?0:coupon?Number((BigInt(priced.amountToman)*BigInt(100-coupon.percent)+99n)/100n):priced.amountToman;
      const pricedGrade:ServerQuote={...priced,grade:input.grade,amountToman:discounted,discountToman:priced.listAmountToman-discounted,...(grant?{coupon:{code:grant.codeHash,percent:100,complimentaryId:grant.id},expiresAt:Math.min(priced.expiresAt,grant.expiresAt)}:coupon?{coupon:{code:input.code!,percent:coupon.percent}}:{})};
      // Complimentary activation has no monetary transaction or VAT receipt.
      const fiscal=grant?undefined:await orderPrice(pricedGrade.listAmountToman,pricedGrade.amountToman,now,s);
      const q:ServerQuote=fiscal?{...pricedGrade,fiscal,amountToman:Number(fiscal.total)}:pricedGrade;
      const contract={version:terms.version,content:terms.content,contentDigest:terms.contentDigest};
      if(declaration||confirmed)await c("quotes").insertOne({studentId,quote:q,terms:contract,offerShare:offer.share,...(declaration?{buyerAuthorityVersion}:{buyerDecisionId:b!.decisionId})},{session:s});
      const {studentId:privateId,fiscal:snapshot,...display}=q;
      return {checkoutReady:declaration||confirmed,quote:{...display,...(grant?{coupon:{code:input.code!,percent:100},complimentary:true}:{}),...(snapshot?{vatToman:Number(snapshot.vat),vatAdded:snapshot.mode==="exclusive"}:{})},terms:contract};
    });
  }
  async function checkout(studentId:string,input:z.infer<typeof startSchema>){
    await transaction(async s=>{
      // Exact retry returns the same unresolved order, even if the gate closes.
      const existing=await c("orders").findOne({studentId,"quote.id":input.quoteId},{session:s});
      if(existing){need(existing.quote.amountToman===input.displayedAmountToman&&existing.terms.version===input.termsVersion&&existing.terms.contentDigest===input.termsDigest,"TERMS_REQUIRED");return;}
      const {terms,b,now}=await requireNewContext(studentId,s);
      const row=await c("quotes").findOne({studentId,"quote.id":input.quoteId},{session:s}) as unknown as QuoteRow|null;
      need(row&&(!finance2()||row.quote.fiscal?.version===2||row.quote.coupon?.complimentaryId&&row.quote.amountToman===0),"QUOTE_UNAVAILABLE");need(row.quote.termsDigest===terms.contentDigest,"TERMS_REQUIRED");
      const declaration=row.buyerAuthorityVersion===buyerAuthorityVersion;
      if(declaration)need(selfDeclaration()&&input.buyerAuthorityConfirmed===true&&await verifiedAccount(studentId,s),"BUYER_NOT_CONFIRMED");
      else need(approvedBuyer(b,now)&&row.buyerDecisionId===b.decisionId,"BUYER_NOT_CONFIRMED");
      const grant=row.quote.coupon?.complimentaryId?await grantFor(studentId,row.quote.tier,row.quote.coupon.code,now,s):null;
      if(row.quote.coupon?.complimentaryId){need(grant&&grant.id===row.quote.coupon.complimentaryId&&row.quote.amountToman===0&&row.quote.coupon.percent===100,"COUPON_INVALID");need(await verifiedAccount(studentId,s),"BUYER_NOT_CONFIRMED");need(await db("offers").findOne({tier:row.quote.tier,enabled:true,days:30},{session:s}),"QUOTE_UNAVAILABLE");}
      else if(row.quote.coupon){const cp=await db("coupons").findOne({code:row.quote.coupon.code,expires:{$gt:new Date(now)}},{session:s});need(cp&&cp.percent===row.quote.coupon.percent&&Number.isInteger(cp.percent)&&cp.percent>=1&&cp.percent<=95,"COUPON_INVALID");}
      need(row.quote.amountToman>0||grant,"COUPON_INVALID");
      const before=await aggregate(d,studentId,s,now),orderId=ids();
      const decisionId=declaration?ids():b!.decisionId!;
      let next=beginPurchase(before,{id:orderId,studentId,quote:row.quote,expectedAmountToman:input.displayedAmountToman,terms:{version:input.termsVersion,contentDigest:input.termsDigest,acceptedAt:now},buyerEligibilityDecisionId:decisionId,reservation:{id:ids(),field:row.quote.field,reservedUntil:Math.min(now+600000,row.quote.expiresAt)},now});
      if(declaration)await c("buyer_attestations").insertOne({decisionId,studentId,orderId,quoteId:row.quote.id,termsVersion:input.termsVersion,termsDigest:input.termsDigest,amountToman:input.displayedAmountToman,acceptedAt:now,version:buyerAuthorityVersion,statement:buyerAuthorityStatement,source:"self-declaration"},{session:s});
      if(grant){
        const claimed=await c("complimentary_grants").updateOne({id:grant.id,studentId,tier:row.quote.tier,expiresAt:{$gt:now},redeemedAt:{$exists:false}},{$set:{redeemedAt:now,orderId,quoteId:row.quote.id}},{session:s});
        need(claimed.modifiedCount===1,"COUPON_INVALID");
        next=confirmComplimentaryPurchase(next,orderId,{grantId:grant.id,redeemedAt:now});
      }
      await persist(before,next,s);
      if(grant)await recordActivity({type:"complimentary-redeemed",actorRole:"student",actorId:studentId,resourceId:orderId,key:orderId,occurredAt:new Date(now)},s);
    });return state(studentId);
  }
  async function payableLink(studentId:string,orderId:string,url:string|undefined,linkExpiresAt:number|undefined){
    const current=await state(studentId);
    return {state:current,linkExpiresAt,...(current.view?.order?.id===orderId&&current.view.journey?.state==="awaiting-payment"&&current.view.order.paymentRequestState==="tracked"&&url&&paymentLinkLive(linkExpiresAt,d.now())?{url}:{})};
  }
  async function requestPayment(studentId:string,orderId:string){
    const provider=d.provider();need(provider,"PAYMENT_REVIEW_REQUIRED");
    const result=await transaction(async s=>{
      const order=await ownOrder(studentId,orderId,s);
      if(order.checkoutReleasedAt!==undefined)throw Error("QUOTE_EXPIRED");
      const existing=await c("attempts").findOne({orderId},{projection:{_id:0},session:s}) as unknown as Attempt|null;
      if(existing){need(existing.phase==="tracked"||existing.phase==="verified","PAYMENT_REVIEW_REQUIRED");return {attempt:existing,claimed:false,pending:order.payment.state==="pending"};}
      need(order.payment.state==="pending"&&order.quote.amountToman>0,"ORDER_NOT_AWAITING_PAYMENT");
      need(await released(),"V2_CLOSED");
      const now=d.now();need(now<order.quote.expiresAt&&now<order.reservation.reservedUntil,"CAPACITY_UNAVAILABLE");
      await orderAuthority(order,s);
      const fresh:Attempt={id:ids(),orderId,phase:"requesting",createdAt:now,updatedAt:now};
      await c("attempts").insertOne(fresh,{session:s});return {attempt:fresh,claimed:true,pending:true};
    });
    const attempt=result.attempt;
    const linkExpiresAt=paymentLinkExpiry(attempt.createdAt);
    if(!result.claimed){
      if(result.pending&&attempt.phase==="tracked"&&!paymentLinkLive(linkExpiresAt,d.now()))return {state:await checkPayment(studentId,orderId),linkExpiresAt};
      return payableLink(studentId,orderId,result.pending&&attempt.phase==="tracked"?attempt.url:undefined,linkExpiresAt);
    }
    try{
      const order=await ownOrder(studentId,orderId);
      const issued=await provider.request(orderId,order.quote.amountToman);
      need(/^[1-9][0-9]{0,15}$/.test(issued.trackId)&&issued.url==="https://gateway.zibal.ir/start/"+issued.trackId,"PAYMENT_REVIEW_REQUIRED");
      need(!await db("orders").findOne({$or:[{upgradeTrackId:issued.trackId},{trackId:issued.trackId},{zibalTrackId:issued.trackId}]}),"PAYMENT_REVIEW_REQUIRED");
      const changed=await c("attempts").updateOne({orderId,id:attempt.id,phase:"requesting"},{$set:{phase:"tracked",trackId:issued.trackId,url:issued.url,updatedAt:d.now(),nextCheckAt:d.now()+30_000}});
      need(changed.matchedCount===1,"PAYMENT_REVIEW_REQUIRED");return payableLink(studentId,orderId,issued.url,linkExpiresAt);
    }catch{await c("attempts").updateOne({orderId,id:attempt.id,phase:"requesting"},{$set:{phase:"review",updatedAt:d.now()}}).catch(()=>{});throw Error("PAYMENT_REVIEW_REQUIRED");}
  }
  async function applyVerified(studentId:string,orderId:string,evidence:VerifiedPaymentEvidence){
    await transaction(async s=>{
      const order=await ownOrder(studentId,orderId,s);
      const prior=await db("orders").findOne({ref:evidence.verificationId,$or:[{purchaseVersion:{$ne:2}},{kind:"upgrade"}]},{session:s});
      need(!prior,"PAYMENT_REFERENCE_ALREADY_RECORDED");
      const before=await aggregate(d,studentId,s,d.now());
      if(order.payment.state!=="pending"){
        // Exact independently verified retry after an already applied outcome.
        need("confirmation" in order.payment&&order.payment.confirmation.verificationId===evidence.verificationId,"PAYMENT_CONFLICT");
        return;
      }
      // A late debit may arrive after a retry was paid. Honor the first
      // confirmed service, record the second debit for refund review, never
      // grant two subscriptions or silently discard independently paid money.
      const canonical=before.orders.filter(o=>o.id!==orderId&&!o.duplicatePaymentOf&&serviceAuthorizedAt(o)!==undefined&&
        (blocksNewPurchase(o,d.now())||serviceAuthorizedAt(o)!>=order.createdAt||(order.checkoutReleasedAt!==undefined&&o.createdAt>=order.checkoutReleasedAt)))
        .sort((a,b)=>a.createdAt-b.createdAt)[0];
      if(canonical){await persist(before,recordDuplicatePurchase(before,evidence,canonical.id),s);await recordActivity({type:"payment-review",actorRole:"student",actorId:studentId,resourceId:orderId,key:orderId,occurredAt:new Date(evidence.verifiedAt)},s);return;}
      let next:PurchaseAggregateV2=before;
      // Disable all newer unpaid checkout links atomically before committing
      // the original payment; their provider tracks remain independently
      // reconcilable in case a debit was already in flight.
      for(const other of before.orders)if(other.id!==orderId&&other.payment.state==="pending"&&other.checkoutReleasedAt===undefined)
        next=releaseCheckout(next,other.id,evidence.verifiedAt,"superseded");
      next=confirmPurchase(next,evidence);await persist(before,next,s);await recordActivity({type:"payment-verified",actorRole:"student",actorId:studentId,resourceId:orderId,key:orderId,occurredAt:new Date(evidence.verifiedAt)},s);
    });
    await c("attempts").updateOne({orderId,phase:"verified","evidence.verificationId":evidence.verificationId},{$set:{appliedAt:d.now()},$unset:{nextCheckAt:"",checkingUntil:"",checkLeaseId:""}});
  }
  async function releaseAfterInquiry(studentId:string,orderId:string,attempt:Attempt,outcome:ZibalSettlement,claimId:string){
    const expiry=paymentLinkExpiry(attempt.createdAt);
    if(outcome.kind!=="terminal"&&(outcome.kind!=="unpaid"||expiry===undefined||d.now()<expiry))return;
    await transaction(async s=>{
      const row=await ownOrder(studentId,orderId,s);
      const claim=await c("attempts").findOne({id:attempt.id,orderId,phase:"verifying",checkLeaseId:claimId,checkingUntil:{$gt:d.now()}},{session:s});
      if(!claim||row.payment.state!=="pending"||row.checkoutReleasedAt!==undefined)return;
      const before=await aggregate(d,studentId,s,d.now());
      const reason=outcome.kind==="terminal"?outcome.status===3?"cancelled":"failed":"unpaid";
      await persist(before,releaseCheckout(before,orderId,d.now(),reason),s);
    });
  }
  async function releaseUnissuedAfterExpiry(studentId:string,attempt:Attempt){
    const expiry=paymentLinkExpiry(attempt.createdAt);
    if(expiry===undefined||d.now()<expiry||attempt.trackId)return;
    await transaction(async s=>{
      const row=await ownOrder(studentId,attempt.orderId,s);
      // The URL is never returned before track persistence. If a timed-out
      // request returns later we still retain its track and reconcile it.
      const current=await c("attempts").findOne({id:attempt.id,orderId:attempt.orderId,trackId:{$exists:false},phase:{$in:["requesting","review"]}},{session:s});
      if(!current||row.payment.state!=="pending")return;
      if(row.checkoutReleasedAt===undefined){
        const before=await aggregate(d,studentId,s,d.now());
        await persist(before,releaseCheckout(before,row.id,d.now(),"unpaid"),s);
      }
      await c("attempts").updateOne({id:attempt.id,orderId:attempt.orderId,trackId:{$exists:false}},{$set:{noTrackReleasedAt:d.now()}},{session:s});
    });
  }
  async function checkPayment(studentId:string,orderId:string){
    const order=await ownOrder(studentId,orderId);
    if(order.payment.state!=="pending")return state(studentId);
    const attempt=await c("attempts").findOne({orderId},{projection:{_id:0}}) as unknown as Attempt|null;
    if(!attempt)return state(studentId);
    if(attempt.phase==="verified"&&attempt.evidence){await applyVerified(studentId,orderId,attempt.evidence);return state(studentId);}
    if(!attempt.trackId){await releaseUnissuedAfterExpiry(studentId,attempt);return state(studentId);}
    if(!["tracked","review","verifying"].includes(attempt.phase))return state(studentId);
    const provider=d.provider();need(provider,"PAYMENT_REVIEW_REQUIRED");
    const now=d.now(),claimId=ids();
    const claim=await c("attempts").updateOne({orderId,id:attempt.id,$or:[{phase:{$in:["tracked","review"]}},{phase:"verifying",checkingUntil:{$lte:now}},{phase:"verifying",checkingUntil:{$exists:false}}]},{$set:{phase:"verifying",updatedAt:now,checkLeaseId:claimId,checkingUntil:now+60_000}});
    if(!claim.matchedCount)return state(studentId);
    const owns={orderId,id:attempt.id,phase:"verifying",checkLeaseId:claimId};
    let evidence:VerifiedPaymentEvidence;
    try{
      const outcome:ZibalSettlement=provider.inspect?await provider.inspect(orderId,attempt.trackId,order.quote.amountToman):
        await provider.verify(orderId,attempt.trackId,order.quote.amountToman).then(ref=>ref?{kind:"verified" as const,ref}:{kind:"pending" as const});
      if(outcome.kind!=="verified"){
        // Commit observed result only while we still own the durable claim.
        const seen=await c("attempts").updateOne(owns,{$set:{lastOutcome:outcome.kind,...("status" in outcome?{lastStatus:outcome.status}:{})}});
        if(!seen.matchedCount)return state(studentId);
        await releaseAfterInquiry(studentId,orderId,attempt,outcome,claimId);
        const current=await ownOrder(studentId,orderId);
        const wait=current.checkoutReleasedAt!==undefined?120_000:30_000;
        await c("attempts").updateOne(owns,{$set:{phase:"tracked",updatedAt:d.now(),nextCheckAt:d.now()+wait},$unset:{checkingUntil:"",checkLeaseId:""}});
        return state(studentId);
      }
      evidence={orderId,quoteId:order.quote.id,amountToman:order.quote.amountToman,verificationId:outcome.ref,verifiedAt:d.now()};
      const saved=await c("attempts").updateOne(owns,{$set:{phase:"verified",evidence,updatedAt:d.now(),nextCheckAt:d.now()},$unset:{checkingUntil:"",checkLeaseId:""}});
      if(!saved.matchedCount)return state(studentId);
    }catch{await c("attempts").updateOne(owns,{$set:{phase:"review",updatedAt:d.now(),nextCheckAt:d.now()+30_000},$unset:{checkingUntil:"",checkLeaseId:""}}).catch(()=>{});throw Error("PAYMENT_REVIEW_REQUIRED");}
    await applyVerified(studentId,orderId,evidence);return state(studentId);
  }
  // Callback-independent reconciliation (including after a closed browser).
  // Bound batches and leases keep parallel processes from double settlement.
  async function checkDuePayments(){
    if(!d.provider())return;
    const now=d.now();
    const attempts=await c("attempts").find({appliedAt:{$exists:false},sweepStoppedAt:{$exists:false},$or:[
      {trackId:{$type:"string"},phase:{$in:["tracked","review","verified"]},$or:[{nextCheckAt:{$lte:now}},{nextCheckAt:{$exists:false}}]},
      {trackId:{$type:"string"},phase:"verifying",$or:[{checkingUntil:{$lte:now}},{checkingUntil:{$exists:false}}]},
      {trackId:{$exists:false},phase:{$in:["requesting","review"]},noTrackReleasedAt:{$exists:false},createdAt:{$lte:now-PAYMENT_LINK_MS}}
    ]},{projection:{orderId:1}}).sort({nextCheckAt:1,createdAt:1}).limit(20).toArray();
    await Promise.allSettled(attempts.map(async row=>{
      const order=await c("orders").findOne({id:row.orderId},{projection:{studentId:1,payment:1,checkoutReleasedAt:1}});
      if(!order||order.payment?.state!=="pending"){
        await c("attempts").updateOne({orderId:row.orderId},{$set:{appliedAt:now},$unset:{nextCheckAt:""}});return;
      }
      // Continue delayed reconciliation for seven days; a later independently
      // verified callback remains accepted at any time.
      if(typeof order.checkoutReleasedAt==="number"&&now-order.checkoutReleasedAt>7*DAY){
        await c("attempts").updateOne({orderId:row.orderId},{$set:{sweepStoppedAt:now},$unset:{nextCheckAt:""}});return;
      }
      await checkPayment(String(order.studentId),String(row.orderId));
    }));
  }
  async function callback(trackId:string){
    if(!/^[1-9][0-9]{0,15}$/.test(trackId))throw Error("ORDER_NOT_FOUND");
    const attempted=await c("attempts").findOne({trackId});need(attempted,"ORDER_NOT_FOUND");
    const row=await c("orders").findOne({id:attempted.orderId});need(row,"ORDER_NOT_FOUND");
    return checkPayment(String(row.studentId),String(row.id));
  }
  async function cancelUnrequested(studentId:string,orderId:string){
    await transaction(async s=>{
      const row=await ownOrder(studentId,orderId,s);need(row.payment.state==="pending","ORDER_NOT_AWAITING_PAYMENT");
      need(!await c("attempts").findOne({orderId},{session:s}),"PAYMENT_ALREADY_REQUESTED");
      const before=await aggregate(d,studentId,s,d.now());
      await persist(before,failPurchase(before,{orderId,quoteId:row.quote.id,outcome:"cancelled",decisionId:"unrequested-"+ids(),confirmedAt:d.now()}),s);await recordActivity({type:"purchase-cancelled",actorRole:"student",actorId:studentId,resourceId:orderId,key:orderId},s);
    });return state(studentId);
  }
  async function saveProfile(studentId:string,p:Record<string,unknown>,name:string){
    const current=await state(studentId);if(current.mode!=="v2")return false;
    await transaction(async s=>{
      const orders=await ownOrders(studentId,s),order=openOrder(orders,d.now());
      need(serviceAuthorized(order),"PAYMENT_REQUIRED");
      need(gradeField(p.grade)===order.quote.field,"FIELD_MISMATCH");
      need(!order.quote.grade,"PROFILE_EVIDENCE_REQUIRED");
      if(order.quote.grade)need(p.grade===intakeGradeText(order.quote.grade,order.quote.field),"FIELD_MISMATCH");
      need(hasCompleteProfile({grade:p.grade,goal:p.goal,consent:p.consent}),"PROFILE_EVIDENCE_REQUIRED");
      const row=await caseFor(studentId,s);
      const revision=order.profile?.revisionId||ids(), completedAt=order.profile?.completedAt||d.now();
      const updated={...p,preferred:order.activation?row?.preferred||order.activation.coachId:"",name,updated:new Date(d.now()),v2ProfileOrder:order.id,v2ProfileRevision:revision,v2ProfileCompletedAt:completedAt};
      await db("cases").updateOne({student:studentId},{$set:updated,$setOnInsert:{coach:"",created:new Date(d.now())}},{upsert:true,session:s});
      if(!order.profile){const before=await aggregate(d,studentId,s,d.now());await persist(before,completePurchaseProfile(before,order.id,{studentId,revisionId:revision,completedAt}),s);}
      await recordActivity({type:order.profile?"profile-updated":"intake-completed",actorRole:"student",actorId:studentId,resourceId:order.id,key:order.profile?ids():order.id},s);
    });return true;
  }
  async function intakeDraft(studentId:string,orderId:string){
    const order=await ownOrder(studentId,orderId);
    need(serviceAuthorized(order)&&order.quote.grade,"PAYMENT_REQUIRED");
    need(!order.profile,"PROFILE_EVIDENCE_REQUIRED");
    const result=await c("intake_drafts").findOne({studentId,orderId},{projection:{_id:0,draft:1,step:1}});
    return {draft:result?.draft?{...result.draft,exam:normalizeIntakeExams(result.draft.exam)}:null,step:result?.step??0};
  }
  async function saveIntakeDraft(studentId:string,input:{orderId:string;draft:StudentIntake;step:number;legacyExamScalar?:boolean}){
    const order=await ownOrder(studentId,input.orderId);
    need(serviceAuthorized(order)&&order.quote.grade&&!order.profile,"PAYMENT_REQUIRED");
    // Draft is separate from case and entitlement evidence, never readable by counselors.
    const expiry=new Date(d.now()+30*DAY);
    const previous=input.legacyExamScalar?await c("intake_drafts").findOne({studentId,orderId:input.orderId},{projection:{"draft.exam":1}}):null;
    const draft={...input.draft,exam:retainLegacyIntakeExams(input.draft.exam,previous?.draft?.exam,input.legacyExamScalar===true)};
    await c("intake_drafts").updateOne({studentId,orderId:input.orderId},{$set:{draft,step:input.step,expiresAt:expiry}},{upsert:true});
    return {ok:true};
  }
  async function saveIntake(studentId:string,input:{orderId:string;draft:StudentIntake;consent:true;legacyExamScalar?:boolean}){
    await transaction(async s=>{
      const order=await ownOrder(studentId,input.orderId,s),now=d.now();
      need(serviceAuthorized(order)&&order.quote.grade,"PAYMENT_REQUIRED");
      need(openOrder(await ownOrders(studentId,s),now)?.id===order.id,"ORDER_NOT_FOUND");
      const row=await caseFor(studentId,s);
      const previousDraft=input.legacyExamScalar&&!order.profile?await c("intake_drafts").findOne({studentId,orderId:order.id},{projection:{"draft.exam":1},session:s}):null;
      const exam=retainLegacyIntakeExams(input.draft.exam,order.profile?row?.intake?.exam:previousDraft?.draft?.exam,input.legacyExamScalar===true);
      const p=confirmedIntake({...input.draft,exam},order.quote.field,order.quote.grade);
      const revision=order.profile?.revisionId||ids(),completedAt=order.profile?.completedAt||now;
      const updated={...p,preferred:order.activation?row?.preferred||order.activation.coachId:"",updated:new Date(now),v2ProfileOrder:order.id,v2ProfileRevision:revision,v2ProfileCompletedAt:completedAt};
      await db("cases").updateOne({student:studentId},{$set:updated,$setOnInsert:{coach:"",created:new Date(now),level:"",resources:""}},{upsert:true,session:s});
      // An existing shared Note identity is never renamed; only the deferred consultation identity is filled.
      await User.updateOne({_id:studentId,name:"کاربر سمپا"},{$set:{name:p.name}},{session:s});
      if(!order.profile){const before=await aggregate(d,studentId,s,now);await persist(before,completePurchaseProfile(before,order.id,{studentId,revisionId:revision,completedAt}),s);}
      await recordActivity({type:order.profile?"profile-updated":"intake-completed",actorRole:"student",actorId:studentId,resourceId:order.id,key:order.profile?ids():order.id,occurredAt:new Date(now)},s);
      await c("intake_drafts").deleteOne({studentId,orderId:order.id},{session:s});
    });
    return state(studentId);
  }
  async function completeProfile(studentId:string,orderId:string){
    const order=await ownOrder(studentId,orderId),row=await caseFor(studentId);
    need(serviceAuthorized(order),"PAYMENT_REQUIRED");
    need(order.profile&&row?.v2ProfileOrder===orderId&&hasCompleteProfile({grade:row.grade,goal:row.goal,consent:row.consent})&&gradeField(row.grade)===order.quote.field,"PROFILE_EVIDENCE_REQUIRED");
    return state(studentId);
  }
  function free(st:CapacityState,coachId:string,ownHold:string,now:number){
    const coach=st.coaches.find(c=>c.id===coachId);
    return !!coach&&coach.approvedLimit>st.holds.filter(h=>h.id!==ownHold&&h.coachId===coachId&&(h.status==="paid"||h.status==="held"&&h.expiresAt>now)).length;
  }
  async function coaches(studentId:string){
    return transaction(async s=>{
      const before=await aggregate(d,studentId,s,d.now()),order=openOrder([...before.orders],d.now());
      need(serviceAuthorized(order)&&order.profile&&!order.activation,"PROFILE_REQUIRED");
      const allowed=before.capacity.coaches.filter(coach=>coach.approvedFields.includes(order.quote.field)&&free(before.capacity,coach.id,order.reservation.id,d.now()));
      const rows=await db("coaches").find({uid:{$in:allowed.map(x=>x.id)},active:true},{projection:{_id:0,uid:1,name:1,publicProfile:1},session:s}).toArray();
      return {coaches:readPublicCoaches(rows).map(({bio,...coach})=>coach)};
    });
  }
  async function selectCoach(studentId:string,input:{orderId:string;coachId:string;startServiceConfirmed:true}){
    await transaction(async s=>{
      const row=await ownOrder(studentId,input.orderId,s);
      if(row.activation){need(row.activation.coachId===input.coachId,"ASSIGNMENT_CONFLICT");return;}
      need(serviceAuthorized(row)&&row.profile,"PROFILE_REQUIRED");
      const authorityId=await orderAuthority(row,s,false);
      const profile=await caseFor(studentId,s);
      need(profile&&profile.v2ProfileOrder===row.id&&hasCompleteProfile({grade:profile.grade,goal:profile.goal,consent:profile.consent})&&gradeField(profile.grade)===row.quote.field,"PROFILE_EVIDENCE_REQUIRED");
      need(!profile.coach||profile.coach===input.coachId,"RENEWAL_REVIEW_REQUIRED");
      const now=d.now(),before=await aggregate(d,studentId,s,now);
      const next=activatePurchase(before,{orderId:row.id,selectedCoachId:input.coachId,assignmentId:ids(),commitId:ids(),now});
      const activated=next.orders.find(o=>o.id===row.id)!;need(activated.activation,"CAPACITY_UNAVAILABLE");
      const coach=await db("coaches").findOne({uid:input.coachId,active:true},{session:s});need(coach,"SELECTED_COACH_UNAVAILABLE");
      // Match the same coach document; concurrent approval/capacity edits
      // conflict with this transaction instead of activating on stale state.
      await db("coaches").updateOne({_id:coach._id},{$inc:{v2CapacityRevision:1}},{session:s});
      const occupied=new Set(await db("cases").distinct("slot",{coach:coach.uid,student:{$ne:studentId}},{session:s}));
      let slot=0;while(occupied.has(slot))slot++;
      need(slot<coach.capacity,"SELECTED_COACH_UNAVAILABLE");
      const quoteRow=await c("quotes").findOne({studentId,"quote.id":row.quote.id},{session:s}) as unknown as QuoteRow|null;need(quoteRow,"QUOTE_UNAVAILABLE");
      const share=coach.commission??quoteRow.offerShare;need(Number.isSafeInteger(share)&&share>=0&&share<=100,"QUOTE_UNAVAILABLE");
      const complimentary=row.payment.state==="complimentary",authorizedAt=serviceAuthorizedAt(row)!;
      // Existing read/entitlement authority receives its first V2-compatible
      // paid service row only at assignment, atomically with the case.
      await db("orders").insertOne({number:row.id,v2OrderId:row.id,student:studentId,coach:coach.uid,purchaseVersion:2,...(complimentary?{paymentProvider:"complimentary-v2",complimentaryGrantId:row.payment.state==="complimentary"?row.payment.grant.grantId:undefined,paymentState:"complimentary"}:{paymentProvider:"zibal-v2",ref:row.payment.state==="verified"?row.payment.confirmation.verificationId:undefined}),paid:true,tier:row.quote.tier,amount:row.quote.amountToman,...(row.quote.fiscal?{fiscal:row.quote.fiscal}:{}),payout:complimentary||row.quote.fiscal?0:Math.floor(row.quote.amountToman*share/100),days:30,installments:1,at:new Date(authorizedAt),startsAt:new Date(now),until:new Date(activated.activation.endsAt),terms:{version:row.terms.version,digest:row.terms.contentDigest,acceptedAt:new Date(row.terms.acceptedAt)},pricing:{list:row.quote.listAmountToman,firstMonth:row.quote.introductory,base:row.quote.amountToman,days:30,share,discount:row.quote.coupon?.percent||0},...(row.quote.coupon?{coupon:complimentary?"تخفیف ۱۰۰٪":row.quote.coupon.code}:{}),v2StartAgreement:{version:"service-start-v1",confirmedAt:new Date(now),buyerDecisionId:authorityId,statement:"درخواست شروع دوره مشاوره را دارم؛ حقوق قانونی خریدار محفوظ است."}},{session:s});
      await db("cases").updateOne({student:studentId},{$set:{coach:coach.uid,slot,preferred:coach.uid,closed:false,updated:new Date(now),v2AssignmentOrder:row.id}},{session:s});
      await persist(before,next,s);
      await recordActivity({type:"advisor-selected",actorRole:"student",actorId:studentId,resourceId:row.id,key:row.id,occurredAt:new Date(now)},s);
    });return state(studentId);
  }
  async function refund(studentId:string,orderId:string){
    await transaction(async s=>{
      const order=await ownOrder(studentId,orderId,s);
      need(!order.duplicatePaymentOf,"PAYMENT_REVIEW_REQUIRED");
      if(order.payment.state==="refund-pending"||order.payment.state==="refunded"||order.payment.state==="complimentary-cancelled")return;
      const before=await aggregate(d,studentId,s,d.now());if(order.payment.state==="complimentary"){need(!order.activation,"ACTIVE_SERVICE_REFUND_REQUIRES_APPROVED_POLICY");await persist(before,cancelComplimentaryPurchase(before,orderId,d.now()),s);await recordActivity({type:"purchase-cancelled",actorRole:"student",actorId:studentId,resourceId:orderId,key:orderId},s);return;}await persist(before,requestPurchaseRefund(before,{orderId,requestId:ids(),requestedAt:d.now()}),s);await recordActivity({type:"refund-requested",actorRole:"student",actorId:studentId,resourceId:orderId,key:orderId},s);
    });return state(studentId);
  }
  async function requestBuyer(studentId:string,type:z.infer<typeof buyerType>|"unclassified"="unclassified"){
    need(await released(),"V2_CLOSED");
    if(selfDeclaration())return state(studentId);
    await transaction(async s=>{
      need(!await legacyConflict(studentId,await ownOrders(studentId,s),s),"LEGACY_EXISTING");
      const b=await buyer(studentId,s);if(approvedBuyer(b,d.now())||b?.status==="pending")return;
      await c("buyers").replaceOne({studentId},{studentId,buyerType:type,status:"pending",requestedAt:d.now()},{upsert:true,session:s});await recordActivity({type:"buyer-review-requested",actorRole:"student",actorId:studentId,key:ids()},s);
    });return state(studentId);
  }
  async function decideBuyer(actor:string,input:{studentId:string;decision:"approved"|"declined";buyerType?:z.infer<typeof buyerType>;reviewRef:string;validUntil?:number;confirmed:true}){
    await transaction(async s=>{
      const b=await buyer(input.studentId,s);need(b&&b.status==="pending"&&input.studentId!==actor,"BUYER_REQUEST_REQUIRED");
      const now=d.now();need(input.decision!=="approved"||Number.isSafeInteger(input.validUntil)&&input.validUntil!>now&&input.validUntil!<=now+90*DAY,"BUYER_NOT_CONFIRMED");
      const reviewedType=input.buyerType??b.buyerType;need(input.decision!=="approved"||reviewedType!=="unclassified","BUYER_NOT_CONFIRMED");
      const decision={studentId:input.studentId,buyerType:reviewedType,status:input.decision,decisionId:ids(),reviewRef:input.reviewRef,reviewedAt:now,actor,requestedAt:b.requestedAt,...(input.decision==="approved"?{validUntil:input.validUntil}:{})};
      await c("buyer_decisions").insertOne({...decision},{session:s});
      await c("buyers").updateOne({studentId:input.studentId,status:"pending"},{$set:decision},{session:s});
    });
  }
  async function adminReview(){
    const requests=await c("buyers").find({},{projection:{_id:0,studentId:1,buyerType:1,status:1,requestedAt:1,validUntil:1,reviewRef:1}}).sort({requestedAt:-1}).limit(500).toArray();
    const all=await c("orders").find({},{projection:{_id:0}}).sort({createdAt:-1}).limit(500).toArray() as unknown as OrderServiceV2[];
    const ids=[...new Set([...requests.map(x=>String(x.studentId)),...all.map(x=>x.studentId)])].filter(x=>/^[a-f0-9]{24}$/.test(x));
    const accounts=await User.find({_id:{$in:ids}}).select("_id name").lean();const names=new Map(accounts.map(x=>[String(x._id),x.name]));
    const now=d.now();
    return {requests:requests.map(({reviewRef,...r})=>({...r,name:names.get(String(r.studentId))||"حساب در دسترس نیست",status:r.status==="approved"&&Number(r.validUntil)<=now?"declined":r.status,...(reviewRef?{decisionRef:reviewRef}:{})})),orders:all.map(o=>({studentId:o.studentId,name:names.get(o.studentId)||"حساب در دسترس نیست",orderId:o.id,tier:o.quote.tier,field:o.quote.field,state:studentView([o],o.studentId,now).journey?.state,amountToman:o.quote.amountToman,...(o.payment.state==="complimentary"||o.payment.state==="complimentary-cancelled"?{complimentary:true}:{}),createdAt:o.createdAt,...(o.activation?{startsAt:o.activation.startsAt,endsAt:o.activation.endsAt}:{})}))};
  }
  async function hasV2(studentId:string,session?:ClientSession){return !!await c("orders").findOne({studentId},{projection:{_id:1},...options(session)});}
  async function reservedSeats(coachId:string,session?:ClientSession){return c("holds").countDocuments({coachId,$or:[{status:"paid"},{status:"held",expiresAt:{$gt:d.now()}}]},options(session));}
  async function capacityWrite<T>(run:(s?:ClientSession)=>Promise<T>):Promise<T>{
    if(!await released()&&!await c("holds").findOne({status:{$in:["held","paid","paid-waiting"]}},{projection:{_id:1}}))return run();
    return transaction(run);
  }
  return {state,released,releaseDiagnostics,createComplimentary,upgradeContext:{now:d.now,providerFor:(v2:boolean)=>v2?d.provider():d.legacyUpgradeProvider?d.legacyUpgradeProvider():d.provider(),transactionReady:d.transactionReady,transaction},eligibility,quote,checkout,requestPayment,checkPayment,checkDuePayments,callback,cancelUnrequested,saveProfile,intakeDraft,saveIntakeDraft,saveIntake,completeProfile,coaches,selectCoach,refund,requestBuyer,decideBuyer,adminReview,hasV2,reservedSeats,capacityWrite};
}
export type PurchaseFirstRuntime=ReturnType<typeof createPurchaseFirstRuntime>;
export function purchaseFirstFor(req:Request):PurchaseFirstRuntime{return req.app.locals.purchaseFirst as PurchaseFirstRuntime;}
export function createPurchaseFirstRouter(){
  const router=Router();
  const handle=(run:(r:PurchaseFirstRuntime,student:string,req:Req)=>Promise<unknown>)=>async(req:Req,res:Response)=>{
    res.set("Cache-Control","no-store");
    try{
      const student=req.user?.id;need(student&&req.user?.role!=="admin","ORDER_NOT_FOUND");
      need(!await db("coaches").findOne({uid:student},{projection:{_id:1}}),"ORDER_NOT_FOUND");
      res.json(await run(purchaseFirstFor(req),student,req));
    }catch(e){response(res,e);}
  };
  router.get("/state",handle((r,s)=>r.state(s)));
  router.post("/eligibility",handle((r,s,req)=>r.eligibility(s,z.object({field:fields}).strict().parse(req.body).field)));
  router.post("/quote",handle((r,s,req)=>r.quote(s,z.object({tier:tiers,field:fields,grade:intakeGradeSchema,code:z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/).optional()}).strict().parse(req.body))));
  router.get("/profile/draft",handle((r,s,req)=>r.intakeDraft(s,rid.parse(req.query.orderId))));
  router.post("/profile/draft",handle((r,s,req)=>r.saveIntakeDraft(s,{...z.object({orderId:rid,draft:intakeDraftSchema,step:z.number().int().min(0).max(5)}).strict().parse(req.body),legacyExamScalar:typeof req.body?.draft?.exam==="string"})));
  router.post("/profile/intake",handle((r,s,req)=>r.saveIntake(s,{...z.object({orderId:rid,draft:intakeDraftSchema,consent:z.literal(true)}).strict().parse(req.body),legacyExamScalar:typeof req.body?.draft?.exam==="string"})));
  router.post("/checkout",handle((r,s,req)=>r.checkout(s,startSchema.parse(req.body))));
  router.post("/payment/request",handle((r,s,req)=>r.requestPayment(s,orderInput.parse(req.body).orderId)));
  router.post("/payment/check",handle((r,s,req)=>r.checkPayment(s,orderInput.parse(req.body).orderId)));
  router.post("/payment/cancel",handle((r,s,req)=>r.cancelUnrequested(s,orderInput.parse(req.body).orderId)));
  router.post("/profile/complete",handle((r,s,req)=>r.completeProfile(s,orderInput.parse(req.body).orderId)));
  router.get("/coaches",handle((r,s)=>r.coaches(s)));
  router.post("/coach/select",handle((r,s,req)=>r.selectCoach(s,z.object({orderId:rid,coachId:uid,startServiceConfirmed:z.literal(true)}).strict().parse(req.body))));
  router.post("/refund/request",handle((r,s,req)=>r.refund(s,orderInput.parse(req.body).orderId)));
  router.post("/buyer/request",handle((r,s,req)=>r.requestBuyer(s,z.object({buyerType:buyerType.optional()}).strict().parse(req.body).buyerType)));
  return router;
}
export function createPurchaseFirstAdminRouter(){
  const router=Router();
  router.get("/release-diagnostics",async(req,res)=>{res.set("Cache-Control","no-store");try{res.json(await purchaseFirstFor(req).releaseDiagnostics());}catch(e){response(res,e);}});
  router.post("/complimentary",async(req:Req,res)=>{res.set("Cache-Control","no-store");try{const input=z.object({studentId:uid,tier:tiers,hours:z.number().int().min(1).max(72),confirmed:z.literal(true)}).strict().parse(req.body);res.json(await purchaseFirstFor(req).createComplimentary(req.user!.id,input));}catch(e){response(res,e);}});
  router.get("/review",async(req,res)=>{try{res.json(await purchaseFirstFor(req).adminReview());}catch(e){response(res,e);}});
  router.post("/buyer-decision",async(req:Req,res)=>{try{const input=z.object({studentId:uid,decision:z.enum(["approved","declined"]),buyerType:buyerType.optional(),reviewRef,validUntil:z.number().int().optional(),confirmed:z.literal(true)}).strict().parse(req.body);await purchaseFirstFor(req).decideBuyer(req.user!.id,input);res.json({ok:true});}catch(e){response(res,e);}});
  return router;
}
export async function purchaseFirstCallback(req:Request,res:Response){
  try{await purchaseFirstFor(req).callback(String(req.query.trackId||""));res.redirect("/app/?purchase-v2=return");}
  catch{res.redirect("/app/?purchase-v2=review");}
}
let transactionReadyAt=0,transactionReady=false;
async function replicaReady(){
  if(Date.now()-transactionReadyAt<60000)return transactionReady;
  try {const hello=await mongoose.connection.db!.admin().command({hello:1});transactionReady=!!hello.setName||hello.msg==="isdbgrid";}
  catch{transactionReady=false;}transactionReadyAt=Date.now();return transactionReady;
}
export function productionPurchaseFirst(){
  return createPurchaseFirstRuntime({
    now:Date.now,
    selfDeclaration:()=>true,
    newOrdersEnabled:()=>process.env.NODE_ENV==="production"&&process.env.CONSULT_PURCHASE_V2_ENABLED==="true",
    releaseEvidence:()=>{try{return JSON.parse(process.env.CONSULT_PURCHASE_V2_RELEASE_EVIDENCE||"null")||undefined;}catch{return undefined;}},
    // Owner chose to publish the management-approved contract without requiring separate
    // approval records. Existing independent-review evidence remains a supported legacy path.
    ownerPublication:()=>process.env.CONSULT_PURCHASE_V2_RELEASE_EVIDENCE?.trim()?undefined:({name:"سمپا مشاوره",publicContact:"sampaforstudy@gmail.com",registryUrl:publicSupplierRegistryUrl,publicBusinessAddress:process.env.CONSULT_PURCHASE_V2_PUBLIC_BUSINESS_ADDRESS?.trim()||undefined}),
    tariffApproval:()=>process.env.CONSULT_PURCHASE_V2_TARIFF_APPROVAL_REF?.trim()||undefined,
    humanitiesCoach:()=>process.env.CONSULT_PURCHASE_V2_HUMANITIES_COACH_UID?.trim(),
    transactionReady:replicaReady,
    legacyUpgradeProvider,
    provider:()=>{
      // V2's strict provider order/amount binding needs independently
      // verified operational evidence; legacy verification is unchanged.
      if(process.env.NODE_ENV!=="production"||process.env.CONSULT_PURCHASE_V2_ZIBAL_BOUND_VERIFIED!=="true")return undefined;
      try{const config=zibalConfig();if(config?.mode!=="live")return undefined;
        const client=zibalClient({...config,callbackUrl:"https://sampastudy.ir/api/payments/zibal-v2"});
        return {request:client.request,verify:client.verifyBoundLive,inspect:client.inspectBoundLive};
      }catch{return undefined;}
    },
  });
}
