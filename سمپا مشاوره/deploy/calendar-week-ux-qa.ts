import {qaPanelButton} from "./qa-panel-destination";
/* Fixture-only review of the actual authenticated coach case workspace bundle.
 * No accounts, real reports, messages or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,tasksFor,dayString,parseDate} from "../plan";
import type {RecordData,Report,Student,Version} from "../src/types";
import {score,type Result} from "../academic";
import {buildExamReviewWorkspace,examModelContext} from "../examAnalysisWorkspace";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.CALENDAR_WEEK_QA_OUT||"build/calendar-week-qa");
await mkdir(out,{recursive:true});
const origin="https://coach-case-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه با نام خانوادگی بلند",grade:"دوازدهم تجربی",goal:"هدف تحصیلی نمونه",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"};
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.startDate=parseDate("1405/10/2");plan.meta.title="برنامهٔ هفتگی نمونه";
plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30},{id:"fixture-c",duration:60}];
plan.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"study",source:"کتاب نمونه",pages:"۱۲–۱۵",testsRange:"۲–۹",testCount:10,locked:true});
plan.cells["0_1"]=cell.parse({subject:"شیمی",topic:"تست آموزشی نمونه",categoryId:"study",testCount:15});
plan.cells["0_2"]=cell.parse({subject:"ریاضی",topic:"مرور خطاها و تمرین",categoryId:"study",testCount:12});
plan.cells["6_0"]=cell.parse({subject:"ریاضی",topic:"فعالیت آخر بازهٔ قدیمی",categoryId:"study",testCount:8});
const now=new Date().toISOString(),version:Version={_id:"fixture-v",plan,at:now};
const tasks=tasksFor(plan).filter(t=>t.categoryId!=="rest"),reports:Report[]=tasks.slice(0,2).map((t,i)=>({version:version._id,key:t.key,done:i===0,minutes:i===0?45:15,tests:i===0?10:4,subject:t.subject,topic:t.topic,note:"",reason:i?"نیاز به ادامهٔ تمرین":"",at:now}));
const questions=Array.from({length:6},(_,i)=>({subject:i<4?"زیست‌شناسی":"شیمی",topic:i<4?"مبحث نمونه":"مرور نمونه",difficulty:"متوسط" as const,answer:1}));
const score1:Result={...score(questions,[1,1,2,0,1,0]),title:"آزمون هفتگی نمونه",_id:"fixture-result",at:now,source:"مدرسه",examDate:"2026-12-21",scoringRule:"four-choice-negative-third-v1",scaled:5800,rank:120};
const score2:Result={...score(questions,[1,2,2,2,0,0]),title:"آزمون قبلی نمونه",_id:"fixture-old-result",at:new Date(Date.now()-86400000*7).toISOString(),source:"سایر",scoringRule:"four-choice-negative-third-v1"};
const active:RecordData={current:version,versions:[version],draft:{rev:1,plan},events:[
  {_id:"fixture-exam",kind:"exam",author:student.student,body:"کارنامه برای بررسی",at:now,seen:now},
  {_id:"fixture-analysis",kind:"analysis",author:student.coach,body:"تحلیل نمونه: پاسخ‌های غلط را مرور کن.",at:now,seen:now},
  {_id:"fixture-msg1",kind:"message",author:student.student,body:"گزارش نمونه و درخواست راهنمایی",at:now,seen:now,pinned:true},
  {_id:"fixture-msg2",kind:"message",author:student.coach,body:"پاسخ نمونهٔ مشاور",at:now,seen:now},
  {_id:"fixture-meeting",kind:"meeting",author:student.coach,body:"جلسهٔ نمونه",at:now,date:new Date(Date.now()+86400000).toISOString(),seen:now},
],reports,templates:[],planStatus:"published",expires:new Date(Date.now()+14*86400000).toISOString()};
const empty:RecordData={current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting"};
const browser=await chromium.launch(),results:unknown[]=[];
const names=["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"];
try{
for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]] as const)for(const dark of [false,true])for(const scenario of ["new","legacy"]){
 const data=scenario==="legacy"?active:empty;
 const context=await browser.newContext({viewport:{width,height},reducedMotion:"no-preference",serviceWorkers:"block"});
 let page:any,mutations=0,modelCalls=0;const drafts:any[]=[],errors:string[]=[],unknown:string[]=[];
 try{
  await context.addInitScript((dark:boolean)=>{sessionStorage.setItem("sampa.consult.token","fixture-only");localStorage.setItem("consult.theme",dark?"dark":"light");},dark);
    await context.route("**/*",async (route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
     const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
     if(u.pathname.startsWith("/api/")){
      if(method==="POST"&&u.pathname===("/api/advisor/"+student.student+"/exam-analysis")&&scenario==="legacy"){
        modelCalls++;
        const body=route.request().postDataJSON();assert.equal(body.resultId,score1._id);
        const workspace=buildExamReviewWorkspace(score1);assert.equal(workspace.status,"ready");if(workspace.status!=="ready")return json({error:"fixture"},422);
        assert.equal(body.signature,workspace.signature);
        const topics=examModelContext(workspace).topics;
        return json({source:"model",status:"review-required",signature:workspace.signature,draft:{items:topics.slice(0,2).map(t=>({evidenceId:t.evidenceId,action:t.allowedActions[0]}))}});
      }
      if(method==="POST"&&u.pathname===("/api/study/"+student.student+"/plan")&&scenario==="legacy"){
        const body=route.request().postDataJSON();assert.equal(body.mode,"draft");drafts.push(body.plan);return json({rev:drafts.length+1});
      }
      if(method!=="GET"){mutations++;return json({error:"Read-only fixture"},409);}
      if(u.pathname==="/api/auth/me")return json({user:{id:student.coach,name:"مشاور نمونه",role:"coach"}});
      if(u.pathname==="/api/desk")return json({coach:{uid:student.coach,name:"مشاور نمونه",bio:"نمونه",capacity:10,active:true,email:"fixture@example.invalid"},economy:false,cases:[student]});
      if(u.pathname===("/api/study/"+student.student))return json(data);
      if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(version);
      if(u.pathname===("/api/live/"+student.student+"/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
      if(u.pathname===("/api/advisor/"+student.student+"/availability"))return json({eligible:scenario==="legacy",consented:scenario==="legacy",available:scenario==="legacy",examAvailable:scenario==="legacy",planningAvailable:scenario==="legacy",planningConsentRequired:false});
      if(u.pathname===("/api/exams/"+student.student))return json({results:scenario==="legacy"?[score1,score2]:[],files:scenario==="legacy"?[{_id:"fixture-file",at:now}]:[],level:scenario==="legacy"?2:1});
      if(u.pathname==="/api/catalog")return json(scenario==="legacy"?[{_id:"fixture-resource",kind:"منبع",title:"منبع آموزشی نمونه",date:"",body:"محتوای نمونه برای بررسی رابط"}]:[]);
      if(u.pathname.includes("pulse"))return json([{student:student.student,name:student.name,assigned:true,pending:1,remaining:scenario==="legacy"?5:null,latest:now}]);
      if(u.pathname.startsWith("/api/exams/"))return json({results:[]});
      unknown.push(u.pathname);return json([],200);
     }
     if(method!=="GET")return route.abort();
     const f=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
     if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();
     const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
    });
  page=await context.newPage();await page.clock.setFixedTime(new Date("2026-12-25T20:29:59Z"));page.on("pageerror",(e:Error)=>errors.push(e.message));
  await page.goto(origin+"/#/panel",{waitUntil:"load"});const roster=page.locator(".roster .profileLink").first();await roster.waitFor();await roster.click();await page.locator(".studyHome").waitFor();
  const nav=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");const navButton=qaPanelButton(page,nav,width<=760?"برنامه":"برنامه‌ساز",width<=760);if(width<=760&&!(await navButton.isVisible()))await nav.getByRole("button",{name:"بیشتر",exact:true}).click();await navButton.click();
  const planner=page.locator(".planStudio");await planner.waitFor();await page.evaluate(()=>document.fonts.ready);
  const geometry:unknown[]=[];
  const snap=async(stage:string)=>{
   const drawer=page.locator(".planDrawer[open]");if(await drawer.count()){await page.waitForTimeout(340);const r=await drawer.boundingBox();assert.ok(r&&r.x>=-1&&r.x+r.width<=width+1&&r.width>=Math.min(width-28,354)-2);geometry.push({stage,r});}
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:resolve(out,scenario+"-"+name+"-"+(dark?"dark":"light")+"-"+stage+".png"),fullPage:true,animations:"allow"});
  };
  const openPicker=async()=>{const b=planner.getByRole("button",{name:/انتخاب روز،/});await b.click();const drawer=page.getByRole("dialog",{name:"انتخاب روز"});await drawer.waitFor();await page.waitForTimeout(340);return drawer;};
  const close=async()=>{await page.keyboard.press("Escape");const d=page.locator(".planDrawer[open]");await d.waitFor({state:"detached"});await page.waitForTimeout(200);};
  if(scenario==="legacy"){
   const table=planner.locator(".sheet:not(.preview)");await table.waitFor();
   const rows=table.locator("tbody tr");
   assert.equal(await rows.count(),14);assert.equal(await table.locator("tr[data-plan-day]").count(),7);assert.equal(await table.locator("tr.calendarOutsideRow").count(),7);
   const dayNames=await rows.locator("th").allTextContents();
   assert.deepEqual(dayNames.map((v:string)=>names.find(n=>v.trim().startsWith(n))),[...names,...names]);
   assert.match(await table.locator('tr[data-plan-day="0"]').innerText(),/چهارشنبه/);
   assert.match(await table.locator('tr[data-plan-day="6"]').textContent(),/فعالیت آخر بازهٔ قدیمی/);
   if(width<1120){const select=planner.locator("select[aria-label=روز]");await select.waitFor();assert.equal(await select.locator("optgroup").count(),2);assert.equal(await select.locator("option").count(),7);}
   await snap("01-legacy-grid");
   if(width<1120){
    await planner.getByRole("button",{name:"گزینه‌های برنامه",exact:true}).click();const d=page.locator(".planDrawer[open]");await d.waitFor();await d.getByRole("button",{name:"بازگشت به اهداف روزانه",exact:true}).click();
   }else await planner.getByRole("button",{name:"اهداف روزانه",exact:true}).click();
  }
  await planner.locator(".goalDesk").waitFor();
  const d=await openPicker();const slots=d.locator(".dateDays button");
  assert.equal(await slots.count(),7);
  assert.deepEqual(await slots.locator("strong").allTextContents(),names);
  if(scenario==="legacy"){
    assert.equal(await slots.first().isDisabled(),true);
    assert.equal(await d.locator(".dateDays button[data-in-plan=true]").count(),3);
    assert.match(await slots.filter({hasText:"چهارشنبه"}).innerText(),/۲ دی/);
    await snap("02-legacy-first-calendar");
    await d.getByRole("button",{name:"هفته دوم",exact:true}).click();
    assert.deepEqual(await slots.locator("strong").allTextContents(),names);assert.equal(await d.locator(".dateDays button[data-in-plan=true]").count(),4);
    await snap("03-legacy-second-calendar");
    await d.locator('.dateDays button[data-calendar-day="6"]').click();await d.waitFor({state:"detached"});await planner.getByRole("button",{name:/انتخاب روز، سه‌شنبه/}).waitFor();
    assert.equal(drafts.length,0,"Browsing/choosing existing calendar days cannot save or reschedule a plan.");
    await snap("04-legacy-last-selected");
    await planner.getByRole("button",{name:"ابزارها",exact:true}).click();const tools=page.locator(".planDrawer[open]");await tools.waitFor();await tools.locator('button[data-tool="تنظیم برنامه"]').click();await tools.locator('[name="date"]').waitFor();
    assert.equal(await tools.locator('[name="date"]').inputValue(),"۱۴۰۵/۱۰/۲");
    await tools.locator('[name="title"]').fill("برنامهٔ نمونه تغییر عنوان");
    await tools.getByRole("button",{name:"ذخیره",exact:true}).click();await tools.waitFor({state:"detached"});
    // Wait for the actual autosave to synthetic API. It must preserve old date and data keys.
    for(let i=0;i<45&&!drafts.length;i++)await page.waitForTimeout(100);
    assert.equal(drafts.length,1);assert.deepEqual(drafts[0].startDate,plan.startDate);
    assert.deepEqual(Object.keys(drafts[0].cells).sort(),Object.keys(plan.cells).sort());
    for(const k of Object.keys(plan.cells))assert.equal(drafts[0].cells[k].topic,plan.cells[k].topic);
    await snap("05-legacy-settings-preserved");
  }else{
   assert.equal(await d.locator(".dateDays button:disabled").count(),0);
   assert.equal(await d.locator(".dateDays button[data-in-plan=true]").count(),7);
   await snap("02-new-saturday-friday");await d.locator(".dateWeeks button").nth(1).click();
   assert.deepEqual(await slots.locator("strong").allTextContents(),names);
   assert.equal(await d.locator(".dateDays button[data-in-plan=true]").count(),0);
   await snap("03-new-next-week-browse");await close();assert.equal(drafts.length,0);
  }
  assert.equal(mutations,0);assert.equal(modelCalls,0);assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
  results.push({scenario,name,dark,draftWrites:drafts.length,geometry});console.log("CALENDAR WEEK PASS",scenario,name,dark,drafts.length);
 }catch(e){if(page)await page.screenshot({path:resolve(out,scenario+"-"+name+"-"+(dark?"dark":"light")+"-failure.png"),fullPage:true}).catch(()=>{});results.push({scenario,name,dark,error:String(e),errors,unknown,mutations,drafts});throw e;}finally{await context.close();}
}
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));}
