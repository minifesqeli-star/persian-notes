import {qaPanelButton} from "./qa-panel-destination";
/* Fixture-only review of the actual authenticated coach case workspace bundle.
 * No accounts, real reports, messages or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,tasksFor,dayString,serial} from "../plan";
import {buildExamReviewWorkspace,localExamDraft} from "../examAnalysisWorkspace";
import {createExamPlanHandoff,verifyExamPlanHandoff,previewExamPlan} from "../examPlanHandoff";
import {validateLocalPlanBatch} from "../localPlanSuggestion";
import type {RecordData,Report,Student,Version} from "../src/types";
import {score,type Result} from "../academic";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.COACH_CASE_QA_OUT||"build/exam-handoff-qa");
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
const olderQuestions=examQuestions.map(q=>({...q,topic:"قدیمی "+q.topic}));
const older:Result={...score(olderQuestions,[1,2,2,0,1,1,2,2,0,1,2,0]),title:"آزمون قدیمی منتخب",_id:"fixture-old",at:new Date(Date.now()-86400000).toISOString(),scoringRule:"four-choice-negative-third-v1"};
const latest:Result={...exam,title:"آزمون جدید"};
const workspace=buildExamReviewWorkspace(older);
assert.equal(workspace.status,"ready");
if(workspace.status!=="ready")throw Error("fixture");
const first=localExamDraft(workspace).items[0],handoff=createExamPlanHandoff(student.student,older,workspace,[{...first,note:"یادداشت نمونه"}]);
assert.equal(handoff.actions.length,1);assert.equal(handoff.resultId,older._id);assert(verifyExamPlanHandoff(handoff,student.student,[latest,older]));assert(!verifyExamPlanHandoff(handoff,"other-student",[latest,older]));assert(!verifyExamPlanHandoff(handoff,student.student,[latest]));
assert.equal(previewExamPlan(plan,handoff,student.student,{[first.evidenceId]:{selected:true,minutes:"",tests:""}},120).items.length,0);
const snap=JSON.stringify(plan),projected=previewExamPlan(plan,handoff,student.student,{[first.evidenceId]:{selected:true,minutes:"30",tests:"0"}},120);
assert.equal(projected.items.length,1);assert.equal(JSON.stringify(plan),snap);assert.deepEqual(projected.plan.cells["0_0"],plan.cells["0_0"]);assert.match(projected.plan.cells[projected.items[0].suggestion.key].instruction||"",/آزمون قدیمی منتخب/);
assert.equal(previewExamPlan(plan,handoff,student.student,{[first.evidenceId]:{selected:true,minutes:"360",tests:"0"}},120).unplaced.length,1);
const browser=await chromium.launch(),results:unknown[]=[];
try{
 for(const [name,width,height] of [["desktop",1366,900],["phone",390,844],["compact",320,720]] as const){
 for(const scenario of ["reject","apply"]){
 const data=active;
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});const errors:string[]=[],unknown:string[]=[];let mutations=0;const draftWrites:any[]=[];
   try{
    await context.addInitScript(()=>sessionStorage.setItem("sampa.consult.token","fixture-only"));
    await context.route("**/*",async (route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
     const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
     if(u.pathname.startsWith("/api/")){
      if(method!=="GET"){if(u.pathname===("/api/study/"+student.student+"/plan")){const payload=route.request().postDataJSON();draftWrites.push(payload);return json({rev:2});}mutations++;return json({error:"Read-only fixture"},409);}
      if(u.pathname==="/api/auth/me")return json({user:{id:student.coach,name:"مشاور نمونه",role:"coach"}});
      if(u.pathname==="/api/desk")return json({coach:{uid:student.coach,name:"مشاور نمونه",bio:"نمونه",capacity:10,active:true,email:"fixture@example.invalid"},economy:false,cases:[student]});
      if(u.pathname===("/api/study/"+student.student))return json(data);
      if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(u.pathname.endsWith(previous._id)?previous:version);
      if(u.pathname===("/api/live/"+student.student+"/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
      if(u.pathname===("/api/advisor/"+student.student+"/availability"))return json({eligible:false,consented:false});
      if(u.pathname===("/api/exams/"+student.student))return json({results:[latest,older],files:[],level:1});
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
    const nav=qaPanelButton(page,scope,"آزمون",width<=760);
    if(width<=760&&!(await nav.isVisible()))await scope.getByRole("button",{name:"بیشتر",exact:true}).click();
    await nav.click();
    await page.locator(".examSections").getByRole("button",{name:"تحلیل"}).click();
    const evidence=page.locator(".examEvidencePanel");
    await evidence.locator(".coachEvidencePicker select").selectOption(older._id);
    const review=evidence.locator(".coachAnalysisWorkspace");
    await review.getByRole("button",{name:"ساخت چک‌لیست محلی"}).click();
    await review.getByRole("checkbox").first().check();
    await review.getByRole("button",{name:/مرور نهایی/}).click();
    assert.match(await review.locator("textarea[readonly]").inputValue(),/قدیمی/);
    await review.getByRole("button",{name:"انتقال پیشنهادهای بازبینی‌شده به برنامه‌ساز"}).click();
    const transfer=page.locator(".examPlanTransfer");await transfer.waitFor();
    await transfer.locator("input[type=number]").first().waitFor();
    assert.equal(await transfer.locator(".assistantTask").count(),1);
    assert.match(await transfer.innerText(),/آزمون قدیمی منتخب/);
    assert(!((await transfer.innerText()).includes("آزمون جدید")));
    assert.equal(await transfer.getByRole("spinbutton").nth(0).inputValue(),"");assert.equal(await transfer.getByRole("spinbutton").nth(1).inputValue(),"");
    assert.equal(await draftWrites.length,0);
    await page.screenshot({path:resolve(out,name+"-"+scenario+"-initial.png"),animations:"disabled"});
    await transfer.getByRole("button",{name:/پیش‌نمایش/}).click();
    assert.match(await transfer.innerText(),/جایگذاری‌نشده/);
    assert.equal(await transfer.getByRole("button",{name:/تأیید و اعمال/}).count(),0);
    await transfer.getByRole("spinbutton").nth(0).fill("30");await transfer.getByRole("spinbutton").nth(1).fill("0");
    await transfer.getByRole("button",{name:/پیش‌نمایش/}).click();
    const apply=transfer.getByRole("button",{name:/تأیید و اعمال/});await apply.waitFor();
    await page.screenshot({path:resolve(out,name+"-"+scenario+"-review.png"),animations:"disabled"});
    await page.waitForTimeout(700);assert.equal(draftWrites.length,0);
    if(scenario==="reject"){await transfer.getByRole("button",{name:"رد همه و بازگشت به برنامه"}).click();await transfer.waitFor({state:"detached"});await page.waitForTimeout(750);assert.equal(draftWrites.length,0);}
    else{await apply.click();await transfer.waitFor({state:"detached"});await page.waitForFunction(()=>!!document.querySelector(".planStudio"));await page.waitForTimeout(1200);assert(draftWrites.length>=1);assert(draftWrites.every(x=>x.mode==="draft"));const saved=draftWrites.at(-1).plan;assert.deepEqual(saved.cells["0_0"],plan.cells["0_0"]);assert(Object.values(saved.cells).some((c:any)=>c.instruction?.includes("آزمون قدیمی منتخب")));assert(!Object.values(saved.cells).some((c:any)=>c.instruction?.includes("آزمون جدید")));}
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    assert.equal(mutations,0);assert.deepEqual(errors,[]);
    results.push({name,scenario,mutations,draftWrites:draftWrites.length,errors,unknown});
   }finally{await context.close();}
 }
 }
}finally{await browser.close();}
await writeFile(resolve(out,"results.json"),JSON.stringify(results,null,2));
console.log("Exam handoff verified",results);
