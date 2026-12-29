import {recordActivity} from "./adminActivity";
import {activePolicy} from "./economy/pricing";
import {pricing} from "../economy/taxEngine";
import {finance2} from "./economy/store";
import {enabled as bridgeEnabled} from "./bridge";
import {randomUUID,createHash} from "node:crypto";
import type {ClientSession} from "mongoose";
import type {Document} from "mongodb";
import {z} from "zod";
import {ApiError,db} from "./db";
import {latestBaseCycle} from "./upgradeCycle";
import {isPlanKey,planRanks} from "../planChange";
import {knownRenewalOffer,DAY_MS} from "../subscriptionRenewal";
import {directZibalLink,paymentLinkExpiry,paymentLinkLive} from "../paymentRecovery";
import {upgradeTerms,upgradeTermsVersion,type UpgradeProjection,type UpgradeQuote,type UpgradePending} from "../planUpgrade";
import type {PlanKey} from "../planIdentity";
import type {PurchaseFirstRuntime} from "./purchaseFirst";

const tier=z.enum(["base","smart","all"]),id=z.string().uuid(),cycleId=z.string().regex(/^[0-9a-f]{24}$/);
export const upgradeQuoteInput=z.object({cycleId,tier}).strict();
export const upgradeStartInput=z.object({quoteId:id,amount:z.number().int().positive().max(1_000_000_000),termsVersion:z.literal(upgradeTermsVersion),termsDigest:z.string().regex(/^[a-f0-9]{64}$/),confirmed:z.literal(true)}).strict();
export const upgradeCheckInput=z.object({id}).strict();
const collection=()=>db("orders");
const pendingKey=(student:string)=>({student,kind:"upgrade",checkoutStudent:student});
const opts=(session?:ClientSession)=>session?{session}:{};
const fail=(msg="وضعیت سفارش ارتقا نیازمند بررسی است.")=>new ApiError(409,msg);
const trackPattern=/^[1-9][0-9]{0,15}$/;
const validTrack=(v:unknown):v is string=>typeof v==="string"&&trackPattern.test(v)&&Number.isSafeInteger(Number(v));
const validRef=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,120}$/.test(v);

export async function upgradeIndexes(){
  await db("upgrade_quotes").createIndex({id:1},{unique:true});
  await db("upgrade_quotes").createIndex({expiresAt:1},{expireAfterSeconds:0});
  await collection().createIndex({upgradeQuoteId:1},{unique:true,sparse:true});
  await collection().createIndex({upgradeTrackId:1},{unique:true,sparse:true});
  await collection().createIndex({"upgradeEvidence.ref":1},{unique:true,sparse:true});
  await collection().createIndex({upgradeCycleId:1});
  await collection().createIndex({upgradeState:1,upgradeNextCheck:1},{sparse:true});
}

async function activeCycle(student:string,runtime:PurchaseFirstRuntime,session?:ClientSession,checkEligibility=true){
  const now=runtime.upgradeContext.now(),cycle=await latestBaseCycle(student,true,now,session);
  if(!cycle)return;
  const {base,tier:current}=cycle;
  if(!cycleId.safeParse(String(base._id)).success||!base.coach||base.days!==30||typeof base.ref!=="string"||!base.ref||
      !Number.isSafeInteger(base.amount)||base.amount<=0||base.refunded||base.refundPending)return;
  const record=await db("cases").findOne({student,coach:base.coach,closed:{$ne:true}},opts(session));
  const coach=await db("coaches").findOne({uid:base.coach,active:true},opts(session));
  const mode=await runtime.state(student,session);
  if(bridgeEnabled()&&await db("links").findOne({uid:student,until:{$gt:new Date(now)}},opts(session)))return;
  if(!record||!coach)return;
  const v2=mode.mode==="v2";
  if(v2!== (base.purchaseVersion===2))return;
  if(v2){
    const w=mode.view?.order;
    if(mode.view?.result!=="ready"||mode.view.journey?.state!=="active"||!w||w.id!==base.v2OrderId||w.tier!==base.tier||w.endsAt!==+base.until)return;
    if(!await db("purchase_v2_orders").findOne({studentId:student,id:base.v2OrderId,"payment.state":"verified","activation.endsAt":+base.until},opts(session)))return;
    if(checkEligibility&&(!mode.newOrdersEnabled||!(mode.buyerApproved||mode.buyerAuthorityAttested)))return;
  }
  return {base,current,coach,v2,now};
}

function publicPending(o:Document,now=Date.now()):UpgradePending {
  const valid=validTrack(o.upgradeTrackId)&&o.checkoutUrl==="https://gateway.zibal.ir/start/"+o.upgradeTrackId&&directZibalLink(o.checkoutUrl);
  const linkExpiresAt=paymentLinkExpiry(o.at);
  return {id:o.number,from:o.upgradeFrom,tier:o.tier,amount:o.amount,endsAt:o.upgradeEndsAt,state:o.upgradeState,paid:o.paid===true,linkExpiresAt,
    ...(o.upgradeState==="tracked"&&valid&&!o.paid&&now<o.upgradeEndsAt&&paymentLinkLive(linkExpiresAt,now)?{url:valid}:{}),
    canCheck:!!valid&&!o.paid&&["tracked","review","verified","verifying"].includes(o.upgradeState)};
}
async function choices(current:PlanKey,coach:Document,session?:ClientSession){
  const rows=await db("offers").find({enabled:true,days:30},opts(session)).toArray();
  const from=rows.find(o=>knownRenewalOffer(o,current,true));
  if(!from)return [];
  const at=Date.now(),policy=await activePolicy(at,session);
  return rows.flatMap(target=>{
    const t=target.tier,share=coach.commission??target.share;
    if(!isPlanKey(t)||planRanks[t]<=planRanks[current]||!knownRenewalOffer(target,t,true)||target.amount-from.amount<100||target.amount-from.amount>400_000_000||!Number.isSafeInteger(share)||share<0||share>100)return [];
    const diff=BigInt(target.amount)-BigInt(from.amount);
    const fiscal=finance2()?pricing(diff,diff,at,policy):undefined;
    return [{tier:t,fiscal,amount:fiscal?Number(fiscal.total):target.amount-from.amount,sourcePrice:from.amount as number,targetPrice:target.amount as number,sourceTariff:String(from._id),targetTariff:String(target._id),share}];
  }).sort((a,b)=>planRanks[a.tier]-planRanks[b.tier]);
}
export async function upgradeFor(student:string,runtime:PurchaseFirstRuntime):Promise<UpgradeProjection|null>{
  const pending=await collection().findOne(pendingKey(student));if(pending)return {options:[],pending:publicPending(pending,runtime.upgradeContext.now())};
  if(await collection().findOne({checkoutStudent:student}))return null;
  const active=await activeCycle(student,runtime,undefined,false);
  if(!active)return null;
  const {base,current,coach}=active,options=await choices(current,coach);
  if(!options.length)return null;
  const allowed=await activeCycle(student,runtime);
  const ready=!!allowed&&!!runtime.upgradeContext.providerFor(active.v2)&&await runtime.upgradeContext.transactionReady();
  return {options:ready?options.map(({tier,amount})=>({tier,amount})):[],from:current,cycleId:String(base._id),endsAt:+base.until,unavailable:!ready};
}
function contractDigest(q:Omit<UpgradeQuote,"termsDigest"|"terms">){
  return createHash("sha256").update(JSON.stringify([upgradeTermsVersion,upgradeTerms,q.id,q.cycleId,q.from,q.tier,q.amount,q.sourcePrice,q.targetPrice,q.endsAt,q.expiresAt])).digest("hex");
}
export async function quoteUpgrade(student:string,input:z.infer<typeof upgradeQuoteInput>,runtime:PurchaseFirstRuntime){
  if(!await runtime.upgradeContext.transactionReady())throw fail("درگاه امن ارتقا فعلاً آماده نیست.");
  return runtime.upgradeContext.transaction(async s=>{
    if(await collection().findOne({checkoutStudent:student},{session:s}))throw fail("ابتدا وضعیت سفارش باز را بررسی کن.");
    const active=await activeCycle(student,runtime,s);
    if(!active||String(active.base._id)!==input.cycleId)throw fail("اشتراک معتبر تغییر کرده است.");
    if(!runtime.upgradeContext.providerFor(active.v2))throw fail("درگاه امن ارتقا فعلاً آماده نیست.");
    const selected=(await choices(active.current,active.coach,s)).find(o=>o.tier===input.tier);
    if(!selected)throw fail("این ارتقا در دسترس نیست.");
    const q={id:randomUUID(),cycleId:input.cycleId,from:active.current,tier:input.tier,amount:selected.amount,sourcePrice:selected.sourcePrice,targetPrice:selected.targetPrice,endsAt:+active.base.until,expiresAt:Math.min(active.now+600_000,+active.base.until),termsVersion:upgradeTermsVersion};
    const quote:UpgradeQuote={...q,...(selected.fiscal?{vat:Number(selected.fiscal.vat)}:{}),termsDigest:contractDigest(q),terms:upgradeTerms};
    await db("upgrade_quotes").insertOne({student,quote,...(selected.fiscal?{fiscal:selected.fiscal}:{}), id:q.id, expiresAt:new Date(q.expiresAt),sourceTariff:selected.sourceTariff,targetTariff:selected.targetTariff,share:selected.share,coach:active.base.coach,v2:active.v2},{session:s});
    return quote;
  });
}
async function conflictTrack(track:string,number:string,session?:ClientSession){
  return !!await collection().findOne({number:{$ne:number},$or:[{trackId:track},{zibalTrackId:track},{upgradeTrackId:track}]},opts(session))||
    !!await db("purchase_v2_attempts").findOne({trackId:track},opts(session));
}
export async function startUpgrade(student:string,input:z.infer<typeof upgradeStartInput>,runtime:PurchaseFirstRuntime){
  if(!await runtime.upgradeContext.transactionReady())throw fail("درگاه امن ارتقا فعلاً آماده نیست.");
  const result=await runtime.upgradeContext.transaction(async s=>{
    const existing=await collection().findOne({student,kind:"upgrade",upgradeQuoteId:input.quoteId},{session:s});
    if(existing){
      if(existing.amount!==input.amount||existing.terms?.digest!==input.termsDigest)throw fail("مبلغ سفارش تغییر کرده است.");
      return {row:existing,created:false};
    }
    const saved=await db("upgrade_quotes").findOne({student,id:input.quoteId},{session:s}),q=saved?.quote as UpgradeQuote|undefined;
    const active=await activeCycle(student,runtime,s);
    if(!saved||!q||!active||q.expiresAt<=active.now||q.amount!==input.amount||q.termsDigest!==input.termsDigest||q.termsVersion!==input.termsVersion||
       q.cycleId!==String(active.base._id)||q.from!==active.current||q.endsAt!==+active.base.until||saved.coach!==active.base.coach||saved.v2!==active.v2)throw fail("پیشنهاد منقضی یا نامعتبر است؛ دوباره مبلغ را بررسی کن.");
    if(!runtime.upgradeContext.providerFor(active.v2))throw fail("درگاه امن ارتقا فعلاً آماده نیست.");
    if(await collection().findOne({checkoutStudent:student},{session:s}))throw fail("ابتدا وضعیت سفارش باز را بررسی کن.");
    const fresh=(await choices(active.current,active.coach,s)).find(o=>o.tier===q.tier);
    if(!fresh||fresh.amount!==q.amount||fresh.sourcePrice!==q.sourcePrice||fresh.targetPrice!==q.targetPrice||fresh.sourceTariff!==saved.sourceTariff||fresh.targetTariff!==saved.targetTariff||fresh.share!==saved.share||fresh.fiscal?.policy!==saved.fiscal?.policy)throw fail("تعرفه تغییر کرده است؛ دوباره مبلغ را بررسی کن.");
    const order={number:randomUUID(),student,coach:active.base.coach,kind:"upgrade",upgradeFrom:q.from,upgradeCycleId:q.cycleId,upgradeEndsAt:q.endsAt,upgradeQuoteId:q.id,
      upgradeState:"requesting",upgradeShare:saved.share,checkoutStudent:student,provider:"zibal-upgrade",paymentProvider:"zibal-upgrade",...(active.v2?{purchaseVersion:2}:{}),
      ...(saved.fiscal?{fiscal:saved.fiscal}:{}),tier:q.tier,paid:false,amount:q.amount,payout:0,days:Math.ceil((q.endsAt-active.now)/DAY_MS),installments:1,at:new Date(active.now),paymentState:"starting",
      pricing:{list:q.amount,sourcePrice:q.sourcePrice,targetPrice:q.targetPrice,share:saved.share},terms:{version:q.termsVersion,digest:q.termsDigest,acceptedAt:new Date(active.now)}};
    await collection().insertOne(order,{session:s});return {row:order as Document,created:true};
  }).catch(e=>{if((e as {code?:number}).code===11000)throw fail("ابتدا وضعیت سفارش باز را بررسی کن.");throw e;});
  const {row,created}=result;
  if(!created)return publicPending(row,runtime.upgradeContext.now());
  try{
    const provider=runtime.upgradeContext.providerFor(row.purchaseVersion===2);if(!provider)throw fail();
    const issued=await provider.request(row.number,row.amount);
    if(!validTrack(issued.trackId)||issued.url!=="https://gateway.zibal.ir/start/"+issued.trackId||await conflictTrack(issued.trackId,row.number))throw fail();
    const update=await collection().findOneAndUpdate({number:row.number,kind:"upgrade",upgradeState:"requesting"},
      {$set:{upgradeTrackId:issued.trackId,checkoutUrl:issued.url,upgradeState:"tracked",paymentState:"ready",upgradeNextCheck:new Date(runtime.upgradeContext.now()+120000)}},{returnDocument:"after",includeResultMetadata:false});
    if(!update)throw fail();return publicPending(update,runtime.upgradeContext.now());
  }catch{
    await collection().updateOne({number:row.number,kind:"upgrade",upgradeState:"requesting"},{$set:{upgradeState:"review",paymentState:"review"}});
    throw fail("صدور لینک قطعی نیست؛ سفارش ارتقا برای بررسی محفوظ است. دوباره پرداخت نکن.");
  }
}

async function applyUpgrade(number:string,runtime:PurchaseFirstRuntime){
  return runtime.upgradeContext.transaction(async s=>{
    const row=await collection().findOne({number,kind:"upgrade"},{session:s});
    if(!row)throw fail();if(row.paid||row.upgradeState!=="verified"||!validRef(row.upgradeEvidence?.ref))return publicPending(row,runtime.upgradeContext.now());
    const ref=row.upgradeEvidence.ref,at=Number(row.upgradeEvidence.verifiedAt),now=runtime.upgradeContext.now();
    if(!Number.isSafeInteger(at)||at<0||at>now)throw fail();
    const duplicate=await collection().findOne({ref,number:{$ne:number}},{session:s})||await db("purchase_v2_orders").findOne({"payment.confirmation.verificationId":ref},{session:s})||
      await db("purchase_v2_attempts").findOne({"evidence.verificationId":ref},{session:s});
    if(duplicate){await collection().updateOne({number},{$set:{upgradeState:"review",paymentState:"review"}},{session:s});return publicPending({...row,upgradeState:"review"},runtime.upgradeContext.now());}
    const active=await activeCycle(row.student,runtime,s,false);
    const apply=!!active&&String(active.base._id)===row.upgradeCycleId&&active.current===row.upgradeFrom&&row.coach===active.base.coach&&
      +active.base.until===row.upgradeEndsAt&&active.v2===(row.purchaseVersion===2)&&isPlanKey(row.tier)&&planRanks[row.tier]>planRanks[active.current]&&
      Number.isSafeInteger(at)&&at<=now&&now<row.upgradeEndsAt&&Number.isSafeInteger(row.upgradeShare)&&row.upgradeShare>=0&&row.upgradeShare<=100;
    const updated=await collection().findOneAndUpdate({number,kind:"upgrade",paid:false,upgradeState:"verified"},
      {$set:{paid:true,ref,at:new Date(at),paymentState:apply?"paid":"review",upgradeState:apply?"applied":"review",payout:apply&&!row.fiscal?Math.floor(row.amount*row.upgradeShare/100):0,
        ...(apply?{startsAt:new Date(at),until:new Date(row.upgradeEndsAt),days:Math.ceil((row.upgradeEndsAt-at)/DAY_MS)}:{refundPending:true})},
        $unset:{upgradeNextCheck:"",checkingUntil:"",checkoutUrl:"",...(apply?{checkoutStudent:""}:{})}},{session:s,returnDocument:"after",includeResultMetadata:false});
    if(!updated)throw fail();
    await recordActivity({type:apply?"upgrade-verified":"upgrade-review",actorRole:"student",actorId:row.student,resourceId:String(row._id),key:String(row._id),occurredAt:new Date(at)},s);
    if(apply)await db("plan_change_preferences").deleteOne({student:row.student,cycleId:row.upgradeCycleId,targetTier:row.tier},{session:s});
    return publicPending(updated,runtime.upgradeContext.now());
  });
}
export async function checkUpgrade(student:string,number:string,runtime:PurchaseFirstRuntime){
  const row=await collection().findOne({student,number,kind:"upgrade"});
  if(!row)throw new ApiError(404,"سفارش پیدا نشد.");
  if(row.paid||!validTrack(row.upgradeTrackId))return publicPending(row,runtime.upgradeContext.now());
  if(row.upgradeState==="verified")return applyUpgrade(number,runtime);
  const provider=runtime.upgradeContext.providerFor(row.purchaseVersion===2);if(!provider||!await runtime.upgradeContext.transactionReady())throw fail("استعلام امن درگاه فعلاً در دسترس نیست.");
  const now=runtime.upgradeContext.now();
  const claimed=await collection().findOneAndUpdate({student,number,kind:"upgrade",paid:false,
    $or:[{upgradeState:{$in:["tracked","review"]}},{upgradeState:"verifying",checkingUntil:{$lte:new Date(now)}}]},
    {$set:{upgradeState:"verifying",checkingUntil:new Date(now+45000),paymentState:"verifying"}},{returnDocument:"after",includeResultMetadata:false});
  if(!claimed)return publicPending(row,runtime.upgradeContext.now());
  try{
    if(await conflictTrack(row.upgradeTrackId,number))throw fail();
    const ref=await provider.verify(number,row.upgradeTrackId,row.amount);
    if(!ref){
      const updated=await collection().findOneAndUpdate({number,upgradeState:"verifying",checkingUntil:claimed.checkingUntil},
        {$set:{upgradeState:"tracked",paymentState:"ready",upgradeNextCheck:new Date(now+120000)},$unset:{checkingUntil:""}},{returnDocument:"after",includeResultMetadata:false});
      return publicPending(updated||row,runtime.upgradeContext.now());
    }
    if(!validRef(ref))throw fail();
    const updated=await collection().updateOne({number,upgradeState:"verifying",checkingUntil:claimed.checkingUntil},
      {$set:{upgradeState:"verified",upgradeEvidence:{ref,verifiedAt:runtime.upgradeContext.now()}},$unset:{checkingUntil:""}});
    if(!updated.modifiedCount)throw fail();
  }catch{
    await collection().updateOne({number,upgradeState:"verifying",checkingUntil:claimed.checkingUntil},{$set:{upgradeState:"review",paymentState:"review"},$unset:{checkingUntil:"",upgradeNextCheck:""}});
    throw fail("پرداخت نیازمند بررسی است. همان سفارش را پیگیری کن؛ دوباره پرداخت نکن.");
  }
  return applyUpgrade(number,runtime);
}
export async function upgradeCallback(track:unknown,runtime:PurchaseFirstRuntime){
  if(!validTrack(track))return false;
  const row=await collection().findOne({kind:"upgrade",upgradeTrackId:track});
  if(!row)return false;
  if(await conflictTrack(track,row.number))throw fail();
  await checkUpgrade(row.student,row.number,runtime);return true;
}
let sweep=false;
export async function checkUpgradeDues(runtime:PurchaseFirstRuntime){
  if(sweep)return;sweep=true;
  try{
    const now=new Date(runtime.upgradeContext.now());
    // An interrupted gateway request may already have reached the provider;
    // classify it for support, never open a new order or clear its lock.
    await collection().updateMany({kind:"upgrade",paid:false,upgradeState:"requesting",at:{$lte:new Date(+now-120000)}},{$set:{upgradeState:"review",paymentState:"review"}});
    for(const row of await collection().find({kind:"upgrade",paid:false,upgradeTrackId:{$type:"string"},$or:[{upgradeState:"tracked",upgradeNextCheck:{$lte:now}},{upgradeState:"verified"},{upgradeState:"verifying",checkingUntil:{$lte:now}}]}).limit(10).toArray())
      await checkUpgrade(row.student,row.number,runtime).catch(()=>{});
  }finally{sweep=false;}
}
