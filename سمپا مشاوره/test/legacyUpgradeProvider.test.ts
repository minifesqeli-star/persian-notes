import {test} from "node:test";
import assert from "node:assert/strict";
import {verifyLegacyUpgrade} from "../api/zibal";
test("legacy upgrade requires exact independently confirmed order, rial amount and tracked ID; already verified needs matching inquiry",async()=>{
 const bound={result:100,status:1,orderId:"order",amount:5_000_000,trackId:"123"};
 assert.equal(await verifyLegacyUpgrade("order","123",500_000,async(action,payload)=>{
  assert.equal(action,"inquiry");assert.deepEqual(payload,{trackId:123});return bound;
 }),"zibal_123");
 for(const bad of [{...bound,orderId:"another"},{...bound,orderId:undefined},{...bound,amount:1},{...bound,trackId:"124"}])
  await assert.rejects(verifyLegacyUpgrade("order","123",500_000,async()=>bad));
 const actions:string[]=[];
 assert.equal(await verifyLegacyUpgrade("order","123",500_000,async(action)=>{
  actions.push(action);
  return actions.length===1?{...bound,status:2}:actions.length===2?{result:201}:bound;
 }),"zibal_123");
 assert.deepEqual(actions,["inquiry","verify","inquiry"]);
 assert.equal(await verifyLegacyUpgrade("order","123",500_000,async()=>({...bound,status:3})),undefined);
 assert.equal(await verifyLegacyUpgrade("order","123",500_000,async()=>({...bound,status:2})),undefined);
});
