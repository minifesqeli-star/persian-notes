import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {MongoMemoryServer} from "mongodb-memory-server";
import mongoose from "mongoose";
import {Secret,TOTP} from "otpauth";
import type {NativePayload} from "../api/nativePushProvider";
test("real SamPa HTTP registration, consent, two-factor broadcast, queued scoped reminders, revocation and retries",async t=>{
 delete process.env.CONSULT_NATIVE_PUSH_TEST_UID;process.env.NODE_ENV="test";process.env.CONSULT_NATIVE_PUSH_ENABLE="false";process.env.CONSULT_NATIVE_PUSH_POLICY_APPROVED="false";process.env.ADMIN_EMAILS="native-push-admin@example.invalid,native-push-admin2@example.invalid";
 process.env.ADMIN_TOTP_REQUIRED="true";const secret="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",secret2="BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";
 process.env.ADMIN_TOTP_SECRETS=JSON.stringify({"native-push-admin@example.invalid":secret,"native-push-admin2@example.invalid":secret2});
 const {default:request}=await import("supertest");
 const {app,init}=await import("../api/app");
 const {db}=await import("../api/db");
 const {User}=await import("../../server/src/models/User.js");
 const {fcmPayload,fcmTransport}=await import("../api/nativePushProvider");
 const {setNativePushFixtureTransport,drainNativePush,enqueueNative,nativePayload}=await import("../api/nativePush");
 const {signal,reminders}=await import("../api/live");
 const mongo=await MongoMemoryServer.create({instance:{args:["--nounixsocket","--setParameter","diagnosticDataCollectionEnabled=false"]}});
 t.after(async()=>{await mongoose.disconnect();await mongo.stop()});
 await mongoose.connect(mongo.getUri());await init();
 let enabled=false;
 const sent:{token:string,payload:NativePayload}[]=[];
 const invalid=new Set<string>(),retryOnce=new Set<string>();
 setNativePushFixtureTransport({enabled:()=>enabled,async send(token,payload){
  sent.push({token,payload});
  if(invalid.has(token))return "invalid";
  if(retryOnce.delete(token))return "retry";
  return "accepted";
 }});
 const client=request(app);
 const register=async(name:string)=>{
  const row=(await client.post("/api/auth/register").send({name,email:name+"@example.invalid",password:"Fixture-native-push-89!"}).expect(201)).body;
  const auth="Bearer "+row.token;
  return {id:row.user.id as string,auth,get:(p:string)=>client.get("/api/"+p).set("Authorization",auth),post:(p:string,b:object)=>client.post("/api/"+p).set("Authorization",auth).send(b)};
 };
 const a=await register("native-push-a"),b=await register("native-push-b"),c=await register("native-push-c"),admin=await register("native-push-admin"),admin2=await register("native-push-admin2");
 const ia=randomUUID(),ib=randomUUID(),ic=randomUUID(),ta="fixture_native_token_"+"a".repeat(40),tb="fixture_native_token_"+"b".repeat(40),tc="fixture_native_token_"+"c".repeat(40);
 const pa={installationId:ia,token:ta,platform:"android"};
 const reg=(x:typeof a,i:string,t:string)=>x.post("native-push/register",{installationId:i,token:t,platform:"android"});
 await client.get("/api/native-push/status").expect(401);
 assert.equal((await a.get("native-push/status").expect(200)).body.enabled,false);
 await a.post("native-push/register",pa).expect(503);assert.equal(await db("native_push_devices").countDocuments(),0);
 await a.post("native-push/remove",{installationId:ia}).expect(200);
 // Production adapter with both switches false cannot initialize or reach OAuth/FCM.
 const oldFetch=globalThis.fetch;let outbound=0;
 globalThis.fetch=async()=>{outbound++;throw Error("Outbound provider request prohibited in fixture");};
 try{
  assert.equal(fcmTransport.enabled(),false);
  assert.equal(await fcmTransport.send(ta,nativePayload("messages","disabled",new Date(Date.now()+10000))),"retry");
  await enqueueNative("disabled-queue",a.id,"messages");await drainNativePush();
  assert.equal(await db("native_push_jobs").countDocuments(),0);
  assert.equal(outbound,0);assert.equal(sent.length,0);
 }finally{globalThis.fetch=oldFetch;}
 enabled=true;
 await a.post("native-push/register",{...pa,uid:b.id}).expect(400);
 const one=(await reg(a,ia,ta).expect(200)).body;
 const two=(await reg(a,ia,ta).expect(200)).body;
 assert.equal(one.binding,two.binding);const firstBound=(await db("native_push_devices").findOne({installationId:ia}))!.boundAt;assert(firstBound instanceof Date);assert.equal((await db("native_push_devices").countDocuments({uid:a.id})),1);
 await b.post("native-push/remove",{installationId:ia}).expect(200);
 assert.equal((await a.post("native-push/check",{installationId:ia}).expect(200)).body.registered,true);
 assert.equal((await b.post("native-push/check",{installationId:ia}).expect(200)).body.registered,false);
 await reg(b,ib,ta).expect(409);
 await reg(b,ib,tb).expect(200);await reg(c,ic,tc).expect(200);
 assert.equal((await a.get("account-notifications").expect(200)).body.announcements,false);
 await a.post("account-notifications",{key:"announcements",value:true}).expect(200);
 await a.post("account-notifications",{key:"preview",value:true}).expect(200);
 await a.post("admin/native-announcements/draft",{title:"fixture",body:"fixture"}).expect(403);
 await admin.post("admin/native-announcements/draft",{title:"fixture",body:"fixture"}).expect(403);
 const totp=new TOTP({secret:Secret.fromBase32(secret),period:30,digits:6,algorithm:"SHA1"});
 const confirmed=await admin.post("auth/admin-session",{code:totp.generate()}).expect(200);
 const cookie=confirmed.headers["set-cookie"][0].split(";")[0];
 const draft=(await admin.post("admin/native-announcements/draft",{title:"خبر آزمایشی",body:"فقط محتوای آزمایشی خصوصی پنل"}).set("Cookie",cookie).expect(200)).body;
 assert.equal((await b.get("native-push/announcements").expect(200)).body.rows.length,0);
 await admin.post("admin/native-announcements/publish",{key:draft.key,confirm:false}).set("Cookie",cookie).expect(400);
 await Promise.all([0,1].map(()=>admin.post("admin/native-announcements/publish",{key:draft.key,confirm:true}).set("Cookie",cookie).expect(200)));
 // Unchanged registration heartbeats after enqueue must not remove an intended recipient.
 const firstJob=(await db("native_push_jobs").findOne({key:"announcement:"+draft.key}))!;
 await new Promise(r=>setTimeout(r,10));assert.equal((await reg(a,ia,ta).expect(200)).body.binding,one.binding);
 const heartbeat=(await db("native_push_devices").findOne({installationId:ia}))!;
 assert.equal(+heartbeat.boundAt,+firstBound);assert(+heartbeat.seenAt>+firstJob.createdAt);
 await drainNativePush();assert.deepEqual(sent.map(s=>s.token),[ta],"Only global opt-in account");
 assert.doesNotMatch(JSON.stringify(sent[0].payload),/محتوای آزمایشی|خبر آزمایشی/);
 assert.equal(sent[0].payload.category,"announcements");
 assert.equal((await b.get("native-push/announcements").expect(200)).body.rows.length,1,"opt-out affects push, not in-panel announcement");
 await drainNativePush();assert.equal(sent.length,1,"idempotent broadcast");
 // Server-authorized reminders exercise real source entry point: both parties, category preference honored.
 await db("cases").insertOne({student:a.id,coach:b.id,closed:false});
 await db("events").insertOne({student:a.id,coach:b.id,kind:"meeting",date:new Date(Date.now()+10*60000).toISOString()});
 await b.post("account-notifications",{key:"meetings",value:false}).expect(200);
 await reminders();await reminders();await drainNativePush();
 assert.equal(sent.filter(s=>s.payload.category==="meetings").length,1);assert.equal(sent.at(-1)?.token,ta);
 // A meeting cancelled or moved after the reminder was queued cannot be delivered.
 const cancelled=await db("events").insertOne({student:a.id,coach:b.id,kind:"meeting",date:new Date(Date.now()+10*60000).toISOString()});
 await reminders();await db("events").deleteOne({_id:cancelled.insertedId});await drainNativePush();
 assert.equal(sent.filter(s=>s.payload.category==="meetings").length,1);
 // Existing signal path must never send private chat preview to provider.
 signal(a.id,b.id,a.id,"messages","PRIVATE_STUDENT_CONTENT");await new Promise(r=>setTimeout(r,40));await drainNativePush();
 assert.equal(sent.at(-1)?.payload.category,"messages");assert.doesNotMatch(JSON.stringify(sent.at(-1)),/PRIVATE_STUDENT_CONTENT/);
 // Stable renewable ledger dispatch verified per key (full renewal ledger existing tests cover eligibility).
 await enqueueNative("renewal:fixture",a.id,"renewals",new Date(Date.now()+60000));await enqueueNative("renewal:fixture",a.id,"renewals",new Date(Date.now()+60000));await drainNativePush();
 assert.equal(sent.filter(s=>s.payload.category==="renewals").length,1);
 // When the user already renewed before dispatch, do not emit a stale renewal reminder.
 const ends=new Date(Date.now()+86400000),base=await db("orders").insertOne({number:randomUUID(),student:a.id,paid:true,until:ends,tier:"base"});
 const cycleId=String(base.insertedId);
 await db("renewal_due").insertOne({student:a.id,cycleId,dueAt:+ends});
 await enqueueNative("renewal:"+a.id+":"+cycleId,a.id,"renewals",ends);
 await db("orders").insertOne({number:randomUUID(),student:a.id,paid:true,until:new Date(+ends+30*86400000),startsAt:ends,tier:"base"});
 await drainNativePush();assert.equal(sent.filter(s=>s.payload.category==="renewals").length,1);
 // Account/device rebind after enqueue must never inherit an earlier fanout snapshot.
 await enqueueNative("fixture:rebind",c.id,"study",new Date(Date.now()+600000));await new Promise(r=>setTimeout(r,10));
 const rotated="fixture_rotated_token_"+"x".repeat(40);
 await reg(c,ic,rotated).expect(200);await drainNativePush();assert.equal(sent.filter(s=>s.token===rotated).length,0);
 await reg(c,ic,tc).expect(200);
 // Provider retry then accepted, invalid registration removed.
 retryOnce.add(tc);await enqueueNative("fixture:retry",c.id,"study",new Date(Date.now()+600000));await drainNativePush();const attempts=sent.filter(s=>s.token===tc).length;
 assert.equal(attempts,1);await db("native_push_deliveries").updateMany({jobKey:"fixture:retry"},{$set:{nextAt:new Date(0)}});await drainNativePush();assert.equal(sent.filter(s=>s.token===tc).length,2);
 // If delivery already expanded, a fresh binding with same token and uid must still drop old delivery.
 retryOnce.add(tc);await enqueueNative("fixture:old-binding",c.id,"study",new Date(Date.now()+600000));await drainNativePush();
 const retryBefore=sent.filter(s=>s.token===tc).length;
 const oldBinding=(await db("native_push_devices").findOne({installationId:ic}))!.binding;
 await c.post("native-push/remove",{installationId:ic}).expect(200);
 const newBinding=(await reg(c,ic,tc).expect(200)).body.binding;assert.notEqual(newBinding,oldBinding);
 await db("native_push_deliveries").updateMany({jobKey:"fixture:old-binding"},{$set:{nextAt:new Date(0)}});await drainNativePush();assert.equal(sent.filter(s=>s.token===tc).length,retryBefore);
 invalid.add(tc);await enqueueNative("fixture:invalid",c.id,"study");await drainNativePush();
 assert.equal(await db("native_push_devices").countDocuments({installationId:ic}),0);
 // Restricted mode: deny everything except an explicit test request by one
 // configured authenticated owner. No real outbound provider use in this fixture.
 await a.post("native-push/test",{confirm:true}).expect(503);
 await enqueueNative("fixture:real-before-restricted",a.id,"study",new Date(Date.now()+600000));
 await enqueueNative("fixture:other-before-restricted",b.id,"study",new Date(Date.now()+600000));
 await enqueueNative("fixture:broadcast-before-restricted",null,"announcements",new Date(Date.now()+600000));
 const bDevice=(await db("native_push_devices").findOne({installationId:ib}))!;
 await db("native_push_deliveries").insertOne({jobKey:"fixture:stale-expanded",installationId:ib,uid:b.id,version:bDevice.version,tokenHash:bDevice.tokenHash,binding:bDevice.binding,category:"study",expiresAt:new Date(Date.now()+600000),state:"queued",attempts:0,nextAt:new Date(0)});
 let restrictedBefore=sent.length;
 for(const malformed of ["","bad",a.id+","+b.id]){
  process.env.CONSULT_NATIVE_PUSH_TEST_UID=malformed;
  assert.deepEqual((await a.get("native-push/status").expect(200)).body,{enabled:false});
  await a.post("native-push/test",{confirm:true}).expect(503);
  await drainNativePush();assert.equal(sent.length,restrictedBefore);
 }
 process.env.CONSULT_NATIVE_PUSH_TEST_UID=a.id;
 enabled=false;assert.deepEqual((await a.get("native-push/status").expect(200)).body,{enabled:false});await a.post("native-push/test",{confirm:true}).expect(503);enabled=true;
 const noFetch=globalThis.fetch;let restrictedOutbound=0;
 globalThis.fetch=async()=>{restrictedOutbound++;throw Error("Outbound provider request prohibited during restricted test");};
 assert.deepEqual((await a.get("native-push/status").expect(200)).body,{enabled:true,test:true});
 assert.deepEqual((await b.get("native-push/status").expect(200)).body,{enabled:false});
 assert.deepEqual((await b.post("native-push/check",{installationId:ib}).expect(200)).body,{registered:false,enabled:false});
 await reg(b,ib,tb).expect(503);
 await a.post("native-push/test",{confirm:true,uid:b.id}).expect(400);
 await b.post("native-push/test",{confirm:true}).expect(503);
 await client.post("/api/native-push/test").send({confirm:true}).expect(401);
 await admin.post("admin/native-announcements/draft",{title:"blocked",body:"blocked"}).set("Cookie",cookie).expect(503);
 await admin.post("admin/native-announcements/publish",{key:draft.key,confirm:true}).set("Cookie",cookie).expect(503);
 assert.equal((await admin.get("admin/native-announcements").set("Cookie",cookie).expect(200)).body.enabled,false);
 assert.equal((await a.get("native-push/announcements").expect(200)).body.rows.length,0);
 await enqueueNative("fixture:automatic-allowed",a.id,"study");
 await enqueueNative("fixture:automatic-other",b.id,"study");
 await enqueueNative("fixture:automatic-global",null,"announcements");
 for(const key of ["fixture:automatic-allowed","fixture:automatic-other","fixture:automatic-global"])assert.equal(await db("native_push_jobs").countDocuments({key}),0);
 await a.post("account-notifications",{key:"study",value:false}).expect(200);
 await a.post("native-push/test",{confirm:true}).expect(409);
 await a.post("account-notifications",{key:"study",value:true}).expect(200);
 const beforeBucket=Math.floor(Date.now()/60000);
 const testRequests=await Promise.all([0,1,2].map(()=>a.post("native-push/test",{confirm:true}).expect(200)));
 assert(testRequests.every(r=>r.body.queued===true));
 const afterBucket=Math.floor(Date.now()/60000);
 assert.equal(await db("native_push_jobs").countDocuments({testOnly:true,uid:a.id}),afterBucket===beforeBucket?1:2);
 // If clock ticked exactly on the minute, preserve only the first test job for the following one-send assertion.
 if(afterBucket!==beforeBucket){const rows=await db("native_push_jobs").find({testOnly:true,uid:a.id}).sort({createdAt:1}).toArray();await db("native_push_jobs").updateOne({_id:rows[1]._id},{$set:{state:"skipped"}});}

 assert.equal(sent.length,restrictedBefore,"request queues only");
 await drainNativePush();
 assert.equal(sent.length,restrictedBefore+1);assert.equal(sent.at(-1)?.token,ta);assert.equal(sent.at(-1)?.payload.category,"study");
 assert.equal(await db("native_push_jobs").countDocuments({key:{$in:["fixture:real-before-restricted","fixture:other-before-restricted","fixture:broadcast-before-restricted"]},state:"skipped"}),3);
 assert.equal((await db("native_push_deliveries").findOne({jobKey:"fixture:stale-expanded"}))!.state,"skipped");
 // A previously expanded test cannot leak into normal mode or a changed allowlist.
 const aDevice=(await db("native_push_devices").findOne({installationId:ia}))!;
 await db("native_push_deliveries").insertOne({jobKey:"fixture:old-test",installationId:ia,uid:a.id,version:aDevice.version,tokenHash:aDevice.tokenHash,binding:aDevice.binding,category:"study",testOnly:true,expiresAt:new Date(Date.now()+600000),state:"queued",attempts:0,nextAt:new Date(0)});
 process.env.CONSULT_NATIVE_PUSH_TEST_UID=b.id;await drainNativePush();
 assert.equal(sent.length,restrictedBefore+1);assert.equal((await db("native_push_deliveries").findOne({jobKey:"fixture:old-test"}))!.state,"skipped");
 await db("native_push_jobs").insertOne({key:"fixture:old-test-job",uid:b.id,category:"study",testOnly:true,expiresAt:new Date(Date.now()+600000),createdAt:new Date(),state:"queued",leaseUntil:new Date(0)});
 delete process.env.CONSULT_NATIVE_PUSH_TEST_UID;
 assert.deepEqual((await a.get("native-push/status").expect(200)).body,{enabled:true});
 await a.post("native-push/test",{confirm:true}).expect(503);await drainNativePush();
 assert.equal(sent.length,restrictedBefore+1);assert.equal((await db("native_push_jobs").findOne({key:"fixture:old-test-job"}))!.state,"skipped");
 await enqueueNative("fixture:normal-restored",a.id,"study");await drainNativePush();assert.equal(sent.length,restrictedBefore+2);
 assert.equal(restrictedOutbound,0);globalThis.fetch=noFetch;
 // Logout/password or block version epochs prevent delivery even if local removal fails.
 await a.post("auth/logout",{}).expect(200);await enqueueNative("fixture:logged-out",a.id,"study");const before=sent.length;await drainNativePush();assert.equal(sent.length,before);
 await User.updateOne({_id:b.id},{$inc:{tokenVersion:1},$set:{blocked:true}});await enqueueNative("fixture:blocked",b.id,"study");await drainNativePush();assert.equal(sent.length,before);
 const totp2=new TOTP({secret:Secret.fromBase32(secret2),period:30,digits:6,algorithm:"SHA1"});
 const confirmed2=await admin2.post("auth/admin-session",{code:totp2.generate()}).expect(200);
 const cookie2=confirmed2.headers["set-cookie"][0].split(";")[0];
 const candidates=await Promise.all([0,1,2,3].map(async n=>{
   const actor=n%2===0?admin:admin2, grant=n%2===0?cookie:cookie2;
   const d=(await actor.post("admin/native-announcements/draft",{title:"fixture concurrent "+n,body:"test only"}).set("Cookie",grant).expect(200)).body;
   return {actor,grant,key:d.key};
 }));
 const outcomes=await Promise.all(candidates.map(x=>x.actor.post("admin/native-announcements/publish",{key:x.key,confirm:true}).set("Cookie",x.grant)));
 assert.equal(outcomes.filter(r=>r.status===200).length,2,"only two remaining project-wide reservations");
 assert.equal(outcomes.filter(r=>r.status===429).length,2);
 assert.equal(await db("native_announcements").countDocuments({state:"published"}),3);
 const rate=(await db("native_announcement_rate").findOne({scope:"project"}))!;
 assert.equal(rate.reservations.length,3);assert(rate.reservations.every((x:{at:unknown})=>x.at instanceof Date));
 const provider=fcmPayload(ta,{...nativePayload("messages","test",new Date(Date.now()+1000)),binding:one.binding});
 assert.equal(provider.message.android.priority,"HIGH");
 assert.equal("notification" in provider.message,false,"data-only for local lease validation");
 assert.equal(provider.message.data.binding,one.binding);
 assert.doesNotMatch(JSON.stringify(provider),new RegExp(a.id+"|PRIVATE_STUDENT_CONTENT"));
});
