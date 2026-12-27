import {test} from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {MongoMemoryServer} from "mongodb-memory-server";
import {avatarInfo,initAvatarIndexes,readAvatarPreferences,saveAvatarPreference} from "../api/avatar";
import {db} from "../api/db";
import {clayAvatarPath} from "../avatarKit";

test("opt-in is private, stable, idempotent and can be cleared; unavailable assets never mutate",async t=>{
  const mongo=await MongoMemoryServer.create();
  t.after(async()=>{await mongoose.disconnect();await mongo.stop()});
  await mongoose.connect(mongo.getUri());await initAvatarIndexes();
  const a="aaaaaaaaaaaaaaaaaaaaaaaa",b="bbbbbbbbbbbbbbbbbbbbbbbb",yes=async()=>true,no=async()=>false;
  await assert.rejects(saveAvatarPreference(a,{preference:"girl"},no));
  assert.equal(await db("avatar_preferences").countDocuments(),0);
  await assert.rejects(saveAvatarPreference(a,{preference:"boy",uid:b},yes));
  await assert.rejects(saveAvatarPreference(a,{preference:"unknown"},yes));
  const result=await saveAvatarPreference(a,{preference:"girl"},yes);
  assert.deepEqual(result,{enabled:true,preference:"girl",path:clayAvatarPath(a,"girl")});
  await Promise.all([saveAvatarPreference(a,{preference:"girl"},yes),saveAvatarPreference(a,{preference:"girl"},yes)]);
  assert.equal(await db("avatar_preferences").countDocuments({uid:a}),1);
  await saveAvatarPreference(b,{preference:"boy"},yes);
  const own=await readAvatarPreferences([a],yes);
  assert.equal(own?.size,1);assert.equal(own?.has(b),false);
  assert.deepEqual(avatarInfo(a,own),result);
  assert.equal(await readAvatarPreferences([a,b],no),undefined);
  await saveAvatarPreference(a,{preference:"none"},yes);
  assert.equal(await db("avatar_preferences").countDocuments({uid:a}),0);
  assert.equal((await readAvatarPreferences([a,b],yes))?.get(b),"boy");
});

test("real account endpoint and authorized desk projection respect full release gate",async t=>{
  process.env.ADMIN_EMAILS="avatar-manager@example.org";
  const {default:request}=await import("supertest");
  const {app,init}=await import("../api/app");
  const {clayAssetsReady}=await import("../api/avatar");
  const mongo=await MongoMemoryServer.create();
  t.after(async()=>{await mongoose.disconnect();await mongo.stop()});
  await mongoose.connect(mongo.getUri());await init();
  const client=request(app);
  const register=async(name:string)=>{
    const row=(await client.post("/api/auth/register").send({name,email:name+"@example.org",password:"Fixture-avatar-only-89!"}).expect(201)).body;
    const token="Bearer "+row.token;
    return {id:row.user.id as string,get:(p:string)=>client.get("/api/"+p).set("Authorization",token),post:(p:string,b:object)=>client.post("/api/"+p).set("Authorization",token).send(b)};
  };
  const student=await register("avatar-student"),other=await register("avatar-other"),coach=await register("avatar-coach");
  await client.post("/api/account-avatar").send({preference:"girl"}).expect(401);
  const before=(await student.get("desk").expect(200)).body;
  assert.equal(before.avatar.preference,"none");
  if(!await clayAssetsReady()){
    assert.equal(before.avatar.enabled,false);
    await student.post("account-avatar",{preference:"girl"}).expect(503);
    assert.equal(await db("avatar_preferences").countDocuments(),0);
    return;
  }
  assert.equal(before.avatar.enabled,true);
  await student.post("account-avatar",{preference:"girl",uid:other.id}).expect(400);
  const result=(await student.post("account-avatar",{preference:"girl"}).expect(200)).body;
  assert.equal(result.path,clayAvatarPath(student.id,"girl"));
  assert.equal((await student.get("desk").expect(200)).body.avatar.path,result.path);
  assert.equal((await other.get("desk").expect(200)).body.avatar.path,undefined);
  await db("coaches").insertOne({uid:coach.id,name:"avatar-coach",bio:"fixture",capacity:3,active:true});
  await db("cases").insertOne({student:student.id,coach:coach.id,name:"avatar-student",grade:"دوازدهم",goal:"fixture",consent:true,updated:new Date()});
  const visible=(await coach.get("desk").expect(200)).body.cases.find((row:{student:string})=>row.student===student.id);
  assert.equal(visible.avatarPath,result.path);assert.equal("preference" in visible,false);
  assert.equal((await other.get("desk").expect(200)).body.cases.length,0);
  await coach.post("account-avatar",{preference:"boy"}).expect(200);
  assert.equal((await student.get("desk").expect(200)).body.cases[0].coachAvatarPath,clayAvatarPath(coach.id,"boy"));
  const photoPath="/coaches/avatar-fixture.webp";
  await db("coaches").updateOne({uid:coach.id},{$set:{publicProfile:{fields:["تجربی"],photoPath,approvedAt:new Date().toISOString()}}});
  assert.equal((await student.get("desk").expect(200)).body.cases[0].coachAvatarPath,photoPath,"Approved custom coach portrait must win");
  assert.equal((await coach.get("desk").expect(200)).body.coach.publicProfile.photoPath,photoPath);
  await student.post("account-avatar",{preference:"none"}).expect(200);
  assert.equal((await student.get("desk").expect(200)).body.avatar.path,undefined);
  assert.equal((await coach.get("desk").expect(200)).body.cases[0].avatarPath,undefined);
});
