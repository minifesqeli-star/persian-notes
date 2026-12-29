import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import express from "express";
import { once } from "node:events";
import { ownerPolicyV2, ownerPolicyV2Text } from "../legalPolicyV2";
import { createPurchaseV2PublicDocuments, renderPurchaseV2PublicDocument } from "../api/purchaseV2PublicDocuments";

const fakeSupplier = "FIXTURE_SUPPLIER_ONLY\nFIXTURE_BUSINESS_ADDRESS_ONLY\nfixture@example.invalid";
const content=ownerPolicyV2Text+"\n\nاطلاعات ارائه‌دهنده و راه شکایت\n"+fakeSupplier;
const released={version:ownerPolicyV2.version,content,contentDigest:createHash("sha256").update(content,"utf8").digest("hex")};
const fixture=(name:string)=>'<html lang="fa" dir="rtl"><head><title>عنوان عمومی</title><meta name="description" content="old"><meta property="og:description" content="old"><meta name="twitter:description" content="old"><link rel="canonical" href="https://sampastudy.ir/'+name+'.html"><script type="application/ld+json">'+
 JSON.stringify({"@graph":[{"@type":"WebPage",url:"https://sampastudy.ir/"+name+".html",description:"old"}]})+'</script></head><body><header>نشان</header><main><article><h1>شرایط</h1><p>وضعیت: نسخهٔ حقوقی نهایی تأیید نشده است.</p></article></main><footer>پیوندها</footer></body></html>';

test("public V2 document only renders the verified matching policy presentation",()=>{
 assert.equal(renderPurchaseV2PublicDocument(fixture("terms"),"terms",undefined),undefined);
 assert.equal(renderPurchaseV2PublicDocument(fixture("terms"),"terms",{...released,contentDigest:"0".repeat(64)}),undefined);
 assert.equal(renderPurchaseV2PublicDocument(fixture("terms"),"terms",{...released,version:"unknown"}),undefined);
 const html=renderPurchaseV2PublicDocument(fixture("terms"),"terms",released)!;
 assert.match(html,/دورهٔ ۳۰روزه از زمان تخصیص معتبر/);
 assert.match(html,/حداقل هفت روز کاری/);
 assert.match(html,/سفارش‌های قبلی/);
 assert.match(html,/data-terms-version="sampa-policy-/);
 assert.ok(html.includes(released.contentDigest));
 assert.ok(html.includes('<a href="/about.html#direct-support">'));
 assert.ok(html.includes('<a href="/privacy.html">'));
 assert.match(html,/<header>نشان<\/header>/);
 assert.match(html,/<footer>پیوندها<\/footer>/);
 assert.doesNotMatch(html,/نسخهٔ حقوقی نهایی تأیید نشده|FIXTURE_SUPPLIER_ONLY|FIXTURE_BUSINESS_ADDRESS_ONLY|fixture@example\.invalid/);
 assert.match(html,/name="description" content="این صفحه خلاصهٔ شرایط خرید/);
 assert.match(html,/"description":"این صفحه خلاصهٔ شرایط خرید/);
});

test("plans and consulting preserve canonical structure but explain verified purchase-first flow",()=>{
 const plans=renderPurchaseV2PublicDocument(fixture("plans"),"plans",released)!;
 assert.match(plans,/جدول مقایسه طرح‌ها/);
 assert.match(plans,/پس از تأیید پرداخت، فرم کامل/);
 assert.match(plans,/href="https:\/\/sampastudy\.ir\/plans\.html"/);
 const consulting=renderPurchaseV2PublicDocument(fixture("consulting"),"consulting",released)!;
 assert.match(consulting,/پرداخت تأییدشده و در انتظار تخصیص/);
 assert.match(consulting,/از اعتبار ۳۰روزه کم نمی‌شود/);
 assert.match(consulting,/name="twitter:description" content="ابتدا حساب بساز/);
 for (const page of [plans,consulting,renderPurchaseV2PublicDocument(fixture("terms"),"terms",released)!]){
   const description=page.match(/name="description" content="([^"]+)"/)![1];
   assert.ok(description.length>=120&&description.length<=155);
   assert.ok(page.includes('name="twitter:description" content="'+description+'"'));
   assert.ok(page.includes('"description":"'+description+'"'));
 }
 assert.doesNotMatch(consulting,/FIXTURE_BUSINESS_ADDRESS_ONLY/);
});

test("public document middleware falls through closed or invalid and never caches a released document",async()=>{
 let current: typeof released|undefined, reads=0;
 const app=express();
 app.use(createPurchaseV2PublicDocuments(async()=>current,async(name)=>{reads++;return fixture(name);}));
 app.get("/terms.html",(_req,res)=>res.send("legacy-only"));
 const server=app.listen(0,"127.0.0.1");
 await once(server,"listening");
 const addr=server.address();assert(addr&&typeof addr!=="string");
 const url="http://127.0.0.1:"+addr.port+"/terms.html";
 try{
  const closed=await fetch(url);assert.equal(await closed.text(),"legacy-only");assert.equal(reads,0);
  current={...released,contentDigest:"0".repeat(64)};const invalid=await fetch(url);assert.equal(await invalid.text(),"legacy-only");assert.equal(reads,0);
  current=released;const open=await fetch(url);assert.equal(open.headers.get("cache-control"),"private, no-store");assert.match(await open.text(),/دورهٔ ۳۰روزه از زمان تخصیص معتبر/);assert.equal(reads,1);
  current=undefined;const closedAgain=await fetch(url);assert.equal(await closedAgain.text(),"legacy-only");assert.equal(reads,1);
 } finally { await new Promise<void>((resolve,reject)=>server.close(err=>err?reject(err):resolve())); }
});
