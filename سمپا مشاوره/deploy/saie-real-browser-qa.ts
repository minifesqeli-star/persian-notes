import {qaPanelButton} from "./qa-panel-destination";
/* Actual authenticated browser -> Express -> ephemeral Mongo.
 * Synthetic educational data only, no provider network or live account. */
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createRequire} from "node:module";
import mongoose from "mongoose";
import {MongoMemoryReplSet} from "mongodb-memory-server";
import request from "supertest";
import {randomUUID} from "node:crypto";
import {newWeek,saturday,today,when,cell} from "../plan";
import {score} from "../academic";
import {STRATEGIC_POLICY} from "../saie/strategicPlanning";
import {saieTehranDay} from "../saieIntegrationProfile";
const {chromium}=createRequire(import.meta.url)("playwright");
const out=resolve("build/saie-real-browser-qa");await mkdir(out,{recursive:true});
process.env.CONSULT_EXTERNAL_AI_ENABLED="false";process.env.CONSULT_SAIE_EXTERNAL_ENABLED="false";delete process.env.OPENAI_API_KEY;
const replica=await MongoMemoryReplSet.create({replSet:{count:1}});await mongoose.connect(replica.getUri());
const {app,init}=await import("../api/app"),{db}=await import("../api/db"),{User}=await import("../../server/src/models/User.js");
await init();const api=request(app);
async function actor(name:string){const {body}=await api.post("/api/auth/register").send({name,email:"saie-fixture-"+randomUUID()+"@example.org",password:randomUUID()}).expect(201);return {id:String(body.user.id),token:String(body.token),auth:"Bearer "+body.token};}
const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.listening?r():server.once("listening",()=>r()));const addr=server.address();assert.ok(addr&&typeof addr!=="string");const origin="http://127.0.0.1:"+addr.port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined}),results:unknown[]=[];
try{
 for(const [name,width,height,dark] of [["desktop",1366,900,false],["tablet",820,1180,false],["phone",390,844,true],["compact",320,720,false],["new-student",390,844,false]] as const){
  const initial=name==="new-student";
  const coach=await actor("مشاور آزمایشی "+name),student=await actor("دانش‌آموز آزمایشی "+name),scope={student:student.id,coach:coach.id};
  await db("coaches").insertOne({uid:coach.id,name:"مشاور نمونه",active:true,capacity:2,bio:"نمونه"});
  await db("cases").insertOne({...scope,name:"دانش‌آموز نمونه",grade:"دوازدهم تجربی",goal:"کنکور",level:"متوسط",weekly:21,dailyMinutes:180,availability:"عصر",resources:"",consent:true,slot:1,created:new Date()});
  await db("orders").insertOne({...scope,number:"saie-fixture-"+randomUUID(),amount:1000000,payout:0,tier:initial?"base":"smart",paid:true,until:new Date(Date.now()+7*86400000),at:new Date()});
  const prior=newWeek("دانش‌آموز نمونه","دوازدهم تجربی","مشاور نمونه"),p=structuredClone(prior);
  prior.startDate=when(saturday(today()),-7);p.startDate=saturday(today());
  prior.parts=[{id:"saie-prior-a",duration:60},{id:"saie-prior-b",duration:30}];
  prior.cells["6_0"]=cell.parse({subject:"زیست‌شناسی",topic:"فعالیت آموزشی نمونه",categoryId:"study",testCount:"10"});
  p.parts=[{id:"saie-a",duration:45},{id:"saie-b",duration:35},{id:"saie-c",duration:50}];
  p.cells["0_0"]=cell.parse({subject:"شیمی",topic:"پارت قفل‌شده نمونه",categoryId:"study",testCount:"5",locked:true});
  if(initial){p.cells={};p.parts=[];}
  const version=initial?null:await db("versions").insertOne({...scope,plan:prior,at:new Date(Date.now()-7*86400000),rev:1});
  const initialDraft=await db("drafts").insertOne({...scope,plan:p,rev:2,at:new Date()});
  if(version)await db("reports").insertOne({...scope,version:String(version.insertedId),key:"6_0",subject:"زیست‌شناسی",topic:"فعالیت آموزشی نمونه",done:false,minutes:20,tests:2,note:"",at:new Date(Date.now()-86400000)});
  const exam=score(Array.from({length:6},()=>({subject:"زیست‌شناسی",topic:"فعالیت آموزشی نمونه",difficulty:"متوسط" as const,answer:1})),[1,2,0,1,2,0]);
  if(!initial)await db("results").insertOne({...scope,...exam,title:"آزمون نمونه",source:"سایر",scoringRule:"four-choice-negative-third-v1",at:new Date()});
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"}),errors:string[]=[],failed:string[]=[],posts:any[]=[];let metadataReads=0,corruptMetadataNext=false;
  try{
   await context.addInitScript((data:{origin:string;token:string;dark:boolean})=>{if(location.origin===data.origin){sessionStorage.setItem("sampa.consult.token",data.token);localStorage.setItem("consult.theme",data.dark?"dark":"light");}},{origin,token:coach.token,dark});
   await context.route("**/*",async (r:any)=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();if(u.pathname.endsWith("/plan")&&r.request().method()==="POST")posts.push(r.request().postDataJSON());if(u.pathname.includes("/metadata/result/")){metadataReads++;if(corruptMetadataNext){corruptMetadataNext=false;const response=await r.fetch();const value=await response.json();return r.fulfill({response,json:{...value,rowSignature:"synthetic-stale-signature"}});}}return r.continue();});
   const page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));page.on("response",(r:any)=>{if(r.url().startsWith(origin+"/api/")&&r.status()>=500)failed.push(r.url()+":"+r.status());});
   await page.goto(origin+"/#/panel",{waitUntil:"load"});
   const roster=page.locator(".roster .profileLink").first();await roster.waitFor();await roster.click();await page.locator(".studyHome .reportDesk").waitFor();
   const nav=async(desktop:string,mobile=desktop)=>{const menu=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");const b=qaPanelButton(page,menu,width<=760?mobile:desktop,width<=760);if(width<=760&&!(await b.isVisible()))await menu.getByRole("button",{name:"بیشتر",exact:true}).click();await b.click();};
   const shot=async(step:string)=>{await page.evaluate(()=>document.fonts.ready);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:resolve(out,name+"-"+step+".png"),animations:"disabled",fullPage:true});};
   await nav("برنامه‌ساز","برنامه");const planner=page.locator(".planStudio"),drawer=page.locator(".planDrawer[open]");await planner.waitFor();
   await planner.getByRole("button",{name:"ابزارها",exact:true}).click();await drawer.getByRole("button",{name:/دستیار برنامه‌ساز/}).click();
   const strategy=drawer.locator(".saieStrategy");await strategy.waitFor();await strategy.locator(".studyProfile > summary").click();
   await strategy.getByLabel("هدف راهبرد").selectOption(initial?"finals":"konkur");if(!initial)await strategy.getByRole("checkbox",{name:"هدف رقابتی بالاتر"}).check();
   await strategy.getByLabel("سقف روزانه راهبرد").fill("160");
   await strategy.getByRole("button",{name:"ساخت پیش‌نمایش برنامه"}).waitFor();await shot("01-strategy");
   const before=await db("versions").countDocuments(scope),draftBefore=await db("drafts").findOne({_id:initialDraft.insertedId});
   if(initial){
     await drawer.getByRole("button",{name:"یک روز",exact:true}).click();
     const dayPicker=drawer.getByLabel("روز هدف",{exact:true});
     assert.equal(await dayPicker.locator("option:disabled").count(),0);
     for(const day of [0,6]){
       await dayPicker.selectOption(String(day));
       await strategy.locator(".saieGenerate").click();
       await drawer.locator(".assistantApply").waitFor();
       assert.equal(await drawer.locator(".studyTask h4").count(),1);
       assert.match(await drawer.locator(".studyTask h4").innerText(),day===0?/شنبه/:/جمعه/);
       assert.ok(await drawer.locator(".studyWhen bdi").count()>0);
       await drawer.getByRole("button",{name:"تغییر تنظیمات",exact:true}).click();
     }
     await drawer.getByRole("button",{name:"یک هفته",exact:true}).click();
     await strategy.getByRole("button",{name:"ساخت پیش‌نمایش برنامه"}).click();await drawer.locator(".assistantApply").waitFor();await shot("01-empty");await drawer.getByRole("button",{name:"تغییر تنظیمات",exact:true}).click();await strategy.locator(".studyExpert > summary").click();await strategy.locator(".saieManual > summary").click();await strategy.getByLabel("درس راهبردی").fill("ریاضی");await strategy.getByLabel("مبحث راهبردی").fill("موضوع انتخاب‌شدهٔ مشاور");await strategy.getByLabel("نوع فعالیت راهبردی").selectOption("written");await strategy.getByLabel("مدت فعالیت راهبردی").fill("25");await strategy.getByLabel("تست فعالیت راهبردی").fill("0");await strategy.getByRole("button",{name:"افزودن فعالیت به پیشنهاد"}).click();await strategy.getByRole("checkbox",{name:"فقط فعالیت‌های دستی"}).check();await shot("02-coach-input");}
   await strategy.getByRole("button",{name:"ساخت پیش‌نمایش برنامه"}).click();
   await drawer.getByRole("heading",{name:/بازبینی/}).waitFor();
   const apply=drawer.getByRole("button",{name:/افزودن .* فعالیت به پیش‌نویس/});await apply.waitFor();assert.ok(await apply.isVisible());assert.equal(await db("versions").countDocuments(scope),before);assert.deepEqual((await db("drafts").findOne({_id:initialDraft.insertedId}))?.plan,draftBefore?.plan);assert.equal(posts.filter(x=>x.mode==="publish").length,0);
   await shot("02-preview");
   const footerGap=await drawer.locator(".assistantReviewFooter").evaluate((el:HTMLElement)=>el.closest(".drawerContent")!.getBoundingClientRect().bottom-el.getBoundingClientRect().bottom);
   if(!initial)assert.ok(footerGap<=2,"Sticky review controls should align with the drawer bottom");
   if(name==="desktop"){await drawer.getByRole("button",{name:"تغییر تنظیمات",exact:true}).click();await strategy.getByLabel("هدف راهبرد").selectOption("balanced");await strategy.getByRole("button",{name:"ساخت پیش‌نمایش برنامه"}).click();await drawer.getByRole("heading",{name:/بازبینی/}).waitFor();await drawer.getByText("مقایسه با پیشنهاد قبلی",{exact:true}).click();await shot("02-compare-version");}
   const edit=drawer.locator(".studyEdit>summary").first();await edit.click();const minutes=drawer.locator(".studyEdit[open] [aria-label^='مدت پیشنهاد']").first(),prev=await minutes.inputValue();
   await minutes.fill("361");await drawer.getByRole("alert").waitFor();assert.equal(await apply.count(),0);await minutes.fill(prev);await apply.waitFor();await shot("03-edit");
   await apply.click();await drawer.waitFor({state:"hidden"});
   for(let i=0;i<50;i++){const d=await db("drafts").findOne(scope);if(d?.plan&&Object.keys(d.plan.cells).length>Object.keys(p.cells).length)break;await new Promise(r=>setTimeout(r,100));}
   const draft=await db("drafts").findOne(scope);assert.ok(draft&&Object.keys(draft.plan.cells).length>Object.keys(p.cells).length);if(initial){assert.equal(Object.keys(draft.plan.cells).length,1);assert.equal(Object.values(draft.plan.cells).some((x:any)=>x.topic==="موضوع انتخاب‌شدهٔ مشاور"),true);}else assert.equal(draft.plan.cells["0_0"].locked,true);assert.equal(await db("versions").countDocuments(scope),before);assert.equal(posts.filter(x=>x.mode==="publish").length,0);await shot("04-draft");
   if(name==="desktop"){
    await planner.getByRole("button",{name:"انتشار برنامه",exact:true}).click();await drawer.getByRole("button",{name:"تأیید انتشار",exact:true}).click();
    for(let i=0;i<50;i++){if(await db("versions").countDocuments(scope)>before)break;await new Promise(r=>setTimeout(r,100));}
    assert.equal(await db("versions").countDocuments(scope),before+1);assert.equal(posts.filter(x=>x.mode==="publish").length,1);await drawer.waitFor({state:"hidden"});await page.waitForTimeout(3000);
   }
   if(initial){await nav("آزمون","آزمون");await page.locator(".examsPage").waitFor();assert.equal(await page.locator(".examMetadataImport").count(),0);assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);results.push({name,width,height,dark,draftSaved:true,explicitPublish:false,initialCoachEvidence:true,external:false});console.log("SAIE REAL BROWSER PASS "+name);continue;}
   await nav("آزمون","آزمون");const exams=page.locator(".examsPage");await exams.waitFor();await exams.locator(".examSections").getByRole("button",{name:"تحلیل"}).click();
   const saie=exams.locator(".saieExamInsights");await saie.waitFor();await saie.locator(":scope > summary").click();assert.match(await saie.innerText(),/Local/);await shot("05-exam");
   await saie.getByRole("button",{name:"بازبینی پیشنهادهای راهبردی"}).click();
   const review=exams.getByRole("region",{name:"بازبینی تخصصی کارنامه"});await review.getByRole("checkbox",{name:/انتخاب پیشنهاد/}).first().check();await review.getByRole("button",{name:/مرور نهایی/}).click();
   assert.match(await review.innerText(),/برای دانش‌آموز ارسال نشده/);await shot("06-exam-review");
   if(name==="desktop"){
    await exams.locator(".examSections").getByRole("button",{name:"منابع"}).click();
    const imported=exams.locator(".examMetadataImport");await imported.waitFor();await imported.locator(":scope > summary").click();await imported.getByRole("heading",{name:"ورود فراداده جدید"}).waitFor();
    await imported.getByLabel("عنوان آزمون",{exact:true}).fill("کارنامه فرادادهٔ آزمایشی");await imported.getByLabel("منبع گزارش").selectOption("سایر");await imported.getByLabel("تاریخ میلادی آزمون").fill(saieTehranDay(new Date()).asOf);
    await imported.getByLabel("مبنای وضعیت پاسخ").selectOption("score-sheet");await imported.getByLabel("تعداد کل سؤال").fill("3");await imported.getByLabel("شناسه داخلی مرجع کارنامه").fill("SYNTHETIC-SHEET-1");await imported.getByRole("combobox",{name:"قالب فراداده",exact:true}).selectOption("json");
    const rows=[{number:1,subject:"زیست‌شناسی",topic:"نمونه الف",state:"wrong",classificationSource:"coach-classified",classificationRef:"REF-1",difficulty:"آسان",difficultySource:"report-label",difficultyRef:"DIFF-1",cause:"concept",causeSource:"coach-reviewed",causeRef:"CAUSE-1"},{number:2,subject:"شیمی",topic:"نمونه ب",state:"correct",classificationSource:"report-label",classificationRef:"REF-2",difficulty:"نامشخص"},{number:3,subject:"شیمی",topic:"نمونه ب",state:"blank",classificationSource:"report-label",classificationRef:"REF-2",difficulty:"نامشخص"}];
    await imported.getByLabel("یا محتوای CSV / JSON").fill(JSON.stringify(rows));await imported.getByRole("checkbox",{name:/قاعده نمره‌دهی/}).check();
    const beforeResults=await db("results").countDocuments(scope);await imported.getByRole("button",{name:"محاسبه و ساخت پیش‌نویس"}).click();const metaReview=imported.getByRole("region",{name:"بازبینی فراداده"});await metaReview.waitFor();assert.equal(await metaReview.locator(".emi-row").count(),3);assert.equal(await db("results").countDocuments(scope),beforeResults);await shot("07-metadata-preview");
    const submit=metaReview.getByRole("button",{name:"بازبینی نهایی و ثبت کارنامه"});assert.equal(await submit.isDisabled(),true);await metaReview.getByRole("checkbox",{name:/تعداد، وضعیت و منشأ ردیف‌ها/}).check();await submit.click();const prompt=page.getByRole("dialog",{name:"ثبت نهایی کارنامهٔ واردشده"});await prompt.getByRole("button",{name:"انصراف",exact:true}).click();assert.equal(await db("results").countDocuments(scope),beforeResults);await submit.click();await prompt.getByRole("button",{name:"تأیید و ثبت کارنامه",exact:true}).click();await imported.getByRole("status").filter({hasText:"کارنامه با منشأ واردشده ثبت شد"}).waitFor();
    await exams.locator(".examSections").getByRole("button",{name:"کارنامه‌ها"}).click();
    const saved=await db("results").findOne({...scope,title:"کارنامه فرادادهٔ آزمایشی"});assert.ok(saved);assert.equal(await db("results").countDocuments(scope),beforeResults+1);assert.equal(saved.officialVerification,"unverified-coach-import");assert.equal(saved.metadataOrigin,"coach-structured-v1");assert.match(await exams.locator(".studentExamResult").filter({hasText:"کارنامه فرادادهٔ آزمایشی"}).innerText(),/کلید رسمی تأیید نشده/);
    const studentRead=(await api.get("/api/exams/"+student.id).set("Authorization",student.auth).expect(200)).body.results.find((r:any)=>r._id===String(saved._id));assert.ok(studentRead);assert.equal("metadataAnnotations" in studentRead,false);assert.equal("metadataSourceRef" in studentRead,false);const coachListed=(await api.get("/api/exams/"+student.id).set("Authorization",coach.auth).expect(200)).body.results.find((r:any)=>r._id===String(saved._id));assert.equal("metadataAnnotations" in coachListed,false);const detailPath="/api/exams/"+student.id+"/metadata/result/"+String(saved._id);await api.get(detailPath).set("Authorization",student.auth).expect(403);const detail=(await api.get(detailPath).set("Authorization",coach.auth).expect(200)).body;assert.equal(detail.resultId,String(saved._id));assert.equal(detail.officialVerification,"unverified-coach-import");assert.ok(detail.rowSignature);assert.equal("rows" in detail,false);
    await exams.locator(".examSections").getByRole("button",{name:"تحلیل"}).click();
    await exams.locator(".coachEvidencePicker select").selectOption(String(saved._id));const importedSaie=exams.locator(".saieExamInsights");await importedSaie.waitFor();assert.equal(metadataReads,0,"Private detail was fetched before selected SAIE view opened");corruptMetadataNext=true;await importedSaie.locator(":scope > summary").click();await importedSaie.getByRole("status").filter({hasText:"با نسخهٔ فعلی کارنامه هماهنگ نیست"}).waitFor();assert.equal(metadataReads,1);assert.equal(await importedSaie.locator(".saieExamQuestionEvidence").count(),0);await shot("08-stale-local-fallback");await importedSaie.getByRole("button",{name:"تلاش دوباره",exact:true}).click();await importedSaie.locator(".saieExamQuestionEvidence > summary").waitFor();assert.equal(metadataReads,2);await importedSaie.locator(".saieExamLimits > summary").click();assert.match(await importedSaie.innerText(),/مستقلاً تأیید نشده‌اند/);await importedSaie.locator(".saieExamQuestionEvidence > summary").click();assert.match(await importedSaie.innerText(),/فرضیهٔ خطا: مفهومی/);assert.match(await importedSaie.innerText(),/طبقه‌بندی مشاور/);await shot("08-imported-local-analysis");
   }
   assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);results.push({name,width,height,dark,draftSaved:true,explicitPublish:name==="desktop",examReview:true,metadataImport:name==="desktop",external:false});console.log("SAIE REAL BROWSER PASS "+name);
  }finally{await context.close();}
 }
 const importer=await actor("مدیر ورود آزمایشی"),reviewer=await actor("مدیر بازبین آزمایشی");await User.updateMany({_id:{$in:[importer.id,reviewer.id]}},{$set:{role:"admin"}});
 const calendar=saieTehranDay(new Date()),version="fixture-browser-policy",policy={schemaVersion:1,version,academicYear:calendar.academicYear,retrievedAt:calendar.asOf,sources:[{id:"fixture-policy-source",url:"https://example.invalid/fixture",publisher:"Synthetic test only",kind:"official",checkedAt:calendar.asOf,status:"verified"}],policy:{...STRATEGIC_POLICY,version,weights:{...STRATEGIC_POLICY.weights,competition:0}},enabledRules:Object.keys(STRATEGIC_POLICY.weights).filter(k=>k!=="competition"),disabledRules:["competition"]};
 for(const [role,actorInfo,width,height] of [["importer",importer,1366,900],["reviewer",reviewer,390,844]] as const){
   const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"}),errors:string[]=[];
   try{await ctx.addInitScript((x:{origin:string;token:string})=>{if(location.origin===x.origin){sessionStorage.setItem("sampa.consult.token",x.token);localStorage.setItem("consult.theme","light");}},{origin,token:actorInfo.token});await ctx.route("**/*",async(r:any)=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    const page=await ctx.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));await page.goto(origin+"/#/panel",{waitUntil:"load"});const admin=page.locator(".adminDesk .admin");await admin.waitFor();await admin.locator(".adminTabs button").nth(4).click();
    const panel=admin.locator(".saieAdmin");await panel.locator(":scope > summary").click();await panel.getByLabel("نوع داده SAIE").selectOption("rules");await panel.locator(".saieAdminActive").waitFor();
    const shot=async(step:string)=>{await page.evaluate(()=>document.fonts.ready);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:resolve(out,"admin-"+role+"-"+step+".png"),animations:"disabled",fullPage:true});};
    if(role==="importer"){await panel.locator(".saieAdminImport > summary").click();await panel.locator("input[type=file]").setInputFiles({name:"fixture-synthetic-policy.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(policy))});await shot("01-preview");await panel.getByRole("button",{name:"ثبت به‌عنوان پیش‌نویس"}).click();await panel.locator(".saieAdminVersions button").filter({hasText:version}).waitFor();assert.match(await panel.locator(".saieAdminActive").innerText(),/نسخهٔ تأیید و فعال‌شده در دسترس نیست/);await shot("02-draft");}
    else {await panel.locator(".saieAdminVersions button").filter({hasText:version}).click();const review=panel.locator(".saieAdminReview");await review.getByLabel("مرجع بررسی منشأ").fill("synthetic-source-reviewed");await review.getByLabel("مرجع بررسی آموزشی").fill("synthetic-education-reviewed");await review.getByRole("checkbox").nth(0).check();await review.getByRole("checkbox").nth(1).check();await shot("01-review");await review.getByRole("button",{name:"ثبت بازبینی مستقل"}).click();await panel.locator(".saieAdminVersions button").filter({hasText:"بازبینی‌شده"}).click();await review.getByLabel("دلیل تصمیم").fill("synthetic-activation-after-independent-review");await review.getByRole("checkbox").check();await review.getByRole("button",{name:"فعال‌سازی",exact:true}).click();await panel.locator(".saieAdminActive").getByText(version,{exact:true}).waitFor();await shot("02-active");}
    assert.deepEqual(errors,[]);results.push({name:"admin-"+role,width,height,syntheticKnowledgeOnly:true});console.log("SAIE REAL BROWSER PASS admin-"+role);
   }finally{await ctx.close();}
 }
 await writeFile(resolve(out,"results.json"),JSON.stringify(results,null,2));
}finally{await browser.close();await new Promise<void>(r=>server.close(()=>r()));await mongoose.disconnect();await replica.stop();}
