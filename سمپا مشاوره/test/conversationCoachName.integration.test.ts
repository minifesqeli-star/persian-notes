import {test} from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {MongoMemoryServer} from "mongodb-memory-server";
import {randomUUID} from "node:crypto";
import request from "supertest";
import {db} from "../api/db";

test("desk exposes only the assigned active coach name, never another profile or stale stored name",async t=>{
  const mongo=await MongoMemoryServer.create({instance:{args:["--nounixsocket","--setParameter","diagnosticDataCollectionEnabled=false"]}});
  t.after(async()=>{await mongoose.disconnect();await mongo.stop()});
  await mongoose.connect(mongo.getUri());
  const {app,init}=await import("../api/app");await init();
  const client=request(app);
  async function actor(name:string){
    const row=(await client.post("/api/auth/register").send({name,email:randomUUID()+"@example.org",password:"Fixture-Only-89!"}).expect(201)).body;
    return {id:row.user.id as string,desk:()=>client.get("/api/desk").set("Authorization","Bearer "+row.token)};
  }
  const student=await actor("دانش‌آموز نمونه"),other=await actor("دانش‌آموز دیگر"),first=await actor("مشاور الف"),second=await actor("مشاور ب");
  await db("coaches").insertMany([
    {uid:first.id,name:" آرمین نمونه ",active:true,capacity:4,email:"private-first@example.org",bio:"private bio"},
    {uid:second.id,name:"سارا نمونه",active:true,capacity:4,email:"private-second@example.org",bio:"private bio"},
  ]);
  await db("cases").insertMany([
    {student:student.id,coach:first.id,name:"دانش‌آموز نمونه",grade:"دوازدهم",goal:"fixture",consent:true,updated:new Date(),coachName:"نام قدیمی"},
    {student:other.id,coach:second.id,name:"دانش‌آموز دیگر",grade:"دوازدهم",goal:"fixture",consent:true,updated:new Date()},
  ]);
  const read=async(a:typeof student)=>(await a.desk().expect(200)).body.cases;
  await client.get("/api/desk").expect(401);
  let rows=await read(student);
  assert.equal(rows.length,1);assert.equal(rows[0].coachName,"آرمین نمونه");
  assert.doesNotMatch(JSON.stringify(rows),/private-first|private-second|سارا نمونه|نام قدیمی/);
  assert.equal((await read(other))[0].coachName,"سارا نمونه");
  assert.equal((await read(first))[0].coachName,undefined);
  await db("cases").updateOne({student:student.id},{$set:{coach:second.id}});
  rows=await read(student);assert.equal(rows[0].coachName,"سارا نمونه");
  await db("coaches").updateOne({uid:second.id},{$set:{name:"سارا نام تازه"}});
  assert.equal((await read(student))[0].coachName,"سارا نام تازه");
  await db("coaches").updateOne({uid:second.id},{$set:{active:false}});
  assert.equal((await read(student))[0].coachName,undefined);
  await db("coaches").updateOne({uid:second.id},{$set:{active:true}});
  await db("cases").updateOne({student:student.id},{$set:{closed:true}});
  assert.equal((await read(student))[0].coachName,undefined);
});
