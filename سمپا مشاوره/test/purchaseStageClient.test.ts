import { test } from "node:test";
import assert from "node:assert/strict";
import { createPurchaseStageClient,StageRequestError } from "../src/purchaseStageClient";
test("student client checkout transmits displayed quote acceptance, not settlement evidence",async()=>{
  let observed:unknown;
  const client=createPurchaseStageClient(async(req)=>{
    observed=req;
    return {status:200,body:{result:"ready",newPurchaseAllowed:false,order:{id:"fixture-order",tier:"smart",state:"awaiting-payment"},journey:{state:"awaiting-payment",currentStep:0,profileUnlocked:false,counselorUnlocked:false,title:"در انتظار تأیید",description:"وضعیت را بررسی کن",action:"check-payment",actionLabel:"بررسی وضعیت"},message:null}};
  });
  await client.checkout({quoteId:"fixture-quote",displayedAmountToman:2490000,termsVersion:"fixture-terms",termsDigest:"a".repeat(64),confirmed:true});
  assert.deepEqual(observed,{method:"POST",path:"/checkout",body:{quoteId:"fixture-quote",displayedAmountToman:2490000,termsVersion:"fixture-terms",termsDigest:"a".repeat(64),confirmed:true}});
});
test("client preserves explicit unsuccessful or stale state instead of claiming purchase success",async()=>{
  const client=createPurchaseStageClient(async()=>({status:409,body:{code:"STALE_PURCHASE_VERSION",message:"وضعیت تغییر کرده؛ دوباره بررسی کن."}}));
  await assert.rejects(client.read(),(e:unknown)=>e instanceof StageRequestError&&e.code==="STALE_PURCHASE_VERSION");
  const invalid=createPurchaseStageClient(async()=>({status:200,body:{ok:true}}));
  await assert.rejects(invalid.read(),/وضعیت دریافت‌شده معتبر نیست/);
});

test("a malformed ready payload cannot render an active service",async()=>{
 const client=createPurchaseStageClient(async()=>({status:200,body:{result:"ready",newPurchaseAllowed:false,order:{id:"fixture",tier:"smart",state:"active"},journey:null,message:null}}));
 await assert.rejects(client.read(),/وضعیت دریافت‌شده معتبر نیست/);
});
