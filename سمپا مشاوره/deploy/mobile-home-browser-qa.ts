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
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.HOME_QA_OUT||"preview/mobile-home-qa");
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
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/tmp/chromium",args:["--no-sandbox"]});

async function fixture(scenario="active",width=390,h=height(width),extra:{dark?:boolean;zoom?:boolean;fail?:string;delay?:string;motion?:boolean;textScale?:boolean;coach?:boolean;locked?:boolean;reportFailure?:boolean;refreshFailure?:boolean}={}){
 const context=await browser.newContext({viewport:{width,height:h},reducedMotion:extra.motion?"no-preference":"reduce",serviceWorkers:"block",hasTouch:width<768});
 await context.addInitScript(({dark,zoom}:any)=>{sessionStorage.setItem("sampa.consult.token","fixture-only");if(dark)localStorage.setItem("consult.theme","dark");if(zoom)localStorage.setItem("consult.readable","true");},{dark:extra.dark,zoom:extra.zoom});
 await context.addInitScript("globalThis.__name=function(fn){return fn}");
 const errors:string[]=[],unknown:string[]=[],blocked:string[]=[];let failCount=0,writes=0,refreshFailed=false;let prefs:Record<string,boolean>={messages:true,study:true,meetings:true,exams:true,renewals:true,preview:false};
 const record=structuredClone(scenario==="finished"?{...active,reports:tasks.map((t,i)=>({version:version._id,key:t.key,done:true,minutes:t.duration,tests:t.tests,subject:t.subject,topic:t.topic,note:"",reason:"",at:now}))}:scenario==="no-reports"?{...active,reports:[]}:scenario==="future"?{...active,current:{...version,plan:{...plan,startDate:when(today(),1)}}}:scenario==="expired"?{...active,current:{...version,plan:{...plan,startDate:when(today(),-14)}}}:scenario==="rest"?{...active,current:{...version,plan:{...plan,cells:{},blocked:[0]}}}:scenario==="partial"?{...active,reports:active.reports.map((r,i)=>i===0?{...r,correct:3,wrong:undefined}:r)}:scenario==="trend-dense"?{...active,reports:[...active.reports,...Array.from({length:59},(_,i)=>i+1).filter(i=>i%7!==3).map(i=>({...active.reports[0],key:"history-d"+i,at:new Date(Date.parse(now)-i*86400000).toISOString(),minutes:i%8===1?0:60+(i%5)*45,tests:i%8===1?0:i%12+5}))]}:scenario==="active"?active:empty);
 await context.route("**/*",async (route:any)=>{
 const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
 const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
 if(u.pathname.startsWith("/api/")){
 if(u.pathname==="/api/account-notifications"){if(method==="POST"){const body=route.request().postDataJSON();if(!Object.hasOwn(prefs,body.key)||typeof body.value!=="boolean")throw Error("unexpected notification request");prefs[body.key]=body.value;}return json(prefs);}
 if(method==="POST"&&u.pathname===("/api/study/"+student.student+"/report")){
 const v=route.request().postDataJSON(); assert.equal(v.version,version._id);writes++;if(extra.reportFailure&&writes===1)return json({error:"ثبت نمونه ناموفق بود"},503);
 const t=tasks.find(t=>t.key===v.key);assert(t); const r={...v,subject:t.subject,topic:t.topic,at:now};
 record.reports=record.reports.filter(x=>x.key!==v.key).concat(r);return json({ok:true});
 }
 if(method!=="GET"){blocked.push(method+" "+u.pathname);return json({error:"Read-only fixture"},409);}
 if(extra.delay&&u.pathname===extra.delay)await new Promise(r=>setTimeout(r,850));
 if(extra.fail&&u.pathname===extra.fail&&failCount++===0)return json({error:"دریافت اطلاعات نمونه ناموفق بود"},503);
 if(u.pathname==="/api/auth/me")return json({user:{id:extra.coach?student.coach:student.student,name:extra.coach?"مشاور نمونه":student.name,role:"user"}});
 if(u.pathname==="/api/desk")return json({coach:extra.coach?{uid:student.coach,name:"مشاور نمونه",active:true}:null,economy:false,cases:[student],avatar:{enabled:true,preference:"boy",path:extra.coach?"/avatars/clay-boy-03.webp":"/avatars/clay-boy-01.webp"},serviceEndsAt:extra.locked?null:Date.now()+14*86400000});
 if(u.pathname==="/api/student-access")return json({endsAt:extra.locked?null:Date.now()+14*86400000});
 if(u.pathname===("/api/study/"+student.student)){if(extra.refreshFailure&&writes&&!refreshFailed){refreshFailed=true;return json({error:"دریافت نمونه ناموفق بود"},503)}return json(record);}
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
 return {context,p,errors,unknown,blocked,writes:()=>writes};
}
try{
 const results=[];
 for(const w of [320,360,390,430]){
  for(const [scenario,dark] of [["active",false],["active",true],["waiting",false],["finished",false],["no-reports",false],["future",false],["expired",false],["rest",false]] as const){
   const {context,p,errors,unknown,blocked}=await fixture(scenario,w,844,{dark});
   const root=p.locator(".phoneStudentHome");await root.waitFor();
   assert.equal(await root.locator(".studentCover").count(),0);
   const tabs=root.getByRole("tab");
   assert.equal(await tabs.count(),2);
   assert.deepEqual(await tabs.allTextContents(),["مسیر امروز","گزارش و روند"]);
   assert.equal(await p.locator('.phoneCapsuleNav [data-route="خانه"]').getAttribute("aria-current"),"page");
   if(scenario==="active"){
    const summary=root.locator(".phoneDaySummary");await summary.waitFor();
    assert.match(await summary.innerText(),/۱ از ۳/);assert.match(await summary.innerText(),/۶۰/);assert.match(await summary.innerText(),/۱۴/);assert.match(await summary.innerText(),/۲۳/);
    const step=root.locator(".trackStep");assert.equal(await step.count(),3);
    const filter=root.getByRole("button",{name:"فقط ناتمام‌ها"});
    await filter.click();assert.equal(await step.count(),2);await root.getByRole("button",{name:"نمایش همه"}).click();assert.equal(await step.count(),3);
    await p.screenshot({path:resolve(out,w+"-active-"+dark+".png")});
    const edit=root.getByRole("button",{name:"ویرایش گزارش",exact:true});
    await edit.click();await p.locator("dialog[open]").waitFor();
    assert.equal(await p.locator('[name=minutes]').inputValue(),"15");
    assert.equal(await p.locator('[name=tests]').inputValue(),"4");
    if(w===390&&!dark){
      await p.locator(".qr-more").click();await p.locator('[name=correct]').fill("4");await p.locator('[name=wrong]').fill("3");await p.getByRole("button",{name:"ذخیرهٔ تغییرات"}).click();await p.locator(".qr-error").waitFor();
      await p.locator('[name=correct]').fill("3");await p.locator('[name=wrong]').fill("1");await p.locator('[name=done][value=yes]').check();await p.getByRole("button",{name:"ذخیرهٔ تغییرات"}).click();
      await p.locator("dialog[open]").waitFor({state:"hidden"});await p.waitForFunction(()=>document.querySelector(".phoneDaySummary")?.textContent?.includes("۲ از ۳"));
    }else await p.keyboard.press("Escape");
   }
   if(scenario==="waiting"){assert.equal(await root.locator(".phoneHomeWaiting img").count(),1);assert.equal(await root.locator(".phoneHomeWaiting img").evaluate((e:HTMLImageElement)=>e.complete&&e.naturalWidth>0),true);assert.equal(await root.getByRole("button",{name:"برنامه‌های من"}).count(),1)}
   if(scenario==="finished"){assert.match(await root.locator(".phoneDaySummary").innerText(),/۳ از ۳/);assert.equal(await root.locator(".trackWin").count(),1)}
   if(scenario==="no-reports")assert.match(await root.locator(".phoneDaySummary").innerText(),/۰ از ۳/);
   if(scenario==="future"||scenario==="expired"){assert.equal(await root.locator(".phoneDaySummary").count(),0);assert.equal(await root.getByRole("button",{name:"مشاهدهٔ برنامه"}).count(),1);}
   if(scenario==="rest"){assert.match(await root.innerText(),/استراحته/);assert.equal(await root.locator(".phoneDaySummary").count(),0)}
   if(scenario!=="active")await p.screenshot({path:resolve(out,w+"-"+scenario+".png")});
   await tabs.first().focus();await tabs.first().press("ArrowLeft");
   assert.equal(await tabs.nth(1).getAttribute("aria-selected"),"true");
   assert.equal(await root.locator(".phoneHubLinks button").count(),4);
   if(scenario==="active")await p.screenshot({path:resolve(out,w+"-hub-"+dark+".png")});
   for(const [name,selector] of [["گزارش‌ها",".mobileReportJournal"],["پیگیری فعالیت‌ها",".mobileFollow"],["عملکرد درس‌ها",".subjectOverview"],["تاریخچه برنامه",".mobileHistory"]]){
    await root.getByRole("button",{name,exact:true}).click();
    await root.locator(selector).first().waitFor();
    if(name==="گزارش‌ها"){
      const journal=root.locator(".mobileReportJournal");
      assert.equal(await root.locator(".homeTabs").count(),0);
      if(scenario==="active"){
        assert.equal(await journal.locator(".mr-row").count(),3);
        await p.locator(".toast").waitFor({state:"hidden",timeout:10000});await p.screenshot({path:resolve(out,w+"-daily-"+dark+".png")});
        if(w===390&&!dark){
          await journal.locator(".mr-action button").first().click();
          await p.locator(".quickStudyReport[open]").waitFor();
          await p.screenshot({path:resolve(out,w+"-quick.png")});
          await p.locator('[name=minutes]').fill("۴۵");await p.locator('[name=tests]').fill("۱۰");
          await p.getByRole("button",{name:"ذخیره و گزارش بعدی"}).click();
          await p.locator(".quickStudyReport[open]").waitFor();await p.locator(".quickStudyReport h2").waitFor();
          await p.waitForFunction(()=>document.querySelector(".quickStudyReport header")?.textContent?.includes("ریاضی"));
          await p.locator('[name=minutes]').fill("٠");await p.locator('[name=tests]').fill("۰");
          await p.locator('[name=done][value=no]').check();
          await p.getByRole("button",{name:"ثبت گزارش",exact:true}).click();
          await p.locator(".quickStudyReport").waitFor({state:"detached"});
        }
      }
      await journal.getByRole("tab",{name:"روند هفتگی"}).click();assert.equal(await journal.locator(".mr-bar").count(),7);
      await p.screenshot({path:resolve(out,w+"-weekly-"+scenario+"-"+dark+".png")});
      await journal.getByRole("button",{name:"هفته قبل"}).click();assert.equal(await journal.locator(".mr-bar .missing").count(),7);
      await journal.getByRole("button",{name:"هفته بعد"}).click();
      await journal.locator(".mr-metrics button").last().click();
      await journal.locator(".mr-bar").first().click();await journal.locator(".mr-record").waitFor();
      const bounds=await journal.evaluate(el=>({overflow:document.documentElement.scrollWidth>innerWidth+1,targets:[...el.querySelectorAll("button:not(:disabled)")].map(b=>{const r=b.getBoundingClientRect();return [r.width,r.height]})}));assert(!bounds.overflow);assert(bounds.targets.every(([w,h])=>w>=24&&h>=44));
      assert.equal(await p.locator('.sampa-page-back[aria-label="بازگشت به گزارش و روند"]').count(),1);await p.locator('.sampa-page-back[aria-label="بازگشت به گزارش و روند"]').click();
    }else{
      assert.equal(await tabs.count(),0);
      const screen=root.locator(selector).first();
      if(name==="پیگیری فعالیت‌ها"){
       if(scenario==="active"){
        assert.equal(await screen.locator(".mh-follow-row").count(),3);
        await p.locator(".toast").waitFor({state:"hidden",timeout:10000});
        await p.screenshot({path:resolve(out,w+"-follow-"+dark+".png")});
        await screen.getByRole("button",{name:"فیلتر درس و وضعیت"}).click();
        const dialog=p.locator("dialog[open]").last();await dialog.getByLabel("درس").selectOption("شیمی");
        await dialog.getByRole("button",{name:"نمایش نتایج"}).click();await dialog.waitFor({state:"hidden"});assert.equal(await screen.locator(".mh-follow-row").count(),1);
        await screen.locator(".mh-follow-action button").first().click();await p.locator("dialog[open]").waitFor();await p.screenshot({path:resolve(out,w+"-follow-detail-"+dark+".png")});await p.getByRole("button",{name:"بستن",exact:true}).click();await p.locator("dialog[open]").waitFor({state:"hidden"});
        await screen.getByRole("button",{name:"فیلتر درس و وضعیت"}).click();await p.locator("dialog[open]").getByLabel("درس").selectOption("");await p.locator("dialog[open]").getByRole("button",{name:"نمایش نتایج"}).click();await p.locator("dialog[open]").waitFor({state:"hidden"});
       }
      }else if(name==="عملکرد درس‌ها"){
       if(scenario==="waiting"||scenario==="rest"){
         assert.equal(await screen.locator(".mh-toolbar").count(),0);
         assert.equal(await screen.locator(".mh-subject-row").count(),0);
         assert.match(await screen.locator(".mh-empty").innerText(),scenario==="rest"?/فعالیت درسی ثبت نشده/:/هنوز برنامه‌ای منتشر نشده/);
       }
       if(scenario==="active"){
         assert.equal(await screen.locator(".mh-subject-row").count(),3);
         await p.screenshot({path:resolve(out,w+"-subjects-"+dark+".png")});
         await screen.getByRole("button",{name:"مطالعه",exact:true}).click();
         await screen.getByRole("button",{name:"جزئیات زیست‌شناسی"}).click();await p.locator("dialog[open]").waitFor();await p.screenshot({path:resolve(out,w+"-subjects-detail-"+dark+".png")});await p.getByRole("button",{name:"بستن",exact:true}).click();await p.locator("dialog[open]").waitFor({state:"hidden"});
         await screen.getByRole("button",{name:"تست",exact:true}).click();
         await screen.locator(".mst-entry").click();const trend=root.locator(".mobileStudyTrend");await trend.waitFor();
         assert.equal(await trend.locator(".mst-cubes i").count(),30);assert.equal(await trend.locator(".mst-row").count(),5);
         await trend.getByRole("button",{name:"۶۰ روز",exact:true}).click();
         assert.equal(await trend.locator(".mst-cubes i").count(),60);
         assert.deepEqual(await trend.locator(".mst-cubes i").evaluateAll((els:HTMLElement[])=>els.map(e=>Number(e.dataset.offset))),Array.from({length:60},(_,i)=>i));
         assert.equal(await p.locator('.sampa-page-back[aria-label="بازگشت"]').count(),1);await p.locator('.sampa-page-back[aria-label="بازگشت"]').click();await screen.waitFor();
       }
      }else if(name==="تاریخچه برنامه"&&scenario==="active"){
        assert.equal(await screen.locator(".mh-version-list button").count(),2);await p.screenshot({path:resolve(out,w+"-history-"+dark+".png")});
        await screen.locator(".mh-version-list button").last().click();await screen.locator(".archiveOverview").waitFor();assert.match(await screen.locator(".archiveOverview").innerText(),/برنامهٔ قبلی نمونه/);assert.equal(await p.locator('.sampa-page-back[aria-label="بازگشت"]').count(),1);await p.locator('.sampa-page-back[aria-label="بازگشت"]').click();
        await screen.locator(".mh-version-list button").first().click();await screen.locator(".archiveOverview").waitFor();await p.screenshot({path:resolve(out,w+"-history-detail-"+dark+".png")});assert.equal(await screen.getByRole("button",{name:"ویرایش گزارش",exact:true}).count(),0);
        assert.equal(await p.locator('.sampa-page-back[aria-label="بازگشت"]').count(),1);await p.locator('.sampa-page-back[aria-label="بازگشت"]').click();
      }
      if(scenario==="waiting"){const img=screen.locator(".mh-empty img").first();await img.waitFor();assert(await img.evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0));await p.screenshot({path:resolve(out,w+"-"+name+"-empty.png")});}
      const overflow=await screen.evaluate(el=>document.documentElement.scrollWidth>innerWidth+1);assert(!overflow);
      assert.equal(await p.locator('.sampa-page-back[aria-label="بازگشت"]').count(),1);await p.locator('.sampa-page-back[aria-label="بازگشت"]').click();
    }
   }
   await tabs.first().click();
   const geometry=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,targets:[...document.querySelectorAll(".phoneStudentHome .homeTabs button,.phoneStudentHome .trackStep,.phoneStudentHome .trackFilter,.phoneStudentHome .lessonActions button")].map(e=>{const r=e.getBoundingClientRect();return [r.width,r.height]})}));
   assert.equal(geometry.overflow,false);assert(geometry.targets.every(([w,h])=>w>=44&&h>=44));
   assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);assert.deepEqual(blocked,[]);
   results.push({w,scenario,dark,geometry});await context.close();
  }
 }
 for(const [w,coach] of [[820,false],[1366,false],[390,true]] as const){
   const {context,p,errors}=await fixture("active",w,844,{coach});
   if(coach){const link=p.locator(".roster .profileLink").first();if(await link.count())await link.click();}
   await p.locator(".homeTabs").waitFor();
   assert.equal(await p.locator(".phoneStudentHome").count(),0);
   assert.equal(await p.locator(".homeTabs button").count(),5);
   assert.equal(await p.locator(".studentCover").count(),1);
   assert.deepEqual(errors,[]);results.push({w,coach,unchanged:true});await context.close();
 }
 for(const [name,extra] of [["write-error",{reportFailure:true}],["refresh-error",{refreshFailure:true}],["discard",{}]] as const){
  const {context,p,errors,unknown,blocked,writes}=await fixture("active",390,844,extra);
  const root=p.locator(".phoneStudentHome");await root.getByRole("tab",{name:"گزارش و روند"}).click();await root.getByRole("button",{name:"گزارش‌ها",exact:true}).click();
  const journal=root.locator(".mobileReportJournal");await journal.locator(".mr-action button").last().click();await p.locator(".quickStudyReport").waitFor();
  await p.locator('[name=minutes]').fill("۲۵");await p.locator('[name=tests]').fill("۵");await p.locator('[name=done][value=no]').check();
  if(name==="discard"){await p.getByRole("button",{name:"بستن",exact:true}).click();await p.getByRole("button",{name:"انصراف",exact:true}).click();assert.equal(await p.locator('[name=minutes]').inputValue(),"۲۵");await p.getByRole("button",{name:"بستن",exact:true}).click();await p.getByRole("button",{name:"خروج بدون ذخیره"}).click();await p.locator(".quickStudyReport").waitFor({state:"detached"});assert.equal(writes(),0)}
  else{
   await p.getByRole("button",{name:"ثبت گزارش",exact:true}).click();
   if(name==="write-error"){await p.locator(".qr-error").waitFor();assert.equal(await p.locator('[name=minutes]').inputValue(),"۲۵");assert.equal(writes(),1);await p.getByRole("button",{name:"ثبت گزارش",exact:true}).click();await p.locator(".quickStudyReport").waitFor({state:"detached"});assert.equal(writes(),2)}
   else {await journal.locator(".mr-stale").waitFor();assert.equal(await journal.locator(".mr-action button:disabled").count(),3);assert.equal(writes(),1);await journal.getByRole("button",{name:"به‌روزرسانی"}).click();await journal.locator(".mr-stale").waitFor({state:"detached"});assert.equal(writes(),1)}
  }
  assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);assert.deepEqual(blocked,[]);results.push({name,writes:writes()});await context.close();
 }
 for(const w of [320,360,390,430]){
  for(const [scenario,dark,large] of [["trend-dense",false,false],["trend-dense",true,false],["trend-dense",false,true],["waiting",false,false],["no-reports",false,false]] as const){
   const {context,p,errors,unknown,blocked,writes}=await fixture(scenario,w,844,{dark,textScale:large});
   const root=p.locator(".phoneStudentHome");await root.getByRole("tab",{name:"گزارش و روند"}).click();await root.getByRole("button",{name:"عملکرد درس‌ها",exact:true}).click();await root.locator(".mst-entry").click();
   const trend=root.locator(".mobileStudyTrend");await trend.waitFor();
   if(scenario==="trend-dense"){
    for(const period of [30,7,60]){
     await trend.getByRole("button",{name:period.toLocaleString("fa-IR")+" روز",exact:true}).click();
     const cells=trend.locator(".mst-cubes i");assert.equal(await cells.count(),period);
     const geometry=await cells.evaluateAll((els:HTMLElement[])=>els.map(e=>{const b=e.getBoundingClientRect();return {offset:Number(e.dataset.offset),x:b.x,y:b.y,w:b.width,h:b.height}}));
     assert.deepEqual(geometry.map((x:any)=>x.offset),Array.from({length:period},(_,i)=>i));
     assert(geometry[0].x>geometry[1].x&&Math.abs(geometry[0].y-geometry[1].y)<1,"first day top-right and next day to its left");
     if(period>7){const secondRow=geometry.findIndex((g:any)=>g.y>geometry[0].y+1);assert(secondRow>0&&geometry[secondRow].x>geometry[secondRow-1].x,"row-major RTL wrap");}
     assert(geometry.every((r:any)=>Math.abs(r.w-r.h)<1.1));
     assert.equal(await trend.locator(".mst-cubes i[data-level=zero]").count()>0,true);
     assert.equal(await trend.locator(".mst-cubes i[data-level=missing]").count()>0,true);
     assert.equal(await trend.locator(".mst-hero").locator("button").count(),0);
     assert.equal(await trend.locator(".mst-hero").evaluate((e:HTMLElement)=>e.scrollWidth<=e.clientWidth+1),true);
     const targets=await trend.locator("button:visible").evaluateAll((els:HTMLElement[])=>els.map(e=>{const b=e.getBoundingClientRect();return [b.width,b.height]}));assert(targets.every(([a,b]:number[])=>a>=44&&b>=44));
     const legend=await trend.locator(".mst-legend span").evaluateAll((els:HTMLElement[])=>els.map(e=>e.getBoundingClientRect().y));if(!large)assert(Math.max(...legend)-Math.min(...legend)<5,"legend single line");
     if(!large)await p.screenshot({path:resolve(out,w+"-trend-"+period+"-"+dark+".png")});
     await trend.locator(".mst-row").first().click();const dialog=p.locator("dialog[open]").last();await dialog.waitFor();
     if(period!==7){await dialog.locator(".mst-row").nth(1).click();assert.match(await dialog.locator(".mst-sheet-summary").innerText(),/صفر ثبت‌شده/);assert.match(await dialog.locator(".mst-fact").innerText(),/۰/);await dialog.getByRole("button",{name:"بازگشت به بازه"}).click();assert.equal(await dialog.locator(".mst-row").count(),7);}
     else assert.match(await dialog.locator(".mst-fact").innerText(),/۱۴/);
     if(!large&&period===30)await p.screenshot({path:resolve(out,w+"-trend-detail-"+dark+".png")});
     await dialog.getByRole("button",{name:"بستن",exact:true}).click();await dialog.waitFor({state:"hidden"});
    }
    await trend.getByRole("button",{name:"۳۰ روز",exact:true}).click();await trend.getByRole("button",{name:"جزئیات آماری"}).click();
    await trend.getByRole("button",{name:"مشاهدهٔ ۳۰ روز قبل"}).click();assert.equal(await trend.locator(".mst-cubes i").first().getAttribute("data-offset"),"30");
    await trend.getByRole("button",{name:"بازگشت به ۳۰ روز اخیر"}).click();assert.equal(await trend.locator(".mst-cubes i").first().getAttribute("data-offset"),"0");
    await trend.getByRole("button",{name:"اشتراک تصویر بدون نام"}).click();const dialog=p.locator("dialog[open]").last();await dialog.waitFor();
    assert.doesNotMatch(await dialog.locator(".mst-share-card").innerText(),/نیما|fixture|رضایی/);
    if(w===390&&!dark&&!large){const dl=p.waitForEvent("download",{timeout:15000});await dialog.getByRole("button",{name:"اشتراک تصویر",exact:true}).click();const f=await dl;assert.equal(f.suggestedFilename(),"sampa-study-trend.png");}
    await dialog.getByRole("button",{name:"بستن",exact:true}).click();
   }else{
    assert.equal(await trend.locator(".mst-cubes").count(),0);assert(await trend.locator(".mst-empty img").evaluate((e:HTMLImageElement)=>e.complete&&e.naturalWidth>0));
    assert.equal(await trend.getByRole("button",{name:scenario==="waiting"?"برنامه‌های من":"ثبت گزارش",exact:true}).count(),1);
    await p.screenshot({path:resolve(out,w+"-trend-empty-"+scenario+".png")});
   }
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
   assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);assert.deepEqual(blocked,[]);assert.equal(writes(),0);
   results.push({name:"trend",w,scenario,dark,large});await context.close();
  }
 }
 console.log("Mobile Home QA",results.length,"states",JSON.stringify(results));await writeFile(resolve(out,"audit.json"),JSON.stringify(results,null,2))
}finally{await browser.close()}
