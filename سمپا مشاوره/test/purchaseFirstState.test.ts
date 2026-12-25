import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readPurchaseMode,readPurchaseQuote,verifyTermsContent} from "../src/purchaseFirstState";
const mode=(state:string,extra:object={})=>({mode:"v2",newOrdersEnabled:true,buyerApproved:true,view:{result:"ready",newPurchaseAllowed:state==="registered",journey:{state},order:state==="registered"?null:{id:"fixture-order",tier:"base",field:"experimental",...extra}}});
test("only server opt-in enables V2 and malformed evidence fails closed",()=>{
 assert.equal(readPurchaseMode(undefined),undefined);
 assert.equal(readPurchaseMode({mode:"legacy",newOrdersEnabled:false,buyerApproved:false,view:null})?.mode,"legacy");
 assert.equal(readPurchaseMode(mode("registered"))?.view?.state,"registered");
 assert.equal(readPurchaseMode(mode("profile-pending"))?.view?.state,"profile-pending");
 assert.equal(readPurchaseMode(mode("active"))?.view?.state,"conflict");
 assert.equal(readPurchaseMode(mode("active",{startsAt:1000,endsAt:2000}))?.view?.state,"conflict");
 assert.equal(readPurchaseMode(mode("active",{startsAt:1000,endsAt:1000+30*86400000}))?.view?.state,"active");
 assert.equal(readPurchaseMode({...mode("registered"),view:{result:"conflict"}})?.newPurchaseAllowed,false);
});
test("quote is bound to exact field,tier,amount,terms and expiry; exact text digest",async()=>{
 const now=Date.now(),content="شرایط آزمایشی",digest=createHash("sha256").update(content).digest("hex");
 const quote={quote:{id:"q",tier:"base",field:"math",amountToman:100,listAmountToman:120,discountToman:20,periodDays:30,expiresAt:now+10000,termsVersion:"v",termsDigest:digest,introductory:true},terms:{version:"v",content,contentDigest:digest}};
 const read=readPurchaseQuote(quote,"base","math",now);await verifyTermsContent(read.terms);
 assert.throws(()=>readPurchaseQuote(quote,"smart","math",now));
 assert.throws(()=>readPurchaseQuote(quote,"base","humanities",now));
 assert.throws(()=>readPurchaseQuote(quote,"base","math",now+20000));
 await assert.rejects(()=>verifyTermsContent({...read.terms,content:"changed"}));
});