/* Disposable Mongo integration only. No configured database, credentials or real records. */
import {test} from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {MongoMemoryServer} from "mongodb-memory-server";
import {randomUUID} from "node:crypto";
import {createKnowledgeService,activeKnowledge,loadSaieKnowledge,KnowledgeFault,type KnowledgeActor} from "../api/saie/knowledgeStore";
const year="1405-1406";
const importer:KnowledgeActor={id:"fixture-importer",role:"admin"},reviewer:KnowledgeActor={id:"fixture-second-reviewer",role:"admin"};
const source={id:"fixture-source",url:"https://example.invalid/curriculum",publisher:"Fixture only; not actual curriculum",kind:"official",checkedAt:"2026-12-26",status:"verified"};
const data=(version:string)=>({schemaVersion:1,version,academicYear:year,retrievedAt:"2026-12-26",releaseStatus:"draft",sources:[source],
 profiles:[{id:"10-experimental",grade:10,field:"experimental",bookIds:["fixture-book"],status:"verified",sourceIds:[source.id]}],
 books:[{id:"fixture-book",title:"Fixture subject",bookCode:"fixture-book-code",grade:10,fields:["experimental"],editionYear:1405,sourceIds:[source.id],status:"verified",topics:[{id:"fixture-topic",title:"Fixture topic",kind:"lesson",pageStart:1,pageEnd:2,sourceIds:[source.id],status:"verified",estimatedMinutes:null}]}],dependencies:[]});
const target=(expectedRevision:number)=>({kind:"curriculum" as const,academicYear:year,expectedRevision});
const reason="fixture explicit reviewed change";
const isFault=(code:KnowledgeFault["code"])=>(e:unknown)=>e instanceof KnowledgeFault&&e.code===code;
test("actual isolated Mongo knowledge ledger: unique CAS, reviewed version, corruption quarantine and rollback",async t=>{
 assert.equal(process.env.NODE_ENV,"test","isolated test requires NODE_ENV=test");
 assert.equal(mongoose.connection.readyState,0,"refuse an existing database connection");
 const database="consult_saie_fixture_"+randomUUID().replaceAll("-","");
 const mongo=await MongoMemoryServer.create({instance:{dbName:database}});
 t.after(async()=>{if(mongoose.connection.name===database)await mongoose.disconnect();await mongo.stop();});
 const uri=mongo.getUri(database);assert.match(uri,/^mongodb:\/\/127\.0\.0\.1:\d+\//);
 await mongoose.connect(uri,{dbName:database});
 assert.equal(mongoose.connection.name,database);
 const {mongoKnowledgeRepository:repo,initSaieKnowledgeIndexes}=await import("../api/saie/knowledgeRuntime");
 const {db}=await import("../api/db");
 await initSaieKnowledgeIndexes();
 const index=(await db("saie_knowledge").indexes()).find(x=>x.key?.key===1);assert.equal(index?.unique,true);
 const s=createKnowledgeService(repo,()=>new Date("2026-12-26T00:00:00Z"));
 const attempts=await Promise.allSettled([
  s.importDraft(importer,{...target(0),data:data("fixture-v1a")}),
  s.importDraft(importer,{...target(0),data:data("fixture-v1b")}),
 ]);
 assert.equal(attempts.filter(x=>x.status==="fulfilled").length,1);
 assert.equal(attempts.filter(x=>x.status==="rejected").length,1);
 const first=(attempts.find(x=>x.status==="fulfilled") as PromiseFulfilledResult<Awaited<ReturnType<typeof s.importDraft>>>).value;
 assert.equal(await db("saie_knowledge").countDocuments({}),1);
 assert.equal(activeKnowledge(await repo.get("curriculum",year)),null);
 const approval=(v:{id:string;digest:string},revision:number)=>({...target(revision),versionId:v.id,digest:v.digest,confirmed:true,rightsConfirmed:true,sourceReviewRef:"fixture-reviewed-source",educationalReviewRef:"fixture-educator-reviewed"});
 await assert.rejects(()=>s.approve(importer,approval(first.version,1)),isFault("REVIEW_CONFLICT"));
 await s.approve(reviewer,approval(first.version,1));
 assert.equal(activeKnowledge(await repo.get("curriculum",year)),null);
 await assert.rejects(()=>s.activate(reviewer,{...target(1),versionId:first.version.id,confirmed:true,reason}),isFault("STALE_REVISION"));
 await s.activate(reviewer,{...target(2),versionId:first.version.id,confirmed:true,reason});
 assert.equal(activeKnowledge(await repo.get("curriculum",year))?.id,first.version.id);
 const second=await s.importDraft(importer,{...target(3),data:data("fixture-v2")});
 await s.approve(reviewer,approval(second.version,4));await s.activate(reviewer,{...target(5),versionId:second.version.id,confirmed:true,reason});
 const snapshot=await loadSaieKnowledge({grade:10,field:"experimental",academicYear:year,asOf:"2026-12-26"},repo);
 assert.equal(snapshot.versions.curriculum?.id,second.version.id);assert.deepEqual(snapshot.topics.map(x=>x.id),["fixture-topic"]);
 // Simulate interrupted/corrupt storage in this disposable fixture only.
 const corrupt=await db("saie_knowledge").updateOne({key:"curriculum:"+year,revision:6},{$set:{"versions.$[version].digest":"invalid-fixture"}},{arrayFilters:[{"version.id":second.version.id}]});
 assert.equal(corrupt.modifiedCount,1);assert.equal(activeKnowledge(await repo.get("curriculum",year)),null);
 const failClosed=await loadSaieKnowledge({grade:10,field:"experimental",academicYear:year,asOf:"2026-12-26"},repo);assert.equal(failClosed.topics.length,0);
 await s.quarantine(reviewer,{...target(6),versionId:second.version.id,confirmed:true,reason:"fixture integrity failure quarantine"});
 assert.equal((await repo.get("curriculum",year))?.activeId,null);
 await s.activate(reviewer,{...target(7),versionId:first.version.id,confirmed:true,reason:"fixture approved rollback version",rollback:true});
 const active=activeKnowledge(await repo.get("curriculum",year));assert.equal(active?.id,first.version.id);
 const list=await s.list(reviewer,"curriculum",year);assert.equal(list.revision,8);assert.equal(list.history.at(-1)?.action,"rollback");assert.equal(list.versions.find(v=>v.id===second.version.id)?.status,"quarantined");
 assert.equal(await db("saie_knowledge").countDocuments({}),1);
});
