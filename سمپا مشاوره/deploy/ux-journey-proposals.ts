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
const out=resolve("build/ux-journey-proposals");await mkdir(out,{recursive:true});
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
const registry:any[]=[],fullAfter:any[]=[];
async function measurePair(page:any,target:string){return page.evaluate("("+"(selector)=>{const ratio=(fg,bg)=>{const rgb=s=>s.match(/\\d+(?:\\.\\d+)?/g).slice(0,3).map(Number);const l=v=>rgb(v).map(n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4}).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);return Math.round((Math.max(l(fg),l(bg))+.05)/(Math.min(l(fg),l(bg))+.05)*100)/100};return [...document.querySelectorAll(selector)].map(e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();let x=e,bg=c.backgroundColor;while((bg===\"rgba(0, 0, 0, 0)\"||bg===\"transparent\")&&x.parentElement){x=x.parentElement;bg=getComputedStyle(x).backgroundColor;}return{text:e.textContent.trim(),className:e.className,x:r.x,y:r.y,width:r.width,height:r.height,font:c.fontSize,color:c.color,background:bg,contrast:ratio(c.color,bg),href:e.getAttribute(\"href\")};});}"+")("+JSON.stringify(target)+")")}

try {

 // Actual public profile route in a synthetic released-v2 environment.
 const publicCtx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
 try{
 await publicCtx.route("**/*",async(r:any)=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const publicPage=await publicCtx.newPage();await publicPage.goto(origin+"/coach/"+coach.id);await publicPage.locator(".pc-profile").waitFor();
 const active=await (await publicPage.request.get(origin+"/api/purchase-v2/public")).json();assert.equal(active.available,true);
 await publicPage.locator(".pc-request").evaluate((e:HTMLElement)=>e.scrollIntoView({block:"end"}));await publicPage.evaluate(()=>document.fonts.ready);
 const target=".pc-request h2,.pc-request p,.pc-request .pc-primary",before=await measurePair(publicPage,target),scroll=await publicPage.evaluate(()=>scrollY);
 assert.match(before[2].text,/ثبت ترجیح/);await publicPage.screenshot({path:resolve(out,"UX-011-before.png"),animations:"disabled"});
 await publicPage.evaluate(()=>{document.querySelector(".pc-request h2")!.textContent="مسیر انتخاب مشاور";document.querySelector(".pc-request p")!.textContent="پس از ساخت حساب، پرداخت تأییدشده و تکمیل پرونده، می‌توانی مشاور دارای ظرفیت را انتخاب کنی. معرفی این مشاور به معنی رزرو ظرفیت نیست.";const a=document.querySelector(".pc-request .pc-primary") as HTMLAnchorElement;const icon=a.querySelector("svg");a.replaceChildren(document.createTextNode("ساخت حساب و ادامه "),...(icon?[icon]:[]));a.href="/#/signup";});
 await publicPage.evaluate(y=>scrollTo(0,y),scroll);await publicPage.screenshot({path:resolve(out,"UX-011-after.png"),animations:"disabled"});const after=await measurePair(publicPage,target);
 await publicPage.screenshot({path:resolve(out,"full-after-public-advisor-v2-390.png"),fullPage:true,animations:"disabled"});
 registry.push({id:"UX-011",page:"پروفایل عمومی مشاور / حالت خرید‌اول",component:"عمل اصلی انتخاب مشاور",viewport:{width:390,height:844},beforeImage:"UX-011-before.png",afterImage:"UX-011-after.png",description:"با وجود available:true در پاسخ واقعی سرور آزمایشی، پروفایل عمومی هنوز وعده ثبت ترجیح در ثبت‌نام می‌دهد. مسیر V2 هیچ ترجیح مشاور پیش از خرید ندارد.",reason:"محتوا باید با مسیر واقعی و وضعیت سرور منطبق باشد؛ نمایش اطلاعات عمومی هرگز رزرو ظرفیت نیست.",reference:"https://www.nngroup.com/articles/ten-usability-heuristics/",measurements:{before,after,gateAvailable:true,scrollBefore:scroll,scrollAfter:await publicPage.evaluate(()=>scrollY)},priority:"P1",complexity:"متوسط",risk:"متوسط؛ مسیر legacy باید دقیقاً حفظ شود، از تغییرات مجوز یا پرداخت اجتناب شود",files:["publicCoachPage.ts","api/app.ts"],dependencies:[],status:"Pending Owner Approval",textBefore:"انتخاب مشاور | می‌توانی این مشاور را هنگام ثبت‌نام به‌عنوان ترجیح مشخص کنی. تخصیص پس از بررسی رشته، ظرفیت و طرح انجام می‌شود. | ثبت ترجیح در ثبت‌نام",textAfter:"مسیر انتخاب مشاور | پس از ساخت حساب، پرداخت تأییدشده و تکمیل پرونده، می‌توانی مشاور دارای ظرفیت را انتخاب کنی. معرفی این مشاور به معنی رزرو ظرفیت نیست. | ساخت حساب و ادامه",proposalDom:"در حالت release واقعی سرور فقط .pc-request h2/p و .pc-primary text+href تغییر؛ href V2 = /#/signup، حالت legacy سابق. DOM preview فقط؛ بدون تغییر محصول"});
 fullAfter.push({id:"UX-011",image:"full-after-public-advisor-v2-390.png"});
 }finally{await publicCtx.close();}

 const publicCoverage:any[]=[];
 for(const w of [320,360,375,390,414,430,768,820,1024,1280,1366,1440,1920,2560]){
 const viewport={width:w,height:w<480?844:w<900?1180:w<1600?900:1080};
 const context=await browser.newContext({viewport,reducedMotion:"reduce",serviceWorkers:"block"});
 try{
  await context.route("**/*",async(r:any)=>new URL(r.request().url()).origin===origin?r.continue():r.abort());const page=await context.newPage();
  for(const path of ["/terms.html","/plans.html","/consulting.html"]){
   const response=await page.goto(origin+path,{waitUntil:"load"});await page.evaluate(()=>document.fonts.ready);
   const snapshot=await page.evaluate(()=>({h1:document.querySelector("h1")?.textContent,overflow:document.documentElement.scrollWidth>innerWidth+1,body:document.body.innerText.slice(0,850),dir:document.documentElement.dir}));publicCoverage.push({viewport,path,status:response?.status(),...snapshot});
   if([390,1366].includes(w))await page.screenshot({path:resolve(out,"v2-"+path.slice(1,-5)+"-"+w+".png"),animations:"disabled",fullPage:true});
  }
  await page.goto(origin+"/",{waitUntil:"load"});await page.locator("#plans .sp-plan-actions button:not([disabled])").first().waitFor();await page.getByText("مشاورهای سمپا رو بشناس",{exact:true}).waitFor();
  await page.locator("#plans .sp-plan-actions button:not([disabled])").first().click();await page.locator("dialog.sp-co-backdrop[open]").waitFor();const text=await page.locator(".sp-co-preview-info").innerText();assert.match(text,/پرداخت کن، سپس پرونده/);
  publicCoverage.push({viewport,path:"/ checkout V2",status:200,text,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)});
  if([390,1366].includes(w))await page.screenshot({path:resolve(out,"v2-checkout-"+w+".png"),animations:"disabled"});
 }catch(e){publicCoverage.push({viewport,error:String(e)});}finally{await context.close();}
 }
 await writeFile(resolve(out,"v2-public-coverage.json"),JSON.stringify(publicCoverage,null,2));

 for(const [name,width,height] of [["desktop",1366,900],["phone",390,844]] as const){
  const student=await actor("دانش‌آموز نمونه "+name),startRequests=requests,startChecks=checks,context=await browser.newContext({viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"}),errors:string[]=[],apiFailures:string[]=[];let page:any;
  try{
   await context.addInitScript((data:{origin:string;token:string})=>{if(location.origin===data.origin){sessionStorage.setItem("sampa.consult.token",data.token);localStorage.setItem("consult.theme","light");}},{origin,token:student.token});
   await context.route("**/*",async(route:any)=>{
    const u=new URL(route.request().url());if(u.origin===origin)return route.continue();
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
   const shot=async(step:string)=>{await page.evaluate(()=>document.fonts.ready);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:resolve(out,name+"-"+step+".png"),animations:"disabled",fullPage:true});
   if(name==="phone"&&step==="03-pending"){
    const target=".purchaseFirstFinance .balance p",before=await measurePair(page,target),scroll=await page.evaluate(()=>scrollY);
    assert.ok(before[0].contrast<4.5);
    await page.screenshot({path:resolve(out,"UX-010-before.png"),animations:"disabled"});
    const css=".purchaseFirstFinance .balance p{color:#fff8ff!important}",style=await page.addStyleTag({content:css});
    await page.evaluate(y=>scrollTo(0,y),scroll);const after=await measurePair(page,target);assert.ok(after[0].contrast>=4.5);await page.screenshot({path:resolve(out,"UX-010-after.png"),animations:"disabled"});await page.screenshot({path:resolve(out,"full-after-purchase-pending-390.png"),fullPage:true,animations:"disabled"});
    registry.push({id:"UX-010",page:"خرید اشتراک / امور مالی",component:"توضیح زمان آغاز دوره روی کارت وضعیت",viewport:{width:390,height:844},beforeImage:"UX-010-before.png",afterImage:"UX-010-after.png",description:"متن زمان شروع دوره از رنگ muted پوسته روشن روی کارت ثابت بنفش تیره ارث برده و کنتراست بسیار پایین دارد.",reason:"متن مربوط به شروع ۳۰ روز تعهد خدمت و در تصمیم خرید مهم است؛ رنگ متن مستقل از پوسته و هماهنگ با پس‌زمینه تیره شود.",reference:"https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum",measurements:{before,after,scrollBefore:scroll,scrollAfter:await page.evaluate(()=>scrollY)},priority:"P1",complexity:"کم",risk:"کم؛ فقط رنگ متن توضیح و تاریخ بدون تغییر رفتار",files:["src/PurchaseFirstFinance.tsx","src/purchaseFirst.css","src/financeStudent.css"],dependencies:[],status:"Pending Owner Approval",textBefore:"دورهٔ ۳۰روزه از تخصیص معتبر مشاور آغاز می‌شود.",textAfter:"بدون تغییر",proposalCss:css});fullAfter.push({id:"UX-010",image:"full-after-purchase-pending-390.png"});
    await style.evaluate((e:HTMLElement)=>e.remove());
   }};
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
   assert.deepEqual(errors,[]);assert.deepEqual(apiFailures,[]);results.push({name,width,state:"active",providerRequests:requests-startRequests,providerVerifications:checks-startChecks,serviceDays:30});console.log("REAL PURCHASE BROWSER PASS",name);
  }catch(e){if(page){console.log("REAL BROWSER FIXTURE FAILURE",name,await page.title().catch(()=>""),page.url(),(await page.locator("body").innerText().catch(()=>"")).slice(0,500));await page.screenshot({path:resolve(out,name+"-failure.png"),fullPage:true}).catch(()=>{});}throw e;}finally{await context.close();}
 }
 // Legacy account-only path stays unchanged when the new gate is closed.
 gate=false;const legacy=await actor("دانش‌آموز مسیر قبلی"),ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
 try{await ctx.addInitScript((token:string)=>sessionStorage.setItem("sampa.consult.token",token),legacy.token);await ctx.route("**/*",async(r:any)=>new URL(r.request().url()).origin===origin?r.continue():r.abort());const page=await ctx.newPage();await page.goto(origin+"/#/panel");await page.locator(".profileForm").waitFor();assert.equal(await page.locator('input[name="goal"]').count(),1);assert.equal(await page.getByText("پروندهٔ تحصیلی قفل است",{exact:true}).count(),0);await page.screenshot({path:resolve(out,"legacy-closed-fallback.png"),fullPage:true});console.log("REAL PURCHASE BROWSER PASS legacy-closed");}finally{await ctx.close();}
}finally{await browser.close();await new Promise<void>((r,j)=>server.close(e=>e?j(e):r()));await mongoose.disconnect();await replica.stop();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));await writeFile(resolve(out,"registry.json"),JSON.stringify(registry,null,2));await writeFile(resolve(out,"coverage.json"),JSON.stringify({base:"4959c3abb434e8afeb11b29d634e48378cfc8537",scope:"Actual local Express replica Mongo, simulated provider. No real accounts/transactions. Audit DOM/CSS only, no production changes.",results,fullAfter},null,2));await writeFile(resolve(out,"report.md"),"# مسیر خرید و پروفایل مشاور\n\nشواهد مستقیم از مرورگر و API محیط آزمایشی، با داده‌های ساختگی و درگاه محلی. UX-010 فقط اصلاح کنتراست، UX-011 صرفاً متن و مسیر CTA متناسب با وضعیت واقعی gate. هیچ تغییری در محصول یا استقرار ایجاد نشد.");}
