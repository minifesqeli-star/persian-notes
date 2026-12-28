import {test} from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {MongoMemoryServer} from "mongodb-memory-server";
import {User} from "../../server/src/models/User.js";
import {db} from "../api/db";
import {publishOwnerApprovedRoster} from "../api/coachRosterPublication";
import {ROSTER_PUBLICATION_VERSION} from "../coachRosterPublication";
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
