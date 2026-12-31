import {test} from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {MongoMemoryServer} from "mongodb-memory-server";
import {User} from "../../server/src/models/User.js";
import {db} from "../api/db";
import {publishOwnerApprovedRoster,refreshOwnerApprovedRosterBios} from "../api/coachRosterPublication";
import {ROSTER_PUBLICATION_VERSION,APPROVED_ROSTER_UIDS,ROSTER_BIO_UPDATE_VERSION,ROSTER_DEC31_UPDATE_VERSION} from "../coachRosterPublication";
test("actual roster migration assigns exact profiles once, never revives withdrawal or edits account permissions",async t=>{
 const mongo=await MongoMemoryServer.create({instance:{args:["--nounixsocket","--setParameter","diagnosticDataCollectionEnabled=false"]}});
 t.after(async()=>{await mongoose.disconnect();await mongo.stop()});
 await mongoose.connect(mongo.getUri());
 const names=["آرمین کهندل","پرهام حاجی آقا","سینا پیرزاد","مهدیس مالکی","سارا اصولی"];
 const bindings:Record<string,string>={};
 for(const [i,name] of names.entries()){
   const account=await User.collection.insertOne({name,email:"roster-fixture-"+i+"@example.invalid",role:"user",blocked:false});
   const uid=String(account.insertedId);bindings[name]=uid;
   await db("coaches").insertOne({uid,name,active:true,capacity:3,commission:null});
 }
 assert.equal(await publishOwnerApprovedRoster(bindings),5);
 const results=await db("coaches").find().toArray();
 assert.equal(results.length,5);
 assert.equal(results.find(r=>r.name===names[0])?.publicProfile.education,"دانشجوی فقه و حقوق تهران");
 assert.ok(results.every(r=>r.capacity===3&&r.commission===null&&r.publicProfileRosterVersion===ROSTER_PUBLICATION_VERSION));
 assert.equal(await publishOwnerApprovedRoster(bindings),0);
 await db("coaches").updateOne({uid:bindings[names[0]]},{$unset:{publicProfile:""},$set:{publicProfileWithdrawnAt:new Date().toISOString()}});
 assert.equal(await publishOwnerApprovedRoster(bindings),0);
 assert.equal((await db("coaches").findOne({uid:bindings[names[0]]}))?.publicProfile,undefined);
});

test("actual startup refresh publishes the full written introductions only for exact eligible approved records",async t=>{
 const mongo=await MongoMemoryServer.create({instance:{args:["--nounixsocket","--setParameter","diagnosticDataCollectionEnabled=false"]}});
 t.after(async()=>{await mongoose.disconnect();await mongo.stop()});await mongoose.connect(mongo.getUri());
 const names=["سارا اصولی","مهدیس مالکی"] as const;
 const {app}=await import("../api/app");const request=(await import("supertest")).default;
 for(const name of names){const uid=APPROVED_ROSTER_UIDS[name];await User.collection.insertOne({_id:new mongoose.Types.ObjectId(uid),name,email:"bio-fixture-"+uid+"@example.invalid",role:"user",blocked:false});await db("coaches").insertOne({uid,name,active:true,capacity:3});}
 assert.equal(await publishOwnerApprovedRoster(),2);
 const original=await db("coaches").findOne({uid:APPROVED_ROSTER_UIDS["سارا اصولی"]});
 await db("coaches").updateOne({uid:original!.uid},{$set:{"publicProfile.followUp":"","publicProfile.education":"دانشجوی دندان‌پزشکی ارومیه","publicProfile.rankContext":"طبق معرفی رسمی سمپا"}});
 const mahdis=await db("coaches").findOne({uid:APPROVED_ROSTER_UIDS["مهدیس مالکی"]});
 await db("coaches").updateOne({uid:mahdis!.uid},{$set:{"publicProfile.followUp":"در مشاوره با صبر، مسئولیت‌پذیری و تعهد پیش می‌روم. ابتدا توانایی‌های هر دانش‌آموز را می‌شناسم و با پیگیری مستمر، در روزهای سخت هم همراهش هستم. تلاش می‌کنم تجربه‌های خودم را در مسیر مطالعه و کنکور با او به اشتراک بگذارم.","publicProfileRosterVersion":"2026-12-30-owner-approved-introductions"}});
 const dry=await refreshOwnerApprovedRosterBios();assert.equal(dry.candidates.length,2);assert.equal(dry.changed,0);
 assert.equal((await db("coaches").findOne({uid:original!.uid}))?.publicProfile.followUp,"");
 const applied=await refreshOwnerApprovedRosterBios(true);assert.equal(applied.changed,2);
 assert.equal((await refreshOwnerApprovedRosterBios(true)).changed,0);
 const runtime=app.locals.purchaseFirst;
 try{app.locals.purchaseFirst={...runtime,released:async()=>true};
 for(const name of names){const uid=APPROVED_ROSTER_UIDS[name];const row=await db("coaches").findOne({uid});assert.equal(row!.publicProfileRosterVersion,ROSTER_BIO_UPDATE_VERSION);assert.equal(row!.capacity,3);
  const detail=await request(app).get("/api/coaches/"+uid+"/profile").expect(200);const html=await request(app).get("/coach/"+uid).expect(200);assert.equal(detail.body.profile.followUp,row!.publicProfile.followUp);assert.ok(detail.body.profile.followUp.length>500);
  for(const paragraph of detail.body.profile.followUp.split(/\n+/).filter(Boolean))assert.ok(html.text.includes(paragraph),name+": missing paragraph");
  assert.equal((html.text.match(/class="pc-follow"/g)||[]).length,1);
 }
 await db("coaches").updateOne({uid:original!.uid},{$unset:{publicProfile:""},$set:{publicProfileWithdrawnAt:new Date().toISOString()}});
 assert.equal((await refreshOwnerApprovedRosterBios(true)).changed,0);await request(app).get("/coach/"+original!.uid).expect(404);
 }finally{app.locals.purchaseFirst=runtime;}
});

test("Dec 31 actual HTTP profiles show new introductions, no emoji, and unchanged Sara biography",async t=>{
 const mongo=await MongoMemoryServer.create({instance:{args:["--nounixsocket","--setParameter","diagnosticDataCollectionEnabled=false"]}});
 t.after(async()=>{await mongoose.disconnect();await mongo.stop()});await mongoose.connect(mongo.getUri());
 const names=["سینا پیرزاد","پرهام حاجی آقا","سارا اصولی"] as const;
 const {app}=await import("../api/app");const request=(await import("supertest")).default;
 for(const name of names){const uid=APPROVED_ROSTER_UIDS[name];await User.collection.insertOne({_id:new mongoose.Types.ObjectId(uid),name,email:"dec31-fixture-"+uid+"@example.invalid",role:"user",blocked:false});await db("coaches").insertOne({uid,name,active:true,capacity:3});}
 assert.equal(await publishOwnerApprovedRoster(),3);
 const sara=await db("coaches").findOne({uid:APPROVED_ROSTER_UIDS["سارا اصولی"]});
 for(const name of names){
  const uid=APPROVED_ROSTER_UIDS[name];
  await db("coaches").updateOne({uid},{$set:name==="سارا اصولی"?{"publicProfile.education":"دانشجوی دندان‌پزشکی دانشگاه علوم پزشکی ارومیه",publicProfileRosterVersion:ROSTER_BIO_UPDATE_VERSION}:{"publicProfile.followUp":""}});
 }
 const dry=await refreshOwnerApprovedRosterBios();assert.equal(dry.candidates.length,3);assert.equal(dry.changed,0);
 assert.equal((await refreshOwnerApprovedRosterBios(true)).changed,3);
 assert.equal((await refreshOwnerApprovedRosterBios(true)).changed,0);
 const runtime=app.locals.purchaseFirst;
 try{app.locals.purchaseFirst={...runtime,released:async()=>true};
 for(const name of names){
  const uid=APPROVED_ROSTER_UIDS[name];const row=await db("coaches").findOne({uid});
  assert.equal(row!.publicProfileRosterVersion,ROSTER_DEC31_UPDATE_VERSION);assert.equal(row!.capacity,3);
  const detail=await request(app).get("/api/coaches/"+uid+"/profile").expect(200);const html=await request(app).get("/coach/"+uid).expect(200);
  assert.equal(detail.body.profile.education,"دانشجوی دندان‌پزشکی ارومیه");assert.equal(detail.body.profile.followUp,row!.publicProfile.followUp);
  assert.doesNotMatch(detail.body.profile.followUp,/\p{Extended_Pictographic}/u);
  for(const paragraph of detail.body.profile.followUp.split(/\n+/).filter(Boolean))assert.ok(html.text.includes(paragraph),name+": missing paragraph");
  if(name==="سارا اصولی")assert.equal(detail.body.profile.followUp,sara!.publicProfile.followUp);
  else assert.ok(detail.body.profile.followUp.length>300);
 }
 }finally{app.locals.purchaseFirst=runtime;}
});
