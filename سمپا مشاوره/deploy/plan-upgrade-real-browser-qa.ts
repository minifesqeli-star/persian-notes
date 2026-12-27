/* Real integrated UI -> Express -> replica-set database -> injected provider.
 * All learners, reviewer, coach and payments are synthetic. Browser navigation
 * to the provider host is fulfilled locally; no external provider requests. */
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createRequire} from "node:module";
import mongoose from "mongoose";
import {MongoMemoryReplSet} from "mongodb-memory-server";
import {randomUUID} from "node:crypto";
import request from "supertest";
import {createPurchaseFirstRuntime} from "../api/purchaseFirst";
import {assembleV2Contract,ownerPolicyV2Digest,type LegalReleaseEvidence} from "../api/legalReleasePolicy";
import {reviewedCoachProfile} from "../coachPublicProfile";
import {db} from "../api/db";
const {chromium}=createRequire(import.meta.url)("playwright");
const out=resolve("build/plan-upgrade-real-browser-qa");await mkdir(out,{recursive:true});
const replica=await MongoMemoryReplSet.create({replSet:{count:1}});await mongoose.connect(replica.getUri());
const {app,init}=await import("../api/app");const {User}=await import("../../server/src/models/User.js");const {level}=await import("../api/billing");await init();
const api=request(app);
async function actor(name:string){const {body}=await api.post("/api/auth/register").send({name,email:"fixture-"+randomUUID()+"@example.org",password:randomUUID()}).expect(201);return {id:body.user.id as string,token:body.token as string,auth:"Bearer "+body.token};}
const admin=await actor("مدیر آزمایشی"),coach=await actor("مشاور آزمایشی");
await User.updateOne({_id:admin.id},{$set:{role:"admin"}});
await db("coaches").insertOne({uid:coach.id,name:"مشاور آزمایشی",bio:"معرفی نمونه",active:true,capacity:4,commission:null,publicProfile:reviewedCoachProfile({fields:["تجربی","ریاضی"],education:"تحصیلات نمونه"},true,new Date().toISOString())});
await db("offers").insertMany([{tier:"base",amount:1990000,share:50,days:30,enabled:true},{tier:"smart",amount:2490000,share:50,days:30,enabled:true}]);
const now=()=>Date.now(),supplier={name:"عرضه‌کنندهٔ آزمایشی",publicBusinessAddress:"نشانی نمونه در محیط آزمایش",publicContact:"contact@example.invalid"},contract=assembleV2Contract(supplier),evidence:LegalReleaseEvidence={policyDigest:ownerPolicyV2Digest,supplier,approvedPublicAddressRef:"fixture-address-review",legalReview:{ref:"fixture-legal-review",reviewedDigest:contract.contentDigest,approvedAt:now()-1000},operationalReadiness:{ref:"fixture-ops-review",policyDigest:ownerPolicyV2Digest,verifiedAt:now()-1000},effectiveAt:now()-1000,expiresAt:now()+86400000};
let gate=true,nextTrack=200,requests=0,checks=0;
const records=new Map<string,{orderId:string;amount:number;trackId:string;paid:boolean}>();
const provider={async request(orderId:string,amount:number){requests++;const trackId=String(++nextTrack);records.set(orderId,{orderId,amount,trackId,paid:false});return {trackId,url:"https://gateway.zibal.ir/start/"+trackId};},async verify(orderId:string,trackId:string,amount:number){checks++;const r=records.get(orderId);assert.ok(r&&r.orderId===orderId&&r.trackId===trackId&&r.amount===amount);return r.paid?"fixture-browser-verified-"+trackId:undefined;}};
app.locals.purchaseFirst=createPurchaseFirstRuntime({now,releaseEvidence:()=>evidence,tariffApproval:()=>"fixture-tariff",newOrdersEnabled:()=>gate,humanitiesCoach:()=>undefined,provider:()=>provider,transactionReady:async()=>true});
const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.listening?r():server.once("listening",()=>r()));const addr=server.address();assert.ok(addr&&typeof addr!=="string");const origin="http://127.0.0.1:"+addr.port;
const browser=await chromium.launch(),results:any[]=[];
try {
 for(const [name,width,height] of [["desktop",1366,900],["phone",390,844]] as const){
  const student=await actor("دانش‌آموز نمونه "+name),startRequests=requests,startChecks=checks,context=await browser.newContext({viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"}),errors:string[]=[],apiFailures:string[]=[];let page:any,appOffline=false;
  try{
   await context.addInitScript((data:{origin:string;token:string})=>{if(location.origin===data.origin){sessionStorage.setItem("sampa.consult.token",data.token);localStorage.setItem("consult.theme","light");}},{origin,token:student.token});
   await context.route("**/*",async(route:any)=>{
    const u=new URL(route.request().url());if(u.origin===origin)return appOffline?route.abort():route.continue();
    if(u.origin==="https://gateway.zibal.ir"&&/^\/start\/[0-9]+$/.test(u.pathname)){
      const track=u.pathname.split("/").at(-1);assert.ok([...records.values()].some(v=>v.trackId===track));
      return route.fulfill({status:200,contentType:"text/html; charset=utf-8",body:'<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>درگاه آزمایشی؛ هیچ پرداخت واقعی</title><h1>درگاه کاملاً آزمایشی</h1><a data-fixture-return href="'+origin+'/api/payments/zibal-v2?trackId='+track+'&success=0">بازگشت به سامانه آزمایشی</a></html>'});
    }
    return route.abort();
   });
   page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));page.on("response",(r:any)=>{if(r.url().startsWith(origin+"/api/")&&r.status()>=500)apiFailures.push(r.url()+":"+r.status());});
   await page.goto(origin+"/#/panel",{waitUntil:"load"});
   const main=page.locator("main#content");
   const nav=async(label:string)=>{const container=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");const b=container.getByRole("button",{name:label,exact:true});if(width<=760&&!(await b.isVisible()))await container.getByRole("button",{name:"بیشتر",exact:true}).click();await b.click();};
   const shot=async(step:string)=>{await page.evaluate(()=>document.fonts.ready);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:resolve(out,name+"-"+step+".png"),animations:"disabled",fullPage:true});};
   await main.getByText("پروندهٔ تحصیلی قفل است",{exact:true}).waitFor();assert.equal(await level(student.id),0);assert.equal(await main.locator('input[name="goal"]').count(),0);await shot("01-locked");
   await main.getByRole("button",{name:"خرید اشتراک",exact:true}).click();
   await main.getByLabel("رشتهٔ تحصیلی").selectOption("experimental");
   await main.getByRole("button",{name:"انتخاب طرح"}).first().click();
   await main.getByLabel("نوع خریدار").selectOption("guardian");await main.getByRole("button",{name:"درخواست بررسی خریدار"}).click();
   await main.getByRole("button",{name:"درخواست بررسی ثبت شد"}).waitFor();
   assert.equal((await db("purchase_v2_buyers").findOne({studentId:student.id}))?.status,"pending");
   await api.post("/api/admin/purchase-v2/buyer-decision").set("Authorization",admin.auth).send({studentId:student.id,decision:"approved",reviewRef:"fixture-approved-by-actual-reviewer",confirmed:true,validUntil:now()+86400000}).expect(200);
   await main.getByRole("button",{name:"بررسی وضعیت تأیید"}).click();
   await main.getByRole("button",{name:"بررسی مبلغ و شرایط خرید"}).click();await main.getByText("شرایط دقیق سفارش").waitFor();await shot("02-quote");
   assert.equal(await main.getByRole("button",{name:"ثبت سفارش و ادامه پرداخت"}).isDisabled(),true);
   await main.getByRole("checkbox").check();await main.getByRole("button",{name:"ثبت سفارش و ادامه پرداخت"}).click();
   await main.getByText("در انتظار تأیید پرداخت",{exact:true}).waitFor();await shot("03-pending");
   const order=await db("purchase_v2_orders").findOne({studentId:student.id});assert.ok(order);assert.equal(order.payment.state,"pending");assert.equal(await level(student.id),0);
   await main.getByRole("button",{name:"دریافت لینک مستقیم"}).click();
   const recovery=main.locator(".paymentRecovery");await recovery.waitFor();
   const direct=await recovery.locator("input").inputValue();
   assert.equal(direct,"https://gateway.zibal.ir/start/"+records.get(order.id)?.trackId);assert.equal(requests,startRequests+1);
   await shot("03b-direct-link");
   appOffline=true;
   const [popup]=await Promise.all([context.waitForEvent("page"),recovery.getByRole("link",{name:"باز کردن درگاه"}).click()]);
   await popup.waitForURL(direct);await popup.locator("[data-fixture-return]").waitFor();await popup.close();appOffline=false;
   await main.getByRole("button",{name:"ورود به درگاه پرداخت"}).click();await page.waitForURL("https://gateway.zibal.ir/start/**");assert.equal(requests,startRequests+1);
   await page.locator("[data-fixture-return]").waitFor();
   const attempt=records.get(order.id);assert.ok(attempt);assert.equal(attempt.amount,1190000);
   // First browser return is NOT proof of payment; server independently checks.
   await page.locator("[data-fixture-return]").click();await page.waitForURL(origin+"/?purchase-v2=return#/panel");
   await main.getByText("در انتظار تأیید پرداخت",{exact:true}).waitFor();await nav("پرونده");await main.getByText("پروندهٔ تحصیلی قفل است",{exact:true}).waitFor();assert.equal(await level(student.id),0);
   assert.equal((await db("purchase_v2_orders").findOne({id:order.id}))?.payment.state,"pending");
   await nav("امور مالی");await main.getByRole("button",{name:"ورود به درگاه پرداخت"}).click();await page.waitForURL("https://gateway.zibal.ir/start/**");assert.equal(requests,startRequests+1);
   // The mock provider is switched only here, independently of browser query.
   attempt.paid=true;
   await page.locator("[data-fixture-return]").click();await page.waitForURL(origin+"/?purchase-v2=return#/panel");
   await main.getByRole("button",{name:"تکمیل پرونده"}).waitFor();assert.equal(await level(student.id),0);assert.equal(await db("orders").countDocuments({student:student.id}),0);await shot("04-paid-unassigned");
   await main.getByRole("button",{name:"تکمیل پرونده"}).click();await main.getByLabel("پایه و رشته").selectOption("دوازدهم تجربی");await main.getByLabel("هدف و سال کنکور").fill("هدف نمونه ۱۴۰۶");
   for(let i=0;i<3;i++)await main.getByRole("button",{name:"ادامه",exact:true}).click();
   assert.equal(await main.locator('select[name="preferred"]').count(),0);await main.locator('input[name="consent"]').check();await shot("05-profile");
   await main.getByRole("button",{name:"ثبت پرونده و ادامه"}).click();await main.getByRole("button",{name:"انتخاب",exact:true}).waitFor();
   assert.equal((await db("purchase_v2_orders").findOne({id:order.id}))?.payment.state,"verified");assert.equal(await level(student.id),0);assert.equal((await db("cases").findOne({student:student.id}))?.coach,"");
   await main.getByRole("button",{name:"انتخاب",exact:true}).click();await shot("06-coach-choice");
   const submit=main.getByRole("button",{name:"تأیید انتخاب و آغاز دوره"});assert.equal(await submit.isDisabled(),true);await main.getByRole("checkbox").check();await submit.click();
   await page.locator("main#content[aria-label=خانه]").waitFor();await nav("امور مالی");await main.getByText("طرح فعال",{exact:true}).waitFor();await main.getByRole("button",{name:"صورتحساب PDF"}).waitFor();assert.equal(await main.getByRole("button",{name:"صورتحساب PDF"}).count(),1);assert.equal(await main.locator(".financeHistory .financeReceipt").count(),0);await shot("07-activated");
   const final=await db("purchase_v2_orders").findOne({id:order.id}),mirror=await db("orders").findOne({student:student.id,v2OrderId:order.id}),studentCase=await db("cases").findOne({student:student.id});
   assert.ok(final?.activation&&mirror);assert.equal(final.activation.endsAt-final.activation.startsAt,30*86400000);assert.equal(mirror.until.getTime()-mirror.startsAt.getTime(),30*86400000);assert.equal(studentCase?.coach,coach.id);assert.equal(await level(student.id),1);assert.equal(requests,startRequests+1);assert.equal(checks,startChecks+2);
   const upgrade=main.getByRole("region",{name:"ارتقای فوری"});
   await upgrade.getByRole("button",{name:"بررسی ارتقا"}).click();
   await upgrade.getByRole("checkbox").waitFor();
   assert.match(await upgrade.innerText(),/۵۰۰[٬،,]۰۰۰/);
   assert.equal(await upgrade.getByRole("button",{name:"ثبت ارتقا و دریافت لینک"}).isDisabled(),true);
   await shot("08-upgrade-quote");
   await upgrade.getByRole("checkbox").check();await upgrade.getByRole("button",{name:"ثبت ارتقا و دریافت لینک"}).click();
   await upgrade.getByRole("link",{name:"باز کردن درگاه"}).waitFor();
   const upgradeOrder=await db("orders").findOne({student:student.id,kind:"upgrade"});
   assert.ok(upgradeOrder);assert.equal(upgradeOrder.amount,500000);assert.equal(upgradeOrder.paid,false);
   assert.equal(await upgrade.getByRole("link",{name:"باز کردن درگاه"}).getAttribute("href"),"https://gateway.zibal.ir/start/"+records.get(upgradeOrder.number)!.trackId);
   assert.equal(await level(student.id),1);assert.equal(requests,startRequests+2);await shot("09-upgrade-pending");
   records.get(upgradeOrder.number)!.paid=true;await upgrade.getByRole("button",{name:"استعلام پرداخت ارتقا"}).click();
   await main.getByRole("heading",{name:"همراه آزمون",exact:true}).waitFor();await shot("10-upgraded");
   const supplemental=await db("orders").findOne({number:upgradeOrder.number});
   assert.equal(supplemental?.upgradeState,"applied");assert.equal(+supplemental!.until,+mirror.until);
   assert.deepEqual(await db("orders").findOne({_id:mirror._id}),mirror);assert.equal(await level(student.id),2);
   assert.equal(await db("purchase_v2_orders").countDocuments({studentId:student.id}),1);assert.equal(requests,startRequests+2);
   assert.deepEqual(errors,[]);assert.deepEqual(apiFailures,[]);results.push({name,width,state:"upgraded",providerRequests:requests-startRequests,providerVerifications:checks-startChecks,serviceDays:30,upgradeAmount:500000});console.log("REAL PURCHASE BROWSER PASS",name);
  }catch(e){if(page){console.log("REAL BROWSER FIXTURE FAILURE",name,await page.title().catch(()=>""),page.url(),(await page.locator("body").innerText().catch(()=>"")).slice(0,500));await page.screenshot({path:resolve(out,name+"-failure.png"),fullPage:true}).catch(()=>{});}throw e;}finally{await context.close();}
 }
 // Legacy account-only path stays unchanged when the new gate is closed.
 gate=false;const legacy=await actor("دانش‌آموز مسیر قبلی"),ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
 try{await ctx.addInitScript((token:string)=>sessionStorage.setItem("sampa.consult.token",token),legacy.token);await ctx.route("**/*",async(r:any)=>new URL(r.request().url()).origin===origin?r.continue():r.abort());const page=await ctx.newPage();await page.goto(origin+"/#/panel");await page.locator(".profileForm").waitFor();assert.equal(await page.locator('input[name="goal"]').count(),1);assert.equal(await page.getByText("پروندهٔ تحصیلی قفل است",{exact:true}).count(),0);await page.screenshot({path:resolve(out,"legacy-closed-fallback.png"),fullPage:true});console.log("REAL PURCHASE BROWSER PASS legacy-closed");}finally{await ctx.close();}
 // Real legacy finance route with verified fixture receipt and same strict mock transport.
 for(const [name,width,height] of [["legacy-desktop",1366,900],["legacy-phone",390,844]] as const){
  const legacyStudent=await actor("دانش‌آموز قدیمی "+name);
  const old=await db("orders").insertOne({student:legacyStudent.id,coach:coach.id,number:randomUUID(),ref:"fixture-paid-"+randomUUID(),tier:"base",amount:1990000,payout:0,days:30,paid:true,at:new Date(),until:new Date(Date.now()+5*86400000)});
  await db("cases").insertOne({student:legacyStudent.id,coach:coach.id,name:"دانش‌آموز نمونه",grade:"دوازدهم تجربی",goal:"هدف نمونه",dailyMinutes:180,resources:"منابع نمونه",availability:"عصر",level:"متوسط",preferred:"",consent:true});
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:"block"}),before=await db("orders").findOne({_id:old.insertedId}),count=requests;
  try{
   await context.addInitScript((token:string)=>sessionStorage.setItem("sampa.consult.token",token),legacyStudent.token);
   await context.route("**/*",async(r:any)=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   const page=await context.newPage();await page.goto(origin+"/#/panel");
   const nav=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");
   const finance=nav.getByRole("button",{name:"امور مالی",exact:true});
   if(width<=760&&!(await finance.isVisible()))await nav.getByRole("button",{name:"بیشتر",exact:true}).click();
   await finance.click();
   const region=page.getByRole("region",{name:"ارتقای فوری"});
   await region.getByRole("button",{name:"بررسی ارتقا"}).click();await region.getByRole("checkbox").check();
   await region.getByRole("button",{name:"ثبت ارتقا و دریافت لینک"}).click();await region.getByRole("link",{name:"باز کردن درگاه"}).waitFor();
   const upgrade=await db("orders").findOne({student:legacyStudent.id,kind:"upgrade"});assert.ok(upgrade);assert.equal(upgrade.amount,500000);assert.equal(await level(legacyStudent.id),1);
   records.get(upgrade.number)!.paid=true;await region.getByRole("button",{name:"استعلام پرداخت ارتقا"}).click();
   await page.getByRole("heading",{name:"همراه آزمون",exact:true}).waitFor();
   assert.equal(await level(legacyStudent.id),2);assert.equal(requests,count+1);
   assert.deepEqual(await db("orders").findOne({_id:old.insertedId}),before);
   const supplement=await db("orders").findOne({number:upgrade.number});assert.equal(+supplement!.until,+before!.until);
   await page.evaluate(()=>document.fonts.ready);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
   await page.screenshot({path:resolve(out,name+"-upgrade-applied.png"),fullPage:true,animations:"disabled"});
   await page.goto(origin+"/terms.html");
   const legal=page.locator(".reading-legal-status");
   assert.match(await legal.innerText(),/مبلغ و شرایط دقیق هر سفارش قبل از پرداخت در پنل نمایش داده می‌شود/);
   assert.doesNotMatch(await page.locator("article").innerText(),/نسخهٔ حقوقی نهایی تأیید نشده|متن پیشنهادی مسیر جدید|مسیر جدید هنوز منتشر نشده/);
   await page.screenshot({path:resolve(out,name+"-public-terms.png"),fullPage:true,animations:"disabled"});
   results.push({name,width,upgradeAmount:500000,providerRequests:1,serviceLevel:2,publicTermsNoDraftBanner:true});
  }finally{await context.close();}
 }
}finally{await browser.close();await new Promise<void>((r,j)=>server.close(e=>e?j(e):r()));await mongoose.disconnect();await replica.stop();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));}
