/* Approved coach UX regression against the actual compiled app.
 * No accounts, real reports, messages or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,saturday,tasksFor,dayString,serial} from "../plan";
import type {RecordData,Report,Student,Version} from "../src/types";
import {score,type Result} from "../academic";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.COACH_CASE_QA_OUT||"build/ux-approved-coach");
await mkdir(out,{recursive:true});
const origin="https://coach-case-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه با نام خانوادگی بلند و دو بخشی",grade:"دوازدهم تجربی",goal:"تقویت زیست",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:120,serviceState:"active",subjects:[{subject:"زیست‌شناسی",rating:"نیاز به تمرین",strong:"",weak:"مرور مبحث نمونه"},{subject:"فیزیک",rating:"نیاز به تمرین",strong:"",weak:"موضوع بدون گزارش"}]};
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
const active:RecordData={current:version,versions:[version,previous],draft:{rev:1,plan},events:[{_id:"fixture-msg",kind:"message",author:student.student,body:"گزارش نمونه و درخواست راهنمایی برای برنامهٔ هفتهٔ آینده",at:now,seen:now}],reports,templates:[],planStatus:"published"};
const empty:RecordData={current:null,versions:[],draft:{rev:1,plan},events:[],reports:[],templates:[],planStatus:"waiting"};
const examQuestions=Array.from({length:12},(_,i)=>({subject:i<5?"زیست‌شناسی":i<10?"فیزیک":"شیمی",topic:i<5?"مرور مبحث نمونه":i<10?"مبحث آزمون بدون سابقه":"مبحث انجام‌شده",difficulty:"متوسط" as const,answer:1}));
const exam:Result={...score(examQuestions,[1,2,2,0,1,1,2,2,0,1,2,0]),title:"آزمون نمونه",_id:"fixture-exam",at:now,scoringRule:"four-choice-negative-third-v1"};


const widths=[320,360,375,390,414,430,768,820,844,1024,1280,1366,1440,1920,2560];
const representative=new Set([320,390,820,1366]);
const browser=await chromium.launch(),coverage:any[]=[],checks:any[]=[];
function syntheticContext(){return {version:"saie-context-v1",mode:"local",calendar:{academicYear:"1405-1406",asOf:"2026-12-26"},selection:{grade:12,field:"experimental",level:"average",goal:null},serviceLevel:2,profile:{version:"synthetic-profile",academic:{grade:12,field:"experimental"},capacity:{weeklyUpperBoundMinutes:1260},history:{window:{},totals:{reportCoveragePct:75,completionAmongReportedPct:67}},subjects:[{subject:"زیست‌شناسی",rating:"نیاز به تمرین",weakNotePresent:true,strongNotePresent:false}],limitations:[],examSummary:{status:"ready",unavailable:0,records:1}},latestExam:{status:"ready",score:{wrong:5,blank:3},actions:[],limitations:[]},knowledge:null,limitations:["منبع تقویم تأییدشده برای نمونهٔ مصنوعی تعریف نشده است."]}}
async function metric(page:any,selector:string){
 const locator=page.locator(selector+":visible").first();
 await locator.waitFor();
 return locator.evaluate((e:HTMLElement)=>{
  const s=getComputedStyle(e),r=e.getBoundingClientRect();
  return {font:parseFloat(s.fontSize),line:parseFloat(s.lineHeight),root:parseFloat(getComputedStyle(document.documentElement).fontSize),height:r.height,width:r.width,clientWidth:e.clientWidth,scrollWidth:e.scrollWidth,paddingStart:parseFloat(s.paddingInlineStart),paddingEnd:parseFloat(s.paddingInlineEnd),paddingTop:parseFloat(s.paddingBlockStart),borderTop:parseFloat(s.borderBlockStartWidth),borderStyle:s.borderBlockStartStyle,color:s.color,whiteSpace:s.whiteSpace,text:e.textContent?.trim(),placeholder:(e as HTMLInputElement).placeholder??null,value:(e as HTMLInputElement).value??null,disabled:(e as HTMLButtonElement).disabled??null};
 });
}
async function verify(page:any,stage:string,width:number){
 const result:any={stage,width,documentWidth:await page.evaluate(()=>document.documentElement.scrollWidth)};
 assert.ok(result.documentWidth<=width+1,stage+" document overflow at "+width);
 const d=page.locator(".planDrawer[open]");
 if(await d.count()){const sizes=await d.evaluate((e:HTMLElement)=>[e.scrollWidth,e.clientWidth]);assert.ok(sizes[0]<=sizes[1]+1,stage+" drawer overflow at "+width);}
 // Verify each numbered change at its original measured viewport; repeat wide and mobile.
 const test=async(id:string,selector:string,target:number,extra?:(m:any)=>void)=>{
  const m=await metric(page,selector);assert.ok(m.font>=target*m.root/16-.08,id+" font "+m.font+" @"+width);
  extra?.(m);checks.push({id,width,stage,metric:m});return m;
 };
 const save=async(id:string,selector:string)=>{
  if(!representative.has(width))return;
  await page.locator(selector+":visible").first().scrollIntoViewIfNeeded();
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:resolve(out,id+"-"+width+"-"+stage+".png"),animations:"disabled"});
 };
 if(stage==="roster"){
  if(width<=430){const tabs=page.locator(".rosterFilters button:visible");assert.equal(await tabs.count(),5,"UX-200 five tabs");await test("UX-200",".rosterFilters button",12,m=>{assert.equal(m.whiteSpace,"normal");assert.ok(m.scrollWidth<=m.clientWidth+1);});await save("UX-200",".rosterFilters button");}
  if(width<=430){await test("UX-201",".pupilMobileDetail",13,m=>assert.ok(m.scrollWidth<=m.clientWidth+1));await save("UX-201",".pupilMobileDetail");}
 }
 if(stage==="caseSubjects"){await test("UX-202",".subjectFacts dt",13,m=>assert.ok(m.scrollWidth<=m.clientWidth+1));await save("UX-202",".subjectFacts dt");}
 if(stage==="caseHistory"){await test("UX-203",".archiveDayCount small",12.5);await save("UX-203",".archiveDayCount small");}
 if(stage==="planner"){
  await test("UX-204",".chooseStudent .studentPickLabel small",12);
  const delta=await page.evaluate(()=>{const a=document.querySelector(".chooseStudent")!.getBoundingClientRect(),b=document.querySelector(".editorCommands")!.getBoundingClientRect();return Math.abs(a.y+a.height/2-b.y-b.height/2);});
  if(width<=430)assert.ok(delta<=10,"UX-204 centered one-row toolbar: "+delta);
  await save("UX-204",".chooseStudent .studentPickLabel small");
 }
 if(stage==="assistantReady"){
  await test("UX-206",".assistantReadyMetrics small",12.5,m=>assert.ok(m.scrollWidth<=m.clientWidth+1));await save("UX-206",".assistantReadyMetrics small");
  if(await page.locator(".assistantScheduleCompact .assistantScheduleSlots span:visible").count()){
   await test("UX-207",".assistantScheduleCompact .assistantScheduleSlots span",11.5,m=>assert.ok(m.height>=20-.1));
   await save("UX-207",".assistantScheduleCompact .assistantScheduleSlots span");
  }
 }
 if(stage==="saie"){
  const s=await metric(page,".saieStrategy>summary");assert.equal(s.paddingStart,12,"UX-208 logical start");assert.equal(s.paddingEnd,28,"UX-208 logical end");checks.push({id:"UX-208",width,metric:s});await save("UX-208",".saieStrategy>summary");
  const hint=page.locator(".saieGoalHint");assert.equal(await hint.textContent(),"برای ساخت پیشنهاد، هدف را انتخاب کن.");
  const button=page.locator(".saieGenerate");assert.ok(await button.isDisabled());assert.equal(await button.getAttribute("aria-describedby"),await hint.getAttribute("id"));checks.push({id:"UX-209",width,disabled:true,hint:true});await save("UX-209",".saieGenerate");
 }
 if(stage==="saieManual"){
  const m=await metric(page,'input[aria-label="تست فعالیت راهبردی"]');assert.equal(m.placeholder,"تعیین کن");assert.equal(m.value,"");checks.push({id:"UX-211",width,metric:m});await save("UX-211",'input[aria-label="تست فعالیت راهبردی"]');
 }
 if(stage==="saieEnabled"){
  const label=await metric(page,".saieStrategyBody>.saieCheck");const input=await metric(page,".saieStrategyBody>.saieCheck input");
  assert.ok(label.height>=44-.1,"UX-210 label target");assert.ok(input.height>=20-.1&&input.height<=20+.1,"UX-210 checkbox same visual size");
  assert.equal(await page.locator(".saieGoalHint").count(),0,"UX-209 hint disappears when goal selected");assert.ok(await page.locator(".saieGenerate").isEnabled(),"UX-209 enabled when valid");
  checks.push({id:"UX-209",width,disabled:false,hint:false},{id:"UX-210",width,label,input});await save("UX-210",".saieStrategyBody>.saieCheck");
 }
 if(stage==="saieReview"){await test("UX-212",".assistantProofChips small",12);await save("UX-212",".assistantProofChips small");}
 if(stage==="examSaie"||stage==="examSaieDark"){
  await test("UX-213",".saieExamPriority",12.5);await save("UX-213",".saieExamPriority");
  await test("UX-214",".saieExamAction>small:last-child",13,m=>{assert.equal(m.borderTop,1);assert.equal(m.borderStyle,"dashed");assert.equal(m.paddingTop,5);assert.ok(m.text?.startsWith("معیار:"));});await save("UX-214",".saieExamAction>small:last-child");
 }
 return result;
}

try{
 for(const width of widths){
   const height=width===844?390:width<=430?844:width<=1024?960:width>=1920?1080:900;
   const context=await browser.newContext({viewport:{width,height},...(width===844?{hasTouch:true}:{}),reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});
   const errors:string[]=[],unknown:string[]=[],blockedWrites:string[]=[],external:string[]=[];
   const recorded:any={viewport:{width,height},stages:{},errors,unknown,blockedWrites,external};
   try{
    await context.addInitScript("globalThis.__name = (fn) => fn; sessionStorage.setItem(\"sampa.consult.token\",\"fixture-only\");");
    await context.route("**/*",async (route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();
     if(u.origin!==origin){external.push(u.origin);return route.abort();}
     const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
     if(u.pathname.startsWith("/api/")){
      if(method!=="GET"){blockedWrites.push(method+" "+u.pathname);return json({error:"Read-only audit fixture"},409);}
      if(u.pathname==="/api/auth/me")return json({user:{id:student.coach,name:"مشاور نمونه",role:"coach"}});
      if(u.pathname==="/api/desk")return json({coach:{uid:student.coach,name:"مشاور نمونه",bio:"نمونه",capacity:10,active:true,email:"fixture@example.invalid"},economy:false,cases:[student]});
      if(u.pathname===("/api/study/"+student.student))return json(active);
      if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(u.pathname.endsWith(previous._id)?previous:version);
      if(u.pathname===("/api/live/"+student.student+"/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
      if(u.pathname===("/api/advisor/"+student.student+"/availability"))return json({eligible:false,consented:false,available:false,planningAvailable:false,examAvailable:false});
      if(u.pathname===("/api/advisor/"+student.student+"/saie-context"))return json(syntheticContext());
      if(u.pathname===("/api/exams/"+student.student))return json({results:[exam],files:[],level:2});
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
    const page=await context.newPage();page.setDefaultTimeout(8500);page.on("pageerror",(e:Error)=>errors.push(e.message));
    const capture=async(stage:string,_selector:string)=>{recorded.stages[stage]=await verify(page,stage,width);};
    await page.goto(origin+"/#/panel",{waitUntil:"load"});const profile=page.locator(".roster .profileLink").first();await profile.waitFor({timeout:12000});
    await capture("roster",".roster");await profile.click();
    const home=page.locator(".studyHome .reportDesk");await home.waitFor();
    const tabs=home.locator(".homeTabs button");
    for(const [index,stage] of ["caseDay","caseReports","caseFollow","caseSubjects","caseHistory"].entries()){
      await tabs.nth(index).click();await capture(stage,".studyHome");
    }
    const nav=async(desktop:string,mobile:string)=>{const n=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");const b=n.getByRole("button",{name:width<=760?mobile:desktop,exact:true});if(width<=760&&!(await b.isVisible()))await n.getByRole("button",{name:"بیشتر",exact:true}).click();await b.click();};
    await nav("برنامه‌ساز","برنامه");const planner=page.locator(".planStudio");await planner.waitFor();await capture("planner",".planStudio");
    const tools=planner.getByRole("button",{name:"ابزارها",exact:true});await tools.click();let drawer=page.locator(".planDrawer[open]");await drawer.waitFor();await capture("tools",".planDrawer[open]");
    const evidenceButton=drawer.getByRole("button",{name:/تحلیل و عملکرد/});if(await evidenceButton.count()){await evidenceButton.click();await capture("evidence",".planDrawer[open]");await page.keyboard.press("Escape");if(await drawer.isVisible())await page.keyboard.press("Escape");await drawer.waitFor({state:"detached"});await tools.click();drawer=page.locator(".planDrawer[open]");await drawer.waitFor();}
    await drawer.getByRole("button",{name:/دستیار برنامه‌ساز/}).click();const ready=drawer.locator(".assistantReady");await ready.locator(".assistantReadyMetrics").waitFor();await capture("assistantReady",".planDrawer[open]");
    const strategy=drawer.locator(".saieStrategy");await strategy.locator(":scope > summary").click();await strategy.getByRole("button",{name:"ساخت پیشنهاد راهبردی"}).waitFor();await strategy.locator(".saieSourceRow").last().scrollIntoViewIfNeeded();await capture("saie",".saieStrategy");
    await strategy.locator(".saieManual > summary").click();await strategy.locator(".saieManualFields").scrollIntoViewIfNeeded();await capture("saieManual",".saieStrategy");
    await strategy.getByLabel("هدف راهبرد").selectOption("konkur");await capture("saieEnabled",".saieStrategy");
    await strategy.getByRole("button",{name:"ساخت پیشنهاد راهبردی"}).click();await drawer.getByRole("heading",{name:"بازبینی پیشنهادها",exact:true}).waitFor();await capture("saieReview",".assistantReview");
    await page.keyboard.press("Escape");if(await drawer.isVisible())await page.keyboard.press("Escape");await drawer.waitFor({state:"detached"});
    await nav("آزمون","آزمون");const examPage=page.locator(".examsPage");await examPage.waitFor();const evidencePanel=examPage.locator(".examEvidencePanel").first();const exams=page.locator(".coachAnalysisWorkspace");await exams.waitFor({state:"attached"});await evidencePanel.waitFor({state:"visible"});for(let attempt=0;attempt<3&&!(await exams.isVisible());attempt++){const opened=await evidencePanel.evaluate((e:HTMLDetailsElement)=>e.open);if(!opened){await evidencePanel.locator(":scope > summary").scrollIntoViewIfNeeded();await evidencePanel.locator(":scope > summary").click();}await page.waitForTimeout(200);if(opened&&!(await exams.isVisible()))break;}if(!(await exams.isVisible())){console.log("EXAM ANCESTORS",await exams.evaluate((el:HTMLElement)=>{const a=[];for(let e:HTMLElement|null=el;e;e=e.parentElement){let s=getComputedStyle(e);const r=e.getBoundingClientRect();a.push({tag:e.tagName,class:e.className,open:(e as HTMLDetailsElement).open,display:s.display,visibility:s.visibility,contentVisibility:s.contentVisibility,rect:{w:r.width,h:r.height}});}return a;}));}await exams.waitFor();await capture("exams",".coachAnalysisWorkspace");
    const local=examPage.locator(".saieExamInsights");if(await local.count()){await local.locator(":scope > summary").click();await local.locator(".saieExamBody").waitFor();await local.scrollIntoViewIfNeeded();await capture("examSaie",".saieExamInsights");if([390,1366].includes(width)){const theme=page.getByRole("button",{name:"پوستهٔ تیره"});if(await theme.count()){await theme.click();await capture("examSaieDark",".saieExamInsights");}}}
   }catch(e){recorded.failure=String(e);}
   finally{coverage.push(recorded);await context.close();}
   console.log('Approved coach viewport',width,'stages',Object.keys(recorded.stages).length,'failure',recorded.failure||'none','writes',blockedWrites.length,'errors',errors.length);
 }
}finally{await browser.close();}

await writeFile(resolve(out,"coverage.json"),JSON.stringify({synthetic:true,coverage,checks},null,2));
const failures=coverage.filter(x=>x.failure||x.errors.length||x.blockedWrites.length);
assert.equal(failures.length,0,JSON.stringify(failures));
const expected=["UX-200","UX-201","UX-202","UX-203","UX-204","UX-206","UX-207","UX-208","UX-209","UX-210","UX-211","UX-212","UX-213","UX-214"];
assert.deepEqual([...new Set(checks.map(c=>c.id))].sort(),expected);
console.log("APPROVED COACH UX:",checks.length,"persistent DOM/CSS checks across",widths.length,"widths,",expected.length,"numbered items; no preview CSS injection or writes");
