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
const root=resolve(process.argv[2]||"dist"),baseline=process.argv[3]?resolve(process.argv[3]):null,out=resolve(process.env.PLANNER_MATURITY_QA_OUT||"build/planner-maturity-qa");
await mkdir(out,{recursive:true});
const origin="https://coach-case-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه با نام خانوادگی بلند",grade:"دوازدهم تجربی",goal:"هدف تحصیلی نمونه",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"};
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.meta.title="برنامهٔ هفتگی نمونه";
plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30},{id:"fixture-c",duration:60}];
plan.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"study",source:"کتاب نمونه",pages:"۱۲–۱۵",testsRange:"۲–۹",testCount:10,locked:true});
plan.cells["0_1"]=cell.parse({subject:"شیمی",topic:"تست آموزشی نمونه",categoryId:"study",testCount:15});
plan.cells["0_2"]=cell.parse({subject:"ریاضی",topic:"مرور خطاها و تمرین",categoryId:"study",testCount:12});
plan.busy=[{day:0,kind:"مدرسه",start:"18:00",end:"19:00"}];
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
 for(const v of variants)for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]] as const)for(const [scenario,data] of [["active",active]] as const){
  const current=v.label.startsWith("after"),context=await browser.newContext({viewport:{width,height},reducedMotion:"no-preference",serviceWorkers:"block"});
  let page:any,mutations=0,modelCalls=0;const posts:any[]=[];let releaseSlowPublish:(()=>void)|undefined;const errors:string[]=[],unknown:string[]=[],geometry:unknown[]=[];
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
      if(method==="POST"&&u.pathname===("/api/study/"+student.student+"/plan")){const body=route.request().postDataJSON();posts.push(body);if(body.mode==="publish"){if(posts.filter(x=>x.mode==="publish").length===2)await new Promise<void>(r=>releaseSlowPublish=r);else await new Promise(r=>setTimeout(r,1100));return json({error:"خطای آزمایشی انتشار"},409);}return json({rev:2});}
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
    page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));await page.goto(origin+"/#/panel",{waitUntil:"load"});await page.locator(".roster .profileLink").first().waitFor();await page.locator(".roster .profileLink").first().click();await page.locator(".studyHome").waitFor();
    const nav=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");const b=qaPanelButton(page,nav,width<=760?"برنامه":"برنامه‌ساز",width<=760);if(width<=760&&!(await b.isVisible()))await nav.getByRole("button",{name:"بیشتر",exact:true}).click();await b.click();const planner=page.locator(".planStudio");await planner.waitFor();await page.evaluate(()=>document.fonts.ready);
    const drawer=page.locator(".planDrawer[open]");
    const openTool=async(id:string)=>{await planner.getByRole("button",{name:"ابزارها",exact:true}).click();await drawer.waitFor();await drawer.locator('button[data-tool="'+id+'"]').click();await drawer.getByRole("heading",{name:id,exact:true}).waitFor();};
    const close=async()=>{await drawer.getByRole("button",{name:"بستن",exact:true}).click();await drawer.waitFor({state:"detached"});await page.waitForTimeout(200);};
    const snap=async(stage:string)=>{await page.waitForTimeout(340);const r=await drawer.evaluate((e:HTMLElement)=>{const b=e.getBoundingClientRect(),body=e.querySelector<HTMLElement>(".drawerContent,.sheetBody");return {x:b.x,w:b.width,viewport:innerWidth,overflow:body?body.scrollWidth-body.clientWidth:0};});
      assert.ok(r.x>=-1&&r.x+r.w<=width+1&&r.w>=Math.min(width-28,354)-2,stage+" drawer position "+JSON.stringify(r));if(current)assert.ok(r.overflow<=1,stage+" overflow "+JSON.stringify(r));geometry.push({stage,r});
      await page.screenshot({path:resolve(out,v.label+"-"+name+"-"+scenario+"-"+stage+".png"),fullPage:true,animations:"allow"});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));};
    const baseRect=await planner.boundingBox(),parts=planner.locator('tr[data-plan-day="0"] .planCellAction');
    await parts.nth(0).click();await drawer.waitFor();
    if(current){assert.ok(await drawer.locator('input[name="subject"]').isDisabled());assert.ok(await drawer.getByRole("button",{name:"ذخیره",exact:true}).isDisabled());assert.ok(await drawer.getByRole("button",{name:"باز کردن قفل",exact:true}).isVisible());}
    await snap("01-locked");await close();
    await parts.nth(1).click();await drawer.waitFor();await snap("02-edit");
    const openRect=await planner.boundingBox();if(current&&baseRect&&openRect)assert.ok(Math.abs(baseRect.width-openRect.width)<=2&&Math.abs(baseRect.x-openRect.x)<=2,"transactional drawer shifted planner geometry");
    const topic=drawer.locator('input[name="topic"]');await topic.fill("ویرایش آزمایشی");
    if(current){
      const footer=drawer.locator(".drawerFoot"),save=footer.getByRole("button",{name:"ذخیره",exact:true});assert.ok(await save.isVisible());const f1=await footer.boundingBox();
      await drawer.locator("details.partDetails > summary").click();await drawer.locator('textarea[name="instruction"]').scrollIntoViewIfNeeded();
      const f2=await footer.boundingBox();assert.ok(f1&&f2&&Math.abs(f1.y-f2.y)<=2&&f2.y+f2.height<=height+1);
      await snap("03-scroll-footer");
      await page.keyboard.press("Escape");const prompt=page.getByRole("dialog",{name:"تغییرات ذخیره نشده"});await prompt.waitFor();await prompt.getByRole("button",{name:"انصراف",exact:true}).click();assert.equal(await topic.inputValue(),"ویرایش آزمایشی");await drawer.getByRole("button",{name:"بستن",exact:true}).click();await prompt.getByRole("button",{name:"ادامه بدون ذخیره",exact:true}).click();await drawer.waitFor({state:"detached"});assert.equal(posts.length,0);
      await parts.nth(1).click();await drawer.waitFor();assert.equal(await drawer.locator('input[name="topic"]').inputValue(),"تست آموزشی نمونه");
      await drawer.getByRole("button",{name:"کپی",exact:true}).click();assert.ok(await drawer.getByRole("button",{name:"کپی شد",exact:true}).isVisible());await close();
      await parts.nth(2).click();await drawer.waitFor();await drawer.getByRole("button",{name:"چسباندن",exact:true}).click();assert.equal(await drawer.locator('input[name="topic"]').inputValue(),"تست آموزشی نمونه");assert.equal(posts.length,0);
      await drawer.locator('input[name="topic"]').fill("پارت بازبینی‌شده");await drawer.locator(".drawerFoot").getByRole("button",{name:"ذخیره",exact:true}).click();await drawer.waitFor({state:"detached"});await page.waitForTimeout(900);assert.equal(posts.filter(x=>x.mode==="draft").length,1);assert.equal(posts[0].plan.cells["0_2"].topic,"پارت بازبینی‌شده");assert.equal(posts[0].plan.cells["0_0"].locked,true);
    }else{await snap("03-baseline-form");await close();assert.equal(posts.length,0);}
    await planner.getByRole("button",{name:"انتشار برنامه",exact:true}).click();await drawer.waitFor();await snap("04-publish");if(current){await drawer.getByRole("button",{name:"تأیید انتشار",exact:true}).click();await page.waitForTimeout(150);assert.ok(await drawer.getByRole("button",{name:"بستن",exact:true}).isDisabled());await page.keyboard.press("Escape");assert.ok(await drawer.isVisible());await drawer.getByRole("alert").filter({hasText:"خطای آزمایشی انتشار"}).waitFor();assert.ok(await drawer.getByRole("button",{name:"بستن",exact:true}).isEnabled());}await close();
    if(current&&name==="desktop"){
      await page.clock.install();await planner.getByRole("button",{name:"انتشار برنامه",exact:true}).click();await drawer.getByRole("button",{name:"تأیید انتشار",exact:true}).click();
      for(let i=0;!releaseSlowPublish&&i<20;i++)await new Promise(r=>setTimeout(r,50));assert.ok(releaseSlowPublish);
      await page.clock.fastForward(31000);assert.ok(await drawer.getByRole("button",{name:"بستن",exact:true}).isEnabled());assert.match(await drawer.locator(".plannerMaturityPublishStatus").innerText(),/هنوز تأیید نشده/);
      await drawer.getByRole("button",{name:"بستن",exact:true}).click();await page.clock.runFor(400);await drawer.waitFor({state:"detached"});releaseSlowPublish!();await page.clock.runFor(1000);
    }
    assert.equal(posts.filter(x=>x.mode==="publish").length,current?(name==="desktop"?2:1):0);
    assert.equal(mutations,0);assert.equal(modelCalls,0);assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
    results.push({variant:v.label,name,scenario,geometry});console.log("PLANNER MATURITY PASS",v.label,name,scenario);
  }catch(e){if(page)await page.screenshot({path:resolve(out,v.label+"-"+name+"-"+scenario+"-failure.png"),fullPage:true}).catch(()=>{});results.push({variant:v.label,name,scenario,error:String(e),errors,unknown,mutations});throw e;}finally{await context.close();}
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));}
