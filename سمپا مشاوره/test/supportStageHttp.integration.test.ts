import {test} from "node:test";
import assert from "node:assert/strict";
import express from "express";
import {once} from "node:events";
import {MongoClient} from "mongodb";
import {MongoMemoryServer} from "mongodb-memory-server";
import {createSupportStageService} from "../api/supportStageService";
import {createSupportTicketFixture} from "../api/supportTicketFixture";
import {createSupportStageRouter} from "../api/supportStageRouter";
import {createSupportStageClient} from "../src/supportStageClient";
test("synthetic support journey through actual HTTP and durable fixture: receipt, review, appeal",async(t)=>{
 const mongo=await MongoMemoryServer.create(),db=new MongoClient(mongo.getUri());await db.connect();
 t.after(async()=>{await db.close();await mongo.stop();});
 let n=0,now=1000;
 const service=createSupportStageService({store:createSupportTicketFixture(db,"fixture-http-support"),now:()=>now++,nextId:()=>"fixture_ticket_"+(++n),approvedTargetFor:()=>undefined});
 const scopes=new Map([
  ["student",{role:"student" as const,subjectRef:"fixture_subject_http"}],
  ["reviewer",{role:"support" as const,id:"fixture_operator_http"}],
  ["independent",{role:"independent" as const,id:"fixture_operator_independent"}],
 ]);
 const app=express();app.use(express.json({limit:"4kb"}));app.use("/fixture",createSupportStageRouter(service,async req=>scopes.get(req.header("X-Fixture-Scope")||"")));
 const server=app.listen(0,"127.0.0.1");await once(server,"listening");
 t.after(()=>new Promise<void>(resolve=>server.close(()=>resolve())));
 const address=server.address();assert(address&&typeof address!=="string");
 const origin="http://127.0.0.1:"+address.port+"/fixture";
 function client(scope:string){return createSupportStageClient(async req=>{
  const response=await fetch(origin+req.path,{method:req.method,headers:{"X-Fixture-Scope":scope,"Content-Type":"application/json"},...(req.body===undefined?{}:{body:JSON.stringify(req.body)})});
  assert.equal(response.headers.get("Cache-Control"),"no-store");return {status:response.status,body:await response.json()};
 });}
 const student=client("student").subject,reviewer=client("reviewer").operator,independent=client("independent").operator;
 const receipt=await student.receive({category:"technical",description:"Synthetic study request"});
 const privateReceipt=await student.receive({category:"privacy",description:"Synthetic privacy request"});
 assert.equal(receipt.status,"received");assert.equal(receipt.response,null);
 assert.deepEqual((await reviewer.queue()).map(x=>x.id),[receipt.id]);
 const assigned=await reviewer.assign(receipt.id,receipt.version);
 const assignedDetail=await reviewer.details(receipt.id);
 assert.equal(assignedDetail.description,"Synthetic study request");
 assert.equal(assignedDetail.assigned,true);
 const resolution=await reviewer.respond(receipt.id,assigned.version,"Synthetic response","resolved");
 assert.equal(resolution.status,"resolved");
 assert.equal((await student.list()).find(x=>x.id===receipt.id)?.response,"Synthetic response");
 const appealed=await student.appeal(receipt.id,resolution.version);
 assert.equal(appealed.status,"appealed");
 assert.deepEqual(await reviewer.queue(),[]);
 const accepted=await independent.assign(receipt.id,appealed.version);
 await independent.respond(receipt.id,accepted.version,"Synthetic independent response","resolved");
 assert.equal((await student.list()).find(x=>x.id===receipt.id)?.response,"Synthetic independent response");
 assert.equal((await student.list()).find(x=>x.id===privateReceipt.id)?.status,"received");
});
