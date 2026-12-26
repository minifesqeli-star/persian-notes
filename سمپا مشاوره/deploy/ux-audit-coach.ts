/* Fixture-only review of the actual authenticated coach case workspace bundle.
 * No accounts, real reports, messages or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,saturday,tasksFor,dayString,serial} from "../plan";
import type {RecordData,Report,Student,Version} from "../src/types";
import {score,type Result} from "../academic";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.COACH_CASE_QA_OUT||"build/ux-audit-coach");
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

/* Audit only: exact compiled app, synthetic fixtures, no product source changes,
 * all non-GET traffic blocked. It records actual DOM/CSS and viewport geometry. */
const widths=[320,360,375,390,414,430,768,820,1024,1280,1366,1440,1920,2560];
const representative=new Set([320,390,820,1366]);
const stageSelectors:Record<string,string[]> = {
 roster:[".rosterHero h2",".rosterTabShort",".rosterTabFull",".pupilIdentity strong",".pupilMeta",".pupilMobileDetail",".pupilMobileSignal",".rosterFilterButton",".profileLink",".pupilPlan",".rosterSearch input"],
 caseDay:[".studentCover h2",".homeTabs button",".studyStats small",".studyStats b",".coachCaseDetails summary",".reportDesk button"],
 caseReports:[".studentCover h2",".homeTabs button",".reportDesk small",".reportDesk button"],
 caseFollow:[".studentCover h2",".homeTabs button",".reportDesk small",".reportDesk button"],
 caseSubjects:[".subjectFacts dt",".subjectFacts dd",".subjectAccuracy",".subjectBookIcon",".subjectHistoryFold summary"],
 caseHistory:[".archiveDayCount small",".archiveDayCount",".archiveDayIcon",".archiveVersionSelect select",".archiveFileActions button"],
 planner:[".chooseStudent",".editorCommands button",".planStudio button",".planStudio select",".planStudio input",".planStudio small",".planStudio svg"],
 tools:[".planDrawer button",".planDrawer small",".planDrawer summary"],
 evidence:[".planningPriorCounts strong",".planningPriorCounts small",".planningPriorMeasure",".planningPriorFold summary",".planningExamFold summary",".planningEvidenceRefined small"],
 assistantReady:[".assistantReadyHead small",".assistantReadyMetrics small",".assistantReadyMetrics strong",".assistantScopeOptions button",".assistantFocusChips button",".assistantScheduleSlots span",".assistantScheduleDay b",".assistantDayCapacity",".assistantDayMiniStats span",".assistantCompleteEvidence",".assistantExternalStatus",".saieStrategy>summary"],
 saie:[".saieStrategy>summary",".saieMode",".saieFieldGrid label",".saieFieldGrid select",".saieCheck",".saieCheck input",".saieCapacityRow label>span",".saieCapacityRow input",".saieSourceRow small",".saieSourceRow b",".saieGenerate",".saieStrategyBody>.assistantHistoryNote",".saiePrereqs summary",".saieManual summary"],
 saieManual:[".saieManualFields label",".saieManualFields input",".saieManualFields select",".saieManualFields button"],
 saieReview:[".assistantReviewStats span",".assistantReviewStats strong",".assistantProofChips small",".assistantProposalBody strong",".assistantProposalTopic",".assistantProposalLocation",".assistantInlineEdit",".assistantCompareMeta span",".assistantReviewFooter small",".assistantApply",".assistantDayBadge",".assistantDayActivityMeta span"],
 exams:[".coachAnalysisWorkspace h3",".coachAnalysisMeta",".coachEvidencePicker select",".studentExamResult summary",".examResultTitle small",".examResultPercent",".coachEvidenceTopicTop select",".coachEvidenceCounts dt",".coachEvidenceSample",".saieExamInsights>summary"],
 examSaie:[".saieExamInsights>summary",".saieExamMode",".saieExamTrend strong",".saieExamAction>div strong",".saieExamPriority",".saieExamAction>b",".saieExamAction>small",".saieExamLimits summary",".saieExamButtons button"],
};
const browser=await chromium.launch(),coverage:any[]=[],tokens:any={};
async function observe(page:any,stage:string,width:number,height:number,rootSelector:string){
 const locator=page.locator(rootSelector).first();await locator.waitFor({timeout:8500});await page.evaluate(()=>document.fonts.ready);
 const result=await page.evaluate(({rootSelector,selectors}:{rootSelector:string;selectors:string[]})=>{
   const round=(n:number)=>Math.round(n*100)/100;
   const box=(e:Element)=>{const r=e.getBoundingClientRect();return {x:round(r.x),y:round(r.y),w:round(r.width),h:round(r.height)}};
   const visible=(e:Element)=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none"&&!e.closest("[hidden]")};
   const rgba=(s:string)=>{const m=s.match(/[\d.]+/g);return m&&m.length>=3?[+m[0],+m[1],+m[2],m.length>3?+m[3]:1]:null};
   const blend=(a:number[],b:number[])=>[a[0]*a[3]+b[0]*(1-a[3]),a[1]*a[3]+b[1]*(1-a[3]),a[2]*a[3]+b[2]*(1-a[3]),1];
   const lum=(v:number[])=>v.slice(0,3).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);
   const contrast=(e:Element)=>{
     const path:Element[]=[];for(let p:Element|null=e;p;p=p.parentElement)path.unshift(p);
     let bg=[255,255,255,1],reliable=true;for(const p of path){const s=getComputedStyle(p);if(s.backgroundImage!=="none"||Number(s.opacity)<1)reliable=false;const c=rgba(s.backgroundColor);if(c)bg=blend(c,bg);}
     const fg=rgba(getComputedStyle(e).color);if(!fg||!reliable)return null;const a=lum(blend(fg,bg)),b=lum(bg);return round((Math.max(a,b)+.05)/(Math.min(a,b)+.05));
   };
   const summarize=(e:Element)=>{const s=getComputedStyle(e),b=box(e),el=e as HTMLElement;return {tag:e.tagName.toLowerCase(),text:(el.innerText||e.getAttribute("aria-label")||e.getAttribute("title")||"").replace(/\s+/g," ").trim().slice(0,180),name:e.getAttribute("aria-label")||null,box:b,font:s.fontSize,line:s.lineHeight,weight:s.fontWeight,family:s.fontFamily,color:s.color,background:s.backgroundColor,contrast:contrast(e),padding:s.padding,gap:s.gap,radius:s.borderRadius,display:s.display,direction:s.direction,overflow:el.scrollWidth>el.clientWidth+1&&el.clientWidth>0,clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,transition:s.transitionDuration,outline:s.outlineStyle,focusable:el.tabIndex>=0}};
   const root=document.querySelector(rootSelector);
   if(!root)return {error:"root missing"};
   const measurements:Record<string,unknown[]>={};
   for(const selector of selectors){const es=[...root.querySelectorAll(selector),...(root.matches(selector)?[root]:[])].filter(visible);measurements[selector]=es.slice(0,12).map(summarize);}
   const controls=[...root.querySelectorAll("button,input,select,textarea,summary,[role=button],a[href]")].filter(visible);
   const targets=controls.map(summarize);
   const all=[...new Set([...root.querySelectorAll("h1,h2,h3,h4,h5,p,small,label,button,input,select,summary,b,strong,svg")])].filter(visible).slice(0,600).map(summarize);
   const counts=(key:string)=>{const r:Record<string,number>={};for(const x of all){const v=String((x as any)[key]);r[v]=(r[v]||0)+1;}return r;};
   return {root:box(root),dir:document.documentElement.dir,document:{innerWidth,scrollWidth:document.documentElement.scrollWidth,innerHeight,scrollY:window.scrollY},measurements,targets:targets.length,smallTargets:targets.filter(x=>x.box.w<24||x.box.h<24),targetUnder44:targets.filter(x=>x.box.h<44).slice(0,16),textSizes:counts("font"),lineSizes:counts("line"),radiusScale:counts("radius"),paddingScale:counts("padding"),gapScale:counts("gap"),lowContrast:all.filter(x=>x.text&&x.contrast!==null&&x.contrast<4.5&&parseFloat(x.font)<24).slice(0,16),overflow:all.filter(x=>x.overflow).slice(0,16)};
 },{rootSelector,selectors:stageSelectors[stage]||[]});
 if(representative.has(width))await page.screenshot({path:resolve(out,"baseline-"+width+"-"+stage+".png"),animations:"disabled"});
 return result;
}
function syntheticContext(){return {version:"saie-context-v1",mode:"local",calendar:{academicYear:"1405-1406",asOf:"2026-12-26"},selection:{grade:12,field:"experimental",level:"average",goal:null},serviceLevel:2,profile:{version:"synthetic-profile",academic:{grade:12,field:"experimental"},capacity:{weeklyUpperBoundMinutes:1260},history:{window:{},totals:{reportCoveragePct:75,completionAmongReportedPct:67}},subjects:[{subject:"زیست‌شناسی",rating:"نیاز به تمرین",weakNotePresent:true,strongNotePresent:false}],limitations:[],examSummary:{status:"ready",unavailable:0,records:1}},latestExam:{status:"ready",score:{wrong:5,blank:3},actions:[],limitations:[]},knowledge:null,limitations:["منبع تقویم تأییدشده برای نمونهٔ مصنوعی تعریف نشده است."]}}
try{
 for(const width of widths){
   const height=width<=430?844:width<=1024?960:width>=1920?1080:900;
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});
   const errors:string[]=[],unknown:string[]=[],blockedWrites:string[]=[],external:string[]=[];
   const recorded:any={viewport:{width,height},stages:{},errors,unknown,blockedWrites,external};
   try{
    await context.addInitScript(()=>sessionStorage.setItem("sampa.consult.token","fixture-only"));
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
    const page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));
    const capture=async(stage:string,selector:string)=>{try{recorded.stages[stage]=await observe(page,stage,width,height,selector);}catch(e){recorded.stages[stage]={error:String(e)};}};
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
    await strategy.getByLabel("هدف راهبرد").selectOption("konkur");
    await strategy.getByRole("button",{name:"ساخت پیشنهاد راهبردی"}).click();await drawer.getByRole("heading",{name:"بازبینی پیشنهادها",exact:true}).waitFor();await capture("saieReview",".assistantReview");
    await page.keyboard.press("Escape");if(await drawer.isVisible())await page.keyboard.press("Escape");await drawer.waitFor({state:"detached"});
    await nav("آزمون","آزمون");const exams=page.locator(".coachAnalysisWorkspace");await exams.waitFor();await capture("exams",".coachAnalysisWorkspace");
    const local=exams.locator(".saieExamInsights");if(await local.count()){await local.locator(":scope > summary").click();await local.locator(".saieExamBody").waitFor();await local.scrollIntoViewIfNeeded();await capture("examSaie",".saieExamInsights");}
   }catch(e){recorded.failure=String(e);}
   finally{coverage.push(recorded);await context.close();}
   console.log("Coach UX viewport",width,Object.fromEntries(Object.entries(recorded.stages).map(([k,v]:[string,any])=>[k,v.error?"error":{controls:v.targets,scroll:v.document?.scrollWidth,small:v.smallTargets?.length}])),"failure",recorded.failure||"none","writes",blockedWrites.length,"unexpected",unknown.length,"errors",errors.length);
 }
}finally{await browser.close();}
await writeFile(resolve(out,"baseline-coverage.json"),JSON.stringify({source:"4959c3abb434e8afeb11b29d634e48378cfc8537",synthetic:true,coverage},null,2));
const compact=coverage.filter(x=>representative.has(x.viewport.width)).map(x=>({viewport:x.viewport,stages:Object.fromEntries(Object.entries(x.stages).map(([k,v]:[string,any])=>[k,v.error?{error:v.error}:Object.fromEntries(Object.entries(v.measurements||{}).map(([s,m]:[string,any])=>[s,m.slice(0,1).map((a:any)=>({font:a.font,line:a.line,box:a.box,contrast:a.contrast,overflow:a.overflow,text:a.text}))]))]))}));
console.log("REPRESENTATIVE MEASUREMENTS",JSON.stringify(compact));
