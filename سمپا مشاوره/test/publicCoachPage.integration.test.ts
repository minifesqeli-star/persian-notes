import {test} from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {MongoMemoryServer} from "mongodb-memory-server";
import request from "supertest";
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
 await db("coaches").updateOne({uid},{$unset:{publicProfile:""}});
 await request(app).get("/coach/"+uid).expect(404);await request(app).get("/api/coaches/"+uid+"/profile").expect(404);
});
