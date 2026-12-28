import {test} from "node:test";
import assert from "node:assert/strict";
import {boundZibalVerification} from "../api/zibal";
test("strict V2 provider response requires exact order, rial amount and reference, never browser success",()=>{
 const valid={result:100,orderId:"fixture-order",amount:11900000,refNumber:"fixture-ref"};
 assert.equal(boundZibalVerification(valid,"fixture-order",1190000),"zb_fixture-ref");
 for(const bad of [{...valid,orderId:"other"},{...valid,orderId:undefined},{...valid,amount:1190000},{...valid,refNumber:undefined}])assert.throws(()=>boundZibalVerification(bad,"fixture-order",1190000));
 assert.equal(boundZibalVerification({result:101,success:true},"fixture-order",1190000),undefined);
});
