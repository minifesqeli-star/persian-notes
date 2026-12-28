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
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.COACH_CASE_QA_OUT||"build/planner-maturity-qa");
await mkdir(out,{recursive:true});
const origin="https://coach-case-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه",grade:"دوازدهم تجربی",goal:"تقویت زیست",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:120,serviceState:"active",subjects:[{subject:"زیست‌شناسی",rating:"نیاز به تمرین",strong:"",weak:"مرور مبحث نمونه"},{subject:"فیزیک",rating:"نیاز به تمرین",strong:"",weak:"موضوع بدون گزارش"}]};
const now=new Date().toISOString();
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.startDate=when(saturday(today()),7);plan.meta.title="برنامهٔ هفتگی نمونه";
plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30},{id:"fixture-c",duration:60}];
plan.cells["0_0"]=cell.parse({subject:"ریاضی",topic:"فعالیت قفل‌شده",categoryId:"textbook",locked:true});
plan.blocked=[2];
const version:Version={_id:"fixture-v",plan,at:now};
const prior=structuredClone(plan);prior.startDate=when(today(),-7);prior.cells={};prior.blocked=[];
prior.cells["1_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"edu_test",testCount:12,duration:45});
prior.cells["2_0"]=cell.parse({subject:"شیمی",topic:"مبحث انجام‌شده",categoryId:"edu_test",testCount:10,duration:40});
prior.cells["3_0"]=cell.parse({subject:"ریاضی",topic:"تمرین ناتمام",categoryId:"edu_test",testCount:15,duration:45});
prior.cells["4_0"]=cell.parse({subject:"فیزیک",topic:"فعالیت بی‌گزارش",categoryId:"edu_test",testCount:10,duration:40});
const previous:Version={_id:"fixture-prior",plan:prior,at:now};
const priorTasks=tasksFor(prior);
const reports:Report[]=priorTasks.slice(0,3).map((t,i)=>({version:previous._id,key:t.key,done:i<2,minutes:i===2?15:35,tests:i===2?5:8,subject:t.subject,topic:t.topic,note:"",reason:"",at:now}));
const active:RecordData={current:version,versions:[version,previous],draft:{rev:1,plan},events:[],reports,templates:[],planStatus:"published"};
const empty:RecordData={current:null,versions:[],draft:{rev:1,plan},events:[],reports:[],templates:[],planStatus:"waiting"};
const examQuestions=Array.from({length:12},(_,i)=>({subject:i<5?"زیست‌شناسی":i<10?"فیزیک":"شیمی",topic:i<5?"مرور مبحث نمونه":i<10?"مبحث آزمون بدون سابقه":"مبحث انجام‌شده",difficulty:"متوسط" as const,answer:1}));
const exam:Result={...score(examQuestions,[1,2,2,0,1,1,2,2,0,1,2,0]),title:"آزمون نمونه",_id:"fixture-exam",at:now,scoringRule:"four-choice-negative-third-v1"};
const browser=await chromium.launch(),results:unknown[]=[];
try{
 for(const [name,width,height] of [["desktop",1366,900],["tablet",820,960],["phone",390,844],["compact",320,720]] as const){
 for(const scenario of ["workflow","missing","no-capacity"]){
 const data=active;
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});const errors:string[]=[],unknown:string[]=[];let mutations=0,modelCalls=0;const draftWrites:any[]=[];
   try{
    await context.addInitScript(()=>sessionStorage.setItem("sampa.consult.token","fixture-only"));
    await context.route("**/*",async (route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
     const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
     if(u.pathname.startsWith("/api/")){
      if(method!=="GET"){
        if(u.pathname===("/api/advisor/"+student.student+"/plan-priority")){modelCalls++;return json({error:"No consent fixture"},403);}
        if(u.pathname===("/api/study/"+student.student+"/plan")){const payload=route.request().postDataJSON();draftWrites.push(payload);return json({rev:2});}
        mutations++;return json({error:"Read-only fixture"},409);
      }
      if(u.pathname==="/api/auth/me")return json({user:{id:student.coach,name:"مشاور نمونه",role:"coach"}});
      if(u.pathname==="/api/desk")return json({coach:{uid:student.coach,name:"مشاور نمونه",bio:"نمونه",capacity:10,active:true,email:"fixture@example.invalid"},economy:false,cases:[scenario==="no-capacity"?{...student,dailyMinutes:undefined,weekly:undefined}:student]});
      if(u.pathname===("/api/study/"+student.student))return json(data);
      if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(u.pathname.endsWith(previous._id)?previous:version);
      if(u.pathname===("/api/live/"+student.student+"/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
      if(u.pathname===("/api/advisor/"+student.student+"/availability"))return json({eligible:false,consented:false,planningAvailable:false});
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
    const ready=drawer.locator(".assistantReady"),metrics=ready.locator(".assistantReadyMetrics");
    await metrics.waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    assert.equal(draftWrites.length,0);assert.equal(modelCalls,0);
    await ready.scrollIntoViewIfNeeded();
    assert(await drawer.evaluate((d:HTMLElement)=>{const box=d.getBoundingClientRect();return box.left>=-1&&box.right<=innerWidth+1&&d.scrollWidth<=d.clientWidth+1}));
    assert(await ready.locator(".assistantReadyMetrics").evaluate((g:HTMLElement)=>{const r=[...g.children].map(x=>x.getBoundingClientRect());return r.every(x=>Math.abs(x.top-r[0].top)<1&&Math.abs(x.width-r[0].width)<2)}));
    assert(await drawer.locator(".assistantScopeOptions").evaluate((g:HTMLElement)=>{const r=[...g.children].map(x=>x.getBoundingClientRect());return r.every(x=>x.height>=44&&Math.abs(x.height-r[0].height)<1&&Math.abs(x.top-r[0].top)<1)}));
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-ready.png"),animations:"disabled"});
    if(scenario==="workflow"){
      assert.equal(await metrics.locator("strong").first().innerText(),"۳");
      const graph=drawer.locator(".assistantInput .assistantSchedule");assert.equal(await graph.locator(".assistantScheduleSlots [data-state=suggested]").count(),3);
      assert.match(await ready.innerText(),/هنوز ذخیره نشده/);
      const scope=drawer.locator(".assistantScopeOptions");await scope.getByRole("button",{name:"یک پارت",exact:true}).click();
      await page.waitForFunction(()=>document.querySelector(".assistantReadyMetrics strong")?.textContent==="۱");assert.equal(await graph.locator(".assistantScheduleSlots [data-state=suggested]").count(),1);
      await scope.getByRole("button",{name:"یک هفته",exact:true}).click();await page.waitForFunction(()=>document.querySelector(".assistantReadyMetrics strong")?.textContent==="۳");
      const focus=ready.getByRole("button",{name:/جبران/});await focus.focus();await page.keyboard.press("Enter");assert.equal(await focus.getAttribute("aria-pressed"),"true");
      assert.equal(draftWrites.length,0);assert.equal(modelCalls,0);
      await ready.getByRole("button",{name:/ساخت .* پیشنهاد شخصی/}).click();
      const proposals=drawer.locator(".assistantProposals .assistantProposal");await proposals.first().waitFor();assert.equal(await proposals.count(),3);
      assert.match(await proposals.first().innerText(),/ریاضی.*تمرین ناتمام/s);
      assert.match(await proposals.first().innerText(),/ناتمام قطعی/);
      await drawer.getByRole("button",{name:"لغو انتخاب",exact:true}).click();assert.equal(await proposals.locator("input:checked").count(),0);assert.equal(await drawer.locator(".assistantApply").count(),0);
      await drawer.getByRole("button",{name:"انتخاب همه",exact:true}).click();assert.equal(await proposals.locator("input:checked").count(),3);
      await drawer.getByRole("button",{name:"ویرایش حجم پیشنهاد ۱",exact:true}).click();
      const duration=drawer.getByRole("spinbutton",{name:"مدت پیشنهاد ۱"});await duration.waitFor();await page.waitForFunction(()=>document.activeElement?.getAttribute("aria-label")==="مدت پیشنهاد ۱");assert(await duration.evaluate((x:HTMLInputElement)=>document.activeElement===x));
      await duration.fill("25");
      await drawer.getByRole("button",{name:"بازچینی فعالیت‌های انتخاب‌شده",exact:true}).click();
      await proposals.first().getByText(/۲۵ دقیقه/).waitFor();assert.match(await proposals.first().innerText(),/۲۵ دقیقه/);
      await drawer.locator(".assistantLoadCompare summary").click();assert.match(await drawer.locator(".assistantLoadCompare").innerText(),/هفته/);
      const compare=drawer.locator(".assistantCompare");await compare.waitFor();
      assert(await compare.locator(":scope > summary").evaluate(e=>{const p=getComputedStyle(e,"::after");return (p.content==="none"||p.display==="none")&&e.querySelectorAll("svg").length===1;}),"Comparison has exactly one disclosure indicator");
      const scheduleSummaries=drawer.locator(".assistantScheduleRow > summary");
      assert(await scheduleSummaries.evaluateAll(es=>es.every(e=>{const p=getComputedStyle(e,"::after");return (p.content==="none"||p.display==="none")&&e.querySelectorAll(".assistantScheduleArrow").length===1;})),"Each day has exactly one disclosure indicator");
      assert.equal(await compare.locator(".assistantCompareRow").count(),3);
      assert.equal(await compare.locator(".assistantCompareSide[data-empty=yes] .assistantCompareEmpty").count(),3);
      assert(await compare.evaluate((el:HTMLElement)=>Array.from(el.querySelectorAll(".assistantCompareRow")).every(row=>{
        const r=row.getBoundingClientRect(),empty=row.querySelector(".assistantCompareSide[data-empty=yes]")!.getBoundingClientRect();
        return empty.height<40&&Array.from(row.querySelectorAll("header,.assistantCompareContent,.assistantCompareSide,.assistantCompareMeta")).every(x=>{const b=x.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1;});
      })));
      const ranges=compare.locator('.assistantTimeRange[dir=ltr]');assert.equal(await ranges.count(),3);
      assert(await ranges.evaluateAll((els:HTMLElement[])=>els.every(x=>getComputedStyle(x).direction==="ltr"&&x.scrollWidth<=x.clientWidth+1)));
      await compare.scrollIntoViewIfNeeded();await page.screenshot({path:resolve(out,scenario+"-"+name+"-refine.png"),animations:"disabled"});
      const apply=drawer.getByRole("button",{name:/اعمال .* پیشنهاد در پیش‌نویس/});await apply.waitFor();assert.equal(draftWrites.length,0);assert.match(await drawer.locator(".assistantReviewFooter").innerText(),/انتشار جداگانه/);
      await apply.scrollIntoViewIfNeeded();await page.screenshot({path:resolve(out,scenario+"-"+name+"-confirm.png"),animations:"disabled"});
      await apply.click();await drawer.waitFor({state:"detached"});await page.waitForTimeout(1100);assert.equal(draftWrites.length,1);assert.equal(draftWrites[0].mode,"draft");
      assert.deepEqual(draftWrites[0].plan.cells["0_0"],plan.cells["0_0"]);
    }else if(scenario==="missing"){
      const complete=ready.getByRole("button",{name:/تعیین حجم .* مورد تکمیلی/});await complete.click();
      const missing=drawer.locator(".assistantMissing");assert(await missing.evaluate((x:HTMLDetailsElement)=>x.open));
      await missing.locator(".assistantEstimateChoice input").first().check();
      const estimates=missing.locator("input[type=number]");assert.equal(await estimates.count(),2);assert.equal(await estimates.nth(0).inputValue(),"");assert.equal(await estimates.nth(1).inputValue(),"");
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-unknown-effort.png"),animations:"disabled"});
      await page.waitForTimeout(700);assert.equal(draftWrites.length,0);
    }else{
      assert.equal(await metrics.locator("strong").first().innerText(),"۰");
      assert.match(await ready.locator(".assistantReadyCaution").innerText(),/جا نشد/);
      assert.equal(await ready.getByRole("button",{name:/ساخت .* پیشنهاد شخصی/}).isDisabled(),true,"Unknown capacity must prevent a doomed proposal");
      assert.equal(await drawer.locator(".assistantApply").count(),0);
      const readiness=drawer.getByRole("status",{name:"آمادگی برنامه‌ساز"});
      assert.match(await readiness.innerText(),/ظرفیت مطالعهٔ روزهای انتخابی ثبت نشده است/);
      const capacityDay=readiness.getByLabel("روز برای تنظیم ظرفیت");await capacityDay.waitFor();
      assert.equal(await capacityDay.locator("option[value='2']").count(),0,"Blocked day cannot be offered for capacity recovery");
      assert.equal(await capacityDay.locator("option[value='0']").count(),1,"Eligible target day is offered");
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-unplaced.png"),animations:"disabled"});
      await capacityDay.selectOption("0");
      const form=drawer.locator('input[name="capacity"]');await form.waitFor();
      assert.equal(await form.inputValue(),"","Unknown capacity remains empty; no fabricated default");
      assert.equal(await drawer.getByRole("button",{name:"تنظیم همین روز",exact:true}).isEnabled(),true);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-configure-capacity.png"),animations:"disabled"});
      await page.waitForTimeout(700);assert.equal(draftWrites.length,0);
    }
    assert.equal(modelCalls,0);assert.equal(mutations,0);assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    results.push({name,scenario,draftWrites:draftWrites.length,modelCalls,mutations,unknown,errors});
   }finally{await context.close();}
 }
 }
}finally{await browser.close();}
await writeFile(resolve(out,"results.json"),JSON.stringify(results,null,2));
console.log("Planner maturity verified",results);
