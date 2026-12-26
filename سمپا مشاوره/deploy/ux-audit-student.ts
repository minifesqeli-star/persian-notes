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
const proposals:Proposal[]=[
{id:"UX-100",page:"خانه / مسیر روز",component:"پنجره ثبت گزارش فعالیت؛ تعداد نزده",kind:"home-day",width:390,selector:".activityReport small[role=status]",setup:"partial-report",
dom:`const e=document.querySelector('.activityReport small[role=status]');e.textContent='برای محاسبهٔ تعداد نزده، هر دو مقدار درست و غلط را وارد کن.';`,
description:"وقتی فقط تعداد درست یا غلط تکمیل شده، نمایش تعداد نزده فرض می‌کند مقدار دیگر صفر است. مثال آزمایشی: ۱۰ کل، ۳ درست، غلط نامعلوم؛ عبارت ۷ تست نزده قابل استناد نیست.",
reason:"به جای نمایش نتیجهٔ نامعلوم، راهنمای تکمیل دو مقدار نشان داده شود. صفر واردشده با فیلد خالی تفاوت دارد؛ محاسبهٔ نزده فقط با هر دو مقدار معتبر. هیچ تغییر در منطق ثبت یا دادهٔ ذخیره‌شده ایجاد نشده است؛ نسخهٔ پیشنهادی فقط نمای همین حالت را شبیه‌سازی می‌کند.",
reference:wcag("labels-or-instructions")+" | "+gov,priority:"P1",complexity:"متوسط (منطق شرطی نمایش)",risk:"متوسط؛ مرور تمام کاربردهای correct/wrong در Desk و Progress پیش از اجرا. نباید دادهٔ ناقص به صفر تبدیل شود.",files:[src+"Focus.tsx",src+"Desk.tsx",src+"Progress.tsx"],dependencies:[],
verify:(a,b)=>a.text.includes("۷ تست نزده")&&b.text.includes("هر دو مقدار")},
{id:"UX-101",page:"خانه / درس‌ها / روند ۶۰روزه",component:"شبکهٔ قابل انتخاب روزها",kind:"home-subjects-expanded",width:320,selector:".studyTrendBlocks",measure:".studyTrendCell",css:`@media(max-width:430px){.studyHome .reportDesk--student .studyTrend .studyTrendBlocks{grid-template-columns:repeat(8,minmax(0,1fr));gap:5px}.desk .reportDesk--student .studyTrendBlocks button.studyTrendCell{min-height:24px;border-radius:4px}}`,
description:"در صفحه باریک، ۶۰ خانهٔ تعاملی با تعداد ستون بالا کوچک می‌شوند و فاصلهٔ انتخاب روزها محدود می‌شود.",
reason:"در موبایل باریک شبکه به ۸ ستون با فاصلهٔ ۵ پیکسل برسد؛ تمام ۶۰ روز، ترتیب RTL و تمایز بدون گزارش/صفر/مثبت حفظ می‌شود. کلیدهای جهت‌نما از تعداد ستون واقعی استفاده می‌کنند. هشت ستون، تعداد ردیف‌ها و ارتفاع قابل پیمایش را نسبت به طرح هفت‌ستونی کمتر نگه می‌دارد. حد WCAG در حالت بدون استثنا ۲۴px است؛ این پیشنهاد کیفیت هدف لمسی را بهتر می‌کند و ادعای نقض قطعی با وجود استثنای فاصله ندارد.",
reference:wcag("target-size-minimum")+" | "+apple,priority:"P2",complexity:"کم (CSS محلی و آزمون ناوبری)",risk:"کم؛ ارتفاع نمودار افزایش می‌یابد، کل ۶۰ روز باید باقی بماند.",files:[src+"studyTrend.css",src+"Progress.tsx"],dependencies:[],
verify:(a,b)=>a.minW<24&&b.minW>=24&&b.minH>=24&&a.count===60&&b.count===60},
{id:"UX-102",page:"خانه / گزارش‌ها",component:"نام روزهای نمودار هفتگی",kind:"home-reports",width:320,selector:".studyPlot",measure:".studyPlot button b",css:`@media(max-width:430px){.desk .reportDesk--student .studyPlot button b{font-size:12px;line-height:1.55;letter-spacing:normal;max-width:100%;min-width:0;white-space:normal;text-align:center}.desk .reportDesk--student .studyPlot button{letter-spacing:normal}} @media(max-width:359px){.desk .reportDesk--student .studyPlot{margin-inline:-12px}.desk .reportDesk--student .studyPlot button b{font-size:11.5px}}`,
description:"برچسب‌های فارسی روزهای نمودار در موبایل بسیار ریز و فشرده‌اند؛ تراکم اجباری اعداد نباید خواندن نام روز را سخت کند.",
reason:"فقط نام روز با اندازهٔ ۱۱٫۵px در ۳۲۰ و ۱۲px در نماهای پهن‌تر، فاصلهٔ طبیعی حروف و کمی بازتر شدن سطح داخلی نمودار در موبایل بسیار باریک، بدون تغییر داده و تعداد ۷ ستون. اندازه پیشنهاد خوانایی است، نه حداقل الزامی WCAG.",
reference:rtl+" | "+wcag("resize-text"),priority:"P2",complexity:"کم",risk:"کم؛ در ۳۲۰px کنترل شکست متن و عدم ایجاد اسکرول افقی ضروری است.",files:[src+"coachFlow.css",src+"ReportDesk.tsx"],dependencies:[],
verify:(a,b)=>a.fontPx<11.5&&b.fontPx>=11.5&&b.documentWidth<=321&&a.count===7&&b.count===7&&b.maxParentOverflow<=1&&b.maxSiblingOverlap<=1},
{id:"UX-103",page:"برنامه",component:"منوی دریافت فایل‌های برنامه",kind:"plan",width:390,selector:".deliveryFormats > summary",dom:`const e=document.querySelector('.deliveryFormats > summary');for(const n of e.childNodes){if(n.nodeType===3&&n.textContent.includes('فرمت‌های دیگر'))n.textContent='دانلود با فرمت‌های دیگر';}`,
description:"عنوان «فرمت‌های دیگر» بدون فعل دقیق، ماهیت عمل را نسبت به دکمهٔ PDF مبهم می‌گذارد.",
reason:"عنوان واضح «دانلود با فرمت‌های دیگر» همان disclosure و ساختار را حفظ می‌کند. مسیر یا فرمت جدیدی وعده داده نمی‌شود؛ دکمهٔ اصلی PDF بدون تغییر.",
reference:"https://developer.apple.com/design/human-interface-guidelines/buttons",priority:"P3",complexity:"کم (متن)",risk:"کم؛ باز و بسته شدن واقعی و عدم شکست نامناسب متن بررسی شود.",files:[src+"Desk.tsx"],dependencies:[],
verify:(a,b)=>a.text==="فرمت‌های دیگر"&&b.text==="دانلود با فرمت‌های دیگر"},
{id:"UX-104",page:"خانه / تاریخچه",component:"زیرعنوان شمارش فعالیت‌های هر روز",kind:"home-history",width:320,selector:".archiveDay",measure:".archiveDayCount small",css:`@media(max-width:430px){.studyHome .reportDesk--student .archiveDayCount small{font-size:12px;line-height:1.6;white-space:normal;text-align:center}.studyHome .reportDesk--student .archiveDayCount{white-space:normal;min-width:54px}}`,
description:"برچسب تعداد فعالیتِ انجام‌شده در روزهای تاریخچه کوچک و نسبت به تاریخ کم‌خواناست.",
reason:"تقویت خوانایی زیرنویس به ۱۲px، فاصله طبیعی و شکست خط مجاز؛ همان شمارش و نقش تاریخچه حین مرور. تغییر فقط تایپوگرافی.",
reference:rtl+" | "+wcag("resize-text"),priority:"P2",complexity:"کم",risk:"کم؛ ارتفاع ردیف ممکن است کمی بیشتر شود، تاریخ و شمارنده نباید هم‌پوشانی کنند.",files:[src+"studyHome.css",src+"Desk.tsx"],dependencies:[],
verify:(a,b)=>a.fontPx<12&&b.fontPx>=12&&b.documentWidth<=321},
{id:"UX-105",page:"آزمون / فایل کارنامه",component:"فیلد انتخاب فایل",kind:"exam-file",width:390,selector:".studentExamTools input[type=file]",measure:".studentExamTools input[type=file]",dom:`const input=document.querySelector('.studentExamTools input[type=file]');input.id='audit-exam-report-file';const label=document.createElement('label');label.htmlFor=input.id;label.textContent='انتخاب فایل کارنامه';const hint=document.createElement('small');hint.id='audit-exam-file-hint';hint.textContent='PDF، JPEG یا PNG؛ حداکثر ۵ مگابایت';label.style.display='block';label.style.marginBlockEnd='4px';hint.style.color='var(--muted)';hint.style.display='block';input.before(label,hint);input.setAttribute('aria-describedby',hint.id);`,
description:"فیلد فایل کارنامه بدون label صریح است و پیش از انتخاب، نوع و حجم مجاز مشخص نیست. در کد محدودیت ۵MiB و فرمت JPEG/PNG/PDF وجود دارد.",
reason:"عنوان قابل مشاهده و رابطهٔ label/input با راهنمای کوتاه دقیق. نوع/حجم از محدودیت واقعی استخراج شده، نه پیشنهاد سیاست جدید؛ هیچ فایل انتخاب/ارسال نمی‌شود.",
reference:wcag("labels-or-instructions")+" | "+wcag("name-role-value")+" | https://design-system.service.gov.uk/components/file-upload/",priority:"P1",complexity:"کم",risk:"کم؛ رفتار native file chooser، accept و محدودیت فعلی بدون تغییر.",files:[src+"Exams.tsx",src+"examStudent.css"],dependencies:[],
verify:(a,b)=>a.labelCount===0&&b.labelCount>=1&&b.describedby==="audit-exam-file-hint"},
{id:"UX-106",page:"آزمون / ثبت پاسخ‌نامه و کلید",component:"برچسب کلید پاسخ",kind:"exam-form",width:390,selector:".studentExamTools label:has(input[name=key])",dom:`const e=document.querySelector('.studentExamTools label:has(input[name=key])');for(const n of e.childNodes){if(n.nodeType===3&&n.textContent.includes('کلید صحیح'))n.textContent='کلید پاسخ‌نامه (۱ تا ۴)';}`,
description:"عنوان «کلید صحیح» می‌تواند این برداشت را ایجاد کند که سامانه، رسمی بودن یا درست بودن کلید واردشده را تأیید کرده است؛ در فرم فقط دادهٔ واردشده مبنای محاسبه است.",
reason:"نام‌گذاری به‌صورت «کلید پاسخ‌نامه (۱ تا ۴)» با منشأ داده سازگار است. متن قاعده نمره منفی، داده‌ها، محدودیت‌ها و تأیید کاربر حفظ می‌شوند؛ هیچ افزایش اعتبار کلید یا تغییر نمره.",
reference:wcag("labels-or-instructions")+" | "+gov,priority:"P2",complexity:"کم (متن)",risk:"کم؛ کنترل هم‌خوانی با سایر متن‌های منشأ داده و ابزار تحلیل.",files:[src+"Exams.tsx"],dependencies:[],
verify:(a,b)=>a.text.includes("کلید صحیح")&&b.text.includes("کلید پاسخ‌نامه")},
{id:"UX-107",page:"پرونده / اطلاعات پایه",component:"برچسب فیلدهای الزامی پایه و هدف",kind:"profile",width:390,selector:".profileForm form",measure:".profileForm label:has(input[required])",dom:`for(const name of ['grade','goal']){const el=document.querySelector('.profileForm [name='+name+']');if(el?.required){const label=el.closest('label');for(const n of label.childNodes){if(n.nodeType===3&&n.textContent.trim())n.textContent=n.textContent.trim()+' (الزامی)';}}}`,
description:"در مرحلهٔ اول، مدرسه و معدل صریحاً اختیاری‌اند، ولی پایه و هدف فقط در اعتبارسنجی required هستند و الزام آنها روی برچسب نشان داده نمی‌شود.",
reason:"افزودن «(الزامی)» فقط به دو عنوان واقعاً required. راهنما و نمونه‌های placeholder باقی می‌مانند؛ ترتیب یا شرط برنامه/خرید تغییر نمی‌کند.",
reference:wcag("labels-or-instructions")+" | "+gov,priority:"P2",complexity:"کم",risk:"کم؛ شاخه تکمیل پرونده پس از خرید باید جدا بررسی شود.",files:[src+"Profile.tsx"],dependencies:[],
verify:(a,b)=>a.count===2&&b.count===2&&!a.text.includes("الزامی")&&b.text.includes("الزامی")},
{id:"UX-108",page:"پرونده / رضایت",component:"معنی امتیاز انتخاب‌شده",kind:"service-rating",width:390,selector:".serviceRating",setup:"rating-four",dom:`const scale=document.querySelector('.serviceRatingScale');const selected=document.querySelector('.serviceRatingOption input:checked');const labels=['کاملاً ناراضی','ناراضی','متوسط','راضی','کاملاً راضی'];const desc=document.createElement('small');desc.textContent='انتخاب: '+labels[Number(selected.value)-1];desc.style.color='var(--accent)';desc.style.fontWeight='700';scale.insertBefore(desc,scale.lastChild);`,
description:"بعد از انتخاب عدد ۴ در مقیاس پنج‌تایی، متن معنای «راضی» فقط در برچسب پنهان برای فناوری کمکی وجود دارد؛ کاربر بینایی معمولی تنها عدد و دو قطب را می‌بیند.",
reason:"در همان ردیف راهنمای دو قطب، معنی گزینهٔ انتخاب‌شده نیز نمایش داده شود. عدد، انتخاب رادیویی و عمل ثبت بدون تغییر؛ در حالت بدون انتخاب متن اضافه لازم نیست.",
reference:"https://m3.material.io/foundations/designing/structure",priority:"P2",complexity:"کم (نمایش وابسته به state)",risk:"کم؛ حفظ برچسب‌های دسترسی‌پذیر و عدم ارسال امتیاز خودکار.",files:[src+"StudentServiceViews.tsx",src+"studentServiceViews.css"],dependencies:[],
verify:(a,b)=>!a.text.includes("انتخاب: راضی")&&b.text.includes("انتخاب: راضی")},
{id:"UX-109",page:"پرونده / درخواست‌های من",component:"راهنمای حریم خصوصی توضیحات درخواست",kind:"service-requests",width:390,selector:".studentServiceForm label:has(textarea[name=reason])",dom:`const ta=document.querySelector('#student-service-requests textarea[name=reason]');const id='audit-request-safe-hint';const hint=document.createElement('small');hint.id=id;hint.textContent='رمز عبور، کد ورود و مدارک حساس را در این قسمت نفرست.';hint.style.color='var(--muted)';hint.style.fontWeight='400';ta.before(hint);ta.setAttribute('aria-describedby',id);`,
description:"فیلد توضیحات فرم درخواست اطلاعات حساب و حذف اطلاعات، راهنمای عدم ورود رمز، کد ورود یا مدارک حساس ندارد؛ همان سرویس در منوی حساب این هشدار را دارد.",
reason:"یک راهنمای کوتاه نزدیک فیلد، با ارتباط aria-describedby و حفظ placeholder فعلی. از ارسال غیرضروری اطلاعات حساس پیشگیری می‌کند؛ تغییری در پردازش یا ادعای قانونی ایجاد نمی‌شود.",
reference:wcag("labels-or-instructions")+" | "+gov,priority:"P1",complexity:"کم",risk:"کم؛ تأیید عبارت با سیاست حریم خصوصی و عدم حذف راهنمای فعلی.",files:[src+"StudentServiceViews.tsx",src+"studentServiceViews.css"],dependencies:[],
verify:(a,b)=>!a.text.includes("رمز عبور")&&b.text.includes("رمز عبور")},
{id:"UX-110",page:"گفت‌وگو",component:"چیپ پاسخ به پیام / لغو",kind:"chat",width:390,selector:".chatReplyChip",setup:"chat-reply",dom:`const e=document.querySelector('.chatReplyChip');const first=e.firstElementChild;first.textContent='لغو';first.style.fontSize='12px';first.style.fontWeight='700';first.style.flexShrink='0';first.style.borderInlineEnd='1px solid var(--line)';first.style.paddingInlineEnd='8px';e.setAttribute('aria-label','لغو '+e.lastElementChild.textContent.trim());`,
description:"چیپ پاسخ‌دادن با ضربدر کوچک، همان اکشن حذف پاسخ را اجرا می‌کند، اما نام قابل‌دسترس فعلی فقط متن «پاسخ به …» است و عمل لغو را معرفی نمی‌کند.",
reason:"تبدیل نشانه به متن کوتاه «لغو» در همان چیپ (کنار «پاسخ به…») همراه با نام دسترس‌پذیر صریح. متن پیام اصلی، ساختار، دکمه و عمل لغو حفظ می‌شود؛ بدون ارسال پیام.",
reference:wcag("name-role-value")+" | "+apple,priority:"P1",complexity:"کم",risk:"کم؛ کنترل عرض پیش‌نمایش، بازگشت focus و عدم قطع رشته پاسخ در RTL؛ اعمال به نسخه مشاور نیازمند بررسی جداگانه است.",files:[src+"Desk.tsx",src+"coachFlow.css"],dependencies:[],
verify:(a,b)=>a.text.includes("پاسخ به")&&!a.text.includes("لغو پاسخ")&&b.text.startsWith("لغو پاسخ به")&&b.ariaLabel.includes("لغو پاسخ")},
{id:"UX-111",page:"خانه / گزارش‌ها",component:"برچسب‌های سه شاخص مرور هفته",kind:"home-reports",width:320,selector:".studyStats",measure:".studyStats button small",css:`@media(max-width:359px){.desk .reportDesk--student .studyStats small{font-size:12px;line-height:1.55;letter-spacing:normal;white-space:normal;overflow-wrap:normal}}`,
description:"زیرعنوان‌های سه شاخص بالای گزارش‌ها در موبایل باریک باید با مقدار عددی خوانا و متوازن باشند؛ کوچک‌کردن متن زمینهٔ فهم شاخص را کم می‌کند.",
reason:"افزایش فقط برچسب‌های سه شاخص به ۱۲px با فاصله طبیعی و شکست خط؛ عدد، آیکون، دکمه و پیوند هر شاخص تغییر نمی‌کنند. پیشنهاد تایپوگرافی است نه ادعای حداقل قانونی.",
reference:rtl+" | "+wcag("resize-text"),priority:"P2",complexity:"کم",risk:"کم؛ سه شاخص باید در یک ردیف بمانند و خوانایی در ۳۲۰px احراز شود.",files:[src+"studyHome.css",src+"Desk.tsx"],dependencies:[],
verify:(a,b)=>a.fontPx<12&&b.fontPx>=12&&a.count===3&&b.count===3&&b.documentWidth<=321&&b.maxParentOverflow<=1&&b.maxSiblingOverlap<=1},
{id:"UX-112",page:"خانه / درس‌ها",component:"دقت پاسخ‌های ثبت‌شده برای درس با اطلاعات ناقص",kind:"home-subjects",width:390,scenario:"partial",selector:".subjectAccuracyMetric",dom:`const e=document.querySelector('.subjectAccuracyMetric');e.querySelector('dt').textContent='دقت پاسخ‌ها';e.querySelector('dd').textContent='اطلاعات ناقص';`,
description:"در fixture دارای ۱۰ تست، ۳ پاسخ درست و تعداد غلط ثبت‌نشده، شاخص دقت ممکن است ۱۰۰٪ محاسبه و نشان داده شود؛ زیرا مقدار ثبت‌نشده به‌صورت صفر فرض می‌شود.",
reason:"در این حالت واقعی دادهٔ ناکامل، درصد معتبر در دست نداریم؛ به‌جای عدد، «اطلاعات ناقص» نمایش داده شود. برای نمونه‌های دارای چند گزارش، معیار محاسبه فقط زوج‌های کامل و منشأ/پوشش روشن باشد یا درصد نامشخص بماند. نمایش پیشنهادی محاسبه یا ذخیرهٔ داده را تغییر نداده است.",
reference:"https://m3.material.io/foundations/designing/structure | "+wcag("labels-or-instructions"),priority:"P1",complexity:"متوسط (منطق محاسبه و نمایش، تست دادهٔ ناقص)",risk:"متوسط؛ نباید گزارش بدون پاسخ کامل را به صفر یا ۱۰۰٪ تبدیل کرد. بررسی مستقل دادهٔ صحیح/غلط/نزده و پوشش گزارش‌ها ضروری است. مرتبط با UX-100 و UX-113، بدون وابستگی اجباری برای تأیید.",files:[src+"Progress.tsx"],dependencies:[],
verify:(a,b)=>a.text.includes("۱۰۰٪")&&b.text.includes("اطلاعات ناقص")&&!b.text.includes("۱۰۰٪")},
{id:"UX-113",page:"خانه / مسیر روز",component:"جزئیات گزارش ثبت‌شده با شمارش ناقص",kind:"home-day",width:390,scenario:"partial",setup:"partial-detail",selector:".trackDetail > p",dom:`const e=document.querySelector('.trackDetail > p');e.textContent=e.textContent.replace(/درست ۳، غلط ۰، نزده ۷/,'درست ۳؛ غلط و نزده ثبت نشده‌اند.');`,
description:"در یک گزارش مصنوعی با ۱۰ تست و ۳ درست، تعداد غلط ثبت نشده؛ جزئیات فعالیت فعلی «درست ۳، غلط ۰، نزده ۷» را به‌عنوان دادهٔ قطعی نشان می‌دهد.",
reason:"فقط مقدار موجود (۳ درست) را نگه دار؛ دو مقدار فاقد اطلاعات با عبارت «غلط و نزده ثبت نشده‌اند» از دادهٔ واقعی جدا شوند. اگر یکی از شمارش‌ها صریحاً صفر ثبت شده، همان صفر باید نمایش داده شود. اثر فقط در نمایش این حالت است؛ هیچ گزارش تغییر نکرده است.",
reference:"https://m3.material.io/foundations/designing/structure | "+wcag("labels-or-instructions"),priority:"P1",complexity:"متوسط (نمایش شرطی و تست)",risk:"متوسط؛ مرور همه نمایش‌های گزارش ناقص؛ نه بازنویسی دادهٔ قبلی و نه حدس صفر. مرتبط با UX-100 و UX-112، بدون وابستگی اجباری برای تأیید.",files:[src+"Desk.tsx",src+"Focus.tsx"],dependencies:[],
verify:(a,b)=>a.text.includes("درست ۳، غلط ۰، نزده ۷")&&b.text.includes("غلط و نزده ثبت نشده‌اند")},
{id:"UX-114",page:"پرونده / اطلاعات پایه",component:"عرض کارت و فرم پرونده در موبایل",kind:"profile",width:390,selector:".profileForm",measure:".profileForm > form",css:`@media(max-width:600px){.studentProfileWorkspace > .profileForm.panel:not(:has(.purchaseProfileStatus)){width:100%;min-width:0;box-sizing:border-box;}}`,
description:"در صفحه ۳۹۰px فرم پرونده با عرض واقعی ۲۲۸px در مرکز قرار می‌گیرد و دو حاشیهٔ حدود ۸۱px دارد؛ فضای ورودی و خط خواندن بی‌دلیل محدود شده، درحالی‌که صفحات خدمات از عرض بیشتری بهره می‌برند. علت محتمل: margin:auto و عرض ذاتی کارت در CSS عمومی.",
reason:"عرض کارت فقط در موبایل به اندازهٔ فضای موجود برسد، با حفظ max-width فعلی، padding و سبک فرم. ترتیب، تعداد فیلد، مرحله‌ها، تایپوگرافی، اعتبارسنجی و CTA فعلی بدون تغییر می‌مانند. مسیر خرید مستقل از این پیش‌نمایش است.",
reference:"https://design-system.service.gov.uk/components/text-input/ | "+wcag("reflow"),priority:"P2",complexity:"کم (CSS محلی و بازبینی مراحل)",risk:"کم تا متوسط؛ بررسی مراحل ۲ تا ۴، حالت‌های بلند/خطا، عرض‌های ۳۲۰ تا ۶۰۰، و شاخهٔ تکمیل پرونده پس از خرید به‌صورت جداگانه. وابستگی به UX-107 ندارد.",files:[src+"profile.css",src+"experience.css",src+"Profile.tsx"],dependencies:[],
verify:(a,b)=>a.minW<260&&b.minW>=a.minW+40&&b.documentWidth<=391&&b.maxParentOverflow<=1},
];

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
async function renderProposal(q:Proposal){
 const f=await fixture(q.scenario||"active",q.width);const p=f.p;
 let before:any,after:any;
 try{
 await setup(p,q);
 const target=p.locator(q.selector).filter({visible:true}).first();
 await target.waitFor();
 // Fixed viewport and scroll offset on both images. Scroll the same element once before the capture.
 await target.evaluate((e:HTMLElement)=>e.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"}));
 await p.waitForTimeout(120);
 before=await measure(p,q);
 const preScroll=await p.evaluate(()=>({x:scrollX,y:scrollY,scrolls:[...document.querySelectorAll("*")].filter((e:any)=>e.scrollTop!==0).map((e:any)=>({e:e,top:e.scrollTop})).length}));
 await mark(p,q);
 const beforeImage=q.id+"-before.png",afterImage=q.id+"-after.png",fullBefore=q.id+"-full-before.png";
 await p.screenshot({path:resolve(out,beforeImage),animations:"disabled",timeout:6000});await removeMark(p);
 await p.screenshot({path:resolve(out,fullBefore),fullPage:true,animations:"disabled",timeout:6000});await p.evaluate(({x,y}:any)=>window.scrollTo(x,y),preScroll);
 if(q.css)await p.addStyleTag({content:q.css});
 if(q.dom)await p.evaluate(q.dom);
 await p.evaluate(({x,y}:any)=>window.scrollTo(x,y),preScroll);
 await p.waitForTimeout(120);
 after=await measure(p,q);
 assert.equal(before.innerWidth,after.innerWidth);assert.equal(before.innerHeight,after.innerHeight);
 assert(Math.abs(before.scrollY-after.scrollY)<=2,"Viewport scroll changed");
 assert.deepEqual(before.ancestorScrolls,after.ancestorScrolls,"Nested scroll offsets changed");
 assert(q.verify(before,after),"Proposal evidence condition not met");
 assert(after.documentWidth<=before.documentWidth+1,"Proposal worsened document overflow");
 await mark(p,q);
 await p.screenshot({path:resolve(out,afterImage),animations:"disabled",timeout:6000});await removeMark(p);
 // Also produce full page after / visible drawer after to represent actual composition.
 await p.evaluate(()=>window.scrollTo(0,0));const fullImage=q.id+"-full-after.png";
 await p.screenshot({path:resolve(out,fullImage),fullPage:true,animations:"disabled",timeout:6000});
 // Verify key interactions after isolated proposal without performing a network write.
 if(q.id==="UX-101"){
 const c=p.locator('.studyTrendCell[data-day="0"]');await c.focus();const cols=await p.locator('.studyTrendBlocks').evaluate((e:HTMLElement)=>getComputedStyle(e).gridTemplateColumns.split(" ").length);await c.press("ArrowDown");assert.equal(await p.locator('.studyTrendCell[data-selected="true"]').getAttribute("data-day"),String(cols));interactions.push({id:q.id,check:"ArrowDown honors current grid columns",cols});
 }
 if(q.id==="UX-103"){await target.focus();await target.press("Enter");assert(await p.locator(".deliveryFormats").evaluate((e:HTMLDetailsElement)=>e.open));interactions.push({id:q.id,check:"Disclosure can be operated with keyboard"});}
 if(q.id==="UX-105"){assert.equal(await p.getByLabel("انتخاب فایل کارنامه").count(),1);interactions.push({id:q.id,check:"Visible file label matches accessible control; accept preserved"});}
 if(q.id==="UX-110"){await target.click();assert.equal(await p.locator(".chatReplyChip").count(),0);interactions.push({id:q.id,check:"Cancel reply remains functional without sending"});}
 if(q.id==="UX-108"){assert.equal(await p.locator('#student-service-rating input[value="4"]').isChecked(),true);interactions.push({id:q.id,check:"Selected rating unchanged; no submission"});}
 assert.deepEqual(f.errors,[]);assert.deepEqual(f.unknown,[]);assert.deepEqual(f.blocked,[]);
 registry.push({id:q.id,page:q.page,component:q.component,viewport:{width:q.width,height:height(q.width)},beforeImage,afterImage,fullBefore,fullImage,description:q.description,reason:q.reason,reference:q.reference,measurements:{current:before,proposed:after,scrollMatched:true,scope:"isolated HTML/CSS/DOM preview"},priority:q.priority,complexity:q.complexity,risk:q.risk,files:q.files,dependencies:q.dependencies,selector:q.selector,measurementSelector:q.measure||q.selector,previewPatch:{css:q.css??null,dom:q.dom??null,setup:q.setup??null,scenario:q.scenario??"active"},scope:"student context only; isolated proposal, shared coach/public components require separate review",status:"Pending Owner Approval"});
 console.log("VERIFIED_PROPOSAL",JSON.stringify({id:q.id,before,after}));
 }catch(e){for(const suffix of ["-before.png","-after.png","-full-before.png","-full-after.png"])await import("node:fs/promises").then(fs=>fs.rm(resolve(out,q.id+suffix),{force:true}));proposalFailures.push({id:q.id,kind:q.kind,width:q.width,error:String(e),before,after,unknown:f.unknown,errors:f.errors,blocked:f.blocked});console.log("PROPOSAL_NOT_VERIFIED",JSON.stringify(proposalFailures.at(-1)));}
 finally{await f.context.close();}
}
const widthsExtra=[320,390,820,1366];
const viewNames=["home-day","home-reports","home-follow","home-follow-expanded","home-subjects","home-subjects-expanded","home-history","home-history-expanded","plan","plan-formats","chat","chat-meetings","chat-files","chat-search","exam","exam-details","exam-questions","exam-answer-review","exam-form","exam-file","exam-evidence","exam-library","exam-test","exam-ai","profile","profile-invalid","profile-time","profile-time-invalid","profile-resources","profile-review","service-rating","service-change","service-requests","finance","account","account-data","notices"];
try {
 for(const q of proposals)await renderProposal(q);
 // Representative breakpoint regression checks for each actual isolated proposal.
 for(const item of registry){const q=proposals.find(x=>x.id===item.id)!;item.validation=[];
 const sizes=q.css?(q.id==="UX-111"?[360,390,820]:[360,390,430,820]):[320,820,1366];
 for(const w of sizes.filter(w=>w!==q.width)){
  const f=await fixture(q.scenario||"active",w);try{
   await setup(f.p,q);const a=await measure(f.p,q);
   if(q.css)await f.p.addStyleTag({content:q.css});if(q.dom)await f.p.evaluate(q.dom);
   const b=await measure(f.p,q);assert(b.documentWidth<=a.documentWidth+1);
   if(q.id==="UX-101"&&w<=430)assert(b.minW>=24&&b.minH>=24&&b.count===60);
   else if(q.id==="UX-102"&&w<=430)assert(b.fontPx>=11.5&&b.maxParentOverflow<=1&&b.maxSiblingOverlap<=1);
   else if(q.id==="UX-104"&&w<=430)assert(b.fontPx>=12);
   else if(q.id==="UX-114"&&w<=600)assert(b.minW>=a.minW&&b.documentWidth<=w+1);
   else if(q.id==="UX-114")assert.equal(a.minW,b.minW);
   else if(q.dom)assert(q.verify(a,b));
   else if(q.css)assert.equal(a.fontPx,b.fontPx);
   assert.deepEqual(f.errors,[]);assert.deepEqual(f.unknown,[]);assert.deepEqual(f.blocked,[]);
   item.validation.push({width:w,height:height(w),status:"verified",before:{minW:a.minW,minH:a.minH,fontPx:a.fontPx,documentWidth:a.documentWidth,text:a.text,maxParentOverflow:a.maxParentOverflow,maxSiblingOverlap:a.maxSiblingOverlap},after:{minW:b.minW,minH:b.minH,fontPx:b.fontPx,documentWidth:b.documentWidth,text:b.text,maxParentOverflow:b.maxParentOverflow,maxSiblingOverlap:b.maxSiblingOverlap}});
  }catch(e){item.validation.push({width:w,height:height(w),status:"not-verified",error:String(e),unknown:f.unknown,errors:f.errors,blocked:f.blocked});}
  finally{await f.context.close();}
 }
 console.log("ADDITIONAL_VALIDATION",JSON.stringify({id:item.id,validation:item.validation}));
 }

if(["UX-105","UX-106"].every(id=>registry.some(q=>q.id===id))){
 const f=await fixture("active",390);try{
  await view(f.p,"exam-form");await f.p.locator("details").filter({hasText:"فایل کارنامه •"}).first().locator(":scope > summary").click();await f.p.evaluate(()=>window.scrollTo(0,0));
  const before="exam-composite-UX-105-106-before.png",after="exam-composite-UX-105-106-after.png";
  await f.p.screenshot({path:resolve(out,before),fullPage:true,animations:"disabled"});
  for(const q of proposals.filter(q=>["UX-105","UX-106"].includes(q.id))){if(q.dom)await f.p.evaluate(q.dom);if(q.css)await f.p.addStyleTag({content:q.css});}
  await f.p.evaluate(()=>window.scrollTo(0,0));await f.p.screenshot({path:resolve(out,after),fullPage:true,animations:"disabled"});
  assert.deepEqual(f.errors,[]);assert.deepEqual(f.unknown,[]);assert.deepEqual(f.blocked,[]);
  compositions.push({page:"آزمون / ابزارها",ids:["UX-105","UX-106"],viewport:{width:390,height:844},beforeImage:before,afterImage:after,note:"ترکیب مستقل دو پیشنهاد در دو disclosure باز، بدون تغییر داده / اسکرول اولیه صفر."});
 }catch(e){compositions.push({page:"آزمون / ابزارها",error:String(e)});}finally{await f.context.close();}
}
 if(["UX-102","UX-111"].every(id=>registry.some(q=>q.id===id))){
 const f=await fixture("active",320);try{
  await view(f.p,"home-reports");await f.p.evaluate(()=>window.scrollTo(0,0));
  const before="reports-composite-UX-102-111-before.png",after="reports-composite-UX-102-111-after.png";
  await f.p.screenshot({path:resolve(out,before),fullPage:true,animations:"disabled"});
  for(const q of proposals.filter(q=>["UX-102","UX-111"].includes(q.id))){if(q.dom)await f.p.evaluate(q.dom);if(q.css)await f.p.addStyleTag({content:q.css});}
  await f.p.evaluate(()=>window.scrollTo(0,0));await f.p.screenshot({path:resolve(out,after),fullPage:true,animations:"disabled"});
  assert.deepEqual(f.errors,[]);assert.deepEqual(f.unknown,[]);assert.deepEqual(f.blocked,[]);compositions.push({page:"خانه / گزارش‌ها",ids:["UX-102","UX-111"],viewport:{width:320,height:844},beforeImage:before,afterImage:after});
 }catch(e){compositions.push({page:"خانه / گزارش‌ها",error:String(e)});}finally{await f.context.close();}
 }
 if(["UX-107","UX-114"].every(id=>registry.some(q=>q.id===id))){
 const f=await fixture("active",390);try{
  await view(f.p,"profile");await f.p.evaluate(()=>window.scrollTo(0,0));const before="profile-composite-UX-107-114-before.png",after="profile-composite-UX-107-114-after.png";
  await f.p.screenshot({path:resolve(out,before),fullPage:true,animations:"disabled"});
  for(const q of proposals.filter(q=>["UX-107","UX-114"].includes(q.id))){if(q.dom)await f.p.evaluate(q.dom);if(q.css)await f.p.addStyleTag({content:q.css});}
  await f.p.evaluate(()=>window.scrollTo(0,0));await f.p.screenshot({path:resolve(out,after),fullPage:true,animations:"disabled"});
  assert.deepEqual(f.errors,[]);assert.deepEqual(f.unknown,[]);assert.deepEqual(f.blocked,[]);compositions.push({page:"پرونده / اطلاعات پایه",ids:["UX-107","UX-114"],viewport:{width:390,height:844},beforeImage:before,afterImage:after});
 }catch(e){compositions.push({page:"پرونده / اطلاعات پایه",error:String(e)});}finally{await f.context.close();}
 }
 // Broader exact 14-width survey, state variants and interaction checks. Screenshot pairs above are the approval evidence; no unverified element gets an ID.
 for(const w of widths) {
 const f=await fixture("active",w);try{
 for(const kind of viewNames){
 try {if(await f.p.locator(".deskMenu:visible").count())await f.p.keyboard.press("Escape");await view(f.p,kind);const m=await snapshotMetrics(f.p);
 coverage.push({kind,width:w,height:height(w),scenario:"active",state:"rendered",overflow:m.documentWidth>w+1,controls:m.controls.length,controlSizes:m.controls.map((c:any)=>({selector:c.selector,w:c.w,h:c.h,disabled:c.disabled,font:c.font,line:c.line,dir:c.dir})),smallTargets:m.controls.filter((c:any)=>!c.disabled&&(c.h<24||c.w<24)).length,flatContrastUnder45:m.smallTexts.filter((c:any)=>c.contrast!==null&&c.contrast<4.5&&parseFloat(c.font)<18).length});
 if([320,390,820,1366].includes(w))observations.push({kind,m});
 if(kind==="home-day"||([320,1366].includes(w)&&["home-reports","home-history","plan","chat","exam","exam-test","exam-answer-review","profile","service-requests","finance","account","account-data","notices"].includes(kind))){const path="baseline-"+kind+"-"+w+".png";await f.p.screenshot({path:resolve(out,path),fullPage:true,animations:"disabled",timeout:6000});coverage.at(-1).screenshot=path;}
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
 // Verify visual compositions with generated HTML contact sheets containing only real synthetic-browser captures.
 for(let i=0;i<registry.length;i+=2){const n=i/2+1,rows=registry.slice(i,i+2);try{
 const images=[];for(const q of rows){images.push({id:q.id,before:(await readFile(resolve(out,q.beforeImage))).toString("base64"),after:(await readFile(resolve(out,q.afterImage))).toString("base64")});}
 const ctx=await browser.newContext({viewport:{width:880,height:480},serviceWorkers:"block"});const p=await ctx.newPage();await p.setContent("<html><body style='margin:0;background:#f5edf7;font-family:Arial;display:flex;gap:12px;padding:8px'>"+images.map(({id,before,after})=>"<section><h3 style='margin:0 0 4px;color:#281137'>"+id+"</h3><div style='display:flex;gap:5px'><figure style='margin:0'><figcaption>Before</figcaption><img style='width:204px;height:420px;object-fit:contain;object-position:top' src='data:image/png;base64,"+before+"'></figure><figure style='margin:0'><figcaption>After</figcaption><img style='width:204px;height:420px;object-fit:contain;object-position:top' src='data:image/png;base64,"+after+"'></figure></div></section>").join("")+"</body></html>");const jpg=await p.screenshot({path:resolve(out,"contact-"+n+".jpg"),type:"jpeg",quality:42});console.log("CONTACT_B64 "+n+" "+jpg.toString("base64"));await ctx.close();
 }catch(e){console.log("CONTACT_FAILED",String(e));}}
 await browser.close();
 await writeFile(resolve(out,"registry.json"),JSON.stringify(registry,null,2));
 await writeFile(resolve(out,"coverage.json"),JSON.stringify({base:"4959c3abb434e8afeb11b29d634e48378cfc8537",widths,coverage,interactions,compositions,proposalFailures},null,2));
 await writeFile(resolve(out,"observations.json"),JSON.stringify(observations,null,2));
 const pass=coverage.filter(x=>x.state==="rendered"),fail=coverage.filter(x=>x.state==="not-rendered");
 const tokenInventory:any={};
 for(const {kind,m} of observations){const bucket=tokenInventory[kind]??={fontSizes:{},lineHeights:{},borderRadii:{},padding:{},transitionDurations:{}};for(const c of [...m.controls,...m.smallTexts]){for(const [prop,dict] of [["font","fontSizes"],["line","lineHeights"],["radius","borderRadii"],["padding","padding"],["transition","transitionDurations"]] as const){if(c[prop]){bucket[dict][c[prop]]=(bucket[dict][c[prop]]||0)+1;}}}}
 await writeFile(resolve(out,"student-token-inventory.json"),JSON.stringify(tokenInventory,null,2));
 const report=["# ممیزی عمیق تجربه کاربری پنل دانش‌آموز — سمپا مشاوره","","مبنای دقیق: 4959c3abb434e8afeb11b29d634e48378cfc8537. مرورگر Chromium واقعی روی build موجود با پاسخ‌های مصنوعی؛ نه سرور زنده، نه اطلاعات کاربر، نه تغییر کد محصول. تمامی موارد در انتظار تأیید مدیر هستند. اندازهٔ تصاویر اصلی هر جفت دقیقاً یکسان است؛ تصاویر full-page ممکن است به‌دلیل تغییر ارتفاع محتوا متفاوت باشند و صرفاً برای دید کلی ارائه شده‌اند. برچسب فیروزه‌ای صرفاً نشانهٔ ممیزی است و جزء UI پیشنهادی نیست.","","## پوشش و محدودیت‌ها",`عرض‌های هدف: ${widths.join("، ")} پیکسل CSS. ${pass.length} حالت رندر شده، ${fail.length} حالت تأییدنشده؛ این اعداد شمار حالت‌ها و نه صفحات یکتا یا بررسی کامل WCAG هستند.`,"مشاهدهٔ اولیه با دادهٔ مصنوعی و حالت‌های خالی/تم تیره/متن درشت/افقی ۸۴۴×۳۹۰؛ تفاوت واقعی مرورگر دستگاه، Safari، صفحه‌خوان، بزرگ‌نمایی واقعی مرورگر ۲۰۰٪ (شبیه‌سازی اندازه متن CSS ۲۰۰٪ جداگانه اندازه‌گیری شده است)، وضعیت بازشدن کیبورد سیستم‌عامل، خرید و بازگشت از درگاه، ارسال فایل/صدا/پیام، تأیید یا حذف واقعی داده، آزمون بانک زنده (فقط آزمون ساختگی و لغو بدون ثبت)، دسترسی به مشاور و عملیات شبکه خارج از fixture تأیید نشده است. منوی امور مالی قدیمی در fixture فعال است؛ purchase-v2 در مسئولیت مسیر خرید جداست.","کنتراست فقط بر روی متن‌های دارای زمینهٔ تخت قابل‌محاسبه با RGB واقعی گزارش شده، نه عکس/گرادیان/شفافیت ترکیبی. اهداف زیر ۲۴px پرچم بررسی‌اند و لزوماً نقض نیستند (استثنای فاصله، کنترل برچسب رادیویی و موارد دیگر). هیچ ادعای نرخ تبدیل/رضایت مطرح نشده است.","","## رجیستری پیشنهادهای تصویری مستقل",...registry.flatMap(q=>[`### ${q.id} — ${q.page} / ${q.component}`,`اهمیت: ${q.priority}، پیچیدگی: ${q.complexity}، وضعیت: Pending Owner Approval.`,q.description,q.reason,`مرجع: ${q.reference}`,`ریسک: ${q.risk}`,`فایل‌ها: ${q.files.join("، ")}`,`اندازه تصویر: ${q.viewport.width} × ${q.viewport.height}؛ موقعیت اسکرول یکسان. تصویر قبل: ${q.beforeImage}؛ بعد: ${q.afterImage}؛ ترکیب کاملِ همین پیشنهاد مستقل: ${q.fullImage}.`,`مقدار فعلی: ${JSON.stringify(q.measurements.current)}`,`مقدار پیشنهادی: ${JSON.stringify(q.measurements.proposed)}`,`کنترل نماهای اضافی: ${JSON.stringify(q.validation)}`,""]), "## ترکیب پیشنهادی کامل","برای پیشنهادهای مستقل هر صفحه، Full Before و Full After کنار تصاویر هم‌مقیاس ذخیره شده‌اند؛ در آزمون ترکیب دو پیشنهاد با disclosureهای باز نیز به‌صورت جداگانه ثبت شده است.","## حالت‌ها و پیشنهادهای تأییدنشده",...proposalFailures.map(x=>`${x.id}: ${x.error}`),...fail.map(x=>`${x.kind} ${x.width}×${x.height}: ${x.error}`),"","## منابع روش‌شناختی","WCAG 2.2 (https://www.w3.org/TR/WCAG22/)، خوانایی و جهت فارسی (https://www.w3.org/TR/alreq/)، راهنمای فیلد GOV.UK (https://design-system.service.gov.uk/components/text-input/)، اصول دکمه Apple (https://developer.apple.com/design/human-interface-guidelines/buttons) و Material 3 (https://m3.material.io/foundations/designing/structure). توصیه‌های ۱۲px و اندازهٔ فضاهای پیشنهادی، انتخاب طراحی متناسب با صفحه‌اند نه الزام قطعی استاندارد.","","## تصمیم مدیر","فقط موارد موجود در registry.json شماره قطعی پیشنهادند. هیچ کد محصول یا تصمیمی روی main/production اعمال نشده است."];
 await writeFile(resolve(out,"report.md"),report.join("\n"));
}
console.log("FINAL_REGISTRY",JSON.stringify(registry.map(({id,page,component,viewport,measurements})=>({id,page,component,viewport,current:measurements.current,proposed:measurements.proposed}))));
console.log("FINAL_COVERAGE",JSON.stringify({rendered:coverage.filter(x=>x.state==="rendered").length,failed:coverage.filter(x=>x.state==="not-rendered"),errors:coverage.filter(x=>x.errors?.length||x.unknown?.length||x.blocked?.length),proposalFailures}));
