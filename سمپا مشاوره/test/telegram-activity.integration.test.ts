import {test} from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {MongoMemoryServer} from "mongodb-memory-server";
import {mkdtemp,writeFile,chmod,symlink,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {db} from "../api/db";
import {recordActivity,adminActivityIndexes} from "../api/adminActivity";
import {randomUUID} from "node:crypto";
import {createTelegramTransport,readTelegramConfig,telegramActivityMessage,telegramBinding,telegramChallenge,type TelegramConfig,type TelegramTransport} from "../api/telegramActivityProvider";
import {telegramActivityIndexes,bindTelegramActivity,createTelegramActivityWorker} from "../api/telegramActivity";
import {defaultTelegramPolicy,digestWindow,quietAt,readTelegramPolicy} from "../api/telegramActivityPolicy";
const token="123456789:synthetic_token_not_real_0123456789",chatId="123456789";
const start=new Date(Math.floor(Date.now()/1000)*1000-20*60_000);
const config:TelegramConfig={token,chatId,activatedAt:start,binding:telegramBinding(token,chatId),policy:{...defaultTelegramPolicy,mode:"instant"}};
const chat={id:Number(chatId),type:"private"};
const missing=()=>({ok:false,error_code:403,description:"PRIVATE TOKEN-like details never logged"});
function fixture(){
 let receive:unknown[]=[];let privateType="private";const sent:Record<string,unknown>[]=[];const calls:string[]=[];const outcomes:(Response|Error)[]=[];
 const fakeFetch:typeof fetch=async (input,init)=>{
  const url=String(input);assert.ok(url.startsWith(`https://api.telegram.org/bot${token}/`));assert.equal(init?.method,"POST");assert.equal(init?.redirect,"error");
  const method=url.split("/").at(-1)!;calls.push(method);const payload=JSON.parse(String(init?.body));
  if(method==="getChat"){assert.deepEqual(payload,{chat_id:chatId});return Response.json({ok:true,result:{...chat,type:privateType}});}
  if(method==="getUpdates"){assert.deepEqual(payload,{limit:100,timeout:0,allowed_updates:["message"]});return Response.json({ok:true,result:receive});}
  assert.equal(method,"sendMessage");assert.equal(payload.chat_id,chatId);assert.deepEqual(Object.keys(payload).sort(),["chat_id","disable_notification","link_preview_options","protect_content","reply_markup","text"]);assert.equal(payload.protect_content,true);assert.equal(payload.link_preview_options.is_disabled,true);assert.equal(typeof payload.disable_notification,"boolean");assert.deepEqual(payload.reply_markup,{inline_keyboard:[[{text:"ورود به پنل مدیریت",url:"https://sampastudy.ir/#/panel"}]]});sent.push(payload);
  const response=outcomes.shift();if(response instanceof Error)throw response;return response??Response.json({ok:true,result:{chat,message_id:sent.length}});
 };
 return {transport:createTelegramTransport(config,fakeFetch),sent,calls,outcomes,setReceive:(r:unknown[])=>{receive=r;},setPrivate:(s:string)=>{privateType=s;}};
}
const add=(ms:number)=>new Date(start.getTime()+ms);
const challenge=telegramChallenge();
const update=(overrides:Record<string,unknown>={})=>({update_id:1,message:{chat,from:{id:Number(chatId),is_bot:false},date:start.getTime()/1000,text:`/start ${challenge}`,...overrides}});

test("config defaults off and rejects malformed non-private ids, unsafe secret files and dates",async()=>{
 assert.equal(await readTelegramConfig({CONSULT_TELEGRAM_TOKEN_FILE:"/not-read"}),null);
 const dir=await mkdtemp(join(tmpdir(),"telegram-fixture-"));try{
  const file=join(dir,"token");await writeFile(file,token,{mode:0o600});
  const env={CONSULT_TELEGRAM_ENABLED:"true",CONSULT_TELEGRAM_ADMIN_CHAT_ID:chatId,CONSULT_TELEGRAM_TOKEN_FILE:file,CONSULT_TELEGRAM_ACTIVATED_AT:start.toISOString(),CONSULT_TELEGRAM_DELIVERY_MODE:"instant"};
  assert.deepEqual(await readTelegramConfig(env),config);
  assert.deepEqual((await readTelegramConfig({...env,CONSULT_TELEGRAM_DELIVERY_MODE:"hybrid"}))?.policy,defaultTelegramPolicy);
  await assert.rejects(readTelegramConfig({...env,CONSULT_TELEGRAM_DELIVERY_MODE:"invalid"}),/config invalid/);
  await assert.rejects(readTelegramConfig({...env,CONSULT_TELEGRAM_QUIET_START:"25:00"}),/config invalid/);
  for(const id of ["-100123","@group","123,456","0123","9007199254740991"]){await assert.rejects(readTelegramConfig({...env,CONSULT_TELEGRAM_ADMIN_CHAT_ID:id}),/config invalid/);}
  await assert.rejects(readTelegramConfig({...env,CONSULT_TELEGRAM_ACTIVATED_AT:"2026-02-31T10:00:00Z"}),/config invalid/);
  await chmod(file,0o644);await assert.rejects(readTelegramConfig(env),/config invalid/);await chmod(file,0o600);
  const fakeLink=join(dir,"link");await symlink(file,fakeLink);await assert.rejects(readTelegramConfig({...env,CONSULT_TELEGRAM_TOKEN_FILE:fakeLink}),/config invalid/);
  await writeFile(file,"invalid",{mode:0o600});await assert.rejects(readTelegramConfig(env),/config invalid/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test("private binding requires fresh exact user /start challenge, no group or bot sender",async()=>{
 const f=fixture();f.setReceive([update({chat:{id:Number(chatId),type:"group"}}),update({from:{id:123,is_bot:false}}),update({date:start.getTime()/1000-60}),update({from:{id:Number(chatId),is_bot:true}}),update({text:"/start wrong"})]);
 assert.equal(await f.transport.verifyChallenge(challenge,start,add(1_000)),false);
 f.setReceive([update()]);f.setPrivate("supergroup");assert.equal(await f.transport.verifyChallenge(challenge,start,add(1_000)),false);
 f.setPrivate("private");assert.equal(await f.transport.verifyChallenge(challenge,start,add(1_000)),true);
 assert.equal(await f.transport.verifyChallenge(challenge,start,add(301_000)),false);assert.equal(f.sent.length,0);
});
test("provider explicitly distinguishes acknowledged retry from ambiguous transport and recipient errors",async()=>{
 const f=fixture();
 f.outcomes.push(Response.json({ok:false,error_code:429,parameters:{retry_after:120}},{status:429}),new Error(`https://api.telegram.org/bot${token}/sendMessage`),Response.json(missing(),{status:403}),Response.json({ok:false,error_code:500},{status:500}),Response.json({ok:true,result:{chat:{id:-100,type:"group"},message_id:1}}));
 assert.deepEqual(await f.transport.send("registered",start),{status:"retry",delayMs:120_000});
 assert.deepEqual(await f.transport.send("registered",start),{status:"uncertain",reason:"ambiguous-delivery"});
 assert.deepEqual(await f.transport.send("registered",start),{status:"dead",reason:"recipient-unavailable"});
 assert.deepEqual(await f.transport.send("registered",start),{status:"retry",delayMs:30_000});
 assert.deepEqual(await f.transport.send("registered",start),{status:"uncertain",reason:"ambiguous-delivery"});
 assert.throws(()=>telegramActivityMessage("support-request" as never,start));
 assert.ok(telegramActivityMessage("plan-published",new Date("2026-12-29T10:00:59Z")).includes("۱۴۰۵/۱۰/۰۸، ساعت ۱۳:۳۰ (تهران)"));
 assert.ok(telegramActivityMessage("registered",new Date("2026-12-29T21:59:59Z")).includes("۱۴۰۵/۱۰/۰۹، ساعت ۰۱:۲۹ (تهران)"));
 assert.ok(!telegramActivityMessage("registered",new Date("2026-12-29T10:00:00Z")).includes("UTC"));
});

test("real durable Mongo worker: authorization, activation cutoff, projection, dedupe, rate, retries, restart and interrupted delivery",async(t)=>{
 const mongo=await MongoMemoryServer.create();t.after(async()=>{await mongoose.disconnect();await mongo.stop();});await mongoose.connect(mongo.getUri());await telegramActivityIndexes();await adminActivityIndexes();
 const f=fixture();let now=add(2_000);const clock=()=>now;let worker=createTelegramActivityWorker(config,f.transport,clock);
 assert.equal(await worker.tick(),"unbound");assert.equal(f.calls.length,0);
 f.setReceive([update()]);assert.equal(await bindTelegramActivity(config,f.transport,challenge,start,add(1_000)),true);
 const event=async(type:string,at:Date,recordedAt=at)=>{const r=await db("admin_activity").insertOne({dedupeKey:randomUUID(),type,occurredAt:at,recordedAt,actorId:"PRIVATE_ACTOR",subjectId:"PRIVATE_MINOR",resourceId:"PRIVATE_RESOURCE",name:"PRIVATE_NAME",phone:"PRIVATE_PHONE",email:"PRIVATE_EMAIL",payload:{study:"PRIVATE_STUDY"}});return String(r.insertedId);};
 await event("registered",add(500));await event("support-request",add(1_500));await event("message-sent",add(1_500));await event("registered",add(500),add(1_500));
 const a=await event("registered",add(1_500)),b=await event("payment-verified",add(1_600)),c=await event("plan-published",add(1_700));
 const competing=createTelegramActivityWorker(config,f.transport,clock);const results=await Promise.all([worker.tick(),competing.tick()]);assert.ok(results.includes("delivered"));assert.equal(f.sent.length,1);
 assert.equal(await db("telegram_activity_delivery").countDocuments(),3);
 const outbox=await db("telegram_activity_delivery").find({}).toArray();
 for(const row of outbox){const raw=JSON.stringify(row);assert.ok(!raw.includes("PRIVATE_"));assert.ok(!raw.includes(token));assert.ok(!raw.includes(chatId));}
 assert.equal(await worker.tick(),"idle");assert.equal(f.sent.length,1);
 // Re-scan a source row as if interrupted after durable upsert and before mark.
 await db("admin_activity").updateOne({_id:new mongoose.Types.ObjectId(a)},{$unset:{telegramOutboxAt:1}});
 now=add(4_000);f.outcomes.push(Response.json({ok:false,error_code:429,parameters:{retry_after:120}},{status:429}));assert.equal(await worker.tick(),"retry");
 assert.equal(await db("telegram_activity_delivery").countDocuments(),3);assert.equal((await db("telegram_activity_delivery").findOne({eventId:b}))?.attempts,1);
 const after429=await db("telegram_activity_delivery").findOne({eventId:b});assert.equal(after429?.nextAt.getTime(),add(124_000).getTime());
 worker=createTelegramActivityWorker(config,f.transport,clock);now=add(10_000);assert.equal(await worker.tick(),"idle");assert.equal(f.sent.length,2);
 now=add(125_000);assert.equal(await worker.tick(),"delivered"); // next available queued event, no burst
 now=add(127_000);assert.equal(await worker.tick(),"delivered");
 assert.equal(await db("telegram_activity_delivery").countDocuments({state:"sent"}),3);
 // A later timestamp with equal recordedAt and no cursor must be ingested.
 const d=await event("exam-report",add(126_000));now=add(129_000);f.outcomes.push(new Error("synthetic ambiguous connection failure"));assert.equal(await worker.tick(),"uncertain");
 const drow=await db("telegram_activity_delivery").findOne({eventId:d});assert.equal(drow?.state,"uncertain");
 // Simulate process death after claiming an event but before acknowledging it.
 const e=await event("study-report",add(128_000));await db("telegram_activity_delivery").insertOne({eventId:e,binding:config.binding,type:"study-report",occurredAt:add(128_000),recordedAt:add(128_000),state:"leased",attempts:1,leaseId:"fixture",leaseUntil:add(128_500),nextAt:add(128_000),deliverBy:add(80_000_000),expiresAt:add(80_000_000)});
 worker=createTelegramActivityWorker(config,f.transport,clock);now=add(132_000);assert.equal(await worker.tick(),"idle");assert.equal((await db("telegram_activity_delivery").findOne({eventId:e}))?.state,"uncertain");
 // Retry is bounded across restarts: four known negative responses.
 const exhausted=await event("exam-analysis",now);const priorSent=f.sent.length;
 for(let k=0;k<4;k++){now=add(134_000+[0,31_000,92_000,213_000][k]);f.outcomes.push(Response.json({ok:false,error_code:500},{status:500}));worker=createTelegramActivityWorker(config,f.transport,clock);assert.equal(await worker.tick(),k===3?"dead":"retry");}
 assert.equal(f.sent.length,priorSent+4);assert.equal((await db("telegram_activity_delivery").findOne({eventId:exhausted}))?.reason,"retry-exhausted");
 // No content or internal ids from any event can be present in Telegram payload.
 for(const payload of f.sent){const raw=JSON.stringify(payload);assert.ok(!raw.includes("PRIVATE_"));for(const id of [a,b,c,d,e,exhausted])assert.ok(!raw.includes(id));assert.ok(raw.includes("https://sampastudy.ir/#/panel"));assert.match(String(payload.text),/[۰-۹]{4}\/[۰-۹]{2}\/[۰-۹]{2}، ساعت [۰-۹]{2}:[۰-۹]{2} \(تهران\)/);assert.ok(!String(payload.text).includes(chatId));}
 // Wrong binding is refused and does not probe/send to provider.
 const wrong={...config,binding:"f".repeat(64)};const calls=f.calls.length;assert.equal(await createTelegramActivityWorker(wrong,f.transport,clock).tick(),"unbound");assert.equal(f.calls.length,calls);
 // Invalid private verification pauses (no queue send), repeated tick bounded.
 const futureEvent=await event("registered",now);now=add(700_000);f.setPrivate("group");worker=createTelegramActivityWorker(config,f.transport,clock);const sends=f.sent.length;
 assert.equal(await worker.tick(),"recipient-unavailable");const chatCalls=f.calls.length;assert.equal(await worker.tick(),"recipient-unavailable");assert.equal(f.calls.length,chatCalls);assert.equal(f.sent.length,sends);assert.equal(await db("telegram_activity_delivery").countDocuments({eventId:futureEvent}),0);
 // The actual admin activity producer, not a bespoke Telegram hook, feeds the
 // same queue. Replay the same successful action key; only one delivery row.
 f.setPrivate("private");const at=new Date(),actorId=new mongoose.Types.ObjectId().toHexString();
 const input={type:"plan-published" as const,actorRole:"coach" as const,actorId,key:"synthetic-published-plan",occurredAt:at};
 await recordActivity(input);await recordActivity(input);
 const ledgerRow=await db("admin_activity").findOne({actorId,type:"plan-published"});assert.ok(ledgerRow);
 assert.equal(await db("admin_activity").countDocuments({actorId}),1);
 now=new Date(Math.max(Date.now()+1_000,now.getTime()+1_500));worker=createTelegramActivityWorker(config,f.transport,clock);
 assert.equal(await worker.tick(),"delivered"); // older allowed row may precede producer row
 now=new Date(now.getTime()+2_000);await worker.tick();
 assert.equal(await db("telegram_activity_delivery").countDocuments({eventId:String(ledgerRow._id),state:"sent"}),1);
 assert.ok(f.sent.every(x=>!String(x.text).includes(actorId)));
});


test("Tehran daily close, quiet hours and delivery policy validate civil-time boundaries",()=>{
 const p=defaultTelegramPolicy;
 assert.equal(digestWindow(new Date("2026-12-29T17:29:59Z")).to.toISOString(),"2026-12-29T17:30:00.000Z");
 assert.equal(digestWindow(new Date("2026-12-29T17:30:00Z")).to.toISOString(),"2026-12-30T17:30:00.000Z");
 assert.equal(quietAt(new Date("2026-12-29T18:29:59Z"),p),false);assert.equal(quietAt(new Date("2026-12-29T18:30:00Z"),p),true);
 assert.equal(quietAt(new Date("2026-12-30T04:29:59Z"),p),true);assert.equal(quietAt(new Date("2026-12-30T04:30:00Z"),p),false);
 assert.equal(readTelegramPolicy({CONSULT_TELEGRAM_QUIET_START:"08:00",CONSULT_TELEGRAM_QUIET_END:"08:00"}),null);
});

test("hybrid and digest-only real Mongo: daily snapshot, mode changes, quiet, late arrivals, restart, retry and ambiguity",async(t)=>{
 const mongo=await MongoMemoryServer.create();t.after(async()=>{await mongoose.disconnect();await mongo.stop();});await mongoose.connect(mongo.getUri());await telegramActivityIndexes();await adminActivityIndexes();
 const activatedAt=new Date("2026-12-29T17:00:00Z"),hybrid={...config,activatedAt,policy:defaultTelegramPolicy},digest={...hybrid,policy:{...defaultTelegramPolicy,mode:"digest" as const}},instant={...hybrid,policy:{...defaultTelegramPolicy,mode:"instant" as const}};
 const f=fixture();f.setReceive([update({date:+activatedAt/1000})]);let now=new Date(+activatedAt+1000);const clock=()=>now;
 assert.equal(await bindTelegramActivity(hybrid,f.transport,challenge,activatedAt,now),true);
 const at=(s:string)=>new Date(s),event=async(type:string,occurredAt:Date,recordedAt=occurredAt)=>String((await db("admin_activity").insertOne({dedupeKey:randomUUID(),type,occurredAt,recordedAt,actorId:"PRIVATE_ACTOR",subjectId:"PRIVATE_MINOR",payload:"PRIVATE_STUDY"})).insertedId);
 await event("registered",at("2026-12-29T16:59:00Z"));await event("support-request",at("2026-12-29T17:01:00Z"));
 const a=await event("registered",at("2026-12-29T17:01:00Z")),b=await event("plan-published",at("2026-12-29T17:02:00Z")),c=await event("study-report",at("2026-12-29T17:03:00Z"));
 const pay=await event("payment-verified",at("2026-12-29T17:04:00Z")),review=await event("payment-review",at("2026-12-29T17:04:30Z"));
 now=at("2026-12-29T17:05:00Z");let w=createTelegramActivityWorker(hybrid,f.transport,clock);
 assert.equal(await w.tick(),"delivered");assert.match(String(f.sent.at(-1)?.text),/پرداخت تأیید شد/);now=at("2026-12-29T17:05:02Z");assert.equal(await w.tick(),"delivered");assert.match(String(f.sent.at(-1)?.text),/مورد مالی برای بررسی ثبت شد/);assert.doesNotMatch(String(f.sent.at(-1)?.text),/پرداخت تأیید شد/);
 assert.equal(await db("telegram_activity_delivery").countDocuments({state:"digest-pending"}),3);assert.equal(f.sent.length,2);
 // Switch to instant; older digest-pending items must remain in their digest.
 const newlyInstant=await event("exam-report",at("2026-12-29T17:06:00Z"));now=at("2026-12-29T17:06:01Z");w=createTelegramActivityWorker(instant,f.transport,clock);assert.equal(await w.tick(),"delivered");assert.equal((await db("telegram_activity_delivery").findOne({eventId:newlyInstant}))?.state,"sent");assert.equal(await db("telegram_activity_delivery").countDocuments({state:"digest-pending"}),3);
 now=at("2026-12-29T17:29:59Z");assert.equal(await w.tick(),"idle");assert.equal(f.sent.length,3);
 now=at("2026-12-29T17:30:02Z");f.outcomes.push(Response.json({ok:false,error_code:429,parameters:{retry_after:40}},{status:429}));assert.equal(await w.tick(),"retry");
 const job=await db("telegram_activity_delivery").findOne({deliveryKind:"digest"});assert.ok(job);assert.equal(job.state,"pending");assert.equal(job.sourcesMarked,true);assert.deepEqual(job.members.sort(),[a,b,c].sort());assert.equal(job.summary.counts.registered,1);assert.equal(job.summary.from.toISOString(),"2026-12-29T17:00:01.000Z");
 assert.equal(await db("telegram_activity_delivery").countDocuments({state:"digest-covered"}),3);
 // Simulate persistence before the durable membership mark (restart safe).
 await db("telegram_activity_delivery").updateOne({_id:job._id},{$set:{sourcesMarked:false}});
 await db("telegram_activity_delivery").updateOne({eventId:a},{$set:{state:"digest-pending"},$unset:{digestJobId:1}});
 now=at("2026-12-29T17:30:05Z");w=createTelegramActivityWorker(hybrid,f.transport,clock);assert.equal(await w.tick(),"idle");assert.equal((await db("telegram_activity_delivery").findOne({_id:job._id}))?.sourcesMarked,true);assert.equal(await db("telegram_activity_delivery").countDocuments({deliveryKind:"digest"}),1);
 now=at("2026-12-29T17:30:43Z");assert.equal(await w.tick(),"delivered");assert.match(String(f.sent.at(-1)?.text),/جمع رویدادهای ثبت‌شده: ۳/);assert.equal(await db("telegram_activity_delivery").countDocuments({deliveryKind:"digest",state:"sent"}),1);
 // A previously recorded late arrival after sealing is routed to tomorrow,
 // and a late-occurring but newly recorded event is clearly counted as late.
 const late=await event("registered",at("2026-12-29T17:10:00Z"),at("2026-12-29T17:20:00Z"));
 const next=await event("plan-revised",at("2026-12-29T17:31:00Z"));
 const digestPay=await event("payment-verified",at("2026-12-29T17:31:00Z"));
 now=at("2026-12-29T17:32:00Z");w=createTelegramActivityWorker(digest,f.transport,clock);assert.equal(await w.tick(),"idle");assert.equal((await db("telegram_activity_delivery").findOne({eventId:late}))?.late,true);assert.equal((await db("telegram_activity_delivery").findOne({eventId:late}))?.digestClose.toISOString(),"2026-12-30T17:30:00.000Z");assert.equal(await db("telegram_activity_delivery").countDocuments({state:"digest-pending"}),3);
 // During quiet hours even payment review is silent; no urgency override.
 const quietReview=await event("upgrade-review",at("2026-12-29T19:00:00Z"));now=at("2026-12-29T19:01:00Z");w=createTelegramActivityWorker(hybrid,f.transport,clock);assert.equal(await w.tick(),"delivered");assert.equal(f.sent.at(-1)?.disable_notification,true);assert.match(String(f.sent.at(-1)?.text),/مورد مالی برای بررسی ثبت شد/);
 assert.equal((await db("telegram_activity_delivery").findOne({eventId:digestPay}))?.state,"digest-pending");
 now=at("2026-12-30T17:30:00Z");f.outcomes.push(new Error("synthetic ambiguous digest acceptance"));assert.equal(await w.tick(),"uncertain");
 const second=await db("telegram_activity_delivery").findOne({deliveryKind:"digest",digestClose:now});assert.equal(second?.state,"uncertain");assert.equal(second?.summary.lateCount,1);assert.deepEqual(second?.members.sort(),[late,next,digestPay].sort());
 const prior=f.sent.length;now=at("2026-12-30T17:30:05Z");w=createTelegramActivityWorker(hybrid,f.transport,clock);assert.equal(await w.tick(),"idle");assert.equal(f.sent.length,prior);
 for(const body of f.sent){const raw=JSON.stringify(body);assert.ok(!raw.includes("PRIVATE_"));for(const id of [a,b,c,pay,review,newlyInstant,late,next,digestPay,quietReview])assert.ok(!raw.includes(id));}
 assert.equal(await db("telegram_activity_delivery").countDocuments({deliveryKind:"digest"}),2);
 // Legacy queued work without route metadata survives a mode change; it is
 // still an instant event, not reclassified or silently discarded.
 const legacyId=new mongoose.Types.ObjectId().toHexString();await db("telegram_activity_delivery").insertOne({eventId:legacyId,binding:hybrid.binding,type:"plan-published",occurredAt:now,recordedAt:now,state:"pending",attempts:0,nextAt:now,deliverBy:new Date(+now+86400000),expiresAt:new Date(+now+86400000)});
 now=new Date(+now+2000);w=createTelegramActivityWorker(digest,f.transport,clock);assert.equal(await w.tick(),"delivered");assert.equal((await db("telegram_activity_delivery").findOne({eventId:legacyId}))?.state,"sent");
 const stale=await event("payment-verified",new Date(+now-25*3600000));now=new Date(+now+2000);await w.tick();assert.equal(await db("telegram_activity_delivery").countDocuments({eventId:stale}),0);
});

test("bounded 1001-event digest preserves all source membership and sends at most two summaries",async(t)=>{
 const mongo=await MongoMemoryServer.create();t.after(async()=>{await mongoose.disconnect();await mongo.stop();});await mongoose.connect(mongo.getUri());await telegramActivityIndexes();await adminActivityIndexes();
 const activatedAt=new Date("2026-12-29T16:00:00Z"),cfg={...config,activatedAt,policy:{...defaultTelegramPolicy,mode:"digest" as const}},f=fixture();f.setReceive([update({date:+activatedAt/1000})]);let now=new Date(+activatedAt+1000);assert.equal(await bindTelegramActivity(cfg,f.transport,challenge,activatedAt,now),true);
 const at=new Date("2026-12-29T17:00:00Z"),close=new Date("2026-12-29T17:30:00Z");
 const rows=Array.from({length:1001},()=>({eventId:new mongoose.Types.ObjectId().toHexString(),binding:cfg.binding,type:"study-report",occurredAt:at,recordedAt:at,state:"digest-pending",deliveryKind:"event",route:"digest",digestFrom:new Date(+activatedAt+1000),digestClose:close,late:false,attempts:0,nextAt:at,createdAt:at,deliverBy:new Date(+close+86400000),expiresAt:new Date(Date.now()+86400000)}));
 await db("telegram_activity_delivery").insertMany(rows);now=close;let worker=createTelegramActivityWorker(cfg,f.transport,()=>now);
 assert.equal(await worker.tick(),"delivered");assert.equal(f.sent.length,1);now=new Date(+now+2000);worker=createTelegramActivityWorker(cfg,f.transport,()=>now);assert.equal(await worker.tick(),"delivered");assert.equal(f.sent.length,2);
 const jobs=await db("telegram_activity_delivery").find({deliveryKind:"digest",state:"sent"}).sort({digestPart:1}).toArray();assert.equal(jobs.length,2);assert.equal(jobs[0].members.length,1000);assert.equal(jobs[1].members.length,1);assert.equal(new Set(jobs.flatMap(j=>j.members)).size,1001);assert.equal(await db("telegram_activity_delivery").countDocuments({state:"digest-covered"}),1001);
 assert.equal(await db("telegram_activity_delivery").countDocuments({state:"digest-pending"}),0);assert.match(String(f.sent[1].text),/بخش ۲/);
});
