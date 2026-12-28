import test from "node:test";
import assert from "node:assert/strict";
import { zibalConfig, zibalClient, tomanToRial } from "../api/zibal";
const number="00000000-0000-4000-8000-000000000001";
const config=zibalConfig({NODE_ENV:"test",CONSULT_ZIBAL_MODE:"sandbox"})!;
const body=(value:object)=>new Response(JSON.stringify(value),{status:200,headers:{"Content-Type":"application/json"}});
test("Zibal is opt-in and sandbox cannot operate with production or merchant keys",()=>{
  assert.equal(zibalConfig({}),null);
  assert.throws(()=>zibalConfig({NODE_ENV:"production",CONSULT_ZIBAL_MODE:"sandbox"}));
  assert.throws(()=>zibalConfig({NODE_ENV:"test",CONSULT_ZIBAL_MODE:"sandbox",CONSULT_ZIBAL_MERCHANT:"fixture"}));
  assert.throws(()=>zibalConfig({NODE_ENV:"test",CONSULT_ZIBAL_MODE:"live",CONSULT_ZIBAL_MERCHANT:"fixture"}));
  assert.throws(()=>zibalConfig({NODE_ENV:"production",CONSULT_ZIBAL_MODE:"live",CONSULT_ZIBAL_MERCHANT:"zibal"}));
  assert.throws(()=>zibalConfig({NODE_ENV:"production",CONSULT_ZIBAL_MODE:"live",CONSULT_ZIBAL_MERCHANT:"fixture",CONSULT_ZARIN_MERCHANT:"fixture"}));
  assert.equal(tomanToRial(2490000),24900000);
  assert.throws(()=>tomanToRial(0));
});
test("request and verification are bounded to expected order and amount using a synthetic transport",async()=>{
  const results=[{result:100,trackId:123456},{result:100,amount:24900000,refNumber:765432,orderId:number}];
  const calls:any[]=[];
  const client=zibalClient(config,async(url,init)=>{
    calls.push({url,body:JSON.parse(String(init?.body))});
    return body(results.shift()!);
  });
  assert.deepEqual(await client.request(number,2490000),{trackId:"123456",url:"https://gateway.zibal.ir/start/123456"});
  assert.equal(await client.verify(number,"123456",2490000),"zb_765432");
  assert.equal(calls[0].body.amount,24900000);
  assert.equal(calls[0].body.orderId,number);
  assert.equal(calls[0].body.callbackUrl,"https://fixture.invalid/api/payments/zibal");
  assert.equal(calls[1].body.trackId,123456);
});
test("unconfirmed or ambiguous results do not produce verified evidence",async()=>{
  for(const result of [{result:201},{result:202},{result:100,amount:1,refNumber:1},{result:100,amount:24900000,orderId:"other",refNumber:3},{result:100,amount:24900000}]){
    const client=zibalClient(config,async()=>body(result));
    await assert.rejects(client.verify(number,"123456",2490000));
  }
});

test("sandbox without an explicit synthetic transport never sends a network request",async()=>{
  await assert.rejects(zibalClient(config).request(number,100));
});
