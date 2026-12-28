import {qaPanelButton} from "./qa-panel-destination";
/* Fixture-only review of the actual authenticated coach case workspace bundle.
 * No accounts, real reports, messages or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,tasksFor,dayString,serial} from "../plan";
import {buildPersonalContext,placePersonalContext} from "../personalPlanSuggestion";
import {validateLocalPlanBatch} from "../localPlanSuggestion";
import type {RecordData,Report,Student,Version} from "../src/types";
import {score,type Result} from "../academic";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.COACH_CASE_QA_OUT||"build/planner-copilot-qa");
await mkdir(out,{recursive:true});
const origin="https://coach-case-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه",grade:"دوازدهم تجربی",goal:"تقویت زیست",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:120,serviceState:"active",subjects:[{subject:"زیست‌شناسی",rating:"نیاز به تمرین",strong:"",weak:"مرور مبحث نمونه"},{subject:"فیزیک",rating:"نیاز به تمرین",strong:"",weak:"موضوع بدون گزارش"}]};
const now=new Date().toISOString();
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.startDate=today();plan.meta.title="برنامهٔ هفتگی نمونه";
plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30},{id:"fixture-c",duration:60}];
plan.cells["0_0"]=cell.parse({subject:"ریاضی",topic:"فعالیت قفل‌شده",categoryId:"textbook",locked:true});
plan.blocked=[2];
const version:Version={_id:"fixture-v",plan,at:now};
const prior=structuredClone(plan);prior.startDate=when(today(),-7);prior.cells={};prior.blocked=[];
prior.cells["1_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"edu_test",testCount:12,duration:45});
prior.cells["2_0"]=cell.parse({subject:"شیمی",topic:"مبحث انجام‌شده",categoryId:"edu_test",testCount:10,duration:40});
prior.cells["3_0"]=cell.parse({subject:"ریاضی",topic:"مبحث بی‌گزارش",categoryId:"edu_test",testCount:15,duration:45});
const previous:Version={_id:"fixture-prior",plan:prior,at:now};
const priorTasks=tasksFor(prior);
const reports:Report[]=priorTasks.slice(0,2).map((t,i)=>({version:previous._id,key:t.key,done:i===1,minutes:i===0?15:35,tests:i===0?4:8,subject:t.subject,topic:t.topic,note:"",reason:"",at:now}));
const active:RecordData={current:version,versions:[version,previous],draft:{rev:1,plan},events:[],reports,templates:[],planStatus:"published"};
const empty:RecordData={current:null,versions:[],draft:{rev:1,plan},events:[],reports:[],templates:[],planStatus:"waiting"};
const examQuestions=Array.from({length:12},(_,i)=>({subject:i<5?"زیست‌شناسی":i<10?"فیزیک":"شیمی",topic:i<5?"مرور مبحث نمونه":i<10?"مبحث آزمون بدون سابقه":"مبحث انجام‌شده",difficulty:"متوسط" as const,answer:1}));
const exam:Result={...score(examQuestions,[1,2,2,0,1,1,2,2,0,1,2,0]),title:"آزمون نمونه",_id:"fixture-exam",at:now,scoringRule:"four-choice-negative-third-v1"};
const browser=await chromium.launch(),results:unknown[]=[];
try{
 for(const [name,width,height] of [["desktop",1366,900],["phone",390,844],["compact",320,720]] as const){
 for(const scenario of ["local","ranked","fallback"]){
 const data=active;
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});const errors:string[]=[],unknown:string[]=[];let mutations=0,modelCalls=0;
   try{
    await context.addInitScript(()=>sessionStorage.setItem("sampa.consult.token","fixture-only"));
    await context.route("**/*",async (route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
     const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
     if(u.pathname.startsWith("/api/")){
      if(method!=="GET"){if(u.pathname===("/api/advisor/"+student.student+"/plan-priority")){modelCalls++;const body=route.request().postDataJSON();assert.deepEqual(Object.keys(body),["candidates"]);assert(!JSON.stringify(body).includes("نمونه"));assert.equal(body.candidates.length,2);return json({order:scenario==="fallback"?["C1","C1"]:["C2","C1"],source:"model",status:"review-required"});}mutations++;return json({error:"Read-only fixture"},409);}
      if(u.pathname==="/api/auth/me")return json({user:{id:student.coach,name:"مشاور نمونه",role:"coach"}});
      if(u.pathname==="/api/desk")return json({coach:{uid:student.coach,name:"مشاور نمونه",bio:"نمونه",capacity:10,active:true,email:"fixture@example.invalid"},economy:false,cases:[student]});
      if(u.pathname===("/api/study/"+student.student))return json(data);
      if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(u.pathname.endsWith(previous._id)?previous:version);
      if(u.pathname===("/api/live/"+student.student+"/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
      if(u.pathname===("/api/advisor/"+student.student+"/availability"))return json({eligible:scenario!=="local",consented:scenario!=="local",planningAvailable:scenario!=="local"});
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
    const scope=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");
    const nav=qaPanelButton(page,scope,width<=760?"برنامه":"برنامه‌ساز",width<=760);
    if(width<=760&&!(await nav.isVisible()))await scope.getByRole("button",{name:"بیشتر",exact:true}).click();
    await nav.click();const planner=page.locator(".planStudio");await planner.waitFor();
    await planner.getByRole("button",{name:"ابزارها",exact:true}).click();
    const drawer=page.locator(".planDrawer[open]");await drawer.waitFor();await drawer.getByRole("button",{name:/دستیار برنامه‌ساز/}).click();
      const targetWeek=drawer.getByRole("combobox",{name:"هفته هدف"});await targetWeek.waitFor();if(await targetWeek.locator("option").count()>1)await targetWeek.selectOption({index:1});
    await drawer.locator(".assistantEvidenceMetrics").waitFor();
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-initial.png"),animations:"disabled"});
    if(scenario==="local"){
      await drawer.locator(".assistantMissing summary").click();
      await drawer.locator(".assistantEstimateChoice input").first().check();
      const estimates=drawer.locator(".assistantMissing input[type=number]");assert.equal(await estimates.count(),2);
      assert.equal(await estimates.nth(0).inputValue(),"");assert.equal(await estimates.nth(1).inputValue(),"");
      await drawer.getByRole("button",{name:/ساخت پیش‌نویس .* مورد تکمیلی/}).click();
      await drawer.getByRole("alert").waitFor();
      await estimates.nth(0).fill("25");await estimates.nth(1).fill("0");
      await drawer.getByRole("button",{name:/ساخت پیش‌نویس .* مورد تکمیلی/}).click();
      await drawer.getByRole("button",{name:/اعمال .* پیشنهاد در پیش‌نویس/}).waitFor();
      assert.equal(await drawer.locator(".assistantProposal").count(),1);
      await drawer.locator(".assistantLoadCompare summary").click();
      assert.match(await drawer.locator(".assistantLoadCompare").innerText(),/هفته/);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-review.png"),animations:"disabled"});
      await drawer.getByRole("button",{name:"رد همه",exact:true}).click();
      assert.equal(modelCalls,0);
    }else{
      await drawer.locator(".assistantExternal summary").click();
      await drawer.getByRole("button",{name:"اولویت‌بندی همین پیشنهادها"}).click();
      if(scenario==="fallback"){
        await drawer.getByRole("alert").waitFor();
        await drawer.getByRole("button",{name:/ساخت .* پیشنهاد شخصی/}).click();
        await drawer.getByRole("button",{name:/اعمال .* پیشنهاد در پیش‌نویس/}).waitFor();
        assert.match(await drawer.locator(".assistantProposal").first().innerText(),/زیست/);
      }else{
        await drawer.getByRole("button",{name:/اعمال .* پیشنهاد در پیش‌نویس/}).waitFor();
        assert.match(await drawer.locator(".assistantProposal").first().innerText(),/شیمی/);
        assert.match(await drawer.locator(".assistantHeader").last().innerText(),/اولویت مدل بیرونی/);
      }
      assert.equal(modelCalls,1);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-review.png"),animations:"disabled"});
      await drawer.getByRole("button",{name:"رد همه",exact:true}).click();
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    assert.equal(mutations,0);assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
    results.push({name,scenario,mutations,modelCalls,unknown,errors});
   }finally{await context.close();}
 }
 }
}finally{await browser.close();}
await writeFile(resolve(out,"results.json"),JSON.stringify(results,null,2));
console.log("Planner copilot verified",results);
