import test from "node:test";
import assert from "node:assert/strict";
import {directZibalLink,recoveryOrderLink} from "../paymentRecovery";
test("recovery accepts only an exact Zibal gateway link issued for a named order",()=>{
 const valid="https://gateway.zibal.ir/start/123456";
 assert.equal(directZibalLink(valid),valid);
 assert.deepEqual(recoveryOrderLink(valid,"order-123"),{url:valid,orderId:"order-123"});
 for(const bad of ["http://gateway.zibal.ir/start/123","https://gateway.zibal.ir.evil.invalid/start/123","https://gateway.zibal.ir@evil.invalid/start/123","https://gateway.zibal.ir/start/123?amount=10","https://gateway.zibal.ir/start/123#x","https://gateway.zibal.ir:443/start/123","https://gateway.zibal.ir/start/0001","https://gateway.zibal.ir/start/123/","https://gateway.zibal.ir/start/123\n","/start/123",null])assert.equal(directZibalLink(bad),undefined,String(bad));
 for(const bad of [""," ",null,12,"x".repeat(161)])assert.equal(recoveryOrderLink(valid,bad),undefined);
});
