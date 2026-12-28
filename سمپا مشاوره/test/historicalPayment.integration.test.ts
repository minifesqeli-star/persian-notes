import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import mongoose from "mongoose";
import {MongoMemoryServer} from "mongodb-memory-server";
import request from "supertest";

test("historical Zibal links expire independently of bank response; late confirmations never grant two cycles",async t=>{
 const mongo=await MongoMemoryServer.create(),original=globalThis.fetch;
 t.after(async()=>{globalThis.fetch=original;await mongoose.disconnect();await mongo.stop();});
 await mongoose.connect(mongo.getUri());const {app,init}=await import("../api/app"),{db}=await import("../api/db");await init();const http=request(app);
 process.env.CONSULT_ZIBAL_MERCHANT="historical-test-merchant";delete process.env.CONSULT_ZIBAL_MODE;
 const orders=db("orders"),coach=new mongoose.Types.ObjectId().toHexString();await db("coaches").insertOne({uid:coach,active:true});await db("offers").insertMany([{tier:"base",enabled:true,days:30,share:50,amount:1990000},{tier:"smart",enabled:true,days:30,share:40,amount:2490000}]);
 const input={tier:"base",expectedAmount:1190000,expectedDays:30,acceptTerms:true,termsVersion:"2026-12-21-v2",installments:1};
 let calls=0,requests=0,seq=6500;
 const records=new Map<string,{number:string;amount:number;status:number;mismatch?:"amount"|"order"|"track";ref:number}>();
 globalThis.fetch=async (target,init)=>{
  const url=String(target),body=JSON.parse(String(init?.body));assert.equal(body.merchant,"historical-test-merchant");assert.ok(url.startsWith("https://gateway.zibal.ir/v1/"));
  if(url.endsWith("/request")){requests++;const track=++seq;records.set(String(track),{number:body.orderId,amount:body.amount,status:-1,ref:track+10000});return Response.json({result:100,trackId:track});}
  calls++;const row=records.get(String(body.trackId));assert.ok(row);await new Promise(r=>setTimeout(r,150));
  return Response.json({result:100,status:row.status,orderId:row.mismatch==="order"?randomUUID():row.number,amount:row.mismatch==="amount"?1:row.amount,trackId:row.mismatch==="track"?body.trackId+1:body.trackId,refNumber:row.ref});
 };
 async function actor(){const r=(await http.post("/api/auth/register").send({name:"نمونه",email:randomUUID()+"@example.org",password:randomUUID()}).expect(201)).body;const student=String(r.user.id),auth="Bearer "+r.token;await db("cases").insertOne({student,coach});return {student,auth};}
 type Actor=Awaited<ReturnType<typeof actor>>;
 async function old(a:Actor,extra:Record<string,unknown>={}){const track=String(++seq),number=randomUUID(),row=await orders.insertOne({student:a.student,coach,number,paid:false,amount:1190000,days:30,tier:"base",checkoutStudent:a.student,introStudent:a.student,paymentProvider:"zibal",zibalTrackId:track,checkoutUrl:"https://gateway.zibal.ir/start/"+track,paymentLinkStartedAt:new Date(Date.now()-600000),at:new Date(Date.now()-600000),paymentState:"ready",terms:{version:"2026-12-21-v2"},...extra});records.set(track,{number,amount:11900000,status:-1,ref:+track+10000});return {id:String(row.insertedId),_id:row.insertedId,number,track};}
 const get=(a:Actor)=>http.get("/api/billing").set("Authorization",a.auth);
 const post=(a:Actor,path:string,body:object)=>http.post("/api/billing/"+path).set("Authorization",a.auth).send(body);
 const check=(a:Actor,o:Awaited<ReturnType<typeof old>>)=>post(a,"recheck",{id:o.id});
 const callback=(o:Awaited<ReturnType<typeof old>>,success="0")=>http.get("/api/payments/zibal").query({trackId:o.track,orderId:o.number,success});
 const a=await actor(),o=await old(a,{provider:"zibal",trackId:null,authority:null});let state=(await get(a).expect(200)).body;assert.equal(state.pending,null);assert.equal(state.orders[0].paymentState,"expired");
 const freshBeforeTerminal=(await post(a,"order",input).expect(200)).body;assert.notEqual(freshBeforeTerminal.orderId,o.id);assert.equal(requests,1);
 const before=calls;await Promise.all([check(a,o).expect(200),callback(o).expect(302)]);assert.equal(calls,before+1);assert.equal((await orders.findOne({_id:o._id}))?.checkoutStudent,undefined);
 for(const field of ["amount","order","track"] as const){records.get(o.track)!.status=3;records.get(o.track)!.mismatch=field;await orders.updateOne({_id:o._id},{$set:{lastInquiry:new Date(0)}});assert.equal((await check(a,o).expect(200)).body.status,"pending");assert.equal((await orders.findOne({_id:o._id}))?.checkoutStudent,undefined);assert.equal((await post(a,"order",input).expect(200)).body.orderId,freshBeforeTerminal.orderId);}
 records.get(o.track)!.mismatch=undefined;await orders.updateOne({_id:o._id},{$set:{lastInquiry:new Date(0)}});assert.equal((await check(a,o).expect(200)).body.status,"cancelled");const terminal=await orders.findOne({_id:o._id});assert.equal(terminal?.paid,false);assert.equal(terminal?.paymentState,"failed");assert.equal(terminal?.checkoutStudent,undefined);assert.equal(terminal?.zibalTrackId,o.track);assert.equal(terminal?.number,o.number);assert.equal((await get(a).expect(200)).body.pending.id,freshBeforeTerminal.orderId);
 const replayCount=calls;await callback(o,"1").expect(302).expect("Location","/?payment=failed");assert.equal(calls,replayCount);const fresh=(await post(a,"order",input).expect(200)).body;assert.notEqual(fresh.orderId,o.id);assert.equal(requests,1);assert.equal(await orders.countDocuments({student:a.student}),2);
 const b=await actor(),p=await old(b);assert.equal((await check(b,p).expect(200)).body.status,"pending");records.get(p.track)!.status=1;await callback(p,"1").expect(302).expect("Location","/?payment=verified");const paid=await orders.findOne({_id:p._id});assert.equal(paid?.paid,true);assert.equal(paid?.number,p.number);assert.equal(paid?.zibalTrackId,p.track);assert.equal(paid?.ref,"zb_"+records.get(p.track)!.ref);assert.equal((await get(b).expect(200)).body.level,1);const paidCalls=calls;await callback(p,"0").expect(302).expect("Location","/?payment=verified");assert.equal(calls,paidCalls);assert.equal(await orders.countDocuments({student:b.student,paid:true}),1);
 const c=await actor(),ambiguous=await old(c);await db("purchase_v2_attempts").insertOne({id:randomUUID(),orderId:randomUUID(),trackId:ambiguous.track});records.get(ambiguous.track)!.status=3;const conflictCalls=calls;assert.equal((await check(c,ambiguous).expect(200)).body.status,"pending");assert.equal(calls,conflictCalls);assert.equal((await orders.findOne({_id:ambiguous._id}))?.checkoutStudent,c.student);await post(c,"order",input).expect(409);assert.equal(requests,1);
 const d=await actor(),dual=await old(d,{provider:"zibal",trackId:String(++seq)});records.get(dual.track)!.status=3;const dualCalls=calls;assert.equal((await get(d).expect(200)).body.pending.canCheck,false);assert.equal((await check(d,dual).expect(200)).body.status,"pending");await callback(dual).expect(302).expect("Location","/?payment=pending");const dualRow=await orders.findOne({_id:dual._id});await http.get("/api/payments/zibal").query({trackId:dualRow!.trackId,orderId:dual.number,success:"1"}).expect(302).expect("Location","/?payment=pending");assert.equal(calls,dualCalls);assert.equal((await orders.findOne({_id:dual._id}))?.checkoutStudent,d.student);
 const e=await actor(),late=await old(e,{paymentLinkStartedAt:new Date(Date.now()-299000)});
 assert.equal((await get(e).expect(200)).body.pending.id,late.id);
 await orders.updateOne({_id:late._id},{$set:{paymentLinkStartedAt:new Date(Date.now()-300001)}});
 const reset=(await get(e).expect(200)).body;assert.equal(reset.pending,null);assert.equal(reset.level,0);
 const freshRetry=(await post(e,"order",{...input,tier:"smart",expectedAmount:1790000}).expect(200)).body;
 const newer=await orders.findOne({_id:new mongoose.Types.ObjectId(freshRetry.orderId)});assert.ok(newer);
 records.get(late.track)!.status=1;records.get(String(newer.trackId))!.status=1;
 const two=await Promise.all([callback(late,"1").expect(302),http.get("/api/payments/zibal").query({trackId:newer.trackId,orderId:newer.number,success:"1"}).expect(302)]);
 assert.deepEqual(two.map(r=>r.headers.location).sort(),["/?payment=review","/?payment=verified"]);
 const receipts=await orders.find({student:e.student,paid:true}).toArray();
 assert.equal(receipts.length,2);
 const service=receipts.filter(r=>r.until instanceof Date),refund=receipts.find(r=>r.paymentState==="duplicate-review");
 assert.equal(service.length,1);assert.equal(refund?.payout,0);assert.equal(refund?.refundReviewRequired,true);assert.ok(refund?.ref);assert.ok(refund?.bankRef);
 assert.equal(refund?.until,undefined);
 assert.equal((await get(e).expect(200)).body.level,service[0].tier==="smart"?2:1);
 assert.equal((await get(e).expect(200)).body.pending,null);
 await post(e,"order",input).expect(409);
});
