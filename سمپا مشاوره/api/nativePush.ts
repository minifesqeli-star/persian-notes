import {Router} from "express";
import {z} from "zod";
import {createHash,randomUUID} from "node:crypto";
import {db,handle,Req,ApiError,oid} from "./db";
import {User} from "../../server/src/models/User.js";
import {verifyToken} from "../../server/src/middleware/auth.js";
import {readNotificationPreferences} from "./notificationPreferences";
import {noticeCategories,type NoticeCategory} from "../notificationPreferences";
import {fcmTransport,type NativeTransport,type NativePayload} from "./nativePushProvider";

export const nativePush=Router(), nativeAnnouncementsAdmin=Router();
type Category=NoticeCategory|"announcements";
const DEVICE_AGE=30*86400000, ttl=(hours:number)=>hours*3600000;
const digest=(token:string)=>createHash("sha256").update(token).digest("hex");
const installation=z.string().uuid();
const token=z.string().regex(/^[A-Za-z0-9:_-]{20,4096}$/);
const registerInput=z.object({installationId:installation,token,platform:z.literal("android")}).strict();
const revokeInput=z.object({installationId:installation}).strict();
let transport:NativeTransport=fcmTransport;
export function setNativePushFixtureTransport(value:NativeTransport){
 if(process.env.NODE_ENV!=="test")throw Error("Fixture transport prohibited");
 transport=value;
}
// Undefined is normal production configuration. Any configured value, even
// empty or malformed, is restricted and fail-closed. Only canonical single ObjectId.
const testUid=()=>{const v=process.env.CONSULT_NATIVE_PUSH_TEST_UID;return typeof v==="string"&&/^[a-f0-9]{24}$/.test(v)?v:null;};
const restricted=()=>process.env.CONSULT_NATIVE_PUSH_TEST_UID!==undefined;
export const nativePushEnabled=()=>transport.enabled()&&(!restricted()||!!testUid());
const enabledFor=(uid:string)=>nativePushEnabled()&&(!restricted()||uid===testUid());
const broadcastsEnabled=()=>nativePushEnabled()&&!restricted();
const testAllowed=(uid:string)=>restricted()&&uid===testUid()&&enabledFor(uid);
// Test work never runs in normal mode. Regular jobs never run in restricted mode.
const workAllowed=(row:any)=>restricted()?row.testOnly===true&&testAllowed(row.uid):row.testOnly!==true&&nativePushEnabled();
export async function nativePushIndexes(){
 await db("native_push_devices").createIndex({installationId:1},{unique:true});
 await db("native_push_devices").createIndex({tokenHash:1},{unique:true});
 await db("native_push_devices").createIndex({uid:1,expiresAt:1});
 await db("native_announcement_rate").createIndex({scope:1},{unique:true});
 await db("native_push_devices").createIndex({expiresAt:1},{expireAfterSeconds:0});
 await db("native_push_jobs").createIndex({key:1},{unique:true});
 await db("native_push_jobs").createIndex({expiresAt:1},{expireAfterSeconds:0});
 await db("native_push_jobs").createIndex({state:1,leaseUntil:1});
 await db("native_push_deliveries").createIndex({jobKey:1,installationId:1},{unique:true});
 await db("native_push_deliveries").createIndex({state:1,nextAt:1});
 await db("native_push_deliveries").createIndex({expiresAt:1},{expireAfterSeconds:0});
 await db("native_announcements").createIndex({key:1},{unique:true});
 await db("native_announcements").createIndex({publishedAt:-1});
 await db("native_announcements").createIndex({expiresAt:1},{expireAfterSeconds:0});
}
function sessionVersion(req:Req){
 const value=verifyToken(req.get("authorization")?.slice(7)||"");
 if(!value||value.sub!==req.user!.id)throw new ApiError(401,"نشست معتبر نیست.");
 return value.ver;
}
nativePush.get("/status",handle(async(req:Req,res)=>{
 const uid=req.user!.id;
 res.json({enabled:enabledFor(uid),...(testAllowed(uid)?{test:true}:{})});
}));
nativePush.post("/check",handle(async(req:Req,res)=>{
 const {installationId}=revokeInput.parse(req.body);
 if(!enabledFor(req.user!.id)&&restricted())return res.json({registered:false,enabled:false});
 const found=await db("native_push_devices").findOne({installationId,uid:req.user!.id,version:sessionVersion(req),expiresAt:{$gt:new Date()}},{projection:{_id:1}});
 res.json({registered:!!found,enabled:enabledFor(req.user!.id)});
}));
nativePush.post("/register",handle(async(req:Req,res)=>{
 if(!enabledFor(req.user!.id))throw new ApiError(503,"ارسال اعلان دستگاه هنوز فعال نیست.");
 const {installationId,token,platform}=registerInput.parse(req.body),uid=req.user!.id,version=sessionVersion(req),now=new Date(),hash=digest(token);
 // Only a valid current account may register. No user id, role, arbitrary platform, or recipient accepted from client.
 const account=await User.findOne({_id:uid,tokenVersion:version,blocked:{$ne:true}}).select("_id").lean();
 if(!account)throw new ApiError(401,"نشست معتبر نیست.");
 const existing=await db("native_push_devices").findOne({installationId});
 const unchanged=existing?.uid===uid&&existing.version===version&&existing.tokenHash===hash&&typeof existing.binding==="string"&&+existing.expiresAt>+now;
 const binding=unchanged?existing!.binding:randomUUID();
 // The fanout snapshot uses an immutable binding birth time, not the heartbeat.
 // Migrate a previously created record conservatively from its last known seenAt.
 const boundAt=unchanged&&existing!.boundAt instanceof Date?existing!.boundAt:unchanged&&existing!.seenAt instanceof Date?existing!.seenAt:now;
 if((!existing||existing.uid!==uid)&&await db("native_push_devices").countDocuments({uid,expiresAt:{$gt:now}})>=5)throw new ApiError(409,"ظرفیت اعلان دستگاه‌ها تکمیل شده است.");
 // A token may not be rebound by a different installation identifier. Rotating a token or switching account on the same installation is valid.
 const collision=await db("native_push_devices").findOne({tokenHash:hash,installationId:{$ne:installationId}});
 if(collision)throw new ApiError(409,"شناسه اعلان دستگاه همخوانی ندارد.");
 try{
  const values={uid,version,platform,token,tokenHash:hash,binding,boundAt,seenAt:now,expiresAt:new Date(+now+DEVICE_AGE)};
  if(existing){
   const result=await db("native_push_devices").updateOne({_id:existing._id,uid:existing.uid,version:existing.version,tokenHash:existing.tokenHash,binding:existing.binding},{$set:values});
   if(!result.matchedCount)throw new ApiError(409,"ثبت دستگاه تغییر کرده؛ دوباره تلاش کن.");
  }else await db("native_push_devices").insertOne({installationId,...values});
 }
 catch(e){if((e as {code?:number}).code===11000)throw new ApiError(409,"ثبت دستگاه هم‌زمان در حال انجام است.");throw e;}
 res.json({registered:true,binding});
}));
nativePush.post("/remove",handle(async(req:Req,res)=>{
 const {installationId}=revokeInput.parse(req.body);
 // Available even while provider is disabled, without exposing other accounts' records.
 await db("native_push_devices").deleteOne({installationId,uid:req.user!.id});
 res.json({ok:true});
}));
nativePush.get("/announcements",handle(async(_req,res)=>{
 if(restricted())return res.json({rows:[]});
 const now=new Date();
 const rows=await db("native_announcements").find({state:"published",expiresAt:{$gt:now}},{projection:{_id:0,title:1,body:1,publishedAt:1,key:1}}).sort({publishedAt:-1}).limit(20).toArray();
 res.json({rows});
}));
const announcementInput=z.object({title:z.string().trim().min(2).max(70),body:z.string().trim().min(2).max(500)}).strict();
const clean=(s:string)=>s.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g," ").replace(/\s+/g," ").trim();
nativeAnnouncementsAdmin.get("/",handle(async(_req,res)=>{
 if(restricted())return res.json({enabled:false,rows:[]});
 const rows=await db("native_announcements").find({},{projection:{_id:0,key:1,title:1,body:1,state:1,createdAt:1,publishedAt:1}}).sort({createdAt:-1}).limit(30).toArray();
 res.json({enabled:broadcastsEnabled(),rows});
}));
nativeAnnouncementsAdmin.post("/draft",handle(async(req:Req,res)=>{
 if(!broadcastsEnabled())throw new ApiError(503,"ارسال اطلاعیه هنوز فعال نیست.");
 const v=announcementInput.parse(req.body),title=clean(v.title),body=clean(v.body),now=new Date();
 if(!title||!body)throw new ApiError(400,"متن اعلان معتبر نیست.");
 if(await db("native_announcements").countDocuments({createdBy:req.user!.id,createdAt:{$gt:new Date(+now-3600000)}})>=10)throw new ApiError(429,"سقف ایجاد پیش‌نویس در این ساعت تکمیل شده است.");
 const key=randomUUID();
 await db("native_announcements").insertOne({key,title,body,state:"draft",createdBy:req.user!.id,createdAt:now,expiresAt:new Date(+now+ttl(24*30))});
 res.json({key,title,body,state:"draft"});
}));
// One atomic rolling-hour reservation record across every API/worker instance.
 // A crash after reservation consumes at most one slot for an hour (fail-closed);
 // retrying the same key reuses its reservation and does not increase the count.
async function reserveGlobalAnnouncement(key:string){
 const scope="project";
 const pipeline=[
  {$set:{scope,active:{$filter:{input:{$ifNull:["$reservations",[]]},as:"r",cond:{$gt:["$$r.at",{$subtract:["$$NOW",3600000]}]}}}}},
  {$set:{reservations:{$cond:[{$in:[key,"$active.key"]},"$active",{$cond:[{$lt:[{$size:"$active"},3]},{$concatArrays:["$active",[{key,at:"$$NOW"}]]},"$active"]}]}}},
  {$unset:"active"}
 ];
 let record;
 try{record=await db("native_announcement_rate").findOneAndUpdate({scope},pipeline,{upsert:true,returnDocument:"after"});}
 catch(e){if((e as {code?:number}).code!==11000)throw e;record=await db("native_announcement_rate").findOneAndUpdate({scope},pipeline,{returnDocument:"after"});}
 return !!record?.reservations?.some((r:{key:string})=>r.key===key);
}
nativeAnnouncementsAdmin.post("/publish",handle(async(req:Req,res)=>{
 const {key,confirm}=z.object({key:z.string().uuid(),confirm:z.literal(true)}).strict().parse(req.body);
 if(!confirm||!broadcastsEnabled())throw new ApiError(503,"ارسال سراسری هنوز فعال نیست.");
 const now=new Date(),a=await db("native_announcements").findOne({key});
 if(!a)throw new ApiError(404,"پیش‌نویس موجود نیست.");
 if(a.state==="published"){await enqueueNative("announcement:"+key,null,"announcements",new Date(+a.publishedAt+ttl(24)));return res.json({state:"published"});}
 if(a.state!=="draft"||+a.expiresAt<=+now)throw new ApiError(409,"پیش‌نویس قابل انتشار نیست.");
 // Broad audience is explicit and immutable. No provider topic exposes an untrusted subscribe path.
 if(!await reserveGlobalAnnouncement(key))throw new ApiError(429,"سقف اعلان‌های سراسری در این ساعت تکمیل شده است.");
 const claimed=await db("native_announcements").updateOne({key,state:"draft"},{$set:{state:"published",publishedAt:now,publishedBy:req.user!.id,expiresAt:new Date(+now+ttl(24*7))}});
 if(!claimed.modifiedCount){
  const published=await db("native_announcements").findOne({key,state:"published"});
  if(published){await enqueueNative("announcement:"+key,null,"announcements",new Date(+published.publishedAt+ttl(24)));return res.json({state:"published"});}
  throw new ApiError(409,"وضعیت تغییر کرده؛ دوباره دریافت کنید.");
 }
 await enqueueNative("announcement:"+key,null,"announcements",new Date(+now+ttl(24)));
 res.json({state:"published",delivery:"queued"});
}));
const labels:Record<Category,string>={announcements:"اطلاعیه تازه‌ای منتشر شده است.",meetings:"جلسه یا یادآوری تازه‌ای داری.",renewals:"زمان بررسی وضعیت اشتراک رسیده است.",messages:"پیام تازه‌ای داری.",study:"رویداد تازه‌ای در برنامه مطالعاتی داری.",exams:"رویداد تازه‌ای در بخش آزمون داری."};
export function nativePayload(category:Category,key:string,expiresAt:Date,now=Date.now()):NativePayload{
 return {title:"سمپا مشاوره",body:labels[category]+" پنل را بررسی کن.",category,tag:digest(key).slice(0,32),ttlSeconds:Math.max(1,Math.min(category==="renewals"?3600:86400,(+expiresAt-now)/1000))};
}
export async function enqueueNative(key:string,uid:string|null,category:Category,expiresAt=new Date(Date.now()+ttl(1))){
 if(!nativePushEnabled()||restricted()||+expiresAt<=Date.now())return;
 // Stable logical keys for reminders and announcements. No personal text or bearer token enters the job.
 await db("native_push_jobs").updateOne({key},{$setOnInsert:{key,uid,category,createdAt:new Date(),expiresAt,state:"queued",leaseUntil:new Date(0)}},{upsert:true}).catch(e=>{if((e as {code?:number}).code!==11000)throw e;});
}
// Only the explicitly allowlisted authenticated account may request a generic
// preview. This is separate from events, reminders and public announcements.
// One request per minute, atomically idempotent on a unique job key.
nativePush.post("/test",handle(async(req:Req,res)=>{
 const uid=req.user!.id;
 if(!testAllowed(uid))throw new ApiError(503,"ارسال آزمایشی در دسترس نیست.");
 z.object({confirm:z.literal(true)}).strict().parse(req.body);
 const version=sessionVersion(req),now=new Date();
 if(!await User.findOne({_id:uid,tokenVersion:version,blocked:{$ne:true}}).select("_id").lean())throw new ApiError(401,"نشست معتبر نیست.");
 if(!(await readNotificationPreferences(uid)).study)throw new ApiError(409,"ابتدا اعلان برنامه و گزارش‌ها را فعال کن.");
 if(!await db("native_push_devices").findOne({uid,version,expiresAt:{$gt:now}},{projection:{_id:1}}))throw new ApiError(409,"ابتدا اعلان گوشی را فعال کن.");
 const minute=Math.floor(+now/60000),key="owner-test:"+digest(uid+":"+minute);
 await db("native_push_jobs").updateOne({key},{$setOnInsert:{key,uid,category:"study",testOnly:true,createdAt:now,expiresAt:new Date(+now+ttl(1/12)),state:"queued",leaseUntil:new Date(0)}},{upsert:true}).catch(e=>{if((e as {code?:number}).code!==11000)throw e;});
 res.json({queued:true});
}));
export function signalNative(uid:string,category?:NoticeCategory){
 if(!category||!noticeCategories.includes(category))return Promise.resolve();
 return enqueueNative("event:"+randomUUID(),uid,category);
}
async function allowDevice(d:any,category:Category){
 const account=await User.findOne({_id:d.uid,tokenVersion:d.version,blocked:{$ne:true}}).select("_id").lean();
 if(!account)return false;
 return (await readNotificationPreferences(d.uid))[category];
}
// Revalidate time-sensitive source records at send time, not just enqueue time.
async function currentReminder(row:any,now:Date){
 if(row.category==="meetings"&&String(row.jobKey).startsWith("meeting:")){
  const match=/^meeting:([a-f0-9]{24}):(student|coach)$/.exec(row.jobKey);
  if(!match)return false;
  const event=await db("events").findOne({_id:oid(match[1]),kind:"meeting"},{projection:{student:1,coach:1,date:1}});
  if(!event||event[match[2]]!==row.uid||!event.coach||Date.parse(event.date)!==+row.expiresAt||Date.parse(event.date)<=+now||Date.parse(event.date)>+now+900000)return false;
  return !!await db("cases").findOne({student:event.student,coach:event.coach,closed:{$ne:true}},{projection:{_id:1}});
 }
 if(row.category==="renewals"&&/^renewal:[a-f0-9]{24}:[a-f0-9]{24}$/.test(row.jobKey)){
  const [,student,cycleId]=row.jobKey.split(":");
  if(student!==row.uid)return false;
  const due=await db("renewal_due").findOne({student,cycleId,dueAt:{$gt:+now}},{projection:{dueAt:1}});
  const base=await db("orders").findOne({_id:oid(cycleId),student,paid:true,kind:{$ne:"upgrade"},until:{$gt:now},paymentState:{$nin:["refunded","refund-pending","failed","cancelled"]}},{projection:{until:1}});
  if(!due||!base||+base.until!==due.dueAt)return false;
  // A later paid base cycle supersedes the old reminder, including a future-start renewal.
  if(await db("orders").findOne({student,paid:true,kind:{$ne:"upgrade"},until:{$gt:base.until},paymentState:{$nin:["refunded","refund-pending","failed","cancelled"]}},{projection:{_id:1}}))return false;
 }
 return true;
}
let running=false;
export async function drainNativePush(now=new Date()){
 if(running||!nativePushEnabled())return;
 running=true;
 try{
  // Repair a crash after publish but before enqueue. Only fresh announcements; no historical blast after first activation.
  if(broadcastsEnabled())for(const a of await db("native_announcements").find({state:"published",publishedAt:{$gt:new Date(+now-ttl(24))}}).limit(30).toArray())await enqueueNative("announcement:"+a.key,null,"announcements",new Date(+a.publishedAt+ttl(24)));
  // In restricted mode discard all prior real jobs/deliveries regardless of batch
  // size. Test jobs for former allowlist recipients also cannot survive a change.
  const excluded=restricted()?{$or:[{testOnly:{$ne:true}},{uid:{$ne:testUid()}}]}:{testOnly:true};
  await db("native_push_jobs").updateMany({state:"queued",...excluded},{$set:{state:"skipped"}});
  await db("native_push_deliveries").updateMany({state:"queued",...excluded},{$set:{state:"skipped"}});
  // Cursor-based fanout and idempotent recipient work items. Re-check permission and account epoch at delivery time.
  for(const j of await db("native_push_jobs").find({state:"queued",expiresAt:{$gt:now},leaseUntil:{$lte:now}}).sort({createdAt:1}).limit(10).toArray()){
   const claim=await db("native_push_jobs").updateOne({_id:j._id,state:"queued",leaseUntil:{$lte:now}},{$set:{leaseUntil:new Date(+now+60000)}});
   if(!claim.modifiedCount)continue;
   if(!workAllowed(j)){await db("native_push_jobs").updateOne({_id:j._id},{$set:{state:"skipped"}});continue;}
   const query={...(j.uid?{uid:j.uid}:{}),expiresAt:{$gt:now},boundAt:{$lte:j.createdAt},...(j.after?{_id:{$gt:j.after}}:{})};
   const devices=await db("native_push_devices").find(query).sort({_id:1}).limit(100).toArray();
   for(const d of devices)await db("native_push_deliveries").updateOne({jobKey:j.key,installationId:d.installationId},{$setOnInsert:{jobKey:j.key,installationId:d.installationId,uid:d.uid,version:d.version,tokenHash:d.tokenHash,binding:d.binding,category:j.category,...(j.testOnly===true?{testOnly:true}:{}),expiresAt:j.expiresAt,state:"queued",attempts:0,nextAt:now}},{upsert:true}).catch(e=>{if((e as {code?:number}).code!==11000)throw e;});
   await db("native_push_jobs").updateOne({_id:j._id},{$set:{state:devices.length===100?"queued":"expanded",...(devices.length?{after:devices.at(-1)!._id}:{}),leaseUntil:new Date(0)}});
  }
  for(const row of await db("native_push_deliveries").find({state:"queued",nextAt:{$lte:now},expiresAt:{$gt:now}}).sort({nextAt:1}).limit(25).toArray()){
   // Lease avoids parallel sends; notification tag mitigates duplicates if a process crashes after provider acceptance.
   const claim=await db("native_push_deliveries").updateOne({_id:row._id,state:"queued",nextAt:{$lte:now}},{$set:{nextAt:new Date(+now+60000)},$inc:{attempts:1}});
   if(!claim.modifiedCount)continue;
   let result:"accepted"|"invalid"|"retry"|"failed"|"skipped"="skipped";
   const d=await db("native_push_devices").findOne({installationId:row.installationId,uid:row.uid,version:row.version,tokenHash:row.tokenHash,binding:row.binding,expiresAt:{$gt:now}});
   if(workAllowed(row)&&d&&await allowDevice(d,row.category)&&await currentReminder(row,now)&&workAllowed(row))result=await transport.send(d.token,{...nativePayload(row.category,row.jobKey,row.expiresAt,+now),binding:d.binding});
   if(result==="invalid"&&d)await db("native_push_devices").deleteOne({_id:d._id,tokenHash:d.tokenHash,binding:d.binding});
   const retry=result==="retry"&&row.attempts<4;
   await db("native_push_deliveries").updateOne({_id:row._id},{$set:{state:retry?"queued":result,nextAt:new Date(+now+Math.min(900000,60000*2**row.attempts))}});
  }
 }finally{running=false;}
}
