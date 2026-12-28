import {test} from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { randomUUID,createHash } from "node:crypto";
import {readFile} from "node:fs/promises";

import {examProxyHarness,rejectedBeforeBody} from "./examProxyHarness";
import {EXAM_UPLOAD_BYTES,CHAT_UPLOAD_BYTES,screenHeif} from "../api/attachmentValidation";
const fixture=()=>readFile(new URL("./fixtures/synthetic-still.heic",import.meta.url));
const sha=(b:Buffer)=>createHash("sha256").update(b).digest("hex");
const pdf=(n:number)=>{const b=Buffer.alloc(n,0x20);if(n>=5)b.write("%PDF-");return b;};
const rawParser=(res:any,cb:any)=>{const parts:Buffer[]=[];res.on("data",(c:Buffer)=>parts.push(c));res.on("end",()=>cb(null,Buffer.concat(parts)));};
test("synthetic HEVC still is genuinely decoded; bounded structural rejection",async()=>{
  const b=await fixture();assert.equal(screenHeif(b,"image/heic"),"image/heic");
  assert.equal(screenHeif(b,"image/heif"),"image/heif");
  assert.throws(()=>screenHeif(b.subarray(0,32),"image/heic"));
  const spoof=Buffer.from(b);spoof.write("avif",8);assert.throws(()=>screenHeif(spoof,"image/heic"));
  const dimension=Buffer.from(b),i=dimension.indexOf(Buffer.from("ispe"));assert(i>0);dimension.writeUInt32BE(100_000,i+8);assert.throws(()=>screenHeif(dimension,"image/heic"));
  const sequence=Buffer.from(b);sequence.write("msf1",8);assert.throws(()=>screenHeif(sequence,"image/heic"));
  // The actual HTTP route below verifies genuine native decoding under limits.
});
test("exam storage boundaries, legacy coexistence, recovery and HEIF/chat authorization",async t=>{
  process.env.ADMIN_EMAILS="boss@example.org";process.env.CONSULT_EXTERNAL_AI_ENABLED="false";
  delete process.env.CONSULT_ZIBAL_MERCHANT;delete process.env.ZIBAL_MERCHANT;delete process.env.CONSULT_PAYMENT_PROVIDER;
  const {app,init}=await import("../api/app");
  const {db}=await import("../api/db");
  const {reconcileExamFiles}=await import("../api/examFiles");
  const mongo=await MongoMemoryServer.create();
  t.after(async()=>{await mongoose.disconnect();await mongo.stop();});
  await mongoose.connect(mongo.getUri());await init();
  const proxy=process.env.SAMPA_NGINX_BIN?await examProxyHarness(app,t,process.env.SAMPA_NGINX_BIN):null;
  const api=request(proxy?proxy.url:app);
  const register=async(name:string)=>{
    const {body}=await api.post("/api/auth/register").send({name,email:name+"@example.org",password:randomUUID()}).expect(201);
    return {id:String(body.user.id),auth:"Bearer "+body.token};
  };
  const student=await register("student"),coach=await register("coach"),other=await register("other");
  await db("coaches").insertOne({uid:coach.id,active:true,name:"fixture coach",capacity:5});
  for(const u of [student,other]){
    await db("cases").insertOne({student:u.id,coach:coach.id,closed:false,updated:new Date()});
    await db("orders").insertOne({student:u.id,tier:"all",paid:true,until:new Date(Date.now()+3600_000),number:randomUUID()});
  }
  const route="/api/exams/"+student.id,chat="/api/live/"+student.id;
  if(proxy)await t.test("real Nginx proxy rejects >26MiB exam and >6MiB chat before body",async()=>{
    assert.equal(await rejectedBeforeBody(proxy.port,route+"/file",26*1024*1024+1,student.auth),413);
    assert.equal(await rejectedBeforeBody(proxy.port,chat+"/media",6*1024*1024+1,student.auth),413);
  });
  const send=(b:Buffer,uploadId=randomUUID(),mime="application/pdf",name="نمونه.pdf",auth=student.auth)=>api.post(route+"/file").set("Authorization",auth).set("X-Upload-Id",uploadId).set("X-File-Name",encodeURIComponent(name)).type(mime).send(b);
  const get=(url:string,auth=student.auth)=>api.get(url).set("Authorization",auth);
  const remove=(key:string,auth=student.auth)=>api.post(route+"/remove").set("Authorization",auth).send({key});
  const getBytes=(url:string,auth=student.auth)=>get(url,auth).buffer(true).parse(rawParser);
  const count=()=>db("files").countDocuments({student:student.id,storageState:"ready"});
  const blobs=mongoose.connection.db!.collection("consult_exam_blobs.files"),chunks=mongoose.connection.db!.collection("consult_exam_blobs.chunks");
  const legacy=await db("files").insertOne({student:student.id,coach:coach.id,at:new Date(),mime:"application/pdf",bytes:pdf(38)});
  const legacyKey=String(legacy.insertedId);
  assert.equal(sha((await getBytes(route+"/file/"+legacyKey,coach.auth).expect(200)).body),sha(pdf(38)));
  await t.test("0 and MIME spoof rejected; 25MiB+1 413; cross-case and coach upload forbidden",async()=>{
    await send(Buffer.alloc(0)).expect(400);
    await send(Buffer.from("not pdf")).expect(400);
    await send(pdf(50),randomUUID(),"image/png","spoof.png").expect(400);
    await send(pdf(EXAM_UPLOAD_BYTES+1)).expect(413);
    await send(pdf(20),randomUUID(),"application/pdf","other.pdf",other.auth).expect(403);
    await send(pdf(20),randomUUID(),"application/pdf","coach.pdf",coach.auth).expect(403);
    assert.equal(await blobs.countDocuments(),0);
  });
  let maximumKey="";
  await t.test("actual uploads 5MiB ±1, 16MiB ±1 and 25MiB ±1; exact hash and original bytes",async()=>{
    for(const n of [CHAT_UPLOAD_BYTES-1,CHAT_UPLOAD_BYTES,CHAT_UPLOAD_BYTES+1,16*1024*1024-1,16*1024*1024,16*1024*1024+1,EXAM_UPLOAD_BYTES-1,EXAM_UPLOAD_BYTES]){
      const b=pdf(n),token=randomUUID(),r=await send(b,token).expect(200);assert.equal(r.body.ok,true);const key=r.body.key;
      const record=await db("files").findOne({_id:new mongoose.Types.ObjectId(key)});
      assert.equal(record?.bytes,undefined);assert.equal(record?.size,n);assert.equal(record?.storageState,"ready");
      const received=await getBytes(route+"/file/"+key,coach.auth).expect(200);
      assert.equal(received.body.length,n);assert.equal(sha(received.body),sha(b));
      const status=await get(route+"/file-status/"+token).expect(200);assert.deepEqual(status.body,{status:"ready",key});
      if(n===EXAM_UPLOAD_BYTES){maximumKey=key;await send(b,token).expect(200).expect(r=>assert.equal(r.body.key,key));await send(pdf(n-1),token).expect(409);}
      else await remove(key).expect(200);
    }
    assert.equal(await count(),1);assert.equal(await blobs.countDocuments(),1);
  });
  await t.test("scope, legacy and GridFS deletion, no metadata internals in list",async()=>{
    await getBytes(route+"/file/"+maximumKey,other.auth).expect(403);
    await remove(maximumKey,coach.auth).expect(403);
    const list=await get(route,coach.auth).expect(200);
    assert.equal(list.body.files.length,2);
    for(const f of list.body.files){for(const k of ["bytes","blobId","storageState","quotaSlot","digest","uploadId"])assert.equal(f[k],undefined);}
    await remove(maximumKey).expect(200);await remove(maximumKey).expect(200);await getBytes(route+"/file/"+maximumKey).expect(404);
    assert.equal(await blobs.countDocuments(),0);assert.equal(await chunks.countDocuments(),0);
    await remove(legacyKey).expect(200);await getBytes(route+"/file/"+legacyKey).expect(404);
  });
  await t.test("20 slot quota includes legacy, concurrent attempts cannot overbook",async()=>{
    await db("files").insertMany(Array.from({length:19},()=>({student:student.id,coach:coach.id,at:new Date(),mime:"application/pdf",bytes:pdf(20)})));
    const replies=await Promise.all([send(pdf(100)),send(pdf(101))]);
    assert.equal(replies.filter(x=>x.status===200).length,1);assert(replies.every(x=>[200,409,429].includes(x.status)));
    assert.equal(await db("files").countDocuments({student:student.id,$or:[{storageState:{$exists:false}},{storageState:"ready"}]}),20);
    await send(pdf(21)).expect(409);
    for(const row of await db("files").find({student:student.id,$or:[{storageState:{$exists:false}},{storageState:"ready"}]}).toArray())await remove(String(row._id)).expect(200);
  });
  await t.test("stale partial, durable orphan and deleting records reconciled, ready retained",async()=>{
    const old=new Date(Date.now()-3600_000),orphan=mongoose.Types.ObjectId.createFromTime(Math.floor(+old/1000)),partial=new mongoose.Types.ObjectId("6a000000abcdef1234567890"),key=new mongoose.Types.ObjectId();
    await db("files").insertOne({_id:key,student:student.id,coach:coach.id,storageState:"pending",uploadId:randomUUID(),blobId:partial,quotaSlot:1,updatedAt:old});
    await chunks.insertOne({files_id:partial,n:0,data:Buffer.from("partial")});
    await blobs.insertOne({_id:orphan,filename:"orphan",length:1,chunkSize:261120,uploadDate:old});
    await chunks.insertOne({files_id:orphan,n:0,data:Buffer.from("x")});
    const ready=await send(pdf(18)).expect(200);
    await reconcileExamFiles();
    assert.equal((await db("files").findOne({_id:key}))?.storageState,"failed");
    assert.equal(await blobs.countDocuments({_id:orphan}),0);assert.equal(await chunks.countDocuments({files_id:{$in:[orphan,partial]}}),0);
    await getBytes(route+"/file/"+ready.body.key).expect(200);
    await remove(ready.body.key).expect(200);
  });
  await t.test("pending is hidden; stale attempt can retry same key after cleanup, deleted attempt cannot resurrect",async()=>{
    const old=new Date(Date.now()-3600_000),key=new mongoose.Types.ObjectId(),blobId=new mongoose.Types.ObjectId(),token=randomUUID(),b=pdf(68);
    await db("files").insertOne({_id:key,student:student.id,coach:coach.id,storageState:"pending",uploadId:token,blobId,quotaSlot:1,updatedAt:old,at:old,mime:"application/pdf",size:b.length,digest:sha(b)});
    await chunks.insertOne({files_id:blobId,n:0,data:b});
    assert.deepEqual((await get(route+"/file-status/"+token).expect(200)).body,{status:"pending"});
    assert(!(await get(route).expect(200)).body.files.some((f:any)=>f._id===String(key)));
    await getBytes(route+"/file/"+key).expect(404);
    await send(b,token).expect(409);
    await reconcileExamFiles();
    assert.deepEqual((await get(route+"/file-status/"+token).expect(200)).body,{status:"failed"});
    await send(pdf(69),token).expect(409);
    assert.equal((await send(b,token).expect(200)).body.key,String(key));
    assert.equal(await chunks.countDocuments({files_id:blobId}),0);
    await remove(String(key)).expect(200);
    assert.deepEqual((await get(route+"/file-status/"+token).expect(200)).body,{status:"deleted"});
    await send(b,token).expect(410);
  });
  await t.test("HEIC and HEIF genuine original files; generic MIME with extension; invalid content rejected",async()=>{
    const b=await fixture();
    for(const [mime,name] of [["image/heic","عکس.heic"],["image/heif","عکس.heif"],["application/octet-stream","عکس.heif"]]){
      const r=await send(b,randomUUID(),mime,name).expect(200);
      const downloaded=await getBytes(route+"/file/"+r.body.key,coach.auth).expect(200);
      assert.equal(sha(downloaded.body),sha(b));assert.match(downloaded.headers["content-type"],/image\/hei[cf]/);
      await remove(r.body.key).expect(200);
    }
    await send(b,randomUUID(),"application/octet-stream","fake.jpg").expect(415);
    await send(b.subarray(0,b.length-50),randomUUID(),"image/heic","truncated.heic").expect(400);
    await send(pdFStub(),randomUUID(),"image/heic","fake.heic").expect(400);
    const corrupt=Buffer.from(b),mdat=corrupt.indexOf(Buffer.from("mdat"));assert(mdat>0);corrupt.fill(0,mdat+4);assert.equal(screenHeif(corrupt,"image/heic"),"image/heic");await send(corrupt,randomUUID(),"image/heic","corrupt.heic").expect(400);
  });
  await t.test("chat 5MiB exact, HEIF idempotent and status sender-scoped, voice unchanged",async()=>{
    const post=(b:Buffer,mime:string,name:string,token=randomUUID())=>api.post(chat+"/media").set("Authorization",student.auth).set("X-Upload-Id",token).set("X-File-Name",encodeURIComponent(name)).type(mime).send(b);
    await post(pdf(CHAT_UPLOAD_BYTES+1),"application/pdf","big.pdf").expect(413);
    await post(pdf(CHAT_UPLOAD_BYTES-1),"application/pdf","below.pdf").expect(200);
    await post(pdf(CHAT_UPLOAD_BYTES),"application/pdf","exact.pdf").expect(200);
    const b=await fixture(),token=randomUUID(),first=await post(b,"image/heic","عکس.heic",token).expect(200);
    const same=await post(b,"image/heic","عکس.heic",token).expect(200);
    assert.equal(first.body.key,same.body.key);
    assert.equal(await db("events").countDocuments({uploadId:token}),1);
    assert.deepEqual((await get(chat+"/media-status/"+token).expect(200)).body,{status:"ready",key:first.body.key});
    assert.deepEqual((await get(chat+"/media-status/"+token,coach.auth).expect(200)).body,{status:"missing"});
    await get(chat+"/media-status/"+token,other.auth).expect(403);
    await post(pdf(20),"application/pdf","other.pdf",token).expect(409);
    const pendingToken=randomUUID(),anchor=await db("media").insertOne({student:student.id,coach:coach.id,author:student.id,at:new Date(),bytes:b,mime:"image/heic",uploadId:pendingToken,digest:sha(b),name:"recover.heic"});
    assert.deepEqual((await get(chat+"/media-status/"+pendingToken).expect(200)).body,{status:"pending"});
    const recovered=await post(b,"image/heic","recover.heic",pendingToken).expect(200);
    assert.equal(recovered.body.key,String(anchor.insertedId));assert.equal(await db("events").countDocuments({uploadId:pendingToken}),1);
    assert.deepEqual((await get(chat+"/media-status/"+pendingToken).expect(200)).body,{status:"ready",key:recovered.body.key});
    await post(b,"application/octet-stream","photo.heif").expect(200);
    await post(pdFStub(),"image/heic","fake.heic").expect(400);
    assert.equal(sha((await getBytes(chat+"/media/"+first.body.key,coach.auth).expect(200)).body),sha(b));
    await post(Buffer.from("1a45dfa3","hex"),"audio/webm","voice.webm").expect(200);
  });
});
function pdFStub(){return Buffer.from("%PDF-1.6 fake");}
test("proxy cap is narrowly quoted, global/chat remain 6m",async()=>{
  for(const name of ["sampastudy.ir.conf","my.sampanote.ir.conf"]){
    const conf=await readFile(new URL("../deploy/"+name,import.meta.url),"utf8");
    assert.match(conf,/client_max_body_size 6m;/);
    assert.match(conf,/location ~ "\^\/api\/exams\/\[a-f0-9\]\{24\}\/file\$" \{\s*client_max_body_size 26m;/);
    assert.equal((conf.match(/client_max_body_size 26m;/g)||[]).length,1);
  }
});
