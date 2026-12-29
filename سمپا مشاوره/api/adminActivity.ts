import {Router} from "express";
import {type ClientSession} from "mongoose";
import {createHash} from "node:crypto";
import {z} from "zod";
import {db,handle,ApiError,oid} from "./db";
import {User} from "../../server/src/models/User.js";

export const activityLabels={
 registered:"حساب جدید ثبت شد",
 "payment-verified":"پرداخت اشتراک تأیید شد",
 "payment-review":"پرداخت تأییدشده نیازمند بررسی است",
 "complimentary-redeemed":"اشتراک رایگان ثبت شد",
 "complimentary-granted":"اشتراک هدیه مدیریت ثبت شد",
 "upgrade-verified":"پرداخت ارتقا تأیید شد",
 "upgrade-review":"پرداخت ارتقا نیازمند بررسی است",
 "purchase-cancelled":"سفارش لغو شد",
 "refund-requested":"درخواست انصراف ثبت شد",
 "profile-updated":"پرونده به‌روزرسانی شد",
 "intake-completed":"پرونده تحصیلی تکمیل شد",
 "advisor-selected":"انتخاب مشاور ثبت شد",
 "advisor-assigned":"تخصیص مشاور به‌روزرسانی شد",
 "account-status-changed":"وضعیت حساب به‌روزرسانی شد",
 "plan-published":"برنامه مطالعاتی منتشر شد",
 "plan-revised":"نسخه تازه برنامه منتشر شد",
 "plan-scheduled":"زمان انتشار برنامه ثبت شد",
 "plan-draft-saved":"پیش‌نویس برنامه ذخیره شد",
 "template-created":"قالب برنامه ساخته شد",
 "study-report":"گزارش مطالعه ثبت یا به‌روزرسانی شد",
 "exam-report":"کارنامه آزمون ثبت شد",
 "exam-analysis":"تحلیل آزمون ثبت شد",
 "exam-file-submitted":"فایل کارنامه ثبت شد",
 "exam-file-removed":"فایل کارنامه حذف شد",
 "meeting-updated":"جلسه ثبت یا به‌روزرسانی شد",
 "message-sent":"پیام ارسال شد",
 "advisor-request":"درخواست مشاوره ثبت شد",
 "buyer-review-requested":"درخواست بررسی خریدار ثبت شد",
 "support-request":"درخواست پشتیبانی ثبت شد",
 "rating-submitted":"بازخورد ثبت شد",
 "settlement-requested":"درخواست تسویه ثبت شد",
 "coach-work-recorded":"فعالیت مشاور ثبت شد",
 "plan-change":"درخواست تغییر طرح ثبت شد",
 "consent-updated":"تنظیم رضایت به‌روزرسانی شد",
 "avatar-updated":"نمایه حساب به‌روزرسانی شد",
} as const;
export type AdminActivityType=keyof typeof activityLabels;
export type AdminActorRole="student"|"coach"|"admin"|"system";
type Input={type:AdminActivityType;actorRole:AdminActorRole;actorId:string;subjectId?:string;resourceId?:string;key:string;occurredAt?:Date};
const roles=["student","coach","admin","system"] as const;
const hex=/^[a-f0-9]{24}$/;
const resource=/^(?:[a-f0-9]{24}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/;
const digest=(v:string)=>createHash("sha256").update(v).digest("hex");
export const activityRetentionDays=()=>{const v=Number(process.env.CONSULT_ADMIN_ACTIVITY_RETENTION_DAYS||90);return Number.isSafeInteger(v)&&v>=7&&v<=180?v:90;};
export const activityCaptureEnabled=()=>process.env.CONSULT_ADMIN_ACTIVITY_ENABLE!=="false";
const processSince=new Date().toISOString();
const health={attempts:0,writeErrors:0,invalidEvents:0,dedupeHits:0,suppressed:0};
const bump=(key:keyof typeof health)=>{health[key]=Math.min(1_000_000_000,health[key]+1);};
let lastWarning=0;
function warn(){if(Date.now()-lastWarning>=60000){lastWarning=Date.now();console.warn("admin activity persistence unavailable");}}
export async function adminActivityIndexes(){
 await db("admin_activity").createIndex({dedupeKey:1},{unique:true});
 await db("admin_activity").createIndex({occurredAt:-1,_id:-1});
 await db("admin_activity").createIndex({type:1,occurredAt:-1,_id:-1});
 await db("admin_activity").createIndex({actorRole:1,occurredAt:-1,_id:-1});
 await db("admin_activity").createIndex({actorId:1,occurredAt:-1,_id:-1});
 await db("admin_activity").createIndex({telegramOutboxAt:1,recordedAt:1});
 await db("admin_activity").createIndex({expiresAt:1},{expireAfterSeconds:0});
}
// Only explicit successful domain writes call this. No request/body/header or
// content is accepted, and the dedupe key is an opaque hash of server identifiers.
export async function recordActivity(input:Input,session?:ClientSession){
 if(!activityCaptureEnabled()){bump("suppressed");return;}
 bump("attempts");
 const {type,actorRole,actorId,subjectId,resourceId,key}=input;
 const at=input.occurredAt??new Date(),recordedAt=new Date(),days=activityRetentionDays();
 if(!Object.hasOwn(activityLabels,type)||!roles.includes(actorRole)||!(hex.test(actorId)||actorRole==="system"&&actorId==="system")||
  subjectId!==undefined&&!hex.test(subjectId)||resourceId!==undefined&&!resource.test(resourceId)||
  typeof key!=="string"||!key.length||key.length>300||!(at instanceof Date)||!Number.isFinite(+at)||+at+days*86400000<=+recordedAt){bump("invalidEvents");return;}
 const dedupeKey=digest(type+"\0"+actorId+"\0"+key);
 try{
  const result=await db("admin_activity").updateOne({dedupeKey},{$setOnInsert:{dedupeKey,type,actorRole,actorId,...(subjectId?{subjectId}:{}),...(resourceId?{resourceId}:{}),occurredAt:at,recordedAt,expiresAt:new Date(+at+days*86400000)}},{upsert:true,...(session?{session}:{timeoutMS:1500})});
  if(!result.upsertedCount)bump("dedupeHits");
 }catch(e){if(!session&&(e as {code?:number}).code===11000){bump("dedupeHits");return;}bump("writeErrors");warn();if(session)throw e;}
}
export async function accountActivityRole(uid:string):Promise<AdminActorRole>{
 try{return await db("coaches").findOne({uid,active:true},{projection:{_id:1}})?"coach":await User.exists({_id:uid,role:"admin"})?"admin":"student";}catch{return "student";}
}
const date=z.string().datetime({offset:true});
const query=z.object({limit:z.coerce.number().int().min(1).max(50).default(30),cursor:z.string().max(512).optional(),type:z.enum(Object.keys(activityLabels) as [AdminActivityType,...AdminActivityType[]]).optional(),actorRole:z.enum(roles).optional(),actorId:z.string().regex(/^(?:[a-f0-9]{24}|system)$/).optional(),from:date.optional(),to:date.optional()}).strict();
const cursorSchema=z.object({v:z.literal(1),scope:z.string().regex(/^[a-f0-9]{64}$/),at:z.number().int().nonnegative(),id:z.string().regex(hex)}).strict();
export const adminActivity=Router();
adminActivity.get("/",handle(async(req,res)=>{
 res.set("Cache-Control","no-store");
 const q=query.parse(req.query),from=q.from?new Date(q.from):undefined,to=q.to?new Date(q.to):undefined;
 if(from&&to&&+from>=+to)throw new ApiError(400,"بازه زمانی معتبر نیست.");
 const scope=digest(JSON.stringify([q.type||null,q.actorRole||null,q.actorId||null,from?.toISOString()||null,to?.toISOString()||null]));
 let cursor:z.infer<typeof cursorSchema>|undefined;
 if(q.cursor){try{cursor=cursorSchema.parse(JSON.parse(Buffer.from(q.cursor,"base64url").toString("utf8")));if(cursor.scope!==scope)throw Error();}catch{throw new ApiError(400,"نشان صفحه معتبر نیست.");}}
 const f={...(q.type?{type:q.type}:{}),...(q.actorRole?{actorRole:q.actorRole}:{}),...(q.actorId?{actorId:q.actorId}:{}),expiresAt:{$gt:new Date()},...((from||to)?{occurredAt:{...(from?{$gte:from}:{}),...(to?{$lt:to}:{})}}:{}),...(cursor?{$or:[{occurredAt:{$lt:new Date(cursor.at)}},{occurredAt:new Date(cursor.at),_id:{$lt:oid(cursor.id)}}]}:{})};
 const rows=await db("admin_activity").find(f,{projection:{_id:1,occurredAt:1,recordedAt:1,type:1,actorRole:1,actorId:1,subjectId:1,resourceId:1}}).sort({occurredAt:-1,_id:-1}).limit(q.limit+1).toArray();
 const visible=rows.slice(0,q.limit),ids=[...new Set(visible.flatMap(r=>[r.actorId,r.subjectId]).filter(v=>typeof v==="string"&&hex.test(v)))];
 const names=ids.length?await User.find({_id:{$in:ids}}).select("_id name").lean():[];
 const byId=new Map(names.filter(row=>typeof row.name==="string"&&!/@|[0-9۰-۹]{7,}/.test(row.name)).map(row=>[String(row._id),String(row.name||"").replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g," ").trim().slice(0,100)]));
 const items=visible.flatMap(r=>{if(!Object.hasOwn(activityLabels,r.type))return [];const actorName=byId.get(r.actorId),subjectName=byId.get(r.subjectId);return [{id:String(r._id),occurredAt:r.occurredAt.toISOString(),recordedAt:r.recordedAt.toISOString(),type:r.type,actorRole:r.actorRole,actorId:r.actorId,...(actorName?{actorName}:{}),...(r.subjectId?{subjectId:r.subjectId}:{}),...(subjectName?{subjectName}:{}),...(r.resourceId?{resourceId:r.resourceId}:{}),label:activityLabels[r.type as AdminActivityType]}];});
 const last=visible.at(-1),nextCursor=rows.length>q.limit&&last?Buffer.from(JSON.stringify({v:1,scope,at:+last.occurredAt,id:String(last._id)})).toString("base64url"):null;
 res.json({items,nextCursor,retentionDays:activityRetentionDays(),health:{captureEnabled:activityCaptureEnabled(),processSince,...health}});
}));
