// Synthetic real-route QA: no provider key, no gateway, no real student data.
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { blank, sessions, today } from "../plan";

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
 const coach=await register("مشاور نمونه"),fresh=await register("دانش‌آموز جدید"),freshMobile=await register("دانش‌آموز موبایل"),legacy=await register("دانش‌آموز برنامه‌دار"),other=await register("مشاور دیگر");
 await db("coaches").insertMany([{uid:coach.user.id,active:true,name:"مشاور نمونه",capacity:10,bio:"نمونه"},{uid:other.user.id,active:true,name:"مشاور دیگر",capacity:10,bio:"نمونه"}]);
 for(const user of [fresh,freshMobile,legacy]){
  await db("cases").insertOne({student:user.user.id,coach:coach.user.id,slot:user===fresh?1:user===freshMobile?2:3,name:user.user.name,grade:"دوازدهم تجربی",goal:"نمونه",closed:false,dailyMinutes:180,ai:false,updated:new Date()});
  await db("orders").insertOne({number:randomUUID(),student:user.user.id,coach:coach.user.id,tier:"smart",paid:true,until:new Date(Date.now()+86400000)});
 }
 const p=blank();p.weeksCount=1;p.startDate=today();p.parts=p.parts.slice(0,4);p.days={0:{start:"08:00",limit:4,capacity:180,gap:10}};
 await db("drafts").insertOne({student:legacy.user.id,coach:coach.user.id,plan:p,rev:1,at:new Date()});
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
 // Existing external provider path is still gated, even with no key.
 await request(app).post("/api/advisor/"+legacy.user.id).set("Authorization",as(coach)).send({operation:"revise",prompt:"نمونه",plan:p}).expect(403);
 await db("cases").updateOne({student:legacy.user.id},{$set:{ai:true}});
 await request(app).post("/api/advisor/"+legacy.user.id).set("Authorization",as(coach)).send({operation:"revise",prompt:"نمونه",plan:p}).expect(503);
 await db("cases").updateOne({student:legacy.user.id},{$set:{ai:false}});
 const server=createServer(app).listen(0,"127.0.0.1");
 try{
   await once(server,"listening");const addr=server.address();if(!addr||typeof addr==="string")throw Error("No port");
   const browser=spawn("python3",["test/study_policy_browser.py"],{env:{...process.env,TEST_PORT:String(addr.port),TEST_COACH_TOKEN:coach.token,TEST_COACH_ID:coach.user.id,TEST_FRESH_ID:fresh.user.id,TEST_FRESH_MOBILE_ID:freshMobile.user.id,TEST_LEGACY_ID:legacy.user.id},stdio:"inherit"});
   const [exit]=await once(browser,"exit");assert.equal(exit,0);
   const saved=await db("drafts").findOne({student:legacy.user.id});assert.ok(saved);
   assert.equal(sessions(saved.plan).reduce((n,t)=>n+t.tests,0),35);
   assert.equal(await db("versions").countDocuments({}),0);
   console.log("SAIE_LOCAL_REAL_ROUTE_AND_DRAFT_ONLY_PASS");
 }finally{server.close();}
}finally{globalThis.fetch=originalFetch;await mongoose.disconnect();await mongo.stop();}
