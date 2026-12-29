import {test} from "node:test";
import assert from "node:assert/strict";
import {inspectBoundZibalPayment} from "../api/zibalPurchase";
const id="order-fixture",track="111222333",amount=1190000;
const row={result:100,orderId:id,amount:amount*10,trackId:Number(track)};
test("Zibal bound inquiry distinguishes unpaid, terminal, pending and confirmed",async()=>{
 const check=(r:Record<string,unknown>)=>inspectBoundZibalPayment(id,track,amount,async(action,payload)=>{assert.equal(action,"inquiry");assert.deepEqual(payload,{trackId:Number(track)});return r;});
 assert.deepEqual(await check({...row,status:-1}),{kind:"unpaid",status:-1});
 assert.deepEqual(await check({...row,status:3}),{kind:"terminal",status:3});
 assert.deepEqual(await check({...row,status:5}),{kind:"terminal",status:5});
 for(const status of [-2,16,99,null])assert.deepEqual(await check({...row,status}),{kind:"pending"});
 assert.deepEqual(await check({...row,status:1,refNumber:112233}),{kind:"verified",ref:"zb_112233"});
 for(const bad of [{...row,amount:1,status:-1},{...row,orderId:"another",status:3},{...row,trackId:99,status:1,refNumber:123},{...row,result:202,status:-1},{...row,status:1,refNumber:null}])await assert.rejects(check(bad));
});
test("paid but unverified invokes actual verify; 201 requires an independent matching inquiry",async()=>{
 const requests:string[]=[];
 async function run(verification:Record<string,unknown>,after:Record<string,unknown>){
   requests.length=0;let inquiries=0;
   return inspectBoundZibalPayment(id,track,amount,async(a)=>{requests.push(a);return a==="verify"?verification:++inquiries===1?{...row,status:2}:after;});
 }
 assert.deepEqual(await run({...row,refNumber:99},{}),{kind:"verified",ref:"zb_99"});
 assert.deepEqual(requests,["inquiry","verify"]);
 assert.deepEqual(await run({result:201},{...row,status:1,refNumber:99}),{kind:"verified",ref:"zb_99"});
 assert.deepEqual(requests,["inquiry","verify","inquiry"]);
 assert.deepEqual(await run({result:202},{...row,status:-1}),{kind:"pending"});
 await assert.rejects(run({...row,orderId:"wrong",refNumber:99},{}));
});
