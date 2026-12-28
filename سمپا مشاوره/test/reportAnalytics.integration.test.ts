import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {MongoMemoryServer} from "mongodb-memory-server";
import request from "supertest";
import {randomUUID} from "node:crypto";
import {newWeek,cell,tasksFor} from "../plan";
import {reportFor} from "../revisions";
import {reportAnalytics,analyticsMetricRows} from "../src/reportAnalytics";
test("republish unchanged task, inherited edit replaces analytics without destroying history",async t=>{
 process.env.ADMIN_EMAILS="lineage-manager@example.org";delete process.env.CONSULT_PURCHASE_V2_ENABLED;delete process.env.CONSULT_REQUIRE_BASE_SUBSCRIPTION;
 const {app,init}=await import("../api/app"),{db,oid}=await import("../api/db");const m=await MongoMemoryServer.create();t.after(async()=>{await mongoose.disconnect();await m.stop()});await mongoose.connect(m.getUri());await init();const api=request(app);
 async function account(name:string){const {body}=await api.post("/api/auth/register").send({name,email:name+"@example.org",password:randomUUID()}).expect(201);const auth="Bearer "+body.token;return{id:body.user.id as string,get:(p:string)=>api.get("/api/"+p).set("Authorization",auth),post:(p:string,b:object)=>api.post("/api/"+p).set("Authorization",auth).send(b)}}
 const s=await account("lineage-student"),c=await account("lineage-coach"),a=await account("lineage-manager"),scope={student:s.id,coach:c.id},path="study/"+s.id;
 await s.post("profile",{grade:"دوازدهم تجربی",goal:"کنکور",availability:"",resources:"",level:"متوسط",consent:true,preferred:""}).expect(200);await a.post("admin/coach",{email:"lineage-coach@example.org",bio:"نمونه",capacity:3,active:true}).expect(200);await a.post("admin/assign",{student:s.id,coach:c.id}).expect(200);
 await db("orders").insertOne({...scope,tier:"base",at:new Date(),paid:true,until:new Date(Date.now()+86400000),number:randomUUID()});
 const p=newWeek("نمونه","دوازدهم تجربی","مشاور");p.parts=[{id:"a",duration:30}];p.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور نمونه",testCount:8});const key=tasksFor(p)[0].key;
 async function publish(plan:any,rev:number){await c.post(path+"/plan",{plan,rev,mode:"publish"}).expect(200);return (await s.get(path).expect(200)).body;}
 async function write(version:string,minutes:number,tests:number){await s.post(path+"/report",{version,key,minutes,tests,done:true,note:""}).expect(200);}
 let data=await publish(p,0);const v1=data.current._id;await write(v1,20,5);const originalDate=new Date(Date.now()-8*86400000);await db("reports").updateOne({...scope,version:v1,key},{$set:{recorded:originalDate}});
 await db("versions").updateOne({_id:oid(v1),...scope},{$set:{at:new Date(Date.now()-20*86400000)}});
 await db("versions").insertMany(Array.from({length:101},(_,i)=>({...scope,plan:p,rev:-i-1,at:new Date(Date.now()-10*86400000+i*1000),inherited:{},changes:[]})));
 const last=await db("versions").findOne(scope,{sort:{at:-1}});await db("versions").updateOne({_id:last!._id},{$set:{inherited:{[key]:v1}}});
 data=await publish(p,1);const v2=data.current._id;assert.equal(data.current.inherited[key],v1);assert.equal(reportFor(data.reports,data.current,key)?.minutes,20);await write(v2,30,8);data=(await s.get(path).expect(200)).body;
 assert.equal(data.versions.some((v:any)=>v._id===v1),false);assert.equal(data.reports.length,2);assert.equal(data.reports.find((r:any)=>r.version===v1).minutes,20);assert.equal(reportFor(data.reports,data.current,key)?.minutes,30);
 let selected=reportAnalytics(data);assert.equal(selected.length,1);assert.equal(selected[0].report.minutes,30);assert.equal(selected[0].report.tests,8);assert.equal(selected[0].recordedAt,originalDate.toISOString());assert.equal(analyticsMetricRows(data)[0].recorded,originalDate.toISOString());
 await new Promise(r=>setTimeout(r,5));data=await publish(p,2);const v3=data.current._id;assert.equal(data.current.inherited[key],v2);await write(v3,0,0);data=(await s.get(path).expect(200)).body;selected=reportAnalytics(data);assert.equal(selected.length,1);assert.equal(selected[0].report.minutes,0);assert.equal(selected[0].report.tests,0);assert.equal(selected[0].recordedAt,originalDate.toISOString());assert.equal(data.reports.length,3);
 const q=structuredClone(p);q.cells[key].topic="فعالیت جدید";await new Promise(r=>setTimeout(r,5));data=await publish(q,3);assert.equal(data.current.inherited[key],undefined);await write(data.current._id,10,2);data=(await s.get(path).expect(200)).body;assert.equal(reportAnalytics(data).length,2);assert.equal(reportAnalytics(data).reduce((n,r)=>n+r.report.minutes,0),10);assert.equal(data.reports.length,4);
 const archive=(await s.get(path+"/history/"+v1).expect(200)).body;assert.equal(reportFor(data.reports,archive,key)?.minutes,20);
});
