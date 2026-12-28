import {qaPanelButton} from "./qa-panel-destination";
/* Fixture-only review of the actual authenticated coach case workspace bundle.
 * No accounts, real reports, messages or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,tasksFor,dayString} from "../plan";
import type {RecordData,Report,Student,Version} from "../src/types";
import {score,type Result} from "../academic";
import {buildExamReviewWorkspace,examModelContext} from "../examAnalysisWorkspace";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),baseline=process.argv[3]?resolve(process.argv[3]):null,out=resolve(process.env.PLANNER_DENSITY_QA_OUT||"build/planner-density-qa");
await mkdir(out,{recursive:true});
const origin="https://coach-case-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه با نام خانوادگی بلند",grade:"دوازدهم تجربی",goal:"هدف تحصیلی نمونه",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"};
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.startDate=today();plan.meta.title="برنامهٔ هفتگی نمونه";
plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30},{id:"fixture-c",duration:60}];
plan.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"study",source:"کتاب نمونه",pages:"۱۲–۱۵",testsRange:"۲–۹",testCount:10,locked:true});
plan.cells["0_1"]=cell.parse({subject:"شیمی",topic:"تست آموزشی نمونه",categoryId:"study",testCount:15});
plan.cells["0_2"]=cell.parse({subject:"ریاضی",topic:"مرور خطاها و تمرین",categoryId:"study",testCount:12});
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
const variants=[{label:"after-light",root,dark:false},{label:"after-dark",root,dark:true}];if(baseline)variants.unshift({label:"before-light",root:baseline,dark:false});
try{
 for(const v of variants)for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]] as const){
  for(const [scenario,data] of [["active",active],["waiting",empty]] as const){
   const current=v.label.startsWith("after"),context=await browser.newContext({viewport:{width,height},reducedMotion:"no-preference",serviceWorkers:"block",acceptDownloads:true});const errors:string[]=[],unknown:string[]=[];let mutations=0,modelCalls=0,page:any;
   try{
    await context.addInitScript((dark:boolean)=>{sessionStorage.setItem("sampa.consult.token","fixture-only");localStorage.setItem("consult.theme",dark?"dark":"light");},v.dark);
    await context.route("**/*",async (route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
     const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
     if(u.pathname.startsWith("/api/")){
      if(method==="POST"&&u.pathname===("/api/advisor/"+student.student+"/exam-analysis")&&scenario==="active"){
        modelCalls++;
        const body=route.request().postDataJSON();assert.equal(body.resultId,score1._id);
        const workspace=buildExamReviewWorkspace(score1);assert.equal(workspace.status,"ready");if(workspace.status!=="ready")return json({error:"fixture"},422);
        assert.equal(body.signature,workspace.signature);
        const topics=examModelContext(workspace).topics;
        return json({source:"model",status:"review-required",signature:workspace.signature,draft:{items:topics.slice(0,2).map(t=>({evidenceId:t.evidenceId,action:t.allowedActions[0]}))}});
      }
      if(method!=="GET"){mutations++;return json({error:"Read-only fixture"},409);}
      if(u.pathname==="/api/auth/me")return json({user:{id:student.coach,name:"مشاور نمونه",role:"coach"}});
      if(u.pathname==="/api/desk")return json({coach:{uid:student.coach,name:"مشاور نمونه",bio:"نمونه",capacity:10,active:true,email:"fixture@example.invalid"},economy:false,cases:[student]});
      if(u.pathname===("/api/study/"+student.student))return json(data);
      if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(version);
      if(u.pathname===("/api/live/"+student.student+"/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
      if(u.pathname===("/api/advisor/"+student.student+"/availability"))return json({eligible:scenario==="active",consented:scenario==="active",available:scenario==="active",examAvailable:scenario==="active",planningAvailable:scenario==="active",planningConsentRequired:false});
      if(u.pathname===("/api/exams/"+student.student))return json({results:scenario==="active"?[score1,score2]:[],files:scenario==="active"?[{_id:"fixture-file",at:now}]:[],level:scenario==="active"?2:1});
      if(u.pathname==="/api/catalog")return json(scenario==="active"?[{_id:"fixture-resource",kind:"منبع",title:"منبع آموزشی نمونه",date:"",body:"محتوای نمونه برای بررسی رابط"}]:[]);
      if(u.pathname.includes("pulse"))return json([{student:student.student,name:student.name,assigned:true,pending:1,remaining:scenario==="active"?5:null,latest:now}]);
      if(u.pathname.startsWith("/api/exams/"))return json({results:[]});
      unknown.push(u.pathname);return json([],200);
     }
     if(method!=="GET")return route.abort();
     const f=resolve(v.root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
     if(f===v.root||relative(v.root,f).startsWith(".."+sep))return route.abort();
     const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
    });
    page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));
    await page.goto(origin+"/#/panel",{waitUntil:"load"});await page.locator(".roster .profileLink").first().waitFor();await page.locator(".roster .profileLink").first().click();
    await page.locator(".studyHome").waitFor();
    const nav=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");
    const navButton=qaPanelButton(page,nav,width<=760?"برنامه":"برنامه‌ساز",width<=760);
    if(width<=760&&!(await navButton.isVisible()))await nav.getByRole("button",{name:"بیشتر",exact:true}).click();
    await navButton.click();const planner=page.locator(".planStudio");await planner.waitFor();await page.evaluate(()=>document.fonts.ready);
    const geometry:unknown[]=[];
    const snap=async(stage:string)=>{
      const activeDrawer=page.locator(".planDrawer[open]");
      if(await activeDrawer.count()){
        // Capture the fully opened UI, not the 270ms slide-in or child transition.
        await page.waitForTimeout(340);
        await page.waitForFunction(()=>{const e=document.querySelector<HTMLElement>(".planDrawer[open]");if(!e)return false;const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.width>=e.offsetWidth-1;});
        const box=await activeDrawer.evaluate((e:HTMLElement)=>{
          const r=e.getBoundingClientRect(),body=e.querySelector<HTMLElement>(".drawerContent,.sheetBody");
          const labels=Array.from(e.querySelectorAll<HTMLElement>(".toolGroup button[data-tool] strong"));
          return {x:r.x,y:r.y,w:r.width,h:r.height,viewport:innerWidth,bodyOverflow:body?body.scrollWidth-body.clientWidth:0,
            labels:labels.map(label=>({text:label.textContent,inside:label.getBoundingClientRect().left>=r.left-1&&label.getBoundingClientRect().right<=r.right+1,overflow:label.scrollWidth-label.clientWidth}))};
        });
        assert.ok(box.x>=-1&&box.x+box.w<=box.viewport+1&&box.w>=Math.min(box.viewport-28,354)-2,"Fully opened drawer is not inside viewport: "+JSON.stringify(box));
        assert.ok(box.bodyOverflow<=1&&box.labels.every((label:any)=>label.inside&&label.overflow<=1),"Drawer labels clipped: "+JSON.stringify(box));
        geometry.push({stage,box});
      }
      await page.screenshot({path:resolve(out,v.label+"-"+name+"-"+scenario+"-"+stage+".png"),animations:"allow",fullPage:true});if(current)assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),stage+" page overflow");
    };
    const close=async()=>{await page.keyboard.press("Escape");const drawer=page.locator(".planDrawer[open]");if(await drawer.isVisible()){await page.keyboard.press("Escape");}await drawer.waitFor({state:"detached"});await page.waitForTimeout(220);};
    const openTools=async()=>{await planner.getByRole("button",{name:"ابزارها",exact:true}).click();const drawer=page.locator(".planDrawer[open]");await drawer.waitFor();return drawer;};
    await snap("01-planner");
    if(current){assert.equal(await page.locator("html").evaluate((e:HTMLElement)=>e.classList.contains("dark")),v.dark);}
    let drawer=await openTools();await snap("02-tools");const toolRows=drawer.locator(".toolGroup button[data-tool]");
    const toolData=await toolRows.evaluateAll((els:HTMLElement[])=>els.map(e=>({id:e.dataset.tool,text:e.innerText,h:e.getBoundingClientRect().height,description:e.getAttribute("aria-description")})));
    if(current){
       assert.ok(toolData.every((t:any)=>t.h>=44));
       const expected= scenario==="active"
        ?["قالب‌ها","نوشتن گروهی روز","توزیع مطالعه","مرورهای مرتبط","دستیار برنامه‌ساز","ویرایش گروهی","تحلیل و عملکرد","پرونده","منابع","کنترل برنامه","حجم مطالعه","تاریخچه","دریافت خروجی","تنظیم برنامه","فعالیت‌ها","مدیریت داده‌ها"]
        :["قالب‌ها","انتخاب پارت‌بندی","دستیار برنامه‌ساز","تحلیل و عملکرد","پرونده","منابع","تاریخچه","دریافت خروجی","تنظیم برنامه","فعالیت‌ها","مدیریت داده‌ها"];
       assert.deepEqual(toolData.map((t:any)=>t.id),expected);
       assert.equal(await drawer.locator(".toolGroup button[data-tool] small").count(),expected.length);
       assert.equal(toolData.reduce((n:number,t:any)=>n+t.text.length,0),scenario==="active"?667:413+"دستیار برنامه‌ساز\nپیشنهاد و بازبینی برنامه".length);
     }
    const search=drawer.getByRole("searchbox",{name:"جست‌وجوی ابزارها"});await search.fill("جست‌وجو و جایگزینی");
    assert.equal(await drawer.locator('button[data-tool="ویرایش گروهی"]').count(),1);
    if(current&&scenario==="waiting")assert.match(await drawer.locator('button[data-tool="ویرایش گروهی"]').innerText(),/ابتدا پارت‌بندی را فعال کن/);
    await snap("03-tools-search");await search.fill("");
     if(current&&scenario==="waiting"){
       await drawer.locator('button[data-tool="دستیار برنامه‌ساز"]').click();
       const readiness=drawer.getByRole("status",{name:"آمادگی برنامه‌ساز"});
       assert.match(await readiness.innerText(),/تعداد و مدت پارت‌ها را مشخص کن/);
       await snap("03a-assistant-recovery");
       await readiness.getByRole("button",{name:"تنظیم پارت‌بندی",exact:true}).click();
       const count=drawer.locator('input[name="n"]'),duration=drawer.locator('input[name="minutes"]');await count.waitFor();
       assert.equal(await count.inputValue(),"");assert.equal(await duration.inputValue(),"");
       await drawer.getByRole("button",{name:"ساخت پارت‌ها",exact:true}).waitFor();
       await snap("03b-parts-config");
       await page.keyboard.press("Escape");
       await readiness.getByRole("button",{name:"تنظیم پارت‌بندی",exact:true}).waitFor();
     }
     await close();
    if(scenario==="active"){
      const grid=planner.locator(".sheet:not(.preview)");await grid.waitFor();
      const cell=grid.locator("td > button").filter({hasText:"مرور مبحث نمونه"});await cell.waitFor();
      if(current){assert.match(await grid.locator("h3:visible").innerText(),/برنامهٔ هفتگی نمونه/);assert.doesNotMatch(await grid.locator("h3:visible").innerText(),/دانش‌آموز نمونه/);assert.match(await cell.innerText(),/کتاب نمونه/);assert.match(await cell.innerText(),/۱۲–۱۵/);assert.match(await cell.innerText(),/۲–۹/);assert.match(await cell.innerText(),/۱۰ تست/);assert.equal(await cell.locator(".planCellSubject,.planCellTopic,.planCellResources,.planCellFacts").count(),4);assert.equal(await grid.locator("button.planCellAction .planCellResources").count(),1);}
      await snap("04-grid");
      await cell.click();drawer=page.locator(".planDrawer[open]");await drawer.waitFor();
      await drawer.locator("summary").filter({hasText:"جزئیات پارت، مرور و پیوند جزوه"}).click();
      // A locked existing activity can still be inspected; use a nonlocked one for toggling controls.
      await snap("05-part-details");await close();
      const editable=grid.locator("td > button").filter({hasText:"تست آموزشی نمونه"});await editable.scrollIntoViewIfNeeded();await editable.click();drawer=page.locator(".planDrawer[open]");await drawer.waitFor({timeout:current?30000:3000});
      await drawer.locator("summary").filter({hasText:"جزئیات پارت، مرور و پیوند جزوه"}).click();
      const review=drawer.locator(".reviewChips button").first();await review.click();assert.equal(await review.getAttribute("aria-pressed"),"true");
      if(current){assert.match(await drawer.locator(".reviewDays legend").innerText(),/روز پس از مطالعه/);assert.equal(await drawer.locator(".reviewDays > small").count(),0);}
      assert.equal(await drawer.locator('[name="topic"]').inputValue(),"تست آموزشی نمونه");await snap("06-part-review-selected");
       if(current){await page.keyboard.press("Escape");const confirm=page.getByRole("dialog",{name:"تغییرات ذخیره نشده"});await confirm.waitFor();await confirm.getByRole("button",{name:"ادامه بدون ذخیره",exact:true}).click();await drawer.waitFor({state:"detached"});await page.waitForTimeout(220);}else await close();
      drawer=await openTools();await drawer.locator('button[data-tool="دستیار برنامه‌ساز"]').click();await drawer.locator(".assistantHeader").waitFor();assert.match(await drawer.locator(".assistantHeader").innerText(),/محلی/);await snap("07-assistant");await close();
      if(width<=760){await planner.getByRole("button",{name:"گزینه‌های برنامه",exact:true}).click();drawer=page.locator(".planDrawer[open]");await drawer.waitFor();await drawer.getByRole("button",{name:"پیش‌نمایش",exact:true}).click();}
      else await planner.getByRole("button",{name:"پیش‌نمایش",exact:true}).click();
      const preview=planner.locator(".sheet.preview");await preview.waitFor();assert.match(await preview.locator("h3").innerText(),/دانش‌آموز نمونه/);assert.match(await preview.innerText(),/کتاب نمونه/);await snap("08-preview");await planner.getByRole("button",{name:"ویرایش",exact:true}).click();
      await planner.getByRole("button",{name:"انتشار برنامه",exact:true}).click();drawer=page.locator(".planDrawer[open]");await drawer.waitFor();assert.match(await drawer.locator('[aria-label="پرونده مقصد انتشار"]').innerText(),/دانش‌آموز نمونه/);await snap("09-publish-target");await close();
    }
    assert.equal(mutations,0);assert.equal(modelCalls,0);assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
    results.push({variant:v.label,name,scenario,toolData,geometry,totalToolText:toolData.reduce((n:number,t:any)=>n+t.text.length,0)});console.log("PLANNER DENSITY PASS",v.label,name,scenario,toolData.length,toolData.reduce((n:number,t:any)=>n+t.text.length,0));
   }catch(e){if(page)await page.screenshot({path:resolve(out,v.label+"-"+name+"-"+scenario+"-failure.png"),fullPage:true}).catch(()=>{});results.push({variant:v.label,name,scenario,error:String(e),errors,unknown,mutations});if(current)throw e;console.warn("BASELINE OBSERVED FAILURE",name,scenario,String(e));}
   finally{await context.close();}
  }
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));}
