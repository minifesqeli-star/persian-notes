import {recordActivity} from "./adminActivity";
import mongoose from "mongoose";
import type { Request, Response } from "express";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdtemp, open, readFile, rm, readdir, lstat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { access, activeAccess, ApiError, db, oid, type Req } from "./db";
import { EXAM_UPLOAD_BYTES, allowedPhotoMime, requestFileName, requestMime, servedName, validateMagic, validatePhoto } from "./attachmentValidation";

const BUCKET="consult_exam_blobs",MAX_FILES=20,STALE_MS=15*60_000,TOMBSTONE_MS=30*24*3600_000;
const readyFilter={$or:[{storageState:{$exists:false}},{storageState:"ready"}]};
export const examFileProjection={_id:1,student:1,coach:1,at:1,mime:1,name:1,size:1};
export const examFilesReady=readyFilter;
const bucket=()=>new mongoose.mongo.GridFSBucket(mongoose.connection.db!,{bucketName:BUCKET});
const collection=(suffix:"files"|"chunks")=>mongoose.connection.db!.collection(BUCKET+"."+suffix);
function duplicate(e:unknown){return (e as {code?:number})?.code===11000;}
export async function examFileIndexes(){
  await db("files").createIndex({student:1,quotaSlot:1},{unique:true,partialFilterExpression:{quotaSlot:{$type:"number"}}});
  await db("files").createIndex({student:1,uploadId:1},{unique:true,partialFilterExpression:{uploadId:{$type:"string"}}});
  await db("files").createIndex({storageState:1,updatedAt:1});
  await db("files").createIndex({blobId:1},{sparse:true});
  await db("files").createIndex({purgeAt:1},{expireAfterSeconds:0});
  // Explicit indexes make concurrent first uploads independent of driver's lazy index creation.
  await collection("files").createIndex({filename:1,uploadDate:1});
  await collection("chunks").createIndex({files_id:1,n:1},{unique:true});
}
function attempt(value:string|undefined){
  if(!value)return randomUUID();
  if(!/^[a-zA-Z0-9_-]{16,100}$/.test(value))throw new ApiError(400,"شناسه بارگذاری معتبر نیست.");
  return value;
}
const pendingError=()=>new ApiError(409,"بارگذاری در حال بررسی است؛ وضعیت فایل را بررسی کن.",{code:"upload_pending"});
function previousResult(row:any,coach:string,digest:string,mime:string){
  if(row.coach!==coach||row.digest!==digest||row.mime!==mime)throw new ApiError(409,"شناسه بارگذاری برای فایل دیگری استفاده شده است.",{code:"upload_conflict"});
  if(row.storageState==="ready")return {ok:true,key:String(row._id)};
  if(row.storageState==="deleted"||row.storageState==="deleting")throw new ApiError(410,"این کارنامه حذف شده است.",{code:"upload_deleted"});
  if(row.storageState==="pending"||row.storageState==="cleaning")throw pendingError();
  return null; // failed after confirmed cleanup; same attempt may be retried
}
/** Legacy count never increases on this version. New slots are unique and bounded
 * by 20 minus legacy count. Concurrent deletion of a legacy record only increases
 * capacity, so no count/insert race can overbook. Pending uploads hold slots. */
async function reserve(student:string,coach:string,uploadId:string,mime:string,name:string|undefined,size:number,digest:string){
  for(let tries=0;tries<3;tries++){
    const prior=await db("files").findOne({student,uploadId});
    if(prior){const result=previousResult(prior,coach,digest,mime);if(result)return {result};}
    const legacy=await db("files").countDocuments({student,storageState:{$exists:false}});
    const reserved=await db("files").find({student,quotaSlot:{$type:"number"}},{projection:{quotaSlot:1}}).toArray();
    const used=new Set(reserved.map(f=>f.quotaSlot));
    for(let slot=1;slot<=MAX_FILES-legacy;slot++){
      if(used.has(slot))continue;
      const key=prior?prior._id:new mongoose.Types.ObjectId(),blobId=new mongoose.Types.ObjectId(),now=new Date();
      const fields={student,coach,uploadId,mime,name,size,digest,quotaSlot:slot,blobId,storageState:"pending",updatedAt:now,at:now};
      try{
        if(prior){
          const updated=await db("files").updateOne({_id:prior._id,student,storageState:"failed"},{$set:fields,$unset:{purgeAt:""}});
          if(!updated.modifiedCount)break;
        }else await db("files").insertOne({_id:key,...fields});
        return {key,blobId};
      }catch(e){if(!duplicate(e))throw e; // another reservation may have won this token or slot
        if(await db("files").findOne({student,uploadId,storageState:{$ne:"failed"}},{projection:{_id:1}}))break;
      }
    }
    const nowPrior=await db("files").findOne({student,uploadId});
    if(nowPrior){const result=previousResult(nowPrior,coach,digest,mime);if(result)return {result};}
  }
  throw new ApiError(409,"سقف ۲۰ فایل کارنامه پر شده است.",{code:"exam_file_quota"});
}
type BlobPointer={_id:any,blobId:any,storageState:string};
/** Deletion is idempotent and only operates on the recorded pointer in this private bucket. */
async function removeBlob(blobId:any){
  if(!blobId)return;
  // GridFS delete can report missing after cleaning chunks; explicit idempotent deletes cover partial uploads.
  await collection("files").deleteOne({_id:blobId});
  await collection("chunks").deleteMany({files_id:blobId});
}
async function clean(row:BlobPointer,terminal:"failed"|"deleted"){
  await removeBlob(row.blobId);
  await db("files").updateOne({_id:row._id,blobId:row.blobId,storageState:row.storageState},{
    $set:{storageState:terminal,updatedAt:new Date(),purgeAt:new Date(Date.now()+TOMBSTONE_MS)},
    $unset:{quotaSlot:"",blobId:""},
  });
}
let sweepRunning=false;
let blobCursor:mongoose.Types.ObjectId|undefined,chunkCursor:mongoose.Types.ObjectId|undefined;
async function sweepTemps(now:number){
  // Private generated dirs; do not follow links or remove other users' data.
  const entries=await readdir(tmpdir(),{withFileTypes:true});
  let cleaned=0;
  for(const entry of entries){
    if(cleaned>=50)break;
    if(!entry.isDirectory()||!/^sampa-(exam|heif)-[A-Za-z0-9]{6}$/.test(entry.name))continue;
    const path=join(tmpdir(),entry.name),info=await lstat(path).catch(()=>null);
    if(!info?.isDirectory()||info.uid!==process.getuid?.()||info.mtimeMs>=now-3600_000)continue;
    await rm(path,{recursive:true,force:true});cleaned++;
  }
}
export async function reconcileExamFiles(now=Date.now()){
  if(sweepRunning)return; sweepRunning=true;
  try{
    const rows=await db("files").find({$or:[
      {storageState:"pending",updatedAt:{$lt:new Date(now-STALE_MS)}},
      {storageState:"cleaning"},{storageState:"deleting"}
    ]},{projection:{_id:1,blobId:1,storageState:1,updatedAt:1}}).limit(50).toArray();
    for(const row of rows){
      if(row.storageState==="pending"){
        // Fence the upload before deleting; a stale uploader cannot publish this pointer.
        const claim=await db("files").updateOne({_id:row._id,blobId:row.blobId,storageState:"pending",updatedAt:row.updatedAt},{$set:{storageState:"cleaning",updatedAt:new Date()}});
        if(!claim.modifiedCount)continue;
        row.storageState="cleaning";
      }
      await clean(row as BlobPointer,row.storageState==="deleting"?"deleted":"failed");
    }
    // A delayed writer after a fenced cleanup may leave a blob or partial
    // chunks. Rotate indexed bounded scans so valid old files do not starve
    // later orphans; verify the pointer immediately before cleanup.
    const cutoff=mongoose.Types.ObjectId.createFromTime(Math.floor((now-STALE_MS)/1000));
    const blobs=await collection("files").find({_id:{$lt:cutoff,...(blobCursor?{$gt:blobCursor}:{})}},{projection:{_id:1}}).sort({_id:1}).limit(100).toArray();
    blobCursor=blobs.length?blobs[blobs.length-1]._id:undefined;
    const partials=await collection("chunks").find({files_id:{$lt:cutoff,...(chunkCursor?{$gt:chunkCursor}:{})}},{projection:{files_id:1,_id:0}}).sort({files_id:1,n:1}).limit(512).toArray();
    chunkCursor=partials.length?partials[partials.length-1].files_id:undefined;
    const ids=new Map<string,mongoose.Types.ObjectId>();
    for(const b of blobs)ids.set(String(b._id),b._id);
    for(const b of partials)ids.set(String(b.files_id),b.files_id);
    for(const blobId of ids.values())
      if(!await db("files").findOne({blobId},{projection:{_id:1}}))await removeBlob(blobId);
    await sweepTemps(now);
  }finally{sweepRunning=false;}
}
let inflight=0;
const users=new Set<string>();
async function receive(req:Request,file:string){
  const length=req.get("content-length");
  if(length&&(!/^\d+$/.test(length)||Number(length)>EXAM_UPLOAD_BYTES+1024*1024)){req.resume();throw new ApiError(413,"حجم فایل بیشتر از ۲۵ مگابایت است.");}
  if(req.get("content-encoding")&&!/^identity$/i.test(req.get("content-encoding")!)){req.resume();throw new ApiError(415,"فایل را بدون فشرده‌سازی درخواست ارسال کن.");}
  const out=await open(file,"wx",0o600),hash=createHash("sha256");
  let size=0;
  const timer=setTimeout(()=>req.destroy(),120_000);timer.unref();
  try{
    // Do not let an expected 413 destroy the socket before its response.
    const body=req.iterator({destroyOnReturn:false});
    for await(const part of body){
      const chunk=Buffer.isBuffer(part)?part:Buffer.from(part);
      size+=chunk.length;
      if(size>EXAM_UPLOAD_BYTES+1024*1024){req.destroy();throw new ApiError(413,"حجم فایل بیشتر از ۲۵ مگابایت است.");}
      // Drain bounded proxy headroom without writing oversized content. The
      // browser receives the actual 413 rather than a broken upload socket.
      if(size>EXAM_UPLOAD_BYTES)continue;
      hash.update(chunk);await out.writeFile(chunk);
    }
    if(size>EXAM_UPLOAD_BYTES)throw new ApiError(413,"حجم فایل بیشتر از ۲۵ مگابایت است.");
    if(!size||!req.complete)throw new ApiError(400,"فایل خالی یا ناقص است.");
    return {size,digest:hash.digest("hex")};
  }finally{clearTimeout(timer);await out.close();}
}
export async function uploadExamFile(req:Req,res:Response){
  const {student,coach}=await activeAccess(req.user!.id,req.params.sid,"student");
  if(!coach)throw new ApiError(409,"مشاور مشخص نیست.");
  const uploadId=attempt(req.get("x-upload-id")),name=requestFileName(req),declared=requestMime(req);
  if(!allowedPhotoMime(declared,name)){req.resume();throw new ApiError(415,"نوع فایل معتبر نیست.");}
  if(inflight>=4||users.has(student)){req.resume();throw new ApiError(429,"بارگذاری دیگری در حال انجام است؛ کمی صبر کن.",{code:"upload_busy"});}
  inflight++;users.add(student);
  let dir:string|undefined;
  try{
    dir=await mkdtemp(join(tmpdir(),"sampa-exam-"));
    const path=join(dir,"original.heic"),{size,digest}=await receive(req,path);
    let mime=declared;
    if(["image/heic","image/heif","application/octet-stream"].includes(mime))mime=await validatePhoto(mime,name,await readFile(path),path,dir);
    else{
      const fd=await open(path,"r");
      try{const head=Buffer.alloc(Math.min(size,12));await fd.read(head,0,head.length,0);validateMagic(mime,head);}
      finally{await fd.close();}
    }
    // Re-check assignment/archival after potentially slow reception and validation.
    const current=await activeAccess(req.user!.id,req.params.sid,"student");
    if(current.coach!==coach)throw new ApiError(409,"مشاور تغییر کرده است؛ دوباره تلاش کن.");
    const reserved=await reserve(student,coach,uploadId,mime,name,size,digest);
    if(reserved.result){res.json(reserved.result);return;}
    const {key,blobId}=reserved;
    if(!key||!blobId)throw new Error("Missing storage reservation");
    try{
      const stream=bucket().openUploadStreamWithId(blobId,"exam-report",{metadata:{recordId:key}});
      await pipeline(createReadStream(path),stream);
      const stored=await collection("files").findOne({_id:blobId},{projection:{length:1}});
      if(stored?.length!==size)throw new Error("Incomplete exam blob");
      const still=await activeAccess(req.user!.id,req.params.sid,"student");
      if(still.coach!==coach)throw new ApiError(409,"مشاور تغییر کرده است.");
      const ready=await db("files").updateOne({_id:key,blobId,storageState:"pending"},{$set:{storageState:"ready",updatedAt:new Date()}});
      if(!ready.modifiedCount)throw pendingError();
      await recordActivity({type:"exam-file-submitted",actorRole:"student",actorId:student,key:String(key)});
    }catch(error){
      // Never delete a ready blob if publishing succeeded but the DB response was lost.
      const current=await db("files").findOne({_id:key,blobId});
      if(current?.storageState==="ready"){res.json({ok:true,key:String(key)});return;}
      if(current?.storageState==="pending"){
        const claim=await db("files").updateOne({_id:key,blobId,storageState:"pending"},{$set:{storageState:"cleaning",updatedAt:new Date()}});
        if(claim.modifiedCount)await clean({_id:key,blobId,storageState:"cleaning"},"failed");
      }else if(!current)await removeBlob(blobId);
      throw error;
    }
    res.json({ok:true,key:String(key)});
  }finally{
    users.delete(student);inflight--;
    if(dir)await rm(dir,{recursive:true,force:true});
  }
}
export async function examFileStatus(req:Req,res:Response){
  const {student,coach}=await access(req.user!.id,req.params.sid,"student");
  const uploadId=attempt(String(req.params.uploadId));
  const row=await db("files").findOne({student,coach,uploadId},{projection:{_id:1,storageState:1}});
  const status=row?.storageState==="cleaning"?"pending":row?.storageState==="deleting"?"deleted":row?.storageState||"missing";
  res.json({status,...(status==="ready"?{key:String(row!._id)}:{})});
}
export async function downloadExamFile(req:Req,res:Response){
  const {student,coach}=await access(req.user!.id,req.params.sid);
  const f=await db("files").findOne({_id:oid(req.params.key),student,coach,...readyFilter});
  if(!f)throw new ApiError(404,"کارنامه در دسترس نیست.");
  res.set("Content-Security-Policy","sandbox; default-src 'none'").attachment(servedName(f.mime,f.name,"report")).type(f.mime);
  if(f.storageState==="ready"&&f.blobId){
    const stored=await collection("files").findOne({_id:f.blobId,"metadata.recordId":f._id},{projection:{length:1}});
    if(!stored||stored.length!==f.size)throw new ApiError(404,"کارنامه در دسترس نیست.");
    res.set("Content-Length",String(f.size));
    try{await pipeline(bucket().openDownloadStream(f.blobId),res);}catch(e){if(res.headersSent||res.destroyed){res.destroy();return;}throw e;}
  }else if(f.bytes&&f.storageState===undefined)res.send(Buffer.from(f.bytes.buffer));
  else throw new ApiError(404,"کارنامه در دسترس نیست.");
}
export async function deleteExamFile(req:Req,res:Response){
  const {student}=await access(req.user!.id,req.params.sid,"student");
  const key=oid(req.body.key),row=await db("files").findOne({_id:key,student});
  if(!row){res.json({ok:true});return;}
  let removed=false;
  if(row.storageState===undefined)removed=!!(await db("files").deleteOne({_id:key,student,storageState:{$exists:false}})).deletedCount;
  else if(row.storageState==="ready"){
    const claimed=await db("files").updateOne({_id:key,student,storageState:"ready",blobId:row.blobId},{$set:{storageState:"deleting",updatedAt:new Date()},$unset:{quotaSlot:""}});
    if(claimed.modifiedCount){await clean({_id:key,blobId:row.blobId,storageState:"deleting"},"deleted");removed=true;}
  }else if(row.storageState==="deleting"){await clean(row as BlobPointer,"deleted");removed=true;}
  else if(row.storageState==="pending"||row.storageState==="cleaning")throw pendingError();
  if(removed)await recordActivity({type:"exam-file-removed",actorRole:"student",actorId:student,key:String(key)});
  res.json({ok:true});
}
