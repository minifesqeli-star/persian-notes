import test from "node:test";
import assert from "node:assert/strict";
import {directZibalLink,recoveryOrderLink,paymentLinkExpiry,paymentLinkLive,PAYMENT_LINK_MS} from "../paymentRecovery";
test("recovery accepts only an exact Zibal gateway link issued for a named order",()=>{
 const valid="https://gateway.zibal.ir/start/123456";
 assert.equal(directZibalLink(valid),valid);
 const now=Date.now(),expiresAt=now+PAYMENT_LINK_MS;
 assert.deepEqual(recoveryOrderLink(valid,"order-123",expiresAt,now),{url:valid,orderId:"order-123",expiresAt});
 for(const bad of ["http://gateway.zibal.ir/start/123","https://gateway.zibal.ir.evil.invalid/start/123","https://gateway.zibal.ir@evil.invalid/start/123","https://gateway.zibal.ir/start/123?amount=10","https://gateway.zibal.ir/start/123#x","https://gateway.zibal.ir:443/start/123","https://gateway.zibal.ir/start/0001","https://gateway.zibal.ir/start/123/","https://gateway.zibal.ir/start/123\n","/start/123",null])assert.equal(directZibalLink(bad),undefined,String(bad));
 for(const bad of [""," ",null,12,"x".repeat(161)])assert.equal(recoveryOrderLink(valid,bad,expiresAt,now),undefined);
});

test("fixed five-minute expiry is exclusive and lookup never extends it",()=>{const start=1_000_000,expiry=paymentLinkExpiry(start);assert.equal(expiry,start+PAYMENT_LINK_MS);assert.equal(paymentLinkExpiry(new Date(start)),expiry);assert.equal(paymentLinkLive(expiry,start+PAYMENT_LINK_MS-1),true);assert.equal(paymentLinkLive(expiry,start+PAYMENT_LINK_MS),false);assert.equal(paymentLinkLive(expiry,start+PAYMENT_LINK_MS+1),false);assert.equal(paymentLinkLive(undefined,start),false);assert.equal(paymentLinkLive(expiry,start-1),false);});
