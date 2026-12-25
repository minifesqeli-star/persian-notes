// Independent, opt-in browser acceptance of the test-only purchase flow.
// Local loopback, isolated MongoMemoryReplSet and synthetic server sources.
// This script never imports the live API/app or touches dist.
import { build } from "esbuild";
import { createHash } from "node:crypto";
import express from "express";
import { mkdir, writeFile, stat, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { once } from "node:events";
import assert from "node:assert/strict";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createCapacityState } from "../capacityV2";
import { newPurchaseAggregate } from "../purchaseAggregateV2";
import { partitionFixtureRepository } from "../api/purchasePartitionFixture";
import { createPurchaseStageService } from "../api/purchaseStageService";
import { createPurchaseStageRouter } from "../api/purchaseStageRouter";
import { createPurchaseZibalFixture } from "../api/purchaseZibalFixture";
import { zibalFixtureMappingRepository, type ZibalFixtureMappingDocument } from "../api/purchaseZibalMappingFixtureRepository";
import {issuePurchaseQuote} from "../api/purchaseQuotePolicy";
import {createPurchaseQuoteFixtureStore} from "../api/purchaseQuoteFixture";

if(process.env.NODE_ENV!=="test")throw Error("SYNTHETIC_PURCHASE_PREVIEW_ONLY");
const output=resolve("build/purchase-stage-preview");
const assets=resolve(output,"assets");
await mkdir(assets,{recursive:true});
await build({entryPoints:["preview/purchase-stage-entry.tsx"],bundle:true,format:"esm",platform:"browser",outdir:assets,
  entryNames:"stage-preview",external:["/fonts/*"],loader:{".woff2":"file",".ttf":"file",".png":"file",".svg":"file"},define:{"process.env.NODE_ENV":'"production"'}});
// Only public font URLs are external. Assert the browser module and CSS
// were actually bundled, rather than silently leaving local module imports.
assert((await stat(resolve(assets,"stage-preview.css"))).size>1000,"Missing preview stylesheet");
const js=await readFile(resolve(assets,"stage-preview.js"),"utf8");
assert(js.length>10000&&!/^import\s.+from\s+["']\.\.\//m.test(js),"Preview bundle contains unresolved local imports");
await writeFile(resolve(output,"index.html"),'<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>پیش‌نمایش مسیر خرید سمپا</title><link rel="stylesheet" href="/preview-assets/stage-preview.css"><div id="root"></div><script type="module" src="/preview-assets/stage-preview.js"></script></html>');
// Explicitly allow a compile-only run on the cloud computer with no browser.
if(process.argv.includes("--compile-only")){console.log("Synthetic preview compiled; no browser or DB started.");process.exit(0);}
const {chromium}=await import("playwright");
const mongo=await MongoMemoryReplSet.create({replSet:{count:1}});
const dbClient=new MongoClient(mongo.getUri());
const observations:unknown[]=[];
let browser:Awaited<ReturnType<typeof chromium.launch>>|undefined;
try{
 await dbClient.connect();
 browser=await chromium.launch();
 for(const device of [{name:"desktop",width:1366,height:900},{name:"phone",width:390,height:844},{name:"compact",width:320,height:720}]){
   const repository=partitionFixtureRepository(dbClient,"fixture-preview-"+device.name);
   const capacity=createCapacityState("fixture-preview-policy",[{id:"fixture-preview-coach",eligible:true,approvedFields:["math"],approvedLimit:1}]);
   await repository.seed(newPurchaseAggregate(capacity));
   let now=Date.UTC(2026,11,25,9),seq=0,ready=false,providerRequests=0,providerVerifications=0,providerOrder="";
   const termsText="شرایط نمونه: دوره ۳۰ روزه پس از تخصیص معتبر مشاور آغاز می‌شود. هیچ پرداخت واقعی در این پیش‌نمایش انجام نمی‌شود.";
   const quote=issuePurchaseQuote({id:"fixture-preview-quote",studentId:"fixture-preview-student",field:"math",tier:"smart",now,quoteLifetimeMs:600000,
     tariff:{tier:"smart",periodDays:30,listAmountToman:2490000,firstAmountToman:1790000,active:true,version:"fixture-preview-prices",approvalRef:"fixture-price-approval"},
     terms:{version:"fixture-preview-terms",content:termsText,contentDigest:createHash("sha256").update(termsText).digest("hex"),approvalRef:"fixture-terms-approval",validFrom:now-1,validUntil:now+900000},
     buyer:{studentId:"fixture-preview-student",decisionId:"fixture-preview-eligible",status:"approved",validUntil:now+900000},
     firstPurchase:{studentId:"fixture-preview-student",status:"ineligible",reviewRef:"fixture-preview-history-review"},capacity});
   const quoteStore=createPurchaseQuoteFixtureStore(dbClient,"fixture-preview-"+device.name);
   await quoteStore.save(quote,termsText);
   const service=createPurchaseStageService({repository,now:()=>now,nextId:k=>"fixture-preview-"+k+"-"+(++seq),
     async quoteFor(student,id){return (await quoteStore.readForStudent(student,id))?.quote;},
     async eligibilityFor(){return "fixture-preview-eligible";},
     async profileFor(student){return ready?{studentId:student,revisionId:"fixture-preview-profile",completedAt:now}:undefined;},
     async verifiedOutcomeFor(){return undefined;},
   });
   const mappings=zibalFixtureMappingRepository(dbClient.db("sampa_consult_synthetic").collection<ZibalFixtureMappingDocument>("purchase_v2_zibal_fixture_attempts"),"fixture-preview-"+device.name);
   await mappings.prepare();
   const providerTrack=7000001;
   const adapter=createPurchaseZibalFixture({purchases:repository,mappings,now:()=>now,transport:async(input,init)=>{
     const url=String(input),body=JSON.parse(String(init?.body));
     assert.equal(body.merchant,"zibal");
     if(url==="https://gateway.zibal.ir/v1/request"){
       providerRequests++;assert.equal(body.amount,quote.amountToman*10);assert.equal(body.callbackUrl,"https://fixture.invalid/api/payments/zibal");
       providerOrder=body.orderId;
       return new Response(JSON.stringify({result:100,trackId:providerTrack}));
     }
     assert.equal(url,"https://gateway.zibal.ir/v1/verify");assert.equal(body.trackId,providerTrack);providerVerifications++;
     return new Response(JSON.stringify({result:100,amount:quote.amountToman*10,orderId:providerOrder,refNumber:890001}));
   }});
   const app=express();app.disable("x-powered-by");app.use(express.json());
   app.use("/fixture/purchase",createPurchaseStageRouter(service,async()=>({role:"student",studentId:quote.studentId}),adapter.requestForStudent));
   // Displayed quote snapshot from the same authoritative synthetic source
   // used by checkout, not a second amount hard-coded into the browser.
   app.get("/fixture/quote",async(_req,res)=>{
     try{
       const displayed=await quoteStore.readForStudent(quote.studentId,quote.id);
       if(!displayed)return res.sendStatus(404);
       return res.set("Cache-Control","no-store").json({
         quoteId:displayed.quote.id,title:"طرح متوسط نمونه",displayedAmountToman:displayed.quote.amountToman,
         termsVersion:displayed.quote.termsVersion,termsDigest:displayed.quote.termsDigest,termsText:displayed.termsText
       });
     }catch{return res.sendStatus(503);}
   });
   app.get("/",(_req,res)=>res.sendFile(resolve(output,"index.html")));
   app.use("/preview-assets",express.static(assets,{index:false}));
   app.use("/fonts",express.static(resolve("public/fonts"),{index:false}));
   app.get("/mark.svg",(_req,res)=>res.sendFile(resolve("public/mark.svg")));
   const server=app.listen(0,"127.0.0.1");await once(server,"listening");
   const address=server.address();assert(address&&typeof address!=="string");
   const origin="http://127.0.0.1:"+address.port;
   const context=await browser.newContext({viewport:{width:device.width,height:device.height},reducedMotion:"reduce",serviceWorkers:"block"});
   const page=await context.newPage();const errors:string[]=[];
   try{
     await context.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
     page.on("pageerror",error=>errors.push(error.message));
     const shot=async(name:string)=>{
       await page.evaluate(()=>document.fonts.ready);
       assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,"Horizontal overflow "+device.name+" "+name);
       const aligned=await page.evaluate(()=>{
         const title=document.querySelector(".purchaseJourney > header h2"),desc=document.querySelector(".purchaseJourney > header p");
         const top=document.querySelector(".qa-header"),content=document.querySelector(".qa-content");
         if(!title||!desc||!top||!content)return false;
         return desc.getBoundingClientRect().top>=title.getBoundingClientRect().bottom+2 &&
           content.getBoundingClientRect().top>=top.getBoundingClientRect().bottom;
       });
       assert(aligned,"Stage header overlap "+device.name+" "+name);
       await page.screenshot({path:resolve(output,device.name+"-"+name+".png"),fullPage:true,animations:"disabled"});
     };
     await page.goto(origin+"/",{waitUntil:"load"});
     await page.getByRole("heading",{name:"حسابت آماده است"}).waitFor();
     await shot("01-registered");
     await page.getByRole("button",{name:"مشاهده طرح‌ها"}).click();
     const buy=page.getByRole("button",{name:"ثبت سفارش آزمایشی"});
     await page.getByText(termsText,{exact:true}).waitFor();
     assert.equal(await buy.isDisabled(),true);
     await page.getByRole("checkbox").check();await shot("02-review");
     await buy.click();
     await page.getByRole("heading",{name:"در انتظار تأیید پرداخت"}).waitFor();
     await shot("03-awaiting-payment");
     const state=await repository.read();assert.equal(state.orders.length,1);
     await page.getByRole("button",{name:"ارسال درخواست پرداخت آزمایشی"}).click();
     await page.getByText("درخواست آزمایشی ثبت شد. منتظر تأیید مستقل پرداخت بمان.").waitFor();
     assert.equal(providerRequests,1);
     assert.equal((await mappings.byOrder(state.orders[0].id))?.phase,"tracked");
     assert.equal((await repository.read()).orders[0].payment.state,"pending");
     assert.equal(await page.getByRole("button",{name:"تکمیل پرونده"}).count(),0);
     await shot("03b-provider-request");
     // Independent trusted synthetic provider verification; no browser-facing payment shortcut.
     now+=20;await adapter.reconcileTrack(String(providerTrack));
     await adapter.reconcileTrack(String(providerTrack));
     assert.equal(providerVerifications,1);
     await page.getByRole("button",{name:"بررسی وضعیت پرداخت"}).click();
     await page.getByRole("heading",{name:"پرداخت تأیید شد"}).waitFor();
     await page.getByRole("button",{name:"تکمیل پرونده"}).click();await shot("04-profile");
     now+=20;ready=true;
     await page.getByRole("button",{name:"ثبت پرونده نمونه"}).click();
     await page.getByRole("heading",{name:"پرونده آماده است"}).waitFor();
     await page.getByRole("button",{name:"انتخاب مشاور"}).click();await page.getByRole("radio").check();await shot("05-coach");
     now+=20;
     await page.getByRole("button",{name:"تأیید انتخاب مشاور"}).click();
     await page.getByRole("heading",{name:"مشاوره فعال است"}).waitFor();await shot("06-active");
     const final=await repository.read();
     assert.equal(final.orders[0].activation!.endsAt-final.orders[0].activation!.startsAt,30*86400000);
     assert.equal(final.capacity.holds[0].endsAt,final.orders[0].activation!.endsAt);
     assert.deepEqual(errors,[]);
     observations.push({device:device.name,width:device.width,completed:true,termConsentRequired:true,periodDays:30,providerRequests,providerVerifications,providerEvidencePersisted:(await mappings.byOrder(final.orders[0].id))?.phase==="verified",horizontalOverflow:false,errors});
   }catch(error){
     const visible=await page.locator("body").innerText().catch(()=>"");
     observations.push({device:device.name,completed:false,errors,visible:visible.slice(0,800)});
     await page.screenshot({path:resolve(output,device.name+"-failure.png"),fullPage:true,animations:"disabled"}).catch(()=>{});
     throw error;
   }finally{await context.close();await new Promise<void>(r=>server.close(()=>r()));}
 }
}finally{await browser?.close();await dbClient.close();await mongo.stop();
 await writeFile(resolve(output,"observations.json"),JSON.stringify({scope:"test-only app, synthetic quote/Zibal transport/payment/profile and Mongo replica-set; no real user, production, gateway or SMS",observations},null,2));}
console.log("Isolated browser purchase journey passed:",JSON.stringify(observations));
