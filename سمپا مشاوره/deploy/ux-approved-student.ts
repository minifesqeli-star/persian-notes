/* Fixture-only review of the actual authenticated student home bundle.
 * No accounts, real reports, messages or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,tasksFor,dayString} from "../plan";
import {score,type Result} from "../academic";
import type {RecordData,Report,Student,Version} from "../src/types";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.STUDENT_APPROVED_OUT||"build/student-ux-approved");
await mkdir(out,{recursive:true});
const origin="https://student-audit-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه با نام خانوادگی بلند",grade:"دوازدهم تجربی",goal:"هدف تحصیلی نمونه",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active", school:"مدرسه نمونه",average:"۱۸٫۵"};
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.startDate=today();plan.meta.title="برنامهٔ هفتگی نمونه";
plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30},{id:"fixture-c",duration:60}];
plan.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"study",testCount:10});
plan.cells["0_1"]=cell.parse({subject:"شیمی",topic:"تست آموزشی نمونه",categoryId:"study",testCount:15});
plan.cells["0_2"]=cell.parse({subject:"ریاضی",topic:"مرور خطاها و تمرین",categoryId:"study",testCount:12});
const now=new Date().toISOString(),version:Version={_id:"fixture-v",plan,at:now};
const oldPlan=structuredClone(plan);oldPlan.startDate=when(today(),-7);oldPlan.meta.title="برنامهٔ قبلی نمونه";
const older:Version={_id:"fixture-old",plan:oldPlan,at:new Date(Date.now()-7*86400000).toISOString()};
const tasks=tasksFor(plan).filter(t=>t.categoryId!=="rest"),reports:Report[]=tasks.slice(0,2).map((t,i)=>({version:version._id,key:t.key,done:i===0,minutes:i===0?45:15,tests:i===0?10:4,subject:t.subject,topic:t.topic,note:"",reason:i?"نیاز به ادامهٔ تمرین":"",at:now}));
const active:RecordData={current:version,versions:[version,older],draft:null,events:[
{_id:"fixture-msg",kind:"message",author:"fixture-coach",body:"پیام آموزشی نمونه برای بررسی رابط",at:now,seen:now,pinned:true},
{_id:"fixture-reply",kind:"message",author:student.student,body:"سلام! گزارش مطالعه را آماده کردم.",at:now,reply:"fixture-msg",seen:now},
{_id:"fixture-filemsg",kind:"message",author:student.coach,body:"فایل آموزشی نمونه",media:"fixture-file",mime:"application/pdf",at:now,seen:now},
{_id:"fixture-meeting",kind:"meeting",author:student.coach,body:"جلسهٔ بررسی پیشرفت",at:now,date:new Date(Date.now()+86400000).toISOString(),seen:now},
{_id:"fixture-analysis",kind:"analysis",author:student.coach,body:"تحلیل نمونه دربارهٔ آزمون و مرور خطاها.",at:now,seen:now}
],reports,templates:[],planStatus:"published",expires:new Date(Date.now()+14*86400000).toISOString()};
const empty:RecordData={current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting"};
const questions=Array.from({length:6},(_,i)=>({subject:i<4?"زیست‌شناسی":"شیمی",topic:i<4?"مبحث نمونه":"مرور نمونه",difficulty:"متوسط" as const,answer:1}));
const score1:Result={...score(questions,[1,1,2,0,1,0]),title:"آزمون هفتگی نمونه",paper:"fixture-review",_id:"fixture-result",at:now,source:"مدرسه",examDate:"2026-12-21",scoringRule:"four-choice-negative-third-v1",scaled:5800,rank:120};
const score2:Result={...score(questions,[1,2,2,2,0,0]),title:"آزمون قبلی نمونه",_id:"fixture-old-result",at:new Date(Date.now()-86400000*7).toISOString(),source:"سایر",scoringRule:"four-choice-negative-third-v1"};
const offers=[{tier:"base",amount:1190000,share:0,days:30,enabled:true},{tier:"smart",amount:1790000,share:0,days:30,enabled:true},{tier:"all",amount:2690000,share:0,days:30,enabled:true}];
const orders=[{_id:"fixture-order-1",student:student.student,coach:student.coach,number:"fixture-001",tier:"smart",amount:1790000,payout:0,at:now,paid:true,until:new Date(Date.now()+14*86400000).toISOString(),receipt:"fixture-receipt"},{_id:"fixture-order-2",student:student.student,coach:student.coach,number:"fixture-002",tier:"base",amount:1190000,payout:0,at:new Date(Date.now()-86400000).toISOString(),paid:false}];

const syntheticReviewItems=questions.map((q,i)=>({...q,prompt:"سؤال ساختگی برای ارزیابی رابط — شماره "+(i+1),options:["گزینهٔ یک","گزینهٔ دو","گزینهٔ سه","گزینهٔ چهار"],explanation:"توضیح مصنوعی برای مشاهدهٔ چیدمان."}));
const syntheticPaperItems=Array.from({length:3},(_,i)=>({prompt:"تمرین ساختگی "+(i+1)+"؛ عدد بزرگ‌تر را انتخاب کن.",options:["۱","۲","۳","۴"]}));

const widths=[320,360,375,390,414,430,768,820,1024,1280,1366,1440,1920,2560];
const height=(w:number)=>w<=430?844:w<1024?1024:900;
const browser=await chromium.launch();

async function fixture(scenario="active",width=390,h=height(width),extra:{dark?:boolean;zoom?:boolean;fail?:string;delay?:string;motion?:boolean;textScale?:boolean}={}){
 const context=await browser.newContext({viewport:{width,height:h},reducedMotion:extra.motion?"no-preference":"reduce",serviceWorkers:"block",hasTouch:width<768});
 await context.addInitScript(({dark,zoom}:any)=>{sessionStorage.setItem("sampa.consult.token","fixture-only");if(dark)localStorage.setItem("consult.theme","dark");if(zoom)localStorage.setItem("consult.readable","true");},{dark:extra.dark,zoom:extra.zoom});
 await context.addInitScript("globalThis.__name=function(fn){return fn}");
 const errors:string[]=[],unknown:string[]=[],blocked:string[]=[];let failCount=0;
 const record=scenario==="partial"?{...active,reports:active.reports.map((r,i)=>i===0?{...r,correct:3,wrong:undefined}:r)}:scenario==="active"?active:empty;
 await context.route("**/*",async (route:any)=>{
 const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
 const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
 if(u.pathname.startsWith("/api/")){
 if(method!=="GET"){blocked.push(method+" "+u.pathname);return json({error:"Read-only fixture"},409);}
 if(extra.delay&&u.pathname===extra.delay)await new Promise(r=>setTimeout(r,850));
 if(extra.fail&&u.pathname===extra.fail&&failCount++===0)return json({error:"دریافت اطلاعات نمونه ناموفق بود"},503);
 if(u.pathname==="/api/auth/me")return json({user:{id:student.student,name:student.name,role:"user"}});
 if(u.pathname==="/api/desk")return json({coach:null,economy:false,cases:[student]});
 if(u.pathname===("/api/study/"+student.student))return json(record);
 if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(u.pathname.endsWith("/"+older._id)?older:version);
 if(u.pathname===("/api/live/"+student.student+"/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
 if(u.pathname===("/api/live/"+student.student+"/media/fixture-file"))return route.fulfill({status:200,contentType:"application/pdf",body:"%PDF-1.4 fixture only"});
 if(u.pathname===("/api/advisor/"+student.student+"/availability"))return json({eligible:false,consented:false,available:false,examAvailable:false,planningAvailable:false});
 if(u.pathname===("/api/exams/"+student.student+"/test/fixture-paper"))return json({title:"آزمون تمرینی ساختگی",items:syntheticPaperItems});
 if(u.pathname===("/api/exams/"+student.student+"/review/fixture-result"))return json({items:syntheticReviewItems,answers:[1,1,2,0,1,0]});
 if(u.pathname===("/api/exams/"+student.student))return json({results:scenario==="active"?[score1,score2]:[],files:scenario==="active"?[{_id:"fixture-file",at:now}]:[],level:1});
 if(u.pathname==="/api/catalog")return json(scenario==="active"?[{_id:"fixture-resource",kind:"منبع",title:"منبع آموزشی نمونه",date:"",body:"محتوای نمونه برای بررسی رابط"},{_id:"fixture-paper",kind:"آزمون",title:"آزمون تمرینی ساختگی",date:"",body:"فقط محتوای آزمایشی ساخته‌شده برای ممیزی رابط."}]:[]);
 if(u.pathname==="/api/pulse")return json(scenario==="active"?[{name:student.name,student:student.student,assigned:true,pending:2,remaining:4,published:now,event:{kind:"message",at:now},score:{percent:42,at:now}}]:[]);
 if(u.pathname==="/api/coaches")return json([{uid:student.coach,name:"مشاور نمونه",bio:"نمونه"}]);
 if(u.pathname==="/api/bridge/status")return json({enabled:false,linked:false});
 if(u.pathname==="/api/service")return json(scenario==="active"?[{_id:"000000000000000000000001",kind:"اصلاح اطلاعات حساب",at:now,closed:now,result:"نتیجهٔ نمونه برای درخواست"}]:[]);
 if(u.pathname==="/api/billing")return json({offers,orders:scenario==="active"?orders:[],level:scenario==="active"?2:0,on:true});
 unknown.push(u.pathname);return json([],200);
 }
 if(method!=="GET")return route.abort();
 const f=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
 if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();
 const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
 });
 const p=await context.newPage();p.on("pageerror",(e:Error)=>errors.push(e.message));p.setDefaultTimeout(4500);
 await p.goto(origin+"/#/panel",{waitUntil:"load"});
 await p.locator("main#content").waitFor();await p.evaluate(()=>document.fonts.ready);if(extra.textScale)await p.addStyleTag({content:"html{font-size:200%!important}"});
 return {context,p,errors,unknown,blocked};
}
async function nav(p:any,name:string){
 let b=p.getByRole("button",{name,exact:true}).or(p.locator("#settings-content [data-route="+JSON.stringify(name)+"]")).filter({visible:true}).first();
 // old Playwright supported visible locator
 if(!(await b.count())){
 const more=p.locator(".mobile-tabs button:visible").filter({hasText:"بیشتر"});if(await more.count())await more.first().click();
 b=p.getByRole("button",{name,exact:true}).or(p.locator("#settings-content [data-route="+JSON.stringify(name)+"]")).filter({visible:true}).first();
 }
 await b.click();
}
async function view(p:any,kind:string){
 if(await p.locator("dialog[open]").count())await p.keyboard.press("Escape");if(await p.locator(".taskPage:visible").count())await p.keyboard.press("Escape");
 // Each non-home state begins from a fresh actual route, not a prior open disclosure or form step.
 if(!kind.startsWith("home-")&&!kind.startsWith("account")&&kind!=="notices"&&!(await p.locator(".homeTabs:visible").count())){await nav(p,"خانه");await p.locator(".homeTabs").waitFor();}
 if(kind.startsWith("home-")){
 await nav(p,"خانه");await p.locator(".homeTabs button").first().waitFor();
 const ix=["day","reports","follow","subjects","history"].indexOf(kind.split("-")[1]);const phone=await p.locator(".phoneStudentHome").count()>0;await p.locator(".homeTabs button").nth(phone?Math.min(ix,1):ix).click();if(phone&&ix>0)await p.locator(".phoneHubLinks button").nth(ix-1).click();
 await p.locator(".homeTabPanel").waitFor();
 if(kind==="home-history-expanded"){const fold=p.locator(".archiveDay > summary").first();await fold.click();assert(await fold.evaluate((e:HTMLElement)=>(e.parentElement as HTMLDetailsElement).open));}
 if(kind==="home-follow-expanded"){const row=p.locator(".openActivity").first();await row.click();assert.equal(await row.getAttribute("aria-expanded"),"true");}
 if(kind==="home-subjects-expanded"){await p.locator(".subjectHistoryFold > summary").click();await p.locator(".studyTrendBlocks").waitFor();}
 if(kind==="home-report-drawer"){/* handled by explicit setup */}
 
 }else if(kind==="plan"||kind==="plan-formats"){await nav(p,"برنامه");await p.locator(".planDelivery").waitFor();if(kind==="plan-formats"){const fold=p.locator(".deliveryFormats > summary");await fold.click();assert(await fold.evaluate((e:HTMLElement)=>(e.parentElement as HTMLDetailsElement).open));}}
 else if(kind.startsWith("chat")){await nav(p,"گفت‌وگو");await p.locator(".conversation").waitFor();
 const ix=["chat","chat-meetings","chat-files"].indexOf(kind);if(ix>0)await p.locator(".conversation .flowNav button").nth(ix).click();
 if(kind==="chat-search"){await p.getByRole("button",{name:"جست‌وجو",exact:true}).click();await p.locator(".chatSearch").fill("عبارت ناموجود آزمایشی");}}
 else if(kind.startsWith("exam")){await nav(p,"آزمون");const group=p.locator(".examSections");
 const section=kind==="exam-form"?"پاسخ‌نامه":["exam-library","exam-test","exam-file"].includes(kind)?"منابع":["exam-evidence","exam-ai"].includes(kind)?"تحلیل":"کارنامه‌ها";
 await group.getByRole("button",{name:section,exact:true}).click();
 if(kind==="exam-file"){const mobile=p.locator(".phoneExamFiles .sendExamFile");if(await mobile.count())await mobile.click();else{const d=p.locator("details").filter({hasText:"فایل کارنامه •"}).first();await d.locator(":scope > summary").click();}}
 if(kind==="exam-details"||kind==="exam-questions"||kind==="exam-answer-review"){const el=p.locator(".studentExamResult > summary").first();await el.click();assert(await el.evaluate((e:HTMLElement)=>(e.parentElement as HTMLDetailsElement).open));if(kind==="exam-questions"){const q=p.locator(".studentExamResult[open] .examQuestionFold > summary").first();await q.click();await p.locator(".examQuestionLine").first().waitFor();}if(kind==="exam-answer-review"){await p.locator(".studentExamResult[open] .reviewTrigger").click();await p.locator(".answerReview").first().waitFor();}}
 if(kind==="exam-library"||kind==="exam-test"){const d=p.locator("details").filter({hasText:"منابع، بودجه‌بندی و بانک آزمون"}).first();assert(await d.evaluate((e:HTMLDetailsElement)=>e.open));if(kind==="exam-test"){await d.getByText("آزمون • آزمون تمرینی ساختگی",{exact:true}).click();await d.getByRole("button",{name:"شروع آزمون جامع",exact:true}).click();await p.locator(".taskPage .paperQuestion").first().waitFor();assert.equal(await p.locator(".taskPage .paperQuestion").count(),3);}}
 if(kind==="exam-ai"){const d=p.locator("details.examAnalysis").first();await d.locator(":scope > summary").click();}
 if(kind==="exam-form")await p.locator(".examSheet").waitFor();
 if(kind==="exam-evidence")await p.locator(".examEvidencePanel").waitFor();
 }else if(kind==="finance"){await nav(p,"امور مالی");await p.locator(".moneyPage").waitFor();}
 else if(kind.startsWith("profile")||kind.startsWith("service-")){
 await nav(p,"پرونده");await p.locator(".profileForm").waitFor();
 if(kind.startsWith("profile-")){
  const form=p.locator(".profileForm > form");
  const submit=form.locator('button[type=submit]');
  if(kind==="profile-invalid"){
   await form.locator('[name=grade]').fill("");await submit.click();await form.locator('[name=grade][aria-invalid=true]').waitFor();
  }else{
   await submit.click();await form.locator('[name=hours]').waitFor();
   if(kind==="profile-time-invalid"){await form.locator('[name=hours]').fill("25");await submit.click();await form.locator('[name=hours][aria-invalid=true]').waitFor();}
   if(kind==="profile-resources"||kind==="profile-review"){await submit.click();await form.locator('[name=courses]').waitFor();if(kind==="profile-review"){await submit.click();await form.locator('[name=preferred]').waitFor();}}
  }
 }else if(kind!=="profile"){
 const k=kind.split("-")[1],label=({rating:"رضایت",change:"تغییر مشاور",requests:"درخواست‌های من"} as any)[k];
 await p.locator(".studentServiceNav").getByRole("button",{name:label,exact:true}).click();
 await p.locator("#student-service-"+k).waitFor();}
 }
 else if(kind==="account"||kind==="account-data"){await p.locator("header .account").click();if(await p.locator(".phoneCapsuleNav").isVisible()){await p.locator("#settings-content").waitFor();if(kind==="account-data"){await p.locator("#settings-content").getByRole("button",{name:"حریم خصوصی",exact:true}).click();await p.locator("#settings-content").getByRole("button",{name:"درخواست حذف اطلاعات",exact:true}).click();await p.locator(".settingsRequest").waitFor();}}else{await p.locator(".accountMenu").waitFor();if(kind==="account-data"){await p.getByRole("button",{name:"درخواست اصلاح یا حذف اطلاعات من",exact:true}).click();await p.getByRole("region",{name:"درخواست اطلاعات من"}).waitFor();}}}
 else if(kind==="notices"){await p.locator('header button[title="رویدادها"]').click();await p.getByRole("region",{name:"رویدادها و یادآوری‌ها"}).waitFor();}
 else throw Error("Unknown view "+kind);
 await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(70);
 await p.evaluate(()=>window.scrollTo(0,0));
}

/* Actual product UI assertions — all 15 owner-approved proposals.
 * No injected proposal CSS/DOM and all write routes are blocked. */
const cases: {id:string;view:string;scenario?:string;check:(p:any,w:number)=>Promise<void>}[]=[
{id:"UX-100",view:"home-day",check:async(p)=>{
  const step=p.locator(".trackStep").first();await step.waitFor();
  if(!(await p.getByRole("button",{name:"ویرایش گزارش",exact:true}).filter({visible:true}).count()))await step.click();
  await p.getByRole("button",{name:/^(ویرایش گزارش|ثبت گزارش)$/}).filter({visible:true}).first().click();
  const report=p.locator(".activityReport");
  await report.locator("[name=tests]").fill("10");await report.locator("[name=correct]").fill("3");await report.locator("[name=wrong]").fill("");
  assert.match(await report.locator("small[role=status]").innerText(),/هر دو مقدار درست و غلط/);
  await report.locator("[name=wrong]").fill("0");assert.equal(await report.locator("small[role=status]").innerText(),"۷ تست نزده");
  await report.locator("[name=wrong]").fill("8");assert.match(await report.locator("small[role=alert]").innerText(),/جمع درست و غلط/);
  await report.locator("[name=wrong]").fill(""); // return to approved state for screenshot
}},
{id:"UX-101",view:"home-subjects-expanded",check:async(p,w)=>{
  const grid=p.locator(".studyTrendBlocks"),cells=grid.locator("button.studyTrendCell");
  assert.equal(await cells.count(),60);
  const c=await grid.evaluate((e:HTMLElement)=>({columns:getComputedStyle(e).gridTemplateColumns.split(" ").length,gap:getComputedStyle(e).gap,dir:e.dir}));
  assert.equal(c.dir,"rtl");if(w<=430){assert.equal(c.columns,8);assert.equal(c.gap,"5px");}
  if(w<=430)assert(await cells.evaluateAll((es:HTMLElement[])=>es.every(e=>{const r=e.getBoundingClientRect();return r.width>=24&&r.height>=24;})));
  await cells.first().focus();await p.keyboard.press("ArrowDown");assert.equal(await p.locator(".studyTrendCell[aria-pressed=true]").getAttribute("data-day"),String(c.columns));
  await p.keyboard.press("Home");assert.equal(await p.locator(".studyTrendCell[aria-pressed=true]").getAttribute("data-day"),"0");
}},
{id:"UX-102",view:"home-reports",check:async(p,w)=>{
  const days=p.locator(".studyPlot button b");assert.equal(await days.count(),7);
  if(w<=430)assert(await days.evaluateAll((es:HTMLElement[],n:number)=>es.every(e=>{const s=getComputedStyle(e);return parseFloat(s.fontSize)===n&&s.letterSpacing==="normal";}),w<360?11.5:12));
}},
{id:"UX-103",view:"plan-formats",check:async(p)=>{
  assert.equal(await p.locator(".deliveryFormats > summary").innerText(),"دانلود با فرمت‌های دیگر");
  assert(await p.locator(".deliveryFormats").evaluate((e:HTMLDetailsElement)=>e.open));
}},
{id:"UX-104",view:"home-history-expanded",check:async(p,w)=>{
  const label=p.locator(".archiveDayCount small").first();assert.equal(await label.innerText(),"انجام شده");
  if(w<=430)assert.equal(await label.evaluate((e:HTMLElement)=>getComputedStyle(e).fontSize),"12px");
}},
{id:"UX-105",view:"exam-file",check:async(p)=>{
  const input=p.locator(".examReportUpload input[type=file]:visible");
  const info=await input.evaluate((e:HTMLInputElement)=>({label:e.labels?.[0]?.textContent?.trim(),hint:document.getElementById(e.getAttribute("aria-describedby")||"")?.textContent?.trim(),accept:e.accept,required:e.required}));
  assert.equal(info.label,"انتخاب فایل کارنامه");assert.equal(info.hint,"PDF، JPEG، PNG، HEIC/HEIF · تا ۲۵ مگابایت");
  assert(info.accept.includes("image/heic")&&info.accept.includes("image/heif")&&info.accept.includes("application/pdf")&&info.accept.includes("image/jpeg")&&info.accept.includes("image/png"));assert(info.required);
}},
{id:"UX-106",view:"exam-form",check:async(p)=>{
  const form=p.locator(".examSheet");
  await form.getByRole("button",{name:"کلید صحیح"}).click();
  assert.equal(await form.locator(".sheetRow").first().getByRole("button").count(),4);
  await form.locator("button[type=submit]").click();
  await form.getByRole("alert").waitFor();
}},
{id:"UX-107",view:"profile",check:async(p)=>{
  for (const name of ["grade","goal"]) {
    assert(await p.locator(".profileForm [name="+name+"]").evaluate((e:HTMLInputElement)=>e.required && (e.labels?.[0]?.innerText||"").includes("(الزامی)")));
  }
  for(const name of ["school","average"])assert(await p.locator(".profileForm [name="+name+"]").evaluate((e:HTMLInputElement)=>!e.required && (e.labels?.[0]?.innerText||"").includes("(اختیاری)")));
}},
{id:"UX-108",view:"service-rating",check:async(p)=>{
  const scale=p.locator(".serviceRatingScale");assert.equal(await scale.locator(".serviceRatingSelected").count(),0);
  await p.locator('#student-service-rating input[value="4"]').check();
  assert.equal(await scale.locator(".serviceRatingSelected").innerText(),"انتخاب: راضی");
}},
{id:"UX-109",view:"service-requests",check:async(p)=>{
  const input=p.locator("#student-service-requests textarea[name=reason]");
  const hint=await input.evaluate((e:HTMLTextAreaElement)=>({text:document.getElementById(e.getAttribute("aria-describedby")||"")?.textContent?.trim(),placeholder:e.placeholder,required:e.required}));
  assert.equal(hint.text,"رمز عبور، کد ورود و مدارک حساس را در این قسمت نفرست.");assert.equal(hint.placeholder,"درخواستت را توضیح بده…");assert(hint.required);
}},
{id:"UX-110",view:"chat",check:async(p)=>{
  await p.getByRole("button",{name:"پاسخ",exact:true}).filter({visible:true}).first().click();
  const chip=p.locator(".chatReplyChip");await chip.waitFor();assert.match((await chip.innerText()).replace(/\s+/g," "),/^لغو پاسخ به/);
  assert(await chip.evaluate((e:HTMLElement)=>{const a=e.firstElementChild!.getBoundingClientRect(),b=e.lastElementChild!.getBoundingClientRect();return Math.abs((a.top+a.bottom)/2-(b.top+b.bottom)/2)<=2 && Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1;}),"cancel and preview must be side-by-side, not stacked");
  assert.match(await chip.getAttribute("aria-label"),/^لغو پاسخ به/);await chip.click();await chip.waitFor({state:"detached"});await p.locator("#composer").evaluate((e:HTMLElement)=>new Promise<void>((resolve,reject)=>requestAnimationFrame(()=>{if(document.activeElement===e)resolve();else reject(Error("focus not restored"));})));
  await p.getByRole("button",{name:"پاسخ",exact:true}).filter({visible:true}).first().click();await chip.waitFor();
}},
{id:"UX-111",view:"home-reports",check:async(p,w)=>{
  const labels=p.locator(".studyStats small");assert.equal(await labels.count(),3);
  if(w<360)assert(await labels.evaluateAll((es:HTMLElement[])=>es.every(e=>getComputedStyle(e).fontSize==="12px"&&getComputedStyle(e).letterSpacing==="normal")));
}},
{id:"UX-112",view:"home-subjects",scenario:"partial",check:async(p)=>{
  const metric=p.locator(".subjectAccuracyMetric").first();assert.equal(await metric.locator("dt").innerText(),"دقت پاسخ‌ها");
  assert.equal(await metric.locator("dd").innerText(),"اطلاعات ناقص");
}},
{id:"UX-113",view:"home-day",scenario:"partial",check:async(p)=>{
  const step=p.locator(".trackStep").first();await step.waitFor();if(await step.getAttribute("aria-expanded")!=="true")await step.click();
  const detail=p.locator(".trackDetail > p");await detail.waitFor();assert.match(await detail.innerText(),/درست ۳؛ غلط و نزده ثبت نشده‌اند/);
  assert(!/غلط ۰، نزده ۷/.test(await detail.innerText()));
}},
{id:"UX-114",view:"profile",check:async(p,w)=>{
  const form=p.locator(".profileForm > form");
  const width=async()=>await form.evaluate((e:HTMLElement)=>e.getBoundingClientRect().width);
  if(w<=430)assert(await width() >= w*.82);
  // Navigate the real form through all four steps without saving.
  const submit=form.locator('button[type=submit]');
  await submit.click();await form.locator("[name=hours]").waitFor();if(w<=430)assert(await width() >= w*.82);
  await submit.click();await form.locator("[name=courses]").waitFor();if(w<=430)assert(await width()>=w*.82);
  await submit.click();await form.locator("[name=preferred]").waitFor();if(w<=430)assert(await width()>=w*.82);
}},
];
const widthsToCheck=[320,390,430,820,1366];const results:any[]=[];let failures=0;
try{
 for(const q of cases)for(const w of widthsToCheck){
  const f=await fixture(q.scenario||"active",w);
  try{
   await view(f.p,q.view);await q.check(f.p,w);
   const docWidth=await f.p.evaluate(()=>document.documentElement.scrollWidth);assert(docWidth<=w+1,"document overflow "+docWidth+" > "+w);
   assert.deepEqual(f.errors,[]);assert.deepEqual(f.blocked,[]);
   results.push({id:q.id,width:w,status:"pass",docWidth});
   if(w===390)await f.p.screenshot({path:resolve(out,q.id+".png"),fullPage:true});
   console.log(q.id,w,"PASS");
  }catch(e){failures++;results.push({id:q.id,width:w,status:"fail",error:String(e),errors:f.errors,blocked:f.blocked});console.error(q.id,w,e);await f.p.screenshot({path:resolve(out,q.id+"-"+w+"-failed.png"),fullPage:true}).catch(()=>undefined);}
  finally{await f.context.close();}
 }
}finally{await browser.close();await writeFile(resolve(out,"results.json"),JSON.stringify({results,passed:results.length-failures,failed:failures},null,2));}
assert.equal(failures,0,"Owner-approved student UI regression failed");
console.log("Student UX approved:",results.length,"actual fixture-browser states passed");
