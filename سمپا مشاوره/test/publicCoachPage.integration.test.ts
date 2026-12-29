import {test} from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {MongoMemoryServer} from "mongodb-memory-server";
import request from "supertest";
import {randomUUID} from "node:crypto";
import {reviewedCoachProfile} from "../coachPublicProfile";
test("public detail route shares eligible roster, rejects drafts and withdrawn profiles, no private data",async(t)=>{
 const mongo=await MongoMemoryServer.create();t.after(async()=>{await mongoose.disconnect();await mongo.stop()});await mongoose.connect(mongo.getUri());
 const {app}=await import("../api/app");const {db}=await import("../api/db");const {User}=await import("../../server/src/models/User.js");
 const a=await User.create([{name:"مشاور نمونه",email:"approved@example.invalid",passwordHash:"synthetic"},{name:"پیش‌نویس",email:"draft@example.invalid",passwordHash:"synthetic"},{name:"غیرفعال",email:"inactive@example.invalid",passwordHash:"synthetic"},{name:"مسدود",email:"blocked@example.invalid",passwordHash:"synthetic",blocked:true},{name:"مدیر",email:"admin@example.invalid",passwordHash:"synthetic",role:"admin"},{name:"شماره",email:"phone@example.invalid",passwordHash:"synthetic"}]);
 const details={fields:["تجربی"],education:"تحصیلات نمونه",rank:123,rankContext:"آزمون نمونه",followUp:"پیگیری نمونه",photoPath:"/coaches/missing-fixture.webp"};
 const published=reviewedCoachProfile(details,true,"2026-12-25T00:00:00Z");
 await db("coaches").insertMany(a.map((u,i)=>({uid:String(u._id),name:i===5?"۰۹۱۲۰۰۰۰۰۰۰":u.name,email:u.email,bio:"legacy-private-text",active:i!==2,capacity:3,publicProfileDraft:details,...(i!==1?{publicProfile:published}:{})})));
 const uid=String(a[0]._id);
 const roster=await request(app).get("/api/coaches").expect(200);
 assert.deepEqual(roster.body.map((c:any)=>c.uid).sort(),[uid,String(a[1]._id)].sort());
 const api=await request(app).get("/api/coaches/"+uid+"/profile").expect(200);assert.equal(api.body.name,"مشاور نمونه");assert.deepEqual(Object.keys(api.body).sort(),["name","profile","uid"]);
 assert.doesNotMatch(JSON.stringify(api.body),/legacy-private|approved@example|capacity|approvedAt|publicProfileDraft/);
 const page=await request(app).get("/coach/"+uid).expect(200);
 assert.match(page.headers["cache-control"],/no-store/);assert.match(page.headers["x-robots-tag"],/noindex/);assert.match(page.text,/مشاور نمونه|تحصیلات نمونه/);assert.doesNotMatch(page.text,/legacy-private|approved@example|missing-fixture|<img class="pc-photo"/);
 for(const id of [String(a[1]._id),String(a[2]._id),String(a[3]._id),String(a[4]._id),String(a[5]._id),"f".repeat(24),"not-an-id"]){
  await request(app).get("/api/coaches/"+id+"/profile").expect(404);
  const hidden=await request(app).get("/coach/"+id).expect(404);assert.doesNotMatch(hidden.text,/canonical|legacy-private|\?coach=/);assert.match(hidden.headers["x-robots-tag"],/noindex/);
 }
 // UX-011: verify the route and public purchase availability agree using only
 // a local test fixture; no purchase, reservation or provider call is made.
 const runtime=app.locals.purchaseFirst;
 try {
  for(const available of [false,true]){
   app.locals.purchaseFirst={...runtime,released:async()=>available};
   assert.equal((await request(app).get("/api/purchase-v2/public").expect(200)).body.available,available);
   const detail=await request(app).get("/coach/"+uid).expect(200);
   assert.match(detail.headers["cache-control"],/no-store/);
   assert.match(detail.headers["x-robots-tag"],/noindex/);
   if(available){assert.match(detail.text,/class="pc-primary" href="\/app\/signup\/">ساخت حساب و ادامه/);assert.match(detail.text,/معرفی این مشاور به معنی رزرو ظرفیت نیست/);assert.doesNotMatch(detail.text,/\?coach=|ثبت ترجیح در ثبت‌نام/);}
   else{assert.match(detail.text,/ثبت ترجیح در ثبت‌نام/);assert.ok(detail.text.includes("/app/signup/?coach="+uid));}
  }
  app.locals.purchaseFirst={...runtime,released:async()=>{throw Error("fixture unavailable")}};
  const unavailable=await request(app).get("/coach/"+uid).expect(503);
  assert.match(unavailable.text,/موقتاً در دسترس نیست/);
  assert.doesNotMatch(unavailable.text,/\?coach=|ساخت حساب و ادامه/);
  const absent=await request(app).get("/coach/"+"f".repeat(24)).expect(404);
  assert.doesNotMatch(absent.text,/\?coach=|ساخت حساب و ادامه/);
 } finally {app.locals.purchaseFirst=runtime;}
 // Use the actual local auth registration and privileged approval endpoint.
 // The role assignment below is fixture setup in the ephemeral database only.
 const agent=request(app);
 const owner=await agent.post("/api/auth/register").send({name:"مدیر آزمایشی",email:"profile-admin@example.org",password:randomUUID()}).expect(201);
 const ordinary=await agent.post("/api/auth/register").send({name:"دانش‌آموز آزمایشی",email:"profile-student@example.org",password:randomUUID()}).expect(201);
 await User.updateOne({_id:owner.body.user.id},{$set:{role:"admin"}});
 const ownerAuth="Bearer "+owner.body.token, userAuth="Bearer "+ordinary.body.token, target=String(a[1]._id), endpoint="/api/admin/coach-public-profile";
 const input={uid:target,draft:details};
 await agent.post(endpoint).set("Authorization",userAuth).send({...input,action:"publish",confirmed:true}).expect(403);
 await agent.post(endpoint).set("Authorization",ownerAuth).send({...input,action:"draft",confirmed:false}).expect(200);
 await agent.get("/coach/"+target).expect(404);
 await agent.post(endpoint).set("Authorization",ownerAuth).send({...input,action:"publish",confirmed:false}).expect(400);
 await agent.post(endpoint).set("Authorization",ownerAuth).send({...input,action:"publish",confirmed:true}).expect(200);
 await agent.get("/coach/"+target).expect(200);await agent.get("/api/coaches/"+target+"/profile").expect(200);
 await agent.post(endpoint).set("Authorization",ownerAuth).send({uid:target,action:"withdraw",confirmed:false}).expect(400);
 await agent.post(endpoint).set("Authorization",ownerAuth).send({uid:target,action:"withdraw",confirmed:true}).expect(200);
 await agent.get("/coach/"+target).expect(404);assert.ok((await db("coaches").findOne({uid:target}))?.publicProfileDraft);
 await agent.post(endpoint).set("Authorization",ownerAuth).send({uid,action:"withdraw",confirmed:true}).expect(200);
 await agent.get("/coach/"+uid).expect(404);await agent.get("/api/coaches/"+uid+"/profile").expect(404);
});
