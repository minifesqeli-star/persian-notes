import {qaPanelButton} from "./qa-panel-destination";
/* Fixture-only review of the actual authenticated coach case workspace bundle.
 * No accounts, real reports, messages or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,saturday,tasksFor,dayString,serial} from "../plan";
import {buildPersonalContext,placePersonalContext} from "../personalPlanSuggestion";
import {validateLocalPlanBatch} from "../localPlanSuggestion";
import type {RecordData,Report,Student,Version} from "../src/types";
import {score,type Result} from "../academic";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.COACH_CASE_QA_OUT||"build/planner-scope-qa");
await mkdir(out,{recursive:true});
const origin="https://coach-case-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه",grade:"دوازدهم تجربی",goal:"تقویت زیست",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:120,serviceState:"active",subjects:[{subject:"زیست‌شناسی",rating:"نیاز به تمرین",strong:"",weak:"مرور مبحث نمونه"},{subject:"فیزیک",rating:"نیاز به تمرین",strong:"",weak:"موضوع بدون گزارش"}]};
const now=new Date().toISOString();
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.startDate=when(saturday(today()),7);plan.meta.title="برنامهٔ هفتگی نمونه";
plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30},{id:"fixture-c",duration:60}];
plan.cells["0_0"]=cell.parse({subject:"ریاضی",topic:"فعالیت قفل‌شده",categoryId:"textbook",locked:true});
plan.blocked=[2];plan.cells["1_0"]=cell.parse({subject:"استراحت",categoryId:"rest"});
const version:Version={_id:"fixture-v",plan,at:now};
const prior=structuredClone(plan);prior.startDate=when(today(),-7);prior.cells={};prior.blocked=[];
for(let i=0;i<12;i++)prior.cells[Math.floor(i/2)+"_"+(i%2)]=cell.parse({subject:"درس نمونه "+i,topic:"مبحث مستند "+i,categoryId:"edu_test",testCount:10,duration:40});
const previous:Version={_id:"fixture-prior",plan:prior,at:now};
const priorTasks=tasksFor(prior);
const reports:Report[]=priorTasks.slice(0,11).map((t,i)=>({version:previous._id,key:t.key,done:true,minutes:20,tests:8,subject:t.subject,topic:t.topic,note:"",reason:"",at:now}));
const active:RecordData={current:version,versions:[version,previous],draft:{rev:1,plan},events:[],reports,templates:[],planStatus:"published"};
const empty:RecordData={current:null,versions:[],draft:{rev:1,plan},events:[],reports:[],templates:[],planStatus:"waiting"};
const examQuestions=Array.from({length:12},(_,i)=>({subject:i<5?"زیست‌شناسی":i<10?"فیزیک":"شیمی",topic:i<5?"مرور مبحث نمونه":i<10?"مبحث آزمون بدون سابقه":"مبحث انجام‌شده",difficulty:"متوسط" as const,answer:1}));
const exam:Result={...score(examQuestions,[1,2,2,0,1,1,2,2,0,1,2,0]),title:"آزمون نمونه",_id:"fixture-exam",at:now,scoringRule:"four-choice-negative-third-v1"};
const browser=await chromium.launch(),results:unknown[]=[];
try{
 for(const [name,width,height] of [["desktop",1366,900],["phone",390,844],["compact",320,720]] as const){
 for(const scenario of ["part","day","week","ranked"]){
 const data=active;
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});const errors:string[]=[],unknown:string[]=[];let mutations=0,modelCalls=0;const draftWrites:any[]=[];
   try{
    await context.addInitScript(()=>sessionStorage.setItem("sampa.consult.token","fixture-only"));
    await context.route("**/*",async (route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
     const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
     if(u.pathname.startsWith("/api/")){
      if(method!=="GET"){
        if(u.pathname===("/api/advisor/"+student.student+"/plan-priority")){modelCalls++;assert.equal(scenario,"ranked");const body=route.request().postDataJSON();assert.equal(body.candidates.length,5);assert(!JSON.stringify(body).includes("مستند"));return json({order:["C5","C4","C3","C2","C1"],source:"model",status:"review-required"});}
        if(u.pathname===("/api/study/"+student.student+"/plan")){const payload=route.request().postDataJSON();draftWrites.push(payload);return json({rev:2});}
        mutations++;return json({error:"Read-only fixture"},409);
      }
      if(u.pathname==="/api/auth/me")return json({user:{id:student.coach,name:"مشاور نمونه",role:"coach"}});
      if(u.pathname==="/api/desk")return json({coach:{uid:student.coach,name:"مشاور نمونه",bio:"نمونه",capacity:10,active:true,email:"fixture@example.invalid"},economy:false,cases:[student]});
      if(u.pathname===("/api/study/"+student.student))return json(data);
      if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(u.pathname.endsWith(previous._id)?previous:version);
      if(u.pathname===("/api/live/"+student.student+"/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
      if(u.pathname===("/api/advisor/"+student.student+"/availability"))return json({eligible:scenario==="ranked",consented:scenario==="ranked",planningAvailable:scenario==="ranked"});
      if(u.pathname===("/api/exams/"+student.student))return json({results:[exam],files:[],level:1});
      if(u.pathname==="/api/catalog")return json([]);
      if(u.pathname.includes("pulse"))return json([{student:student.student,name:student.name,assigned:true,pending:1,remaining:5,latest:now}]);
      if(u.pathname.startsWith("/api/exams/"))return json({results:[]});
      unknown.push(u.pathname);return json([],200);
     }
     if(method!=="GET")return route.abort();
     const f=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
     if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();
     const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
    });
    const page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));
    await page.goto(origin+"/#/panel",{waitUntil:"load"});
    const profile=page.locator(".roster .profileLink").first();await profile.waitFor();await profile.click();
    const home=page.locator(".studyHome .reportDesk");await home.waitFor();await page.evaluate(()=>document.fonts.ready);
    const scopeNav=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");
    const nav=qaPanelButton(page,scopeNav,width<=760?"برنامه":"برنامه‌ساز",width<=760);
    if(width<=760&&!(await nav.isVisible()))await scopeNav.getByRole("button",{name:"بیشتر",exact:true}).click();
    await nav.click();const planner=page.locator(".planStudio");await planner.waitFor();
    await planner.getByRole("button",{name:"ابزارها",exact:true}).click();
    const drawer=page.locator(".planDrawer[open]");await drawer.waitFor();await drawer.getByRole("button",{name:/دستیار برنامه‌ساز/}).click();
    await drawer.locator(".assistantEvidenceMetrics").waitFor();
    const scope=drawer.locator(".assistantScopeOptions");
    if(scenario==="part"){
      await scope.getByRole("button",{name:"یک پارت",exact:true}).click();
      await drawer.getByRole("combobox",{name:"روز هدف"}).selectOption("1");
      await drawer.getByRole("combobox",{name:"پارت هدف"}).selectOption("2");
    }else if(scenario==="day"){
      await scope.getByRole("button",{name:"یک روز",exact:true}).click();await drawer.getByRole("combobox",{name:"روز هدف"}).selectOption("4");
    }else await scope.getByRole("button",{name:"یک هفته",exact:true}).click();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    const initialSchedule=drawer.locator(".assistantInput .assistantSchedule");
    await drawer.locator(".assistantReadyMetrics").waitFor();await initialSchedule.locator(".assistantScheduleSlots [data-state=suggested]").first().waitFor();assert.equal(draftWrites.length,0);assert.equal(modelCalls,0);
    if(scenario==="part"){const initialRow=initialSchedule.locator(".assistantScheduleRow");assert(await initialRow.evaluate((x:HTMLDetailsElement)=>x.open));assert.equal(await initialRow.locator(".assistantDayActivity[data-tone=suggested]").count(),1);assert.match(await initialRow.locator(".assistantDayActivity[data-tone=suggested]").innerText(),/مبحث مستند/);}
    if(scenario==="week"||scenario==="ranked"){
      const lockRow=initialSchedule.locator(".assistantScheduleRow[data-day=\"0\"]");
      assert.equal(await lockRow.evaluate((x:HTMLDetailsElement)=>x.open),false);
      await lockRow.locator("summary").focus();await page.keyboard.press("Enter");await lockRow.locator(".assistantDayDetails").waitFor();
      assert.match(await lockRow.locator(".assistantDayActivity[data-tone=locked]").innerText(),/فعالیت قفل‌شده/);
      assert(await lockRow.locator(".assistantDayActivityIcon svg").count());
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-initial-details.png"),animations:"disabled"});
      await lockRow.locator("summary").focus();await page.keyboard.press("Enter");await lockRow.locator(".assistantDayDetails").waitFor({state:"hidden"});
    }
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-initial.png"),animations:"disabled"});
    if(scenario==="ranked"){
      await drawer.locator(".assistantExternal summary").click();await drawer.getByRole("button",{name:"اولویت‌بندی همین پیشنهادها"}).click();
    }else await drawer.getByRole("button",{name:/ساخت .* پیشنهاد شخصی/}).click();
    const apply=drawer.getByRole("button",{name:/اعمال .* پیشنهاد در پیش‌نویس/});await apply.waitFor();
    const review=drawer.locator(".assistantReview .assistantSchedule");await review.waitFor();
    const proposals=drawer.locator(".assistantProposals .assistantProposal"),n=await proposals.count();
    if(scenario==="part"){
      assert.equal(n,1);assert.equal(await review.locator("[data-day='1'] [data-state=suggested]").count(),1);
      assert.equal(await review.locator("[data-day='1'] [data-state=suggested]").innerText(),"۳");
    }else if(scenario==="day"){
      assert.equal(await review.locator(".assistantScheduleRow").count(),1);assert.equal(await review.locator("[data-day='4'] [data-state=suggested]").count(),n);assert(n>=1&&n<=3);
    }else{
      assert(n>5);assert.equal(await review.locator(".assistantScheduleRow").count(),7);
      assert((await review.locator(".assistantScheduleRow:has([data-state=suggested])").count())>=5);
      assert.equal(await review.locator("[data-day='2'] [data-state=suggested]").count(),0);
      assert.equal(await review.locator("[data-day='0'] [data-state=locked]").count(),1);
      assert.equal(await review.locator("[data-day='1'] [data-state=rest]").count(),1);
    }
    const suggested=review.locator(".assistantDayActivity[data-tone=suggested]");assert.equal(await suggested.count(),n);
    const detailRow=review.locator(".assistantScheduleRow:has(.assistantDayActivity[data-tone=suggested])").first();
    if(!(await detailRow.evaluate((x:HTMLDetailsElement)=>x.open))){await detailRow.locator("summary").focus();await page.keyboard.press("Enter");}
    await detailRow.locator(".assistantDayDetails").waitFor();
    assert.match(await detailRow.locator(".assistantDayActivity[data-tone=suggested]").first().innerText(),/مبحث مستند/);
    assert.match(await detailRow.locator(".assistantDayActivity[data-tone=suggested]").first().innerText(),/پیشنهاد جدید/);
    assert.match(await detailRow.locator(".assistantDayActivity[data-tone=suggested]").first().innerText(),/دقیقه/);
    assert(await detailRow.locator(".assistantDayActivity[data-tone=suggested] .assistantDayActivityIcon svg").count());
    if(scenario==="week"||scenario==="ranked"){
      const restRow=review.locator(".assistantScheduleRow[data-day=\"1\"]");
      if(!(await restRow.evaluate((x:HTMLDetailsElement)=>x.open))){await restRow.locator("summary").click();}
      assert.match(await restRow.locator(".assistantDayActivity[data-tone=rest]").innerText(),/استراحت/);
    }
    await detailRow.locator(".assistantDayDetails").scrollIntoViewIfNeeded();
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-review-details.png"),animations:"disabled"});
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-review.png"),animations:"disabled"});
    await apply.scrollIntoViewIfNeeded();await page.screenshot({path:resolve(out,scenario+"-"+name+"-review-bottom.png"),animations:"disabled"});
    await page.waitForTimeout(650);assert.equal(draftWrites.length,0);
    if(scenario==="week"){
      const choice=proposals.locator("input[type=checkbox]").first();await choice.uncheck();await page.waitForFunction(expected=>document.querySelectorAll(".assistantReview .assistantScheduleSlots [data-state=suggested]").length===expected,n-1);assert.equal(await review.locator(".assistantScheduleSlots [data-state=suggested]").count(),n-1);assert.equal(await review.locator(".assistantDayActivity[data-tone=suggested]").count(),n-1);
      await apply.click();await drawer.waitFor({state:"detached"});await page.waitForTimeout(1100);
      assert.equal(draftWrites.length,1);assert.equal(draftWrites[0].mode,"draft");
      assert.deepEqual(draftWrites[0].plan.cells["0_0"],plan.cells["0_0"]);
      assert.deepEqual(draftWrites[0].plan.cells["1_0"],plan.cells["1_0"]);
      assert.equal(Object.keys(draftWrites[0].plan.cells).length,Object.keys(plan.cells).length+n-1);
    }else{
      await drawer.getByRole("button",{name:"رد همه",exact:true}).click();await page.waitForTimeout(650);assert.equal(draftWrites.length,0);
    }
    assert.equal(modelCalls,scenario==="ranked"?1:0);assert.equal(mutations,0);assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    results.push({name,scenario,n,draftWrites:draftWrites.length,mutations,modelCalls,unknown,errors});
   }finally{await context.close();}
 }
 }
}finally{await browser.close();}
await writeFile(resolve(out,"results.json"),JSON.stringify(results,null,2));
console.log("Planner scopes verified",results);
