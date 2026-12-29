import {test} from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {MongoMemoryReplSet} from "mongodb-memory-server";
import request from "supertest";
import {randomUUID} from "node:crypto";
import {Secret,TOTP} from "otpauth";
import {newWeek,cell,tasksFor} from "../plan";
test("admin activity tracks only committed explicit actions, keeps privacy, enforces factor and stable cursor",async t=>{
 process.env.NODE_ENV="test";process.env.ADMIN_EMAILS="audit-manager@example.invalid";process.env.ADMIN_TOTP_REQUIRED="true";const secret="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";process.env.ADMIN_TOTP_SECRETS=JSON.stringify({"audit-manager@example.invalid":secret});process.env.CONSULT_ADMIN_ACTIVITY_RETENTION_DAYS="30";delete process.env.CONSULT_PURCHASE_V2_ENABLED;delete process.env.CONSULT_REQUIRE_BASE_SUBSCRIPTION;
 const {app,init}=await import("../api/app"),{db}=await import("../api/db"),{recordActivity}=await import("../api/adminActivity");
 const repl=await MongoMemoryReplSet.create({replSet:{count:1,args:["--nounixsocket","--setParameter","diagnosticDataCollectionEnabled=false"]}});t.after(async()=>{await mongoose.disconnect();await repl.stop();});await mongoose.connect(repl.getUri());await init();
 const api=request(app);
 async function account(name:string,email="fixture-"+randomUUID()+"@example.invalid"){const {body}=await api.post("/api/auth/register").send({name,email,password:"Fixture-"+randomUUID()}).expect(201);const auth="Bearer "+body.token;return{id:body.user.id as string,auth,get:(p:string)=>api.get("/api/"+p).set("Authorization",auth),post:(p:string,b:object)=>api.post("/api/"+p).set("Authorization",auth).send(b)}}
 const s=await account("دانش‌آموز نمونه"),c=await account("مشاور نمونه","audit-coach@example.invalid"),a=await account("مدیر نمونه","audit-manager@example.invalid"),other=await account("private@example.invalid");
 const events=db("admin_activity");
 assert.equal(await events.countDocuments({type:"registered"}),4);
 await api.post("/api/auth/register").send({name:"duplicate",email:"audit-coach@example.invalid",password:"Fixture-duplicate-97"}).expect(409);assert.equal(await events.countDocuments({type:"registered"}),4);
 await api.get("/api/admin/activity").expect(401);await s.get("admin/activity").expect(403);await a.get("admin/activity").expect(403);
 const totp=new TOTP({secret:Secret.fromBase32(secret),period:30,digits:6,algorithm:"SHA1"});const cookie=(await a.post("auth/admin-session",{code:totp.generate()}).expect(200)).headers["set-cookie"][0].split(";")[0];
 const adminPost=(p:string,b:object)=>a.post(p,b).set("Cookie",cookie),feed=(p="")=>a.get("admin/activity"+p).set("Cookie",cookie);
 const profile={grade:"دوازدهم تجربی",goal:"PRIVATE_GOAL_777",availability:"",resources:"",level:"متوسط",consent:true,preferred:""};
 await s.post("profile",profile).expect(200);
 await adminPost("admin/coach",{email:"audit-coach@example.invalid",bio:"PRIVATE_BIO",capacity:3,active:true}).expect(200);
 await adminPost("admin/assign",{student:s.id,coach:c.id}).expect(200);
 assert.equal(await events.countDocuments({type:"advisor-assigned"}),1);
 await adminPost("admin/assign",{student:s.id,coach:c.id}).expect(200);assert.equal(await events.countDocuments({type:"advisor-assigned"}),1);
 // A historical fixture exists but creates no retrospective activity.
 await db("orders").insertOne({student:s.id,coach:c.id,tier:"all",at:new Date(),paid:true,amount:500000,until:new Date(Date.now()+86400000),number:randomUUID(),ref:"historical-fixture"});
 assert.equal(await events.countDocuments({type:"payment-verified"}),0);
 const path="study/"+s.id;
 const p=newWeek("نمونه","دوازدهم تجربی","مشاور");p.parts=[{id:"a",duration:30}];p.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"PRIVATE_TOPIC",testCount:8});
 await s.post(path+"/plan",{plan:p,rev:0,mode:"publish"}).expect(403);
 await c.post(path+"/plan",{plan:p,rev:0,mode:"publish"}).expect(200);
 await c.post(path+"/plan",{plan:p,rev:0,mode:"publish"}).expect(409);
 const first=(await s.get(path).expect(200)).body.current;
 await s.post(path+"/report",{version:first._id,key:tasksFor(p)[0].key,minutes:20,tests:5,done:true,note:"PRIVATE_REPORT",reason:"PRIVATE_REASON"}).expect(200);
 await s.post(path+"/report",{version:first._id,key:tasksFor(p)[0].key,minutes:30,tests:7,done:true,note:"PRIVATE_REPORT_UPDATED"}).expect(200);
 await c.post(path+"/plan",{plan:p,rev:1,mode:"publish"}).expect(200);
 await s.post(path+"/event",{kind:"message",body:"PRIVATE_MESSAGE"}).expect(200);
 await c.post(path+"/event",{kind:"private",body:"PRIVATE_PRIVATE_NOTE"}).expect(200);
 await s.post(path+"/event",{kind:"private",body:"FORBIDDEN_NOTE"}).expect(403);
 await c.post(path+"/event",{kind:"analysis",body:"PRIVATE_EXAM_ANALYSIS"}).expect(200);
 await c.post(path+"/event",{kind:"meeting",body:"PRIVATE_MEETING",date:new Date(Date.now()+3600000).toISOString()}).expect(200);
 await s.post("service/request",{kind:"اصلاح اطلاعات حساب",reason:"PRIVATE_SUPPORT"}).expect(200);
 await s.post("account-notifications",{key:"preview",value:true}).expect(200);
 await s.post("account-notifications",{key:"preview",value:true}).expect(200);
 for(const [type,count] of [["plan-published",1],["plan-revised",1],["study-report",2],["message-sent",1],["exam-analysis",1],["meeting-updated",1],["profile-updated",1],["support-request",1],["consent-updated",1]] as const)assert.equal(await events.countDocuments({type}),count,type);
 // Simulate a post-commit ledger write lost during a scheduled publish retry.
 const revision=await db("versions").findOne({student:s.id,coach:c.id,rev:2});assert.equal(revision!.activityCaptureVersion,1);
 await events.deleteOne({type:"plan-revised",resourceId:String(revision!._id)});
 await db("drafts").updateOne({student:s.id,coach:c.id,rev:2},{$set:{due:new Date(Date.now()-1000)}});
 const {publishDue}=await import("../api/study");await publishDue();await publishDue();
 const restored=await events.findOne({type:"plan-revised",resourceId:String(revision!._id)});
 assert.ok(restored);assert.equal(+restored.occurredAt,+revision!.at);assert.equal(await db("versions").countDocuments({student:s.id,coach:c.id,rev:2}),1);
 // A preexisting historical version with no capture marker is not backfilled.
 await db("versions").updateOne({_id:revision!._id},{$unset:{activityCaptureVersion:"",activityType:""}});
 await events.deleteOne({type:"plan-revised",resourceId:String(revision!._id)});
 await db("drafts").updateOne({student:s.id,coach:c.id,rev:2},{$set:{due:new Date(Date.now()-1000)}});
 await publishDue();assert.equal(await events.countDocuments({type:"plan-revised",resourceId:String(revision!._id)}),0);
 // Real coach economy HTTP submission and nonce replay share the existing
 // transaction. The operational event must not copy the work evidence.
 const {migrate,table}=await import("../api/economy/store");await migrate();
 process.env.ECONOMY_ROLES=JSON.stringify({[c.id]:["advisor"]});process.env.economy_v1_enabled="true";process.env.contribution_engine_enabled="true";delete process.env.finance_v2_enabled;
 await table("periods").insertOne({_id:"fixture-period",status:"open"});
 await table("tasks").insertOne({_id:"fixture-task",period:"fixture-period",status:"inProgress",participants:[c.id],shares:{[c.id]:10000},rate:{cp:"160",unit:"hour"},quantity:1,history:[]});
 const workReq={nonce:randomUUID(),reason:"PRIVATE_WORK_REASON",input:{id:"fixture-task",evidence:"PRIVATE_WORK_EVIDENCE",deliverable:"PRIVATE_WORK_OUTPUT",actual:30}};
 await c.post("economy/task.submit",workReq).expect(200);await c.post("economy/task.submit",workReq).expect(200);
 assert.equal(await events.countDocuments({type:"coach-work-recorded",actorId:c.id}),1);
 const stored=await events.find({}).toArray();assert.doesNotMatch(JSON.stringify(stored),/PRIVATE_|FORBIDDEN_|@example|password|token|contents|body|fileName|digest/);assert.ok(stored.every(e=>e.occurredAt instanceof Date&&e.recordedAt instanceof Date&&+e.expiresAt-+e.occurredAt===30*86400000));
 const same={type:"message-sent" as const,actorRole:"student" as const,actorId:s.id,key:"dedupe-fixture"};
 await Promise.all([recordActivity(same),recordActivity(same)]);assert.equal(await events.countDocuments({type:"message-sent"}),2);
 const session=await mongoose.startSession();try{await assert.rejects(session.withTransaction(async()=>{await recordActivity({...same,key:"rolled-back"},session);throw Error("fixture rollback");}));}finally{await session.endSession();}assert.equal(await events.countDocuments({type:"message-sent"}),2);
 const cursorFirst=(await feed("?limit=3").expect(200)).body;assert.equal(cursorFirst.items.length,3);assert.ok(cursorFirst.nextCursor);assert.equal(cursorFirst.retentionDays,30);assert.equal(cursorFirst.health.captureEnabled,true);assert.equal(cursorFirst.health.writeErrors,0);
 let ids:string[]=cursorFirst.items.map((row:any)=>row.id),cursor=cursorFirst.nextCursor,previous=cursorFirst.items.at(-1).occurredAt;
 while(cursor){const p=(await feed("?limit=3&cursor="+encodeURIComponent(cursor)).expect(200)).body;for(const row of p.items){assert.ok(row.occurredAt<=previous);previous=row.occurredAt;ids.push(row.id);}cursor=p.nextCursor;}
 assert.equal(ids.length,await events.countDocuments());assert.equal(new Set(ids).size,ids.length);
 await feed("?limit=3&type=registered&cursor="+encodeURIComponent(cursorFirst.nextCursor)).expect(400);
 await feed("?limit=51").expect(400);await feed("?actorRole=invalid").expect(400);await feed("?from=2026-01-02T00:00:00Z&to=2026-01-01T00:00:00Z").expect(400);
 const filtered=(await feed("?actorRole=coach&type=plan-published&actorId="+c.id).expect(200)).body;
 assert.equal(filtered.items.length,1);assert.equal(filtered.items[0].actorName,"مشاور نمونه");assert.equal(filtered.items[0].subjectName,"دانش‌آموز نمونه");assert.equal(filtered.items[0].subjectId,s.id);assert.equal(filtered.items[0].actorId,c.id);assert.ok(filtered.items[0].recordedAt);
 const hidden=(await feed("?type=registered&actorId="+other.id).expect(200)).body.items[0];assert.equal(hidden.actorName,undefined);
 assert.doesNotMatch(JSON.stringify(filtered),/PRIVATE_|@example|dedupeKey|expiresAt|telegramOutboxAt/);
 const earlier=new Date(Date.now()-86400000).toISOString(),later=new Date(Date.now()+86400000).toISOString();
 assert.equal((await feed("?from="+encodeURIComponent(earlier)+"&to="+encodeURIComponent(later)).expect(200)).body.items.length,ids.length);
 // Disabled capture suppresses new activity but keeps authorized history available.
 process.env.CONSULT_ADMIN_ACTIVITY_ENABLE="false";await recordActivity({...same,key:"disabled"});assert.equal(await events.countDocuments({type:"message-sent"}),2);
});
