import {activityCaptureEnabled,recordActivity} from "./adminActivity";
import {signalNative,enqueueNative} from "./nativePush";
import {readNotificationPreferences} from "./notificationPreferences";
import {pushNoticeBody,type NoticeCategory} from "../notificationPreferences";
import { Router, raw } from "express";
import { createHash } from "node:crypto";
import { CHAT_UPLOAD_BYTES,requestMime,requestFileName,servedName,validatePhoto,validateMagic,allowedPhotoMime } from "./attachmentValidation";
import { EventEmitter } from "node:events";
import { sendNotification } from "web-push";
import { z } from "zod";
import { access, activeAccess, ApiError, db, handle, Req, oid, id } from "./db";
export const live = Router();
const bus = new EventEmitter();
const keys = () => ({
  publicKey: process.env.CONSULT_PUSH_PUBLIC || "",
  privateKey: process.env.CONSULT_PUSH_PRIVATE || "",
  subject: process.env.CONSULT_PUSH_CONTACT || "",
});
export async function push(uid:string,category?:NoticeCategory,preview?:string) {
  const vapidDetails = keys();
  if (!vapidDetails.privateKey) return;
  const body=pushNoticeBody(await readNotificationPreferences(uid),category,preview);
  if(body===null)return;
  for (const s of await db("push").find({ uid }).limit(5).toArray()) {
    try {
      await sendNotification(
        { endpoint: s.endpoint, keys: s.keys },
        JSON.stringify({body}),
        { vapidDetails, TTL: 900, timeout: 5000 },
      );
    } catch (e) {
      if ([404, 410].includes((e as { statusCode: number }).statusCode))
        await db("push").deleteOne({ _id: s._id });
    }
  }
}
export function signal(student: string, coach: string, recipient?: string,category?:NoticeCategory,preview?:string) {
  bus.emit(student + coach);
  if(recipient)void signalNative(recipient,category).catch(()=>console.warn("native queue unavailable"));
  if (recipient)
    void push(recipient,category,preview).catch(() => console.warn("push delivery unavailable"));
}
export async function reminders() {
  const date = new Date();
  const meetings = await db("events")
    .find({
      kind: "meeting",
      date: {
        $gte: date.toISOString(),
        $lte: new Date(+date + 900000).toISOString(),
      },
      reminded: { $exists: false },
    })
    .limit(500)
    .toArray();
  for (const m of meetings) {
    if (!(await db("cases").findOne({ coach: m.coach, student: m.student,closed:{$ne:true} })))
      continue;
    await Promise.all([enqueueNative("meeting:"+String(m._id)+":student",m.student,"meetings",new Date(m.date)),enqueueNative("meeting:"+String(m._id)+":coach",m.coach,"meetings",new Date(m.date))]);
    if (
      (
        await db("events").updateOne(
          { _id: m._id, reminded: { $exists: false } },
          { $set: { reminded: date } },
        )
      ).modifiedCount
    ) {
      bus.emit(m.student+m.coach);
      void push(m.student,"meetings").catch(()=>{});
      void push(m.coach,"meetings").catch(() => {});
    }
  }
}
live.get(
  "/push",
  handle(async (_, res) => {
    const k = keys();
    res.json({ key: k.privateKey && k.subject ? k.publicKey : "" });
  }),
);
live.post(
  "/push",
  handle(async (req: Req, res) => {
    const uid = req.user!.id;
    const endpoint = z
      .string()
      .max(2048)
      .url()
      .refine((s) => {
        const u = new URL(s);
        return (
          u.protocol === "https:" &&
          !u.port &&
          !u.username &&
          !u.password &&
          [
            "fcm.googleapis.com",
            "updates.push.services.mozilla.com",
            "web.push.apple.com",
          ].includes(u.hostname)
        );
      })
      .parse(req.body.endpoint);
    if (req.body.remove) await db("push").deleteOne({ uid, endpoint });
    else {
      const key = z.string().regex(/^[\w-]{16,150}$/);
      const k = z.object({ auth: key, p256dh: key }).parse(req.body.keys);
      if (!keys().privateKey || (await db("push").countDocuments({ uid })) >= 5)
        throw new ApiError(409, "اعلان دستگاه قابل ثبت نیست.");
      await db("push").updateOne(
        { endpoint },
        { $set: { uid, keys: k } },
        { upsert: true },
      );
    }
    res.json({ ok: true });
  }),
);
live.get(
  "/:sid/watch",
  handle(async (req: Req, res) => {
    const { student, coach } = await access(req.user!.id, req.params.sid);
    const channel = student + coach;
    if (!coach || bus.listenerCount(channel) >= 8)
      throw new ApiError(429, "اتصال هم‌زمان زیاد است");
    res.set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
    res.flushHeaders();
    const send = () => {
      res.write("data: reload\n\n");
    };
    bus.on(channel, send);
    const timer = setTimeout(() => res.end(), 50000);
    res.on("close", () => {
      clearTimeout(timer);
      bus.off(channel, send);
    });
    send();
  }),
);
live.post(
  "/:sid/seen",
  handle(async (req: Req, res) => {
    const uid = req.user!.id,
      { student, coach } = await access(uid, req.params.sid);
    const ids = z.array(id).max(200).parse(req.body.ids);
    const r = await db("events").updateMany(
      {
        student,
        coach,
        _id: { $in: ids.map(oid) },
        author: { $ne: uid },
        kind: { $nin: ["private", "analysisDraft"] },
        seen: { $exists: false },
      },
      { $set: { seen: new Date() } },
    );
    if (r.modifiedCount) signal(student, coach);
    res.json({ ok: true });
  }),
);
live.post(
  "/:sid/pin",
  handle(async (req: Req, res) => {
    const { student, coach } = await activeAccess(
      req.user!.id,
      req.params.sid,
      "coach",
    );
    await db("events").updateOne(
      { student, coach, _id: oid(req.body.key), kind: "message" },
      { $set: { pinned: z.boolean().parse(req.body.pinned) } },
    );
    signal(student, coach);
    res.json({ ok: true });
  }),
);
// Idempotency is scoped to the sender and case. A durable media record is
// the recovery anchor; the same attempt may publish its missing message only once.
export async function mediaUploadIndexes(){
  await db("media").createIndex({student:1,coach:1,author:1,uploadId:1},{unique:true,partialFilterExpression:{uploadId:{$type:"string"}}});
  await db("events").createIndex({student:1,coach:1,author:1,uploadId:1},{unique:true,partialFilterExpression:{uploadId:{$type:"string"}}});
}
function mediaAttempt(req:Req){
  const value=req.get("x-upload-id");
  if(value&&!/^[a-zA-Z0-9_-]{16,100}$/.test(value))throw new ApiError(400,"شناسه بارگذاری معتبر نیست.");
  return value;
}
live.post(
  "/:sid/media",
  handle(async(req:Req,_res,next)=>{
    await activeAccess(req.user!.id,req.params.sid);
    if(req.get("content-encoding")&&!/^identity$/i.test(req.get("content-encoding")!))throw new ApiError(415,"فایل را بدون فشرده‌سازی درخواست ارسال کن.");
    next();
  }),
  raw({type:["image/png","image/jpeg","image/heic","image/heif","application/octet-stream","application/pdf","audio/webm","audio/mp4","audio/ogg"],limit:CHAT_UPLOAD_BYTES,inflate:false}),
  handle(async (req: Req, res) => {
    const uid = req.user!.id;
    const { student, coach } = await activeAccess(uid, req.params.sid);
    const bytes = req.body,declared=requestMime(req),name=requestFileName(req);
    if(!coach||!Buffer.isBuffer(bytes)||bytes.length===0)throw new ApiError(400,"نوع یا محتوای فایل معتبر نیست.");
    let mime=declared;
    if(allowedPhotoMime(declared,name))mime=await validatePhoto(declared,name,bytes);
    else validateMagic(declared,bytes,true);
    const uploadId=mime.startsWith("audio/")?undefined:mediaAttempt(req);
    const scope={student,coach,author:uid};
    const digest=uploadId?createHash("sha256").update(bytes).digest("hex"):undefined;
    let file=uploadId?await db("media").findOne({...scope,uploadId},{projection:{bytes:0}}):null;
    const at=new Date();
    if(!file){
      if(await db("media").countDocuments({author:uid,at:{$gt:new Date(+at-86400000)}})>=20)throw new ApiError(429,"سقف روزانه فایل پر شده است.");
      try{
        const inserted=await db("media").insertOne({...scope,at,bytes,mime,...(name?{name}:{}),...(uploadId?{uploadId,digest}:{})});
        file={_id:inserted.insertedId,...scope,at,mime,name,uploadId,digest};
      }catch(e){
        if(!uploadId||(e as {code?:number}).code!==11000)throw e;
        file=await db("media").findOne({...scope,uploadId},{projection:{bytes:0}});
        if(!file)throw e;
      }
    }
    if(uploadId&&(file.digest!==digest||file.mime!==mime))throw new ApiError(409,"شناسه بارگذاری برای فایل دیگری استفاده شده است.",{code:"upload_conflict"});
    const current=await activeAccess(uid,req.params.sid);
    if(current.coach!==coach)throw new ApiError(409,"مشاور تغییر کرده است.");
    const event={...scope,at:file.at,...(activityCaptureEnabled()?{activityCaptureVersion:1}:{}),kind:"message",media:file._id,mime,body:mime.startsWith("audio")?"پیام صوتی":"فایل پیوست",...(file.name?{fileName:file.name}:{})};
    let sent=true,eventId:string|undefined;
    if(uploadId){
      try{
        const result=await db("events").updateOne({...scope,uploadId},{$setOnInsert:{...event,uploadId}},{upsert:true});
        sent=!!result.upsertedCount;eventId=result.upsertedId?String(result.upsertedId):undefined;
      }catch(e){
        if((e as {code?:number}).code!==11000)throw e;
        sent=false;
      }
    }else eventId=String((await db("events").insertOne(event)).insertedId);
    if(!eventId&&uploadId){const previous=await db("events").findOne({...scope,uploadId,activityCaptureVersion:1},{projection:{_id:1}});if(previous)eventId=String(previous._id);}
    if(eventId)await recordActivity({type:"message-sent",actorRole:uid===coach?"coach":"student",actorId:uid,...(uid===coach?{subjectId:student}:{}),key:eventId,occurredAt:file.at});
    if(sent)signal(student,coach,uid===coach?student:coach,"messages");
    res.json({ok:true,...(uploadId?{key:String(file._id)}:{})});
  }),
);
live.get("/:sid/media-status/:uploadId",handle(async(req:Req,res)=>{
  const {student,coach}=await access(req.user!.id,req.params.sid);
  const uploadId=String(req.params.uploadId),scope={student,coach,author:req.user!.id,uploadId};
  if(!/^[a-zA-Z0-9_-]{16,100}$/.test(uploadId))throw new ApiError(400,"شناسه بارگذاری معتبر نیست.");
  const file=await db("media").findOne(scope,{projection:{_id:1}});
  if(!file){res.json({status:"missing"});return;}
  const event=await db("events").findOne({...scope,media:file._id},{projection:{_id:1}});
  res.json(event?{status:"ready",key:String(file._id)}:{status:"pending"});
}));
live.get(
  "/:sid/media/:key",
  handle(async (req: Req, res) => {
    const { student, coach } = await access(req.user!.id, req.params.sid);
    const file = await db("media").findOne({
      student,
      coach,
      _id: oid(req.params.key),
    });
    if (!file) throw new ApiError(404, "فایل یافت نشد");
    res
      .set("Content-Security-Policy", "sandbox; default-src 'none'")
      .attachment(servedName(file.mime,file.name,"sampa"))
      .type(file.mime)
      .send(Buffer.from(file.bytes.buffer));
  }),
);
