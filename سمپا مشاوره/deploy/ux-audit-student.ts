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
const score1:Result={...score(questions,[1,1,2,0,1,0]),title:"آزمون هفتگی نمونه",_id:"fixture-result",at:now,source:"مدرسه",examDate:"2026-12-21",scoringRule:"four-choice-negative-third-v1",scaled:5800,rank:120};
const score2:Result={...score(questions,[1,2,2,2,0,0]),title:"آزمون قبلی نمونه",_id:"fixture-old-result",at:new Date(Date.now()-86400000*7).toISOString(),source:"سایر",scoringRule:"four-choice-negative-third-v1"};
const offers=[{tier:"base",amount:1190000,share:0,days:30,enabled:true},{tier:"smart",amount:1790000,share:0,days:30,enabled:true},{tier:"all",amount:2690000,share:0,days:30,enabled:true}];
const orders=[{_id:"fixture-order-1",student:student.student,coach:student.coach,number:"fixture-001",tier:"smart",amount:1790000,payout:0,at:now,paid:true,until:new Date(Date.now()+14*86400000).toISOString(),receipt:"fixture-receipt"},{_id:"fixture-order-2",student:student.student,coach:student.coach,number:"fixture-002",tier:"base",amount:1190000,payout:0,at:new Date(Date.now()-86400000).toISOString(),paid:false}];

const widths=[320,360,375,390,414,430,768,820,1024,1280,1366,1440,1920,2560];
const height=(w:number)=>w<=430?844:w<1024?1024:900;
const browser=await chromium.launch();
const coverage:any[]=[];const observations:any[]=[];
const mode=process.env.STUDENT_AUDIT_MODE||"scan";
async function fixture(scenario="active",width=390,h=height(width),extra:{dark?:boolean;zoom?:boolean;fail?:string;delay?:string}={}){
 const context=await browser.newContext({viewport:{width,height:h},reducedMotion:"reduce",serviceWorkers:"block",hasTouch:width<768});
 await context.addInitScript(({dark,zoom}:any)=>{sessionStorage.setItem("sampa.consult.token","fixture-only");if(dark)localStorage.setItem("consult.theme","dark");if(zoom)localStorage.setItem("consult.readable","true");},{dark:extra.dark,zoom:extra.zoom});
 const errors:string[]=[],unknown:string[]=[],blocked:string[]=[];let failCount=0;
 const record=scenario==="active"?active:empty;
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
 if(u.pathname===("/api/exams/"+student.student))return json({results:scenario==="active"?[score1,score2]:[],files:scenario==="active"?[{_id:"fixture-file",at:now}]:[],level:1});
 if(u.pathname==="/api/catalog")return json(scenario==="active"?[{_id:"fixture-resource",kind:"منبع",title:"منبع آموزشی نمونه",date:"",body:"محتوای نمونه برای بررسی رابط"}]:[]);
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
 await p.locator("main#content").waitFor();await p.evaluate(()=>document.fonts.ready);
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
 if(kind.startsWith("home-")){
 await nav(p,"خانه");await p.locator(".homeTabs button").first().waitFor();
 const ix=["day","reports","follow","subjects","history"].indexOf(kind.split("-")[1]);await p.locator(".homeTabs button").nth(ix).click();
 await p.locator(".homeTabPanel").waitFor();
 if(kind==="home-subjects-expanded")throw Error("unsupported");
 }else if(kind==="plan"){await nav(p,"برنامه");await p.locator(".planDelivery").waitFor();}
 else if(kind.startsWith("chat")){await nav(p,"گفت‌وگو");await p.locator(".conversation").waitFor();
 const ix=["chat","chat-meetings","chat-files"].indexOf(kind);if(ix>0)await p.locator(".conversation .flowNav button").nth(ix).click();}
 else if(kind.startsWith("exam")){await nav(p,"آزمون");await p.locator(".examStats").waitFor();
 if(kind==="exam-details"){const el=p.locator(".studentExamResult > summary").first();if(await el.count())await el.click();}
 if(kind==="exam-form"){const d=p.locator("details").filter({hasText:"ثبت پاسخ‌نامه و کلید یک مبحث"}).first();await d.locator(":scope > summary").click();}
 if(kind==="exam-evidence"){const d=p.locator("details").filter({hasText:"تحلیل شواهد آزمون •"}).first();if(await d.count())await d.locator(":scope > summary").click();}
 }else if(kind==="finance"){await nav(p,"امور مالی");await p.locator(".moneyPage").waitFor();}
 else if(kind==="profile"||kind.startsWith("service-")){
 await nav(p,"پرونده");await p.locator(".profileForm").waitFor();
 if(kind!=="profile"){
 const k=kind.split("-")[1],label=({rating:"رضایت",change:"تغییر مشاور",requests:"درخواست‌های من"} as any)[k];
 await p.locator(".studentServiceNav").getByRole("button",{name:label,exact:true}).click();
 await p.locator("#student-service-"+k).waitFor();}
 }
 else if(kind==="account"){await p.locator("header .account").click();await p.locator(".accountMenu").waitFor();}
 else if(kind==="notices"){await p.locator('header button[title="رویدادها"]').click();await p.getByRole("region",{name:"رویدادها و یادآوری‌ها"}).waitFor();}
 await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(70);
 await p.evaluate(()=>window.scrollTo(0,0));
}
async function snapshotMetrics(p:any){
 return p.evaluate(()=>{
 const visible=(e:Element)=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none";};
 const root=document.querySelector(".desk")||document.body;
 const round=(n:number)=>Math.round(n*10)/10;
 const rgb=(str:string)=>{let x=str.match(/[\d.]+/g)?.map(Number);return x&&x.length>=3?[x[0],x[1],x[2],x[3]??1]:null;};
 const luminance=(a:number[])=>a.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
 function flatContrast(e:Element){let fg=rgb(getComputedStyle(e).color);if(!fg||fg[3]<.999)return null;let n:Element|null=e;while(n){let s=getComputedStyle(n),bg=rgb(s.backgroundColor);if(s.backgroundImage!=="none"||+s.opacity<.999)return null;if(bg&&bg[3]>.999){let a=luminance(fg),b=luminance(bg);return round((Math.max(a,b)+.05)/(Math.min(a,b)+.05));}if(bg&&bg[3]>0.001)return null;n=n.parentElement;}return null;}
 const selector=(e:Element)=>e.tagName.toLowerCase()+(e.id?"#"+e.id:"")+(typeof e.className==="string"&&e.className? "."+e.className.trim().split(/\s+/).slice(0,3).join("."):"");
 const controls=[...root.querySelectorAll("button,input:not([type=hidden]),textarea,select,a[href],summary,[role=button]")].filter(visible).map((e:any)=>{let r=e.getBoundingClientRect(),s=getComputedStyle(e);return {selector:selector(e),parent:selector(e.parentElement),text:(e.innerText||e.getAttribute("aria-label")||e.name||e.title||e.placeholder||e.getAttribute("href")||"").trim().slice(0,100),w:round(r.width),h:round(r.height),x:round(r.x),y:round(r.y),font:s.fontSize,line:s.lineHeight,padding:s.padding,radius:s.borderRadius,color:s.color,bg:s.backgroundColor,contrast:flatContrast(e),disabled:!!e.disabled,tabIndex:e.tabIndex,dir:s.direction,scrollW:e.scrollWidth,clientW:e.clientWidth};});
 const smallTexts=[...root.querySelectorAll("p,small,span,b,strong,label,h1,h2,h3,legend")].filter(e=>visible(e)&&e.children.length===0&&e.textContent?.trim()).map((e:any)=>{let r=e.getBoundingClientRect(),s=getComputedStyle(e);return {selector:selector(e),parent:selector(e.parentElement),text:e.textContent.trim().slice(0,100),w:round(r.width),h:round(r.height),x:round(r.x),y:round(r.y),font:s.fontSize,line:s.lineHeight,color:s.color,contrast:flatContrast(e),letterSpacing:s.letterSpacing,scrollW:e.scrollWidth,clientW:e.clientWidth};});
 return {width:innerWidth,height:innerHeight,documentWidth:document.documentElement.scrollWidth,documentHeight:document.documentElement.scrollHeight,scrollY:scrollY,theme:document.documentElement.classList.contains("dark")?"dark":"light",controls,smallTexts,mainText:document.querySelector("main")?.innerText.slice(0,1600)};
 });
}
const viewNames=["home-day","home-reports","home-follow","home-subjects","home-history","plan","chat","chat-meetings","chat-files","exam","exam-details","exam-form","exam-evidence","profile","service-rating","service-change","service-requests","finance","account","notices"];
try {
 for(const w of (mode==="scan"?widths:[320,390,820,1366])){
 const f=await fixture("active",w);try{
 for(const kind of viewNames){
 try {if(kind!=="account"&&kind!=="notices"&&await f.p.locator(".deskMenu:visible").count())await f.p.keyboard.press("Escape"); 
 if(kind==="notices"&&await f.p.locator(".accountMenu:visible").count())await f.p.keyboard.press("Escape");
 await view(f.p,kind);
 const m=await snapshotMetrics(f.p);
 coverage.push({kind,width:w,height:height(w),scenario:"active",state:"rendered",overflow:m.documentWidth>w+1,controls:m.controls.length,smallTargets:m.controls.filter((c:any)=>!c.disabled&&(c.h<24||c.w<24)).length});
 if([320,390,820,1366].includes(w)){
  observations.push({kind,m});
  if([320,1366].includes(w))await f.p.screenshot({path:resolve(out,`baseline-${kind}-${w}.png`),fullPage:true,animations:"disabled",timeout:6000});
 }
 }catch(e){coverage.push({kind,width:w,height:height(w),scenario:"active",state:"not-rendered",error:String(e).slice(0,450)});}
 }
 }finally{coverage.push({width:w,scenario:"active",unknown:f.unknown,errors:f.errors,blocked:f.blocked});await f.context.close();}
 }
}finally{await browser.close();await writeFile(resolve(out,"coverage.json"),JSON.stringify(coverage,null,2));await writeFile(resolve(out,"observations.json"),JSON.stringify(observations,null,2));}
console.log("COVERAGE",JSON.stringify(coverage.filter(x=>x.state!=="rendered"||x.overflow||x.smallTargets)));
for(const {kind,m} of observations.filter(x=>[320,1366].includes(x.m.width))){
 const tiny=m.controls.filter((x:any)=>!x.disabled&&(x.h<24||x.w<24));
 const low=m.smallTexts.filter((x:any)=>x.contrast!==null&&x.contrast<4.5&&parseFloat(x.font)<18);
 const small=m.smallTexts.filter((x:any)=>parseFloat(x.font)<11);
 console.log("OBS",JSON.stringify({kind,w:m.width,over:m.documentWidth,tiny:tiny.slice(0,10),low:low.slice(0,7),small:small.slice(0,7)}));
}
