import {test} from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {MongoMemoryServer} from "mongodb-memory-server";
import request from "supertest";
import {randomUUID} from "node:crypto";

test("unpaid and expired student workspaces are blocked, finance and privacy remain reachable, renewal restores access",async t=>{
 process.env.ADMIN_EMAILS="gate-manager@example.org";
 delete process.env.CONSULT_PURCHASE_V2_ENABLED;
 const {app,init}=await import("../api/app");
 const {db}=await import("../api/db");
 const {studentServiceEndsAt}=await import("../api/studentAccess");
 const m=await MongoMemoryServer.create();t.after(async()=>{await mongoose.disconnect();await m.stop();});await mongoose.connect(m.getUri());await init();
 const api=request(app);
 async function account(name:string){const {body}=await api.post("/api/auth/register").send({name,email:name+"@example.org",password:randomUUID()}).expect(201);const auth="Bearer "+body.token;return {id:body.user.id as string,get:(p:string)=>api.get("/api/"+p).set("Authorization",auth),post:(p:string,b:object)=>api.post("/api/"+p).set("Authorization",auth).send(b)};}
 const student=await account("gate-student"),coach=await account("gate-coach"),admin=await account("gate-manager");
 const study="study/"+student.id;
 const profile={grade:"دوازدهم تجربی",goal:"پزشکی",availability:"",resources:"",level:"",consent:true,preferred:""};
 const locked=async()=>{assert.equal((await student.get("desk").expect(200)).body.serviceEndsAt,null);assert.equal((await student.get("student-access").expect(200)).body.endsAt,null);await student.get(study).expect(403);await student.get("exams/"+student.id).expect(403);await student.get("live/"+student.id+"/watch").expect(403);await student.get("catalog").expect(403);await student.get("billing").expect(200);assert.deepEqual((await student.get("pulse").expect(200)).body,[]);};
 await locked();await student.post("profile",profile).expect(200);
 await admin.post("admin/coach",{email:"gate-coach@example.org",bio:"تجربی",capacity:2,active:true}).expect(200);
 await admin.post("admin/assign",{student:student.id,coach:coach.id}).expect(200);
 await locked();await student.post("profile",profile).expect(403);await coach.get(study).expect(200);await admin.get("admin/overview").expect(200);
 await student.post("service/request",{kind:"تغییر مشاور",reason:"بررسی"}).expect(403);
 await student.post("service/request",{kind:"اصلاح اطلاعات حساب",reason:"بررسی"}).expect(200);await student.get("service").expect(200);
 const now=Date.now(),orders=db("orders"),base={student:student.id,coach:coach.id,tier:"base",at:new Date(now),number:randomUUID()};
 await orders.insertMany([{...base,number:randomUUID(),paid:false,until:new Date(now+60000)},{...base,number:randomUUID(),paid:true,kind:"upgrade",until:new Date(now+60000)},{...base,number:randomUUID(),paid:true,startsAt:new Date(now+30000),until:new Date(now+60000)},{...base,number:randomUUID(),paid:true,until:new Date(now-1)}]);
 await locked();
 const end=now+3600000,receipt=await orders.insertOne({...base,number:randomUUID(),paid:true,until:new Date(end)});
 assert.equal(await studentServiceEndsAt(student.id,app.locals.purchaseFirst,end-1),end);
 assert.equal(await studentServiceEndsAt(student.id,app.locals.purchaseFirst,end),null);
 assert.equal((await student.get("desk").expect(200)).body.serviceEndsAt,end);await student.get(study).expect(200);await student.get("catalog").expect(200);
 await orders.updateOne({_id:receipt.insertedId},{$set:{until:new Date(now-1)}});await locked();
 const renewed=Date.now()+86400000;await orders.insertOne({...base,number:randomUUID(),paid:true,until:new Date(renewed)});
 assert.equal((await student.get("student-access").expect(200)).body.endsAt,renewed);await student.get(study).expect(200);assert.equal(await db("cases").countDocuments({student:student.id,coach:coach.id}),1);
});
