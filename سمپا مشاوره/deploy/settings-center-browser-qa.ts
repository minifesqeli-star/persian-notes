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
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.SETTINGS_QA_OUT||"preview/settings-qa");
await mkdir(out,{recursive:true});
const origin="https://student-audit-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"نیما رضایی",grade:"دوازدهم تجربی",goal:"کنکور و نهایی",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active", school:"مدرسه نمونه",average:"۱۸٫۵"};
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
const browser=await chromium.launch({executablePath:"/tmp/chromium",args:["--no-sandbox"]});

async function fixture(scenario="active",width=390,h=height(width),extra:{dark?:boolean;zoom?:boolean;fail?:string;delay?:string;motion?:boolean;textScale?:boolean;coach?:boolean;locked?:boolean}={}){
 const context=await browser.newContext({viewport:{width,height:h},reducedMotion:extra.motion?"no-preference":"reduce",serviceWorkers:"block",hasTouch:width<768});
 await context.addInitScript(({dark,zoom}:any)=>{sessionStorage.setItem("sampa.consult.token","fixture-only");if(dark)localStorage.setItem("consult.theme","dark");if(zoom)localStorage.setItem("consult.readable","true");},{dark:extra.dark,zoom:extra.zoom});
 await context.addInitScript("globalThis.__name=function(fn){return fn}");
 const errors:string[]=[],unknown:string[]=[],blocked:string[]=[];let failCount=0;let prefs:Record<string,boolean>={messages:true,study:true,meetings:true,exams:true,renewals:true,preview:false};
 const record=scenario==="partial"?{...active,reports:active.reports.map((r,i)=>i===0?{...r,correct:3,wrong:undefined}:r)}:scenario==="active"?active:empty;
 await context.route("**/*",async (route:any)=>{
 const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
 const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
 if(u.pathname.startsWith("/api/")){
 if(u.pathname==="/api/account-notifications"){if(method==="POST"){const body=route.request().postDataJSON();if(!Object.hasOwn(prefs,body.key)||typeof body.value!=="boolean")throw Error("unexpected notification request");prefs[body.key]=body.value;}return json(prefs);}
 if(method!=="GET"){blocked.push(method+" "+u.pathname);return json({error:"Read-only fixture"},409);}
 if(extra.delay&&u.pathname===extra.delay)await new Promise(r=>setTimeout(r,850));
 if(extra.fail&&u.pathname===extra.fail&&failCount++===0)return json({error:"دریافت اطلاعات نمونه ناموفق بود"},503);
 if(u.pathname==="/api/support-v03/tickets")return json({tickets:[],nextCursor:null,unreadTotal:0});
    if(u.pathname==="/api/support-v03/status")return json({available:true,telegramRelayAvailable:false});
    if(u.pathname==="/api/auth/me")return json({user:{id:extra.coach?student.coach:student.student,name:extra.coach?"مشاور نمونه":student.name,role:"user"}});
 if(u.pathname==="/api/desk")return json({coach:extra.coach?{uid:student.coach,name:"مشاور نمونه",active:true}:null,economy:false,cases:[student],avatar:{enabled:true,preference:"boy",path:extra.coach?"/avatars/clay-boy-03.webp":"/avatars/clay-boy-01.webp"},serviceEndsAt:extra.locked?null:Date.now()+14*86400000});
 if(u.pathname==="/api/student-access")return json({endsAt:extra.locked?null:Date.now()+14*86400000});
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
try{
 const results=[];
 for(const w of [320,360,390,430]){
  for(const [role,dark] of [["student",false],["student",true],["coach",false]] as const){
   const {context,p,errors,unknown,blocked}=await fixture("active",w,844,{coach:role==="coach",dark});
   const dock=p.locator(".phoneCapsuleNav");await dock.waitFor();
   const order=await dock.locator("> button").evaluateAll((buttons:HTMLElement[])=>buttons.map(b=>b.dataset.route));
   assert.deepEqual(order,role==="coach"?["دانش‌آموزان","خانه","برنامه","گفت‌وگو","بیشتر"]:["آزمون","برنامه","خانه","گفت‌وگو","بیشتر"]);
   await dock.locator('[data-route="بیشتر"]').click();
   await p.locator("#settings-content").waitFor();
   assert.equal(await p.locator("#settings-content h1:visible:not(.sr-only)").count(),0);
   assert.equal(await dock.locator('[data-route="بیشتر"]').getAttribute("aria-current"),"page");
   await p.screenshot({path:resolve(out,w+"-"+role+"-"+dark+"-more.png")});
   const geometry=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,targets:[...document.querySelectorAll(".phoneCapsuleNav>button")].map(e=>{let r=e.getBoundingClientRect();return [r.width,r.height]}),visibleWorkspace:!!document.querySelector("#content")?.getClientRects().length}));
   assert.equal(geometry.overflow,false);assert(geometry.targets.every(([w,h])=>w>=44&&h>=44));assert.equal(geometry.visibleWorkspace,false);
   await p.getByRole("button",{name:"ظاهر و دسترسی‌پذیری",exact:true}).click();
   await p.getByRole("radio",{name:"سیستم",exact:true}).check();
   assert.equal(await p.evaluate(()=>localStorage.getItem("consult.theme")),"system");
   await p.getByRole("radio",{name:"تیره",exact:true}).check();
   assert.equal(await p.evaluate(()=>document.documentElement.classList.contains("dark")),true);
   await p.getByRole("switch",{name:"نوشته‌های درشت‌تر"}).check();
   assert.equal(await p.evaluate(()=>document.documentElement.classList.contains("readable")),true);
   await p.getByRole("switch",{name:"نوشته‌های درشت‌تر"}).uncheck();
   await p.getByRole("button",{name:"بازگشت به تنظیمات"}).click();
   await p.getByRole("button",{name:"اعلان‌ها",exact:true}).click();
   await p.getByRole("switch",{name:"پیام‌ها",exact:true}).waitFor();
   await p.getByRole("switch",{name:"پیام‌ها",exact:true}).click();
   await p.waitForFunction(()=>!document.querySelector<HTMLInputElement>('.settingsCenterSwitch input')?.checked);
   await p.screenshot({path:resolve(out,w+"-"+role+"-"+dark+"-notifs.png")});
   await p.getByRole("button",{name:"بازگشت به تنظیمات"}).click();
   await p.getByRole("button",{name:"حریم خصوصی",exact:true}).click();
   await p.getByRole("button",{name:"درخواست حذف اطلاعات",exact:true}).click();
   assert(await p.locator(".settingsRequest").isVisible());
   await p.goBack();await p.getByRole("button",{name:"درخواست حذف اطلاعات",exact:true}).waitFor();
   await dock.locator('[data-route="خانه"]').click();
   await p.locator("#content").waitFor();
   assert.equal(await p.locator("#settings-content").count(),0);
   await dock.locator('[data-route="گفت‌وگو"]').click();
   const composer=p.locator("#composer");await composer.waitFor();await composer.fill("پیش‌نویس آزمایشی بدون ارسال");await composer.blur();
   await dock.locator('[data-route="بیشتر"]').click();await p.locator("#settings-content").waitFor();
   await p.goBack();await composer.waitFor();assert.equal(await composer.inputValue(),"پیش‌نویس آزمایشی بدون ارسال");
   assert.equal(errors.length,0,errors.join(","));
   results.push({w,role,dark,order,geometry,errors,unknown,blocked});await context.close();
  }
 }
 const {context,p,errors}=await fixture("active",390,844,{locked:true});
 assert.equal(await p.locator(".mobile-tabs").count(),0);
 assert.equal(await p.locator("#settings-content").count(),0);
 assert.equal(errors.length,0);await context.close();
 console.log("Settings QA",results.length+1,"states",JSON.stringify(results));await writeFile(resolve(out,"audit.json"),JSON.stringify(results,null,2))
}finally{await browser.close()}
