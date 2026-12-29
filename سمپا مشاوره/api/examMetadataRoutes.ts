import {activityCaptureEnabled,recordActivity} from "./adminActivity";
import type { Router } from "express";
import { z } from "zod";
import { createHash } from "node:crypto";
import { access, ApiError, db, handle, oid, type Req } from "./db";
import { feature } from "./billing";
import { ExamMetadataError,parseStructuredExamImport,revalidateStructuredExamDraft,structuredResultFields,selectedImportedMetadata,STRUCTURED_EXAM_ORIGIN,type StructuredExamDraft } from "./saie/examMetadata";

const collection=()=>db("exam_metadata_drafts");
const digest=(draft:StructuredExamDraft)=>createHash("sha256").update(JSON.stringify(draft),"utf8").digest("hex");
const confirm=z.object({confirmed:z.literal(true),draftDigest:z.string().regex(/^[a-f0-9]{64}$/)}).strict();
const DAY_MS=86400000;
/** No expiry period is invented. A review window can be configured only
 * after operator/legal approval, with the approval reference. This is
 * access expiry for unreviewed drafts, NOT deletion or legal retention. */
export function configuredDraftExpiry(env:Record<string,string|undefined>,now:Date){
 if(env.CONSULT_EXAM_METADATA_EXPIRY_APPROVED!=="true")return null;
 const raw=env.CONSULT_EXAM_METADATA_REVIEW_WINDOW_DAYS||"",policyRef=env.CONSULT_EXAM_METADATA_EXPIRY_POLICY_REF||"";
 if(!/^[1-9]\d{0,2}$/.test(raw)||Number(raw)>365||!/^[-_\p{L}\p{N}]{1,120}$/u.test(policyRef)||!Number.isFinite(now.getTime()))throw new ApiError(503,"تنظیم بازه بازبینی پیش‌نویس تأییدشده ناقص است.");
 return {expiresAt:new Date(now.getTime()+Number(raw)*DAY_MS),expiryPolicyRef:policyRef};
}
function pendingExpired(doc:any,now=new Date()){
 return doc.status==="draft"&&doc.expiresAt!==undefined&&(!(doc.expiresAt instanceof Date)||!Number.isFinite(doc.expiresAt.getTime())||doc.expiresAt<=now);
}
const viewStatus=(doc:any)=>pendingExpired(doc)?"expired":doc.status;
export async function examMetadataIndexes(){
 await collection().createIndex({student:1,coach:1,createdAt:-1});
 await collection().createIndex({student:1,coach:1,status:1});
}
async function scoped(req:Req){
 const current=await access(req.user!.id,req.params.sid,"coach");
 if(current.closed===true||typeof current.coach!=="string"||current.coach!==req.user!.id)throw new ApiError(403,"پروندهٔ فعال و تخصیص‌یافته لازم است.");
 await feature(current.student,2);
 return {student:current.student as string,coach:current.coach};
}
function normalized(raw:unknown){
 try{return parseStructuredExamImport(raw)}
 catch(e){if(e instanceof ExamMetadataError)throw new ApiError(400,e.message);throw e}
}
function verifyStored(raw:unknown,expected:string){
 try{
   const draft=revalidateStructuredExamDraft(raw);
   if(digest(draft)!==expected)throw new Error("digest");
   return draft;
 }catch{throw new ApiError(409,"پیش‌نویس تغییر کرده یا ناسازگار است؛ ابتدا بررسی دوباره لازم است.")}
}
function dateInTehran(now=new Date()){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Tehran",calendar:"gregory",numberingSystem:"latn",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 return ["year","month","day"].map(type=>parts.find(p=>p.type===type)?.value||"").join("-");
}
const summaryOf=(draft:StructuredExamDraft)=>({title:draft.title,source:draft.source,examDate:draft.examDate,score:draft.score});
const detail=(doc:any,draft:StructuredExamDraft|null)=>({
 draftId:String(doc._id),status:viewStatus(doc),draftDigest:doc.digest,createdAt:doc.createdAt,expiresAt:doc.expiresAt instanceof Date&&Number.isFinite(doc.expiresAt.getTime())?doc.expiresAt:null,
 resultId:doc.status==="committed"?String(doc._id):null,summary:doc.summary,preview:draft
});
async function fetchDraft(scope:{student:string;coach:string},rawId:unknown){
 const _id=oid(rawId);
 const doc=await collection().findOne({...scope,_id});
 if(!doc||doc.status==="discarded")throw new ApiError(404,"پیش‌نویس در دسترس نیست.");
 return doc;
}
/** Mount only under the authenticated existing exams router. The current
 * assigned coach with feature 2 can create/read/explicitly confirm a draft.
 * No external network, provider verification or student data migration. */
export function registerExamMetadataRoutes(exams:Router){
 exams.get("/:sid/metadata",handle(async(req:Req,res)=>{
  const scope=await scoped(req);
  const rows=await collection().find({...scope,status:{$in:["draft","reviewing","committed"]}},{
   projection:{status:1,createdAt:1,summary:1,expiresAt:1}
  }).sort({createdAt:-1}).limit(20).toArray();
  res.json({drafts:rows.map(r=>({draftId:String(r._id),status:viewStatus(r),expiresAt:r.expiresAt instanceof Date&&Number.isFinite(r.expiresAt.getTime())?r.expiresAt:null,title:r.summary?.title,source:r.summary?.source,examDate:r.summary?.examDate,score:r.summary?.score,createdAt:r.createdAt,resultId:r.status==="committed"?String(r._id):null}))});
 }));
 exams.post("/:sid/metadata",handle(async(req:Req,res)=>{
  const scope=await scoped(req),draft=normalized(req.body);
  if(draft.examDate>dateInTehran())throw new ApiError(400,"تاریخ نتیجه آزمون در آینده است.");
  // Best-effort pending count; individual request and normalized payload have
  // hard size/row bounds. This is not a transactional global quota.
  if(await collection().countDocuments({...scope,status:{$in:["draft","reviewing"]}})>=20)throw new ApiError(409,"ابتدا یکی از پیش‌نویس‌های در انتظار را بررسی یا حذف کن.");
  const now=new Date(),hash=digest(draft),expiry=configuredDraftExpiry(process.env,now);
  // No raw source retained, no result created at this stage.
  const row={...scope,status:"draft",createdAt:now,updatedAt:now,digest:hash,summary:summaryOf(draft),payload:draft,...(expiry||{})};
  await scoped(req);
  const written=await collection().insertOne(row);
  res.status(201).json(detail({...row,_id:written.insertedId},draft));
 }));
 exams.get("/:sid/metadata/result/:resultId",handle(async(req:Req,res)=>{
  const scope=await scoped(req),_id=oid(req.params.resultId);
  const doc=await db("results").findOne({...scope,_id,metadataOrigin:STRUCTURED_EXAM_ORIGIN},{
    projection:{rows:1,metadataOrigin:1,stateBasis:1,officialVerification:1,metadataSourceRef:1,metadataAnnotations:1}
  });
  if(!doc)throw new ApiError(404,"فراداده این کارنامه در دسترس نیست.");
  const clean=selectedImportedMetadata({...doc,_id:String(doc._id)});
  if(!clean)throw new ApiError(409,"فراداده سؤال‌به‌سؤال کامل یا سازگار نیست؛ نتیجه عددی را جداگانه بررسی کن.");
  res.json(clean);
 }));
 exams.get("/:sid/metadata/:draftId",handle(async(req:Req,res)=>{
  const scope=await scoped(req),doc=await fetchDraft(scope,req.params.draftId);
  const draft=doc.status==="committed"||pendingExpired(doc)?null:verifyStored(doc.payload,doc.digest);
  res.json(detail(doc,draft));
 }));
 exams.post("/:sid/metadata/:draftId/discard",handle(async(req:Req,res)=>{
  const scope=await scoped(req),body=confirm.parse(req.body),_id=oid(req.params.draftId);
  const result=await collection().updateOne({...scope,_id,status:"draft",digest:body.draftDigest},{$set:{status:"discarded",updatedAt:new Date()},$unset:{payload:1,summary:1}});
  if(!result.modifiedCount)throw new ApiError(409,"پیش‌نویس قبلاً تغییر کرده یا در حال ثبت است.");
  res.json({status:"discarded"});
 }));
 exams.post("/:sid/metadata/:draftId/review",handle(async(req:Req,res)=>{
  const scope=await scoped(req),body=confirm.parse(req.body);
  let doc=await fetchDraft(scope,req.params.draftId);
  if(doc.digest!==body.draftDigest)throw new ApiError(409,"پیش‌نویس نمایش‌داده‌شده تغییر کرده؛ دوباره دریافت کن.");
  if(pendingExpired(doc))throw new ApiError(409,"بازه بازبینی این پیش‌نویس پایان یافته است. پیش‌نویس تازه بساز یا آن را حذف کن.");
  const _id=doc._id,results=db("results"),match={...scope,_id,metadataImportDigest:body.draftDigest};
  if(doc.status==="committed"){
   if(!await results.findOne(match,{projection:{_id:1}}))throw new ApiError(409,"کارنامهٔ ثبت‌شده پیدا نشد؛ بررسی مدیریتی لازم است.");
   return res.json({status:"committed",draftId:String(_id),resultId:String(_id),recovered:true});
  }
  const payload=verifyStored(doc.payload,doc.digest);
  // Claim explicit review before writing result. Discard can only operate
  // on a not-yet-reviewed draft. A retry of a claimed review is idempotent.
  if(doc.status==="draft"){
    await scoped(req);
    await collection().updateOne({...scope,_id,digest:body.draftDigest,status:"draft",$or:[{expiresAt:{$exists:false}},{expiresAt:{$gt:new Date()}}]},{$set:{status:"reviewing",reviewedBy:scope.coach,reviewedAt:new Date(),updatedAt:new Date()}});
    doc=await fetchDraft(scope,req.params.draftId);
  }
  if(pendingExpired(doc))throw new ApiError(409,"بازه بازبینی پیش‌نویس پایان یافته است.");
  if(doc.status!=="reviewing"&&doc.status!=="committed")throw new ApiError(409,"وضعیت پیش‌نویس برای ثبت مناسب نیست.");
  if(doc.reviewedBy!==scope.coach||!(doc.reviewedAt instanceof Date)||!Number.isFinite(doc.reviewedAt.getTime()))throw new ApiError(409,"تأیید صریح مشاور برای این پیش‌نویس ثبت نشده است.");
  const recorded=await results.findOne(match,{projection:{_id:1}});
  let recovered=!!recorded;
  if(doc.status==="committed"&&!recorded)throw new ApiError(409,"کارنامهٔ ثبت‌شده پیدا نشد؛ بررسی مدیریتی لازم است.");
  if(!recorded){
   await scoped(req);
   try{
    await results.insertOne({_id,...scope,at:new Date(),...structuredResultFields(payload,String(_id)),metadataImportDigest:body.draftDigest,metadataReviewedAt:doc.reviewedAt});
   }catch(e){
    if((e as {code?:number})?.code!==11000)throw e;
    if(!await results.findOne(match,{projection:{_id:1}}))throw new ApiError(409,"ثبت کارنامه تداخل دارد؛ بررسی مدیریتی لازم است.");
    recovered=true;
   }
  }
  const committedAt=new Date();
  const committed=await collection().updateOne({...scope,_id,digest:body.draftDigest,status:"reviewing"},{$set:{status:"committed",committedAt,updatedAt:committedAt,...(activityCaptureEnabled()?{activityCaptureVersion:1}:{})},$unset:{payload:1}});
  // Only versions explicitly marked by the new write path can recover a
  // missed event on retry; never backfill older committed imports.
  const source=committed.modifiedCount?{committedAt}:await collection().findOne({...scope,_id,digest:body.draftDigest,status:"committed",activityCaptureVersion:1},{projection:{committedAt:1}});
  if(source?.committedAt instanceof Date)await recordActivity({type:"exam-report",actorRole:"coach",actorId:scope.coach,subjectId:scope.student,resourceId:String(_id),key:String(_id),occurredAt:source.committedAt});
  res.json({status:"committed",draftId:String(_id),resultId:String(_id),recovered});
 }));
}
