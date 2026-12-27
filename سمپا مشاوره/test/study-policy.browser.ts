// Synthetic real-route QA: no provider key, no gateway, no real student data.
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { blank, cell, sessions, today, when } from "../plan";
import jalali from "jalaali-js";
import {knowledgeVersion,policyVersion} from "../studyKnowledge";

if(process.env.NODE_ENV!=="test")throw Error("Requires NODE_ENV=test");
delete process.env.OPENAI_API_KEY; delete process.env.AI_PROVIDER;
delete process.env.CONSULT_ZIBAL_MERCHANT;
const {app,init}=await import("../api/app");
const {db}=await import("../api/db");
const mongo=await MongoMemoryServer.create();
const originalFetch=globalThis.fetch;
try{
 await mongoose.connect(mongo.getUri());await init();
 const register=async(name:string)=>{
   const {body}=await request(app).post("/api/auth/register").send({name,email:randomUUID()+"@example.org",password:randomUUID()}).expect(201);
   return body;
 };
 const coach=await register("مشاور نمونه"),fresh=await register("دانش‌آموز جدید"),freshMobile=await register("دانش‌آموز موبایل"),legacy=await register("دانش‌آموز برنامه‌دار"),historyStudent=await register("دانش‌آموز سابقه‌دار"),other=await register("مشاور دیگر");
 await db("coaches").insertMany([{uid:coach.user.id,active:true,name:"مشاور نمونه",capacity:10,bio:"نمونه"},{uid:other.user.id,active:true,name:"مشاور دیگر",capacity:10,bio:"نمونه"}]);
 for(const user of [fresh,freshMobile,legacy,historyStudent]){
  await db("cases").insertOne({student:user.user.id,coach:coach.user.id,slot:user===fresh?1:user===freshMobile?2:user===legacy?3:4,name:user.user.name,grade:"دوازدهم تجربی",goal:"نمونه",closed:false,dailyMinutes:180,ai:false,updated:new Date()});
  await db("orders").insertOne({number:randomUUID(),student:user.user.id,coach:coach.user.id,tier:"smart",paid:true,until:new Date(Date.now()+86400000)});
 }
 const p=blank();p.weeksCount=1;p.startDate=today();p.parts=p.parts.slice(0,4);p.days={0:{start:"08:00",limit:4,capacity:180,gap:10}};
 await db("drafts").insertOne({student:legacy.user.id,coach:coach.user.id,plan:p,rev:1,at:new Date()});
 await db("drafts").insertOne({student:historyStudent.user.id,coach:coach.user.id,plan:p,rev:1,at:new Date()});
 const previous=structuredClone(p);const yesterday=when(today(),-1);previous.startDate={year:yesterday.year,month:yesterday.month,day:yesterday.day};
 previous.cells["0_0"]=cell.parse({subject:"زیست",topic:"مبحث سابقه",source:"کتاب مشاور",duration:60,categoryId:"edu_test",testCount:"15"});
 const g=jalali.toGregorian(yesterday.year,yesterday.month,yesterday.day),midnight=Date.UTC(g.gy,g.gm-1,g.gd)-210*60000;
 const pastVersion=await db("versions").insertOne({student:historyStudent.user.id,coach:coach.user.id,plan:previous,at:new Date(midnight-86400000),rev:0});
 await db("reports").insertOne({student:historyStudent.user.id,coach:coach.user.id,version:String(pastVersion.insertedId),key:"0_0",at:new Date(midnight+12*3600000),subject:"زیست",topic:"مبحث سابقه",done:false,minutes:20,tests:5,correct:3,wrong:1});

 globalThis.fetch=async()=>{throw Error("Unexpected outbound fetch in local planning QA");};
 const path="/api/advisor/"+legacy.user.id+"/local-plan";
 const payload={plan:p,scope:{kind:"day",day:0},level:"weak",requests:[{subject:"زیست",topic:"مبحث نمونه",maxTests:45,studyMinutes:60}]};
 const as=(user:any)=>"Bearer "+user.token;
 await request(app).post(path).set("Authorization",as(legacy)).send(payload).expect(403);
 await request(app).post(path).set("Authorization",as(other)).send(payload).expect(403);
 const {body}=await request(app).post(path).set("Authorization",as(coach)).send(payload).expect(200);
 assert.equal(body.days[0].tests,35);assert.equal(body.days[0].minutes,180);
 assert.equal(await db("versions").countDocuments({student:legacy.user.id}),0);
 assert.deepEqual((await db("drafts").findOne({student:legacy.user.id}))!.plan.cells,{});
 const hp="/api/advisor/"+historyStudent.user.id+"/local-plan";
 const {body:historical}=await request(app).post(hp).set("Authorization",as(coach)).send({...payload,scope:{kind:"part",day:0,part:0},requests:[{subject:"فیزیک",topic:"مبحث دیگر",maxTests:30,studyMinutes:0},{subject:"زیست",topic:"مبحث سابقه",source:"کتاب مشاور",maxTests:15,studyMinutes:0}]}).expect(200);
 assert.equal(historical.context.hints[1].status,"unfinished");assert.equal(historical.context.hints[1].remainingMinutes,40);assert.equal(sessions(historical.plan)[0].subject,"زیست");
 assert.equal(historical.context.profile.grade,12);assert.equal(historical.context.profile.field,"experimental");
 const ss={targetYear:1406,field:"experimental",grade:10,bookCode:110216,edition:1403,confirmed:true,version:knowledgeVersion,status:"owner-approved-provisional"};
 const {body:scoped}=await request(app).post(hp).set("Authorization",as(coach)).send({...payload,requests:[{subject:"زیست",topic:"مبحث تاییدشده",maxTests:15,studyMinutes:0,scopeSource:ss}]}).expect(200);
 assert.equal(sessions(scoped.plan)[0].scopeSource?.bookCode,110216);
 await request(app).post(hp).set("Authorization",as(coach)).send({...payload,requests:[{subject:"زیست",topic:"مبحث",maxTests:15,studyMinutes:0,scopeSource:{...ss,edition:1404}}]}).expect(422);
 const {body:custom}=await request(app).post(hp).set("Authorization",as(coach)).send({...payload,testCap:10,requests:[{subject:"زمین‌شناسی",topic:"مبحث",maxTests:20,studyMinutes:0,coachRate:{minutesPer5:25,source:"زمان مشاهده‌شده",confirmed:true,version:policyVersion}}]}).expect(200);
 assert.equal(custom.days[0].tests,10);assert.equal(custom.days[0].minutes,50);
 const ep="/api/study/"+historyStudent.user.id+"/local-event-plan";
 const tomorrow=when(today(),1),eventDate=[tomorrow.year,tomorrow.month,tomorrow.day].join("/");
 const eventScope={provider:"school",kind:"school",date:eventDate,source:"برنامه مدرسه مصنوعی",enrollmentConfirmed:true,topicScopeConfirmed:true,version:knowledgeVersion};
 const eventPayload={...payload,requests:[{subject:"زیست",topic:"مبحث آزمون",maxTests:15,studyMinutes:60,eventScope}]};
 await request(app).post(ep).set("Authorization",as(historyStudent)).send(eventPayload).expect(403);
 await request(app).post(ep).set("Authorization",as(other)).send(eventPayload).expect(403);
 await request(app).post(ep).set("Authorization",as(coach)).send(payload).expect(400);
 const {body:eventPrep}=await request(app).post(ep).set("Authorization",as(coach)).send(eventPayload).expect(200);
 assert.ok(eventPrep.added>0);assert.ok(sessions(eventPrep.plan).every(x=>x.day===0&&x.eventScope?.date===eventDate));
 const analysisPayload={...payload,scope:{kind:"day",day:1},requests:[{subject:"تحلیل آزمون",topic:"آزمون امروز",maxTests:0,studyMinutes:180,examAnalysis:true,eventScope}]};
 const {body:unknownEnd}=await request(app).post(ep).set("Authorization",as(coach)).send(analysisPayload).expect(200);assert.equal(unknownEnd.added,0);
 const {body:knownEnd}=await request(app).post(ep).set("Authorization",as(coach)).send({...analysisPayload,requests:[{...analysisPayload.requests[0],eventScope:{...eventScope,end:"09:00"}}]}).expect(200);assert.equal(knownEnd.added,1);
 assert.equal(sessions(knownEnd.plan)[0].duration,180);assert.equal(sessions(knownEnd.plan)[0].categoryId,"exam_analysis");
 await request(app).post(ep).set("Authorization",as(coach)).send({...eventPayload,requests:[{...eventPayload.requests[0],eventScope:{...eventScope,topicScopeConfirmed:false}}]}).expect(400);


 // Existing external provider path is still gated, even with no key.
 await request(app).post("/api/advisor/"+legacy.user.id).set("Authorization",as(coach)).send({operation:"revise",prompt:"نمونه",plan:p}).expect(403);
 await db("cases").updateOne({student:legacy.user.id},{$set:{ai:true}});
 await request(app).post("/api/advisor/"+legacy.user.id).set("Authorization",as(coach)).send({operation:"revise",prompt:"نمونه",plan:p}).expect(503);
 await db("cases").updateOne({student:legacy.user.id},{$set:{ai:false}});
 const server=createServer(app).listen(0,"127.0.0.1");
 try{
   await once(server,"listening");const addr=server.address();if(!addr||typeof addr==="string")throw Error("No port");
   const browser=spawn("python3",["test/study_policy_browser.py"],{env:{...process.env,TEST_PORT:String(addr.port),TEST_COACH_TOKEN:coach.token,TEST_COACH_ID:coach.user.id,TEST_FRESH_ID:fresh.user.id,TEST_FRESH_MOBILE_ID:freshMobile.user.id,TEST_LEGACY_ID:legacy.user.id,TEST_HISTORY_ID:historyStudent.user.id,TEST_EVENT_DATE:eventDate},stdio:"inherit"});
   const [exit]=await once(browser,"exit");assert.equal(exit,0);
   const saved=await db("drafts").findOne({student:legacy.user.id});assert.ok(saved);
   assert.equal(sessions(saved.plan).reduce((n,t)=>n+t.tests,0),35);
   assert.equal(await db("versions").countDocuments({student:{$in:[fresh.user.id,freshMobile.user.id,legacy.user.id]}}),0);
   assert.equal(await db("versions").countDocuments({student:historyStudent.user.id}),1);
   assert.equal(await db("reports").countDocuments({student:historyStudent.user.id}),1);
   console.log("SAIE_LOCAL_REAL_ROUTE_AND_DRAFT_ONLY_PASS");
 }finally{server.close();}
}finally{globalThis.fetch=originalFetch;await mongoose.disconnect();await mongo.stop();}
