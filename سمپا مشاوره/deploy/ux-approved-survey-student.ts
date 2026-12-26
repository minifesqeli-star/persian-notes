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
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.STUDENT_AUDIT_OUT||"build/student-ux-audit");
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
const coverage:any[]=[];const observations:any[]=[];
const mode=process.env.STUDENT_AUDIT_MODE||"scan";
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
 let b=p.getByRole("button",{name,exact:true}).filter({visible:true}).first();
 // old Playwright supported visible locator
 if(!(await b.count())){
 const more=p.locator(".mobile-tabs button:visible").filter({hasText:"بیشتر"});if(await more.count())await more.first().click();
 b=p.getByRole("button",{name,exact:true}).filter({visible:true}).first();
 }
 await b.click();
}
async function view(p:any,kind:string){
 if(await p.locator("dialog[open]").count())await p.keyboard.press("Escape");if(await p.locator(".taskPage:visible").count())await p.keyboard.press("Escape");
 // Each non-home state begins from a fresh actual route, not a prior open disclosure or form step.
 if(!kind.startsWith("home-")&&!kind.startsWith("account")&&kind!=="notices"&&!(await p.locator(".homeTabs:visible").count())){await nav(p,"خانه");await p.locator(".homeTabs").waitFor();}
 if(kind.startsWith("home-")){
 await nav(p,"خانه");await p.locator(".homeTabs button").first().waitFor();
 const ix=["day","reports","follow","subjects","history"].indexOf(kind.split("-")[1]);await p.locator(".homeTabs button").nth(ix).click();
 await p.locator(".homeTabPanel").waitFor();
 if(kind==="home-history-expanded"){const fold=p.locator(".archiveDay > summary").first();await fold.click();assert(await fold.evaluate((e:HTMLElement)=>(e.parentElement as HTMLDetailsElement).open));}
 if(kind==="home-follow-expanded"){const row=p.locator(".openActivity").first();await row.click();assert.equal(await row.getAttribute("aria-expanded"),"true");}
 if(kind==="home-subjects-expanded"){await p.locator(".subjectHistoryFold > summary").click();await p.locator(".studyTrendBlocks").waitFor();}
 if(kind==="home-report-drawer"){/* handled by explicit setup */}
 
 }else if(kind==="plan"||kind==="plan-formats"){await nav(p,"برنامه");await p.locator(".planDelivery").waitFor();if(kind==="plan-formats"){const fold=p.locator(".deliveryFormats > summary");await fold.click();assert(await fold.evaluate((e:HTMLElement)=>(e.parentElement as HTMLDetailsElement).open));}}
 else if(kind.startsWith("chat")){await nav(p,"گفت‌وگو");await p.locator(".conversation").waitFor();
 const ix=["chat","chat-meetings","chat-files"].indexOf(kind);if(ix>0)await p.locator(".conversation .flowNav button").nth(ix).click();
 if(kind==="chat-search"){await p.getByRole("button",{name:"جست‌وجو",exact:true}).click();await p.locator(".chatSearch").fill("عبارت ناموجود آزمایشی");}}
 else if(kind.startsWith("exam")){await nav(p,"آزمون");await p.locator(".examStats").waitFor();
 if(kind==="exam-file"){const d=p.locator("details").filter({hasText:"فایل کارنامه •"}).first();await d.locator(":scope > summary").click();}
 if(kind==="exam-details"||kind==="exam-questions"||kind==="exam-answer-review"){const el=p.locator(".studentExamResult > summary").first();await el.click();assert(await el.evaluate((e:HTMLElement)=>(e.parentElement as HTMLDetailsElement).open));if(kind==="exam-questions"){const q=p.locator(".studentExamResult[open] .examQuestionFold > summary").first();await q.click();await p.locator(".examQuestionLine").first().waitFor();}if(kind==="exam-answer-review"){await p.locator(".studentExamResult[open] .reviewTrigger").click();await p.locator(".answerReview").first().waitFor();}}
 if(kind==="exam-library"||kind==="exam-test"){const d=p.locator("details").filter({hasText:"منابع، بودجه‌بندی و بانک آزمون"}).first();await d.locator(":scope > summary").click();if(kind==="exam-test"){await d.getByText("آزمون • آزمون تمرینی ساختگی",{exact:true}).click();await d.getByRole("button",{name:"شروع آزمون جامع",exact:true}).click();await p.locator(".taskPage .paperQuestion").first().waitFor();assert.equal(await p.locator(".taskPage .paperQuestion").count(),3);}}
 if(kind==="exam-ai"){const d=p.locator("details.examAnalysis").first();await d.locator(":scope > summary").click();}
 if(kind==="exam-form"){const d=p.locator("details").filter({hasText:"ثبت پاسخ‌نامه و کلید یک مبحث"}).first();await d.locator(":scope > summary").click();}
 if(kind==="exam-evidence"){const d=p.locator("details").filter({hasText:"تحلیل شواهد آزمون •"}).first();await d.locator(":scope > summary").click();assert(await d.evaluate((e:HTMLDetailsElement)=>e.open));}
 }else if(kind==="finance"){await nav(p,"امور مالی");await p.locator(".moneyPage").waitFor();}
 else if(kind.startsWith("profile")||kind.startsWith("service-")){
 await nav(p,"پرونده");await p.locator(".profileForm").waitFor();
 if(kind.startsWith("profile-")){
  const form=p.locator(".profileForm > form");
  const submit=form.locator('button[type=submit]');
  if(kind==="profile-invalid"){
   const grade=form.locator('[name=grade]');await grade.waitFor();await grade.fill("");assert.equal(await grade.inputValue(),"","grade must actually be blank before submission");await submit.click();await form.locator('[name=grade][aria-invalid=true]').waitFor({timeout:8000});assert.equal(await grade.getAttribute("aria-describedby"),"profile-form-error");await form.locator(".profileError").waitFor();
  }else{
   await submit.click();await form.locator('[name=hours]').waitFor({timeout:8000});
   if(kind==="profile-time-invalid"){const hours=form.locator('[name=hours]');await hours.waitFor({timeout:8000});await hours.fill("25");assert.equal(await hours.inputValue(),"25","hours must really contain the invalid 25 before submission");await submit.click();await form.locator('[name=hours][aria-invalid=true]').waitFor({timeout:8000});assert.equal(await hours.getAttribute("aria-describedby"),"profile-form-error");await form.locator(".profileError").waitFor();}
   if(kind==="profile-resources"||kind==="profile-review"){await submit.click();await form.locator('[name=courses]').waitFor({timeout:8000});if(kind==="profile-review"){await submit.click();await form.locator('[name=preferred]').waitFor({timeout:8000});}}
  }
 }else if(kind!=="profile"){
 const k=kind.split("-")[1],label=({rating:"رضایت",change:"تغییر مشاور",requests:"درخواست‌های من"} as any)[k];
 await p.locator(".studentServiceNav").getByRole("button",{name:label,exact:true}).click();
 await p.locator("#student-service-"+k).waitFor();}
 }
 else if(kind==="account"||kind==="account-data"){await p.locator("header .account").click();await p.locator(".accountMenu").waitFor();if(kind==="account-data"){await p.getByRole("button",{name:"درخواست اصلاح یا حذف اطلاعات من",exact:true}).click();await p.getByRole("region",{name:"درخواست اطلاعات من"}).waitFor();}}
 else if(kind==="notices"){await p.locator('header button[title="رویدادها"]').click();await p.getByRole("region",{name:"رویدادها و یادآوری‌ها"}).waitFor();}
 else throw Error("Unknown view "+kind);
 await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(70);
 await p.evaluate(()=>window.scrollTo(0,0));
}
async function snapshotMetrics(p:any){
 return p.evaluate(()=>{
 const visible=(e:Element)=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none";};
 const root=document.querySelector("dialog[open]")||document.querySelector(".desk")||document.body;
 const round=(n:number)=>Math.round(n*10)/10;
 const rgb=(str:string)=>{if(!/^rgba?\(/.test(str))return null;let x=str.match(/[\d.]+/g)?.map(Number);return x&&x.length>=3?[x[0],x[1],x[2],x[3]??1]:null;};
 const luminance=(a:number[])=>a.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
 function flatContrast(e:Element){let fg=rgb(getComputedStyle(e).color);if(!fg||fg[3]<.999)return null;let n:Element|null=e;while(n){let s=getComputedStyle(n),bg=rgb(s.backgroundColor);if(s.backgroundImage!=="none"||+s.opacity<.999||(!bg&&s.backgroundColor!=="transparent"))return null;if(bg&&bg[3]>.999){let a=luminance(fg),b=luminance(bg);return round((Math.max(a,b)+.05)/(Math.min(a,b)+.05));}if(bg&&bg[3]>0.001)return null;n=n.parentElement;}return null;}
 const selector=(e:Element)=>e.tagName.toLowerCase()+(e.id?"#"+e.id:"")+(typeof e.className==="string"&&e.className? "."+e.className.trim().split(/\s+/).slice(0,3).join("."):"");
 const controls=[...root.querySelectorAll("button,input:not([type=hidden]),textarea,select,a[href],summary,[role=button]")].filter(visible).map((e:any)=>{let r=e.getBoundingClientRect(),s=getComputedStyle(e);return {selector:selector(e),parent:selector(e.parentElement),text:(e.innerText||e.getAttribute("aria-label")||e.name||e.title||e.placeholder||e.getAttribute("href")||"").trim().slice(0,100),w:round(r.width),h:round(r.height),x:round(r.x),y:round(r.y),font:s.fontSize,line:s.lineHeight,padding:s.padding,transition:s.transitionDuration,easing:s.transitionTimingFunction,animation:s.animationDuration,role:e.getAttribute("role"),name:e.getAttribute("aria-label")||e.getAttribute("name")||"",labelCount:e.labels?.length??null,radius:s.borderRadius,color:s.color,bg:s.backgroundColor,contrast:flatContrast(e),disabled:!!e.disabled,tabIndex:e.tabIndex,dir:s.direction,scrollW:e.scrollWidth,clientW:e.clientWidth};});
 const smallTexts=[...root.querySelectorAll("p,small,span,b,strong,label,h1,h2,h3,legend")].filter(e=>visible(e)&&!e.closest(".sr-only")&&e.children.length===0&&e.textContent?.trim()).map((e:any)=>{let r=e.getBoundingClientRect(),s=getComputedStyle(e);return {selector:selector(e),parent:selector(e.parentElement),text:e.textContent.trim().slice(0,100),w:round(r.width),h:round(r.height),x:round(r.x),y:round(r.y),font:s.fontSize,line:s.lineHeight,color:s.color,contrast:flatContrast(e),letterSpacing:s.letterSpacing,scrollW:e.scrollWidth,clientW:e.clientWidth};});
 return {width:innerWidth,height:innerHeight,documentWidth:document.documentElement.scrollWidth,documentHeight:document.documentElement.scrollHeight,scrollY:scrollY,theme:document.documentElement.classList.contains("dark")?"dark":"light",controls,smallTexts,mainText:(root instanceof HTMLDialogElement?root.innerText:document.querySelector("main")?.innerText)?.slice(0,1600)};
 });
}

type Proposal={id:string;page:string;component:string;kind:string;width:number;selector:string;measure?:string;setup?:string;scenario?:string;css?:string;dom?:string;description:string;reason:string;reference:string;priority:string;complexity:string;risk:string;files:string[];dependencies:string[];verify:(a:any,b:any)=>boolean};
const src="سمپا مشاوره/src/";
const wcag=(x:string)=>"https://www.w3.org/WAI/WCAG22/Understanding/"+x;
const gov="https://design-system.service.gov.uk/components/text-input/";
const rtl="https://www.w3.org/TR/alreq/";
const apple="https://developer.apple.com/design/human-interface-guidelines/buttons";
const registry:any[]=[],proposalFailures:any[]=[],interactions:any[]=[],compositions:any[]=[];
async function setup(p:any,proposal:Proposal){
 await view(p,proposal.kind);
 switch(proposal.setup){
 case "partial-report":{
  const step=p.locator(".trackStep").first();await step.waitFor();
  if(!(await p.getByRole("button",{name:"ویرایش گزارش",exact:true}).filter({visible:true}).count()))await step.click();
  const b=p.getByRole("button",{name:/^(ویرایش گزارش|ثبت گزارش)$/}).filter({visible:true}).first();await b.click();
  await p.locator(".activityReport input[name=tests]").fill("10");
  await p.locator(".activityReport input[name=correct]").fill("3");
  await p.locator(".activityReport input[name=wrong]").fill("");
  break;}
 case "partial-detail":{const step=p.locator(".trackStep").first();await step.waitFor();if(await step.getAttribute("aria-expanded")!=="true")await step.click();await p.locator(".trackDetail > p").waitFor();break;}
 case "chat-reply":await p.getByRole("button",{name:"پاسخ",exact:true}).filter({visible:true}).first().click();await p.locator(".chatReplyChip").waitFor();break;
 case "rating-four":await p.locator('#student-service-rating input[value="4"]').check();break;
 }
 await p.waitForTimeout(100);
}
async function measure(p:any,q:Proposal){
 return p.evaluate(({selector,measure}:any)=>{
 const visible=(e:Element)=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=="hidden"};
 const all=[...document.querySelectorAll(measure||selector)].filter(visible) as HTMLElement[];
 const target=[...document.querySelectorAll(selector)].find(visible) as HTMLElement;
 if(!all.length||!target)throw Error("No visible measurement target: "+selector);
 const f=all[0],r=target.getBoundingClientRect(),s=getComputedStyle(f),round=(n:number)=>Math.round(n*10)/10;
 const dim=all.map(e=>{let r=e.getBoundingClientRect();return {w:r.width,h:r.height}});
 const bounds=all.map(e=>e.getBoundingClientRect());const parentOverflow=all.map((e,i)=>{const a=bounds[i],b=e.parentElement!.getBoundingClientRect();return Math.max(0,b.left-a.left,a.right-b.right,b.top-a.top,a.bottom-b.bottom);});let overlap=0;for(let i=0;i<bounds.length;i++)for(let j=i+1;j<bounds.length;j++){let a=bounds[i],b=bounds[j];if(Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)overlap=Math.max(overlap,Math.min(a.right,b.right)-Math.max(a.left,b.left));}
 function contrast(e:Element){
 const rgb=(str:string)=>{if(!/^rgba?\(/.test(str))return null;let x=str.match(/[\d.]+/g)?.map(Number);return x&&x.length>=3?[x[0],x[1],x[2],x[3]??1]:null;};
 const lum=(a:number[])=>a.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
 let fg=rgb(getComputedStyle(e).color);if(!fg||fg[3]<.999)return null;let n:Element|null=e;while(n){const z=getComputedStyle(n),bg=rgb(z.backgroundColor);if(z.backgroundImage!=="none"||+z.opacity<.999||(!bg&&z.backgroundColor!=="transparent"))return null;if(bg&&bg[3]>.999){const a=lum(fg),b=lum(bg);return Math.round(100*(Math.max(a,b)+.05)/(Math.min(a,b)+.05))/100;}if(bg&&bg[3]>.001)return null;n=n.parentElement;}return null;
 }
 const labels=f instanceof HTMLInputElement?f.labels?.length??0:0;
 const text=all.map(e=>e.innerText||e.textContent||"").join(" | ").trim().replace(/\s+/g," ").slice(0,1200);
 const control=target instanceof HTMLInputElement?target:target.querySelector("input");
 return {text,targetText:(target.innerText||target.textContent||"").trim().replace(/\s+/g," ").slice(0,1200),count:all.length,minW:round(Math.min(...dim.map(d=>d.w))),minH:round(Math.min(...dim.map(d=>d.h))),maxW:round(Math.max(...dim.map(d=>d.w))),maxH:round(Math.max(...dim.map(d=>d.h))),maxParentOverflow:round(Math.max(...parentOverflow)),maxSiblingOverlap:round(overlap),fontPx:round(parseFloat(s.fontSize)),fontFamily:s.fontFamily,lineHeight:s.lineHeight,fontWeight:s.fontWeight,letterSpacing:s.letterSpacing,padding:s.padding,radius:s.borderRadius,color:s.color,bg:s.backgroundColor,contrastRatio:f.innerText?.trim()?contrast(f):null,contrastBasis:"computed solid opaque foreground/background only; null if gradient/transparency",gridTemplate:getComputedStyle(target).gridTemplateColumns,gap:getComputedStyle(target).gap,rect:{x:round(r.x),y:round(r.y),w:round(r.width),h:round(r.height)},dir:s.direction,ariaLabel:f.getAttribute("aria-label")||"",labelCount:labels,describedby:control?.getAttribute("aria-describedby")||"",scrollX:window.scrollX,scrollY:window.scrollY,documentWidth:document.documentElement.scrollWidth,innerWidth,innerHeight,ancestorScrolls:(()=>{const out=[];let n=target.parentElement;while(n){if(n.scrollTop||n.scrollLeft)out.push({tag:n.tagName,cls:n.className,top:Math.round(n.scrollTop),left:Math.round(n.scrollLeft)});n=n.parentElement;}return out;})()};
 },{selector:q.selector,measure:q.measure});
}
async function mark(p:any,q:Proposal){
 return p.evaluate(({selector,id}:any)=>{
 const old=document.querySelector('[data-audit-marker]');old?.remove();
 const es=[...document.querySelectorAll(selector)] as HTMLElement[];
 const e=es.find(x=>x.getBoundingClientRect().width>0&&x.getBoundingClientRect().height>0);if(!e)return;
 const r=e.getBoundingClientRect(),clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(n,b));
 const left=clamp(r.left,2,innerWidth-5),top=clamp(r.top,2,innerHeight-5),right=clamp(r.right,left+2,innerWidth-2),bottom=clamp(r.bottom,top+2,innerHeight-2);
 const dialog=e.closest("dialog[open]") as HTMLDialogElement|null,dr=dialog?.getBoundingClientRect();const marker=document.createElement("div");marker.setAttribute("data-audit-marker","true");marker.setAttribute("aria-hidden","true");Object.assign(marker.style,{position:dialog?"absolute":"fixed",pointerEvents:"none",zIndex:"2147483647",left:(left-(dr?.left||0))+"px",top:(top-(dr?.top||0))+"px",width:right-left+"px",height:bottom-top+"px",border:"2px solid #2e8b8b",borderRadius:"5px",boxSizing:"border-box"});
 const tag=document.createElement("span");tag.textContent=id;Object.assign(tag.style,{position:"absolute",direction:"ltr",left:"0",top:"0",transform:"translateY(-100%)",background:"#126262",color:"#fff",font:"bold 12px Arial,sans-serif",padding:"4px 7px",borderRadius:"4px",whiteSpace:"nowrap"});
 if(top<24){tag.style.transform="none";tag.style.top="2px"}marker.append(tag);(dialog||document.body).append(marker);
 },{selector:q.selector,id:q.id});
}
async function removeMark(p:any){await p.evaluate(()=>document.querySelector("[data-audit-marker]")?.remove());}
const viewNames=["home-day","home-reports","home-follow","home-follow-expanded","home-subjects","home-subjects-expanded","home-history","home-history-expanded","plan","plan-formats","chat","chat-meetings","chat-files","chat-search","exam","exam-details","exam-questions","exam-answer-review","exam-form","exam-file","exam-evidence","exam-library","exam-test","exam-ai","profile","profile-invalid","profile-time","profile-time-invalid","profile-resources","profile-review","service-rating","service-change","service-requests","finance","account","account-data","notices"];
try {
 // Broader exact 14-width survey, state variants and interaction checks. Screenshot pairs above are the approval evidence; no unverified element gets an ID.
 for(const w of widths) {
 const f=await fixture("active",w,height(w),{dark:process.env.UX_THEME==="dark"});try{
 for(const kind of viewNames){
 // Profile progression, validation and service forms are stateful: each view
 // uses an independent exact-viewport context; one retry is recorded, never hidden.
 if(kind.startsWith("profile")||kind.startsWith("service-")){
  const attempts:string[]=[];let passed=false;
  for(let n=0;n<2&&!passed;n++){
   const invalidFixture=await fixture("active",w,height(w),{dark:process.env.UX_THEME==="dark"});
   try{
    await view(invalidFixture.p,kind);const m=await snapshotMetrics(invalidFixture.p);
    if([320,390,820,1366].includes(w))await invalidFixture.p.screenshot({path:resolve(out,"candidate-"+kind+"-"+w+".png"),fullPage:true,animations:"disabled",timeout:6000});
    coverage.push({kind,width:w,height:height(w),scenario:"active",theme:process.env.UX_THEME??"light",state:"rendered",freshContext:true,attempt:n+1,previousAttemptErrors:attempts.slice(),overflow:m.documentWidth>w+1,controls:m.controls.length});
    passed=true;
   }catch(e){attempts.push(String(e).slice(0,600));}
   finally{coverage.push({width:w,scenario:"isolated-profile-or-service-state",unknown:invalidFixture.unknown,errors:invalidFixture.errors,blocked:invalidFixture.blocked});await invalidFixture.context.close();}
  }
  if(!passed)coverage.push({kind,width:w,height:height(w),scenario:"active",state:"not-rendered",freshContext:true,attempts,error:attempts.join(" | ")});
  continue;
 }
 try {if(await f.p.locator(".deskMenu:visible").count())await f.p.keyboard.press("Escape");await view(f.p,kind);const m=await snapshotMetrics(f.p);
 coverage.push({kind,width:w,height:height(w),scenario:"active",theme:process.env.UX_THEME??"light",state:"rendered",overflow:m.documentWidth>w+1,controls:m.controls.length,controlSizes:m.controls.map((c:any)=>({selector:c.selector,w:c.w,h:c.h,disabled:c.disabled,font:c.font,line:c.line,dir:c.dir})),smallTargets:m.controls.filter((c:any)=>!c.disabled&&(c.h<24||c.w<24)).length,flatContrastUnder45:m.smallTexts.filter((c:any)=>c.contrast!==null&&c.contrast<4.5&&parseFloat(c.font)<18).length});
 if([320,390,820,1366].includes(w))observations.push({kind,m});
 if(kind==="home-day"||([320,1366].includes(w)&&["home-reports","home-history","plan","chat","exam","exam-test","exam-answer-review","profile","service-requests","finance","account","account-data","notices"].includes(kind))){const path="candidate-"+kind+"-"+w+".png";await f.p.screenshot({path:resolve(out,path),fullPage:true,animations:"disabled",timeout:6000});coverage.at(-1).screenshot=path;}
 }catch(e){coverage.push({kind,width:w,height:height(w),scenario:"active",state:"not-rendered",error:String(e).slice(0,450)});}
 }
 }finally{coverage.push({width:w,scenario:"active",unknown:f.unknown,errors:f.errors,blocked:f.blocked});await f.context.close();}
 }
 // Compact 390 and desktop waiting/empty, dark theme and enlarged text. Synthetic API error and retry.
 for(const [w,scenario,extra] of [[390,"waiting",{}],[1366,"waiting",{}],[390,"active",{dark:true}],[390,"active",{zoom:true}],[844,"active",{}],[390,"active",{textScale:true}],[1280,"active",{textScale:true}]] as const){
 const h=w===844?390:height(w),f=await fixture(scenario,w,h,extra);try{for(const kind of ["home-day","home-reports","home-history","plan","chat","exam","profile","service-requests","finance"]){
  try{await view(f.p,kind);const m=await snapshotMetrics(f.p);coverage.push({kind,width:w,height:h,scenario,extra,state:"rendered",overflow:m.documentWidth>w+1,controls:m.controls.length,flatContrastUnder45:m.smallTexts.filter((c:any)=>c.contrast!==null&&c.contrast<4.5&&parseFloat(c.font)<18).length});if("dark" in extra||"zoom" in extra||"textScale" in extra)observations.push({kind,m});}
  catch(e){coverage.push({kind,width:w,height:h,scenario,extra,state:"not-rendered",error:String(e).slice(0,450)});}
 }}finally{coverage.push({width:w,scenario,extra,unknown:f.unknown,errors:f.errors,blocked:f.blocked});await f.context.close();}
 }
 // Keyboard, reduced motion and error affordances are exercised, never sent.
 for(const motion of [false,true]){const f=await fixture("active",390,844,{motion});try{
   await view(f.p,"home-day");const tab=f.p.locator(".homeTabs button").first();await tab.focus();await tab.press("ArrowLeft");const selected=f.p.locator(".homeTabs button[aria-selected=true]");assert.equal(await selected.innerText(),"گزارش‌ها");assert(await selected.evaluate((e:HTMLElement)=>e===document.activeElement));await selected.press("ArrowRight");
   const step=f.p.locator(".trackStep").first();await step.waitFor();const before=await step.locator(".trackArrow").evaluate((e:HTMLElement)=>({transition:getComputedStyle(e).transitionDuration,easing:getComputedStyle(e).transitionTimingFunction}));await step.focus();const focus=await step.evaluate((e:HTMLElement)=>({focused:document.activeElement===e,outline:getComputedStyle(e).outlineStyle,outlineWidth:getComputedStyle(e).outlineWidth,viewport:e.getBoundingClientRect().bottom>0&&e.getBoundingClientRect().top<innerHeight}));await step.click();interactions.push({case:"keyboard and motion",motion,tabNav:true,focus,before,expanded:await step.getAttribute("aria-expanded")});
 }catch(e){interactions.push({case:"keyboard and motion",motion,error:String(e)});}finally{coverage.push({scenario:"motion-"+motion,width:390,unknown:f.unknown,errors:f.errors,blocked:f.blocked});await f.context.close();}}
 {const f=await fixture("active",390);try{
  await view(f.p,"exam-form");await f.p.locator('[name=answers]').fill("1204");await f.p.locator('[name=key]').fill("12");const d=f.p.locator(".studentExamTools details").filter({has:f.p.locator('input[name=key]')});const err=await d.locator("[role=status]").innerText();await f.p.locator('[name=key]').fill("1234");await f.p.locator(".examExternalPreview").waitFor();const newText=await f.p.locator(".examExternalPreview").innerText();assert.equal(await f.p.locator('[name=confirmRule]').isChecked(),false);interactions.push({case:"exam key mismatch -> corrected preview",status:err,preview:newText,confirmationUnchecked:true});
  await view(f.p,"exam-test");const first=f.p.locator(".paperQuestion").first().locator("input[value=1]");await first.check();assert(await first.isChecked());await f.p.keyboard.press("Escape");await f.p.locator(".taskPage").waitFor({state:"detached"});interactions.push({case:"bank test select and cancel",verified:true,submitted:false});
 await view(f.p,"chat-search");assert.match(await f.p.locator(".thread").innerText(),/پیامی پیدا نشد/);interactions.push({case:"chat search empty result",verified:true});
  await view(f.p,"profile-invalid");assert(await f.p.locator('[name=grade][aria-invalid=true]').count()===1);interactions.push({case:"profile required field",focused:await f.p.locator('[name=grade]').evaluate((e:HTMLElement)=>document.activeElement===e),error:await f.p.locator(".profileError").innerText()});
  await view(f.p,"service-requests");assert(await f.p.getByRole("button",{name:"ثبت درخواست",exact:true}).isDisabled());interactions.push({case:"request submit disabled when blank",verified:true});
 }catch(e){interactions.push({case:"form interaction checks",error:String(e)});}finally{coverage.push({scenario:"interaction-fixture",width:390,unknown:f.unknown,errors:f.errors,blocked:f.blocked});await f.context.close();}}
 // Actual loading and read retry. No service request or student mutation.
 for(const state of ["loading","error"]){const f=await fixture("active",390,844,state==="loading"?{delay:"/api/study/"+student.student}:{fail:"/api/study/"+student.student});try{
  if(state==="loading"){await f.p.locator(".sk-panel").waitFor({timeout:800});coverage.push({kind:"home-loading",width:390,height:844,scenario:"delayed GET",state:"rendered",status:await f.p.locator(".sk-panel").getAttribute("role")});await f.p.locator(".homeTabs").waitFor();}
  else {await f.p.getByText("پرونده بارگذاری نشد",{exact:true}).waitFor();const beforeText=await f.p.locator("main").innerText();await f.p.getByRole("button",{name:/تلاش/}).filter({visible:true}).first().click();await f.p.locator(".homeTabs").waitFor();coverage.push({kind:"home-error-recovery",width:390,height:844,scenario:"503 then GET success",state:"rendered",beforeText,recovered:true});}
 }catch(e){coverage.push({kind:"home-"+state,width:390,height:844,scenario:state,state:"not-rendered",error:String(e).slice(0,450)});}finally{coverage.push({width:390,scenario:state,unknown:f.unknown,errors:f.errors,blocked:f.blocked});await f.context.close();}}
}finally{
 await browser.close();
 await writeFile(resolve(out,"registry.json"),JSON.stringify(registry,null,2));
 await writeFile(resolve(out,"coverage.json"),JSON.stringify({base:process.env.CANDIDATE_SHA??"unknown",widths,coverage,interactions,compositions,proposalFailures},null,2));
 await writeFile(resolve(out,"observations.json"),JSON.stringify(observations,null,2));
 const pass=coverage.filter(x=>x.state==="rendered"),fail=coverage.filter(x=>x.state==="not-rendered");
 const tokenInventory:any={};
 for(const {kind,m} of observations){const bucket=tokenInventory[kind]??={fontSizes:{},lineHeights:{},borderRadii:{},padding:{},transitionDurations:{}};for(const c of [...m.controls,...m.smallTexts]){for(const [prop,dict] of [["font","fontSizes"],["line","lineHeights"],["radius","borderRadii"],["padding","padding"],["transition","transitionDurations"]] as const){if(c[prop]){bucket[dict][c[prop]]=(bucket[dict][c[prop]]||0)+1;}}}}
 await writeFile(resolve(out,"student-token-inventory.json"),JSON.stringify(tokenInventory,null,2));
 await writeFile(resolve(out,"report.md"),"# Actual candidate student UX survey\nNo preview CSS/DOM changes. Synthetic fixture responses only. Text-size diagnostic is separate.");
}
console.log("FINAL_REGISTRY",JSON.stringify(registry.map(({id,page,component,viewport,measurements})=>({id,page,component,viewport,current:measurements.current,proposed:measurements.proposed}))));
console.log("FINAL_COVERAGE",JSON.stringify({rendered:coverage.filter(x=>x.state==="rendered").length,failed:coverage.filter(x=>x.state==="not-rendered"),errors:coverage.filter(x=>x.errors?.length||x.unknown?.length||x.blocked?.length),proposalFailures}));

const regressions=coverage.filter(x=>x.errors?.length||x.unknown?.length||x.blocked?.length||x.overflow===true&&!x.extra?.textScale||x.state==="not-rendered");if(regressions.length)throw Error("Student candidate regressions: "+JSON.stringify(regressions).slice(0,6000));
