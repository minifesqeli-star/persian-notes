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
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.COACH_CASE_QA_OUT||"build/coach-case-qa");
await mkdir(out,{recursive:true});
const origin="https://coach-case-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه با نام خانوادگی بلند",grade:"دوازدهم تجربی",goal:"هدف تحصیلی نمونه",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"};
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.startDate=today();plan.meta.title="برنامهٔ هفتگی نمونه";
plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30},{id:"fixture-c",duration:60}];
plan.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"study",testCount:10});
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
const check=process.env.COACH_CASE_ASSERT==="1";
try{
 for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]] as const){
  for(const [scenario,data] of [["active",active],["waiting",empty]] as const){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});const errors:string[]=[],unknown:string[]=[];let mutations=0,modelCalls=0;
   try{
    await context.addInitScript(()=>sessionStorage.setItem("sampa.consult.token","fixture-only"));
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
      if(u.pathname===("/api/advisor/"+student.student+"/saie-context"))return json(null);
      if(u.pathname===("/api/advisor/"+student.student+"/availability"))return json({eligible:scenario==="active",consented:scenario==="active",available:scenario==="active",examAvailable:scenario==="active",planningAvailable:scenario==="active",planningConsentRequired:false});
      if(u.pathname===("/api/exams/"+student.student))return json({results:scenario==="active"?[score1,score2]:[],files:scenario==="active"?[{_id:"fixture-file",at:now}]:[],level:scenario==="active"?2:1});
      if(u.pathname==="/api/catalog")return json(scenario==="active"?[{_id:"fixture-resource",kind:"منبع",title:"منبع آموزشی نمونه",date:"",body:"محتوای نمونه برای بررسی رابط"}]:[]);
      if(u.pathname.includes("pulse"))return json([{student:student.student,name:student.name,assigned:true,pending:1,remaining:scenario==="active"?5:null,latest:now}]);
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
    const tabs=home.locator(".homeTabs button");const tabsReport=[];
    for(const [index,label] of ["day","reports","follow","subjects","history"].entries()){
      await tabs.nth(index).click();
      assert.equal(await tabs.nth(index).getAttribute("aria-selected"),"true");
      if(check){
        const cover=home.locator(".studentCover");
        assert.match(await cover.locator("h2").innerText(),[/پروندهٔ دانش‌آموز/,/گزارش‌های مطالعه/,/پیگیری برنامه/,/عملکرد در درس‌ها/,/تاریخچهٔ برنامه/][index]);
        assert.match(await cover.innerText(),/دانش‌آموز نمونه/);
        assert.equal(await cover.locator("button").count(),index===0?1:0);
        assert.equal(await page.locator(".coachCaseDetails").count(),index===0?1:0);
        if(index===1&&process.env.PANEL_DENSITY_ASSERT==="1"){assert.match(await home.locator(".weeklyReportLegend").innerText(),/بدون گزارش/);assert.match(await home.locator(".weeklyReportLegend").innerText(),/صفرِ ثبت‌شده/);}
        if(index===3){
          assert.equal(await home.locator(".subjectOverview").count(),1);
          assert.equal(await home.locator(".subjectProgressRow").count(),scenario==="active"?3:0);
          assert.equal(await home.locator(".subjectHistoryFold").evaluate((e:HTMLDetailsElement)=>e.open),false);
        }
        if(index===4&&scenario==="active"){
          const archive=home.locator(".archiveOverview");assert.equal(await archive.count(),1);
          const day=archive.locator(".archiveDay").first();await day.locator(":scope > summary").click();
          assert((await day.locator(".archiveActivity").count())>0);
          assert.equal(await day.getByRole("button",{name:"ثبت گزارش"}).count(),0);
          await day.locator(":scope > summary").click();
        }
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-home-"+label+".png"),fullPage:true,animations:"disabled"});
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-home-"+label+"-viewport.png"),animations:"disabled"});
    }
    const nav=async(desktop:string,mobile:string)=>{
      const compact=await page.locator(".mobile-tabs").isVisible();
      const scope=compact?page.locator(".mobile-tabs"):page.locator(".body aside");
      const b=qaPanelButton(page,scope,compact?mobile:desktop,compact);
      if(compact&&!(await b.isVisible()))await scope.getByRole("button",{name:"بیشتر",exact:true}).click();
      await b.waitFor();await b.click();
    };
    await nav("برنامه‌ساز","برنامه");
    const planner=page.locator(".planStudio");await planner.waitFor();await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-planner.png"),fullPage:true,animations:"disabled"});
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-planner-viewport.png"),animations:"disabled"});
    const plannerButtons=await planner.locator("button:visible").evaluateAll((els:HTMLElement[])=>els.map(e=>({label:e.getAttribute("aria-label")||e.innerText,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,cursor:getComputedStyle(e).cursor})));
    const analysis=planner.getByRole("button",{name:"تحلیل",exact:true});
    if(await analysis.count()&&await analysis.isVisible()){
      await analysis.click();const drawer=page.locator(".planDrawer[open]");await drawer.waitFor();await page.screenshot({path:resolve(out,scenario+"-"+name+"-evidence.png"),fullPage:true,animations:"disabled"});
      await page.keyboard.press("Escape");await drawer.waitFor({state:"detached"});
    }
    if(check&&process.env.COACH_PLANNER_ASSERT==="1"){
      const choose=planner.locator(".chooseStudent");
      const identity=await choose.boundingBox(),commands=await planner.locator(".editorCommands").boundingBox();
      if(width<=760)assert(identity&&commands&&Math.abs(identity.y+identity.height/2-commands.y-commands.height/2)<10,"One-row editor identity and commands");
      assert.match(await choose.getAttribute("aria-label")||"",/دانش‌آموز نمونه/);
      const publish=planner.getByRole("button",{name:"انتشار برنامه",exact:true});
      const preview=planner.getByRole("button",{name:"پیش‌نمایش",exact:true});
      const tools=planner.getByRole("button",{name:"ابزارها",exact:true});
      await tools.click();let drawer=page.locator(".planDrawer[open]");await drawer.waitFor();
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-planner-tools.png"),fullPage:true,animations:"disabled"});
      await page.keyboard.press("Escape");await drawer.waitFor({state:"detached"});
      if(width<=760){await planner.getByRole("button",{name:"گزینه‌های برنامه",exact:true}).click();drawer=page.locator(".planDrawer[open]");await drawer.waitFor();await drawer.getByRole("button",{name:"پیش‌نمایش",exact:true}).click();}else await preview.click();
      await planner.getByRole("button",{name:"ویرایش",exact:true}).waitFor();
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-planner-preview.png"),fullPage:true,animations:"disabled"});
      await planner.getByRole("button",{name:"ویرایش",exact:true}).click();
      await publish.click();drawer=page.locator(".planDrawer[open]");await drawer.waitFor();
      assert.match(await drawer.locator('[aria-label="پرونده مقصد انتشار"]').innerText(),/دانش‌آموز نمونه/);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-planner-publish-confirm.png"),fullPage:true,animations:"disabled"});
      await page.keyboard.press("Escape");await drawer.waitFor({state:"detached"});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    }
    if(scenario==="active"){
      await planner.getByRole("button",{name:"ابزارها",exact:true}).click();
      const drawer=page.locator(".planDrawer[open]");await drawer.waitFor();
      await drawer.getByRole("button",{name:/دستیار برنامه‌ساز/}).click();
      const targetWeek=drawer.getByRole("combobox",{name:"هفته هدف"});await targetWeek.waitFor();if(await targetWeek.locator("option").count()>1)await targetWeek.selectOption({index:1});
      const tools=drawer.locator(".studyLegacy");
      if (!(await tools.evaluate((e:HTMLDetailsElement)=>e.open))) await tools.locator(":scope > summary").click();
      const manual=drawer.locator(".assistantManual");if(await manual.count()&&!(await manual.evaluate((e:HTMLDetailsElement)=>e.open)))await manual.locator(":scope > summary").click();
      await drawer.locator('input[name="subject0"]').waitFor();
      assert.match(await manual.locator(":scope > summary").innerText(),/به‌صورت دستی/);
      
      const min=await drawer.locator('input[name="minutes0"]').boundingBox(),tests=await drawer.locator('input[name="tests0"]').boundingBox();assert.ok(min&&tests&&Math.abs(min.y-tests.y)<2&&min.height>=44&&tests.height>=44);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-assistant-initial.png"),animations:"disabled"});
      await drawer.locator('input[name="subject0"]').fill("ریاضی");
      await drawer.locator('input[name="topic0"]').fill("مرور آزمون نمونه");
      await drawer.locator('input[name="minutes0"]').fill("30");
      await drawer.locator('input[name="tests0"]').fill("8");
      await drawer.getByRole("button",{name:/افزودن فعالیت/}).click();
      await drawer.locator('input[name="subject1"]').fill("فیزیک");
      await drawer.locator('input[name="topic1"]').fill("تمرین نمونه");
      await drawer.locator('input[name="minutes1"]').fill("30");
      await drawer.locator('input[name="tests1"]').fill("5");
      await drawer.getByRole("button",{name:"بازبینی فعالیت‌های دستی",exact:true}).click();
      const apply=drawer.getByRole("button",{name:/افزودن .* فعالیت به پیش‌نویس/});await apply.waitFor();
      assert.equal(await drawer.locator(".assistantInput").isVisible(),false);
      assert.equal(await drawer.locator('.assistantProposals input[type="checkbox"]:checked').count(),2);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-assistant-preview.png"),animations:"disabled"});
      await drawer.locator('.assistantProposals input[type="checkbox"]').first().uncheck();
      assert.equal(await drawer.locator('.assistantProposals input[type="checkbox"]:checked').count(),1);
      await drawer.locator('.assistantProposals input[type="checkbox"]').last().uncheck();assert.equal(await apply.isVisible(),false);
      await drawer.getByRole("button",{name:"رد همه",exact:true}).click();
      assert.equal(await drawer.locator('.assistantProposals input[type="checkbox"]').count(),0);
      assert.equal(await drawer.locator('input[name="subject0"]').inputValue(),"ریاضی");
      await drawer.getByRole("button",{name:"حذف فعالیت آخر"}).click();
      await drawer.locator('input[name="minutes0"]').fill("360");
      await drawer.getByRole("button",{name:"بازبینی فعالیت‌های دستی",exact:true}).click();
      await drawer.getByText(/در ظرفیت موجود جا نشد/).waitFor();
      assert.equal(await apply.isVisible(),false);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-assistant-unplaced.png"),animations:"disabled"});
      await drawer.getByRole("button",{name:"تغییر تنظیمات",exact:true}).click();
      
      await drawer.locator('input[name="subject0"]').waitFor();
      assert.equal(await drawer.locator('textarea[name="prompt"]').count(),0);
      await page.keyboard.press("Escape");if(await drawer.isVisible())await page.keyboard.press("Escape");await drawer.waitFor({state:"detached"});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    }
    await nav("گفت‌وگو","گفت‌وگو");
    const chat=page.locator(".conversation");await chat.waitFor();
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-chat.png"),fullPage:true,animations:"disabled"});
    if(check&&process.env.COACH_CHAT_ASSERT==="1"){
      const modes=chat.locator(".flowNav button");assert.equal(await modes.count(),4);
      const positions=await modes.evaluateAll((els:HTMLElement[])=>els.map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height})));
      assert(positions.every(x=>x.w>=44&&x.h>=44));
      assert(Math.max(...positions.map(x=>x.w))-Math.min(...positions.map(x=>x.w))<2);
      const geometry=await chat.locator(".compose form").evaluate((form:HTMLElement)=>{
        const input=form.querySelector("textarea")!,media=form.querySelector(".mediaTools")!,send=form.querySelector("button.primary")!;
        const r=input.getBoundingClientRect(),m=media.getBoundingClientRect(),b=send.getBoundingClientRect(),st=getComputedStyle(input);
        const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d")!;ctx.font=st.font;
        return {input:r.toJSON(),media:m.toJSON(),send:b.toJSON(),available:r.width-parseFloat(st.paddingLeft)-parseFloat(st.paddingRight),required:ctx.measureText(input.placeholder).width};
      });
      assert(geometry.available>=geometry.required-1,"Full placeholder fits coach composer "+JSON.stringify(geometry));
      assert(Math.abs(geometry.input.y+geometry.input.height/2-geometry.media.y-geometry.media.height/2)<3&&Math.abs(geometry.input.y+geometry.input.height/2-geometry.send.y-geometry.send.height/2)<3);
      await chat.locator(".canned summary").click();
      await chat.locator(".canned button").first().click();assert((await chat.locator("#composer").inputValue()).length>0);await chat.locator("#composer").fill("");
      await modes.nth(1).click();
      await chat.locator(".chatSessions").waitFor();
      if(scenario==="active")assert((await chat.locator(".sessionWhen").innerText()).length>8);
      if(width<=1050)await chat.locator(".mobileSessionToggle").click();
      assert.equal(await chat.locator('input[type="datetime-local"]').count(),0);
      assert.equal(await chat.locator(".sessionDateFields select").count(),2);
      const meetingRect=await chat.locator(".sessionSave").boundingBox();
      assert(meetingRect&&meetingRect.width>=140&&meetingRect.height>=44);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-chat-meeting.png"),fullPage:true,animations:"disabled"});
      await modes.nth(3).click();await chat.locator("[data-compose-kind=private]").waitFor();
      assert.match(await chat.locator(".flowHead").innerText(),/فقط برای مشاور/);
      assert.equal(await chat.locator(".mediaTools").count(),0);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-chat-private.png"),fullPage:true,animations:"disabled"});
      await modes.first().click();
    }
    await nav("آزمون","آزمون");
    const exam=page.locator(".examsPage");await exam.waitFor();await exam.locator(".examSections").waitFor();
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-exam.png"),fullPage:true,animations:"disabled"});
    if(check&&process.env.COACH_EXAM_ASSERT==="1"){
      assert.equal(await exam.locator(".studentExamResult").count(),scenario==="active"?2:0);
      await exam.locator(".examSections").getByRole("button",{name:"پاسخ‌نامه"}).click();
      await exam.getByRole("button",{name:"پاسخ دانش‌آموز"}).waitFor();
      const sheet=exam.locator(".examSheet");
      await sheet.locator(".sheetRow").first().getByRole("button",{name:"گزینه ۲"}).click();
      await sheet.getByRole("button",{name:"کلید صحیح"}).click();
      assert.equal(await sheet.locator('.sheetRow [aria-pressed=true]').count(),0);
      await sheet.locator(".sheetRow").first().getByRole("button",{name:"گزینه ۱"}).click();
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-coach-sheet.png"),fullPage:true,animations:"disabled"});
      assert.equal(await exam.locator("input[type=file]").count(),0,"Only student uploads the exam report");
      await exam.locator(".examPageHead button").click();
      await chat.locator(".compose[data-compose-kind=analysis]").waitFor();
      assert.equal(await chat.getByRole("button",{name:"ارسال تحلیل",exact:true}).count(),1);
      await chat.locator(".chatFilter").click();
      await exam.locator(".examSections").getByRole("button",{name:"تحلیل",exact:true}).click();
      if(scenario==="active"){
        const evidence=exam.locator(".examEvidencePanel");
        await evidence.locator(".coachEvidenceSubjects").waitFor();
        assert.match(await evidence.innerText(),/نمونه کم/);
        assert.equal(await evidence.locator(".coachEvidenceSubject").count(),2);
        assert.equal(await evidence.locator(".coachEvidenceBar").count(),2);
        const topic=evidence.locator(".coachEvidenceTopic").first();await topic.locator(":scope > summary").click();assert.match(await topic.innerText(),/سؤال‌های/);
        await topic.locator(":scope > summary").click();
        await evidence.getByRole("combobox",{name:"نمایش مباحث"}).selectOption("review");assert.ok(await evidence.locator(".coachEvidenceTopic").count()>0);
        await evidence.locator(".coachEvidencePicker select").selectOption("fixture-old-result");assert.equal(await evidence.getByRole("combobox",{name:"نمایش مباحث"}).inputValue(),"all");
        await evidence.locator(".coachEvidencePicker select").selectOption("fixture-result");
        const checklist=evidence.locator(".coachEvidenceChecklist");if(await checklist.count()){await checklist.locator(":scope > summary").click();assert.match(await checklist.innerText(),/سؤال‌های/);await checklist.locator(":scope > summary").click();}

        const review=evidence.getByRole("region",{name:"بازبینی تخصصی کارنامه"});
        await review.waitFor();assert.equal(await review.locator(".coachAnalysisCompare").count(),0);if(process.env.PANEL_DENSITY_ASSERT==="1"){assert.equal(await review.locator(".coachAnalysisCounts dd").count(),4);assert.match(await review.locator(".coachAnalysisCounts").innerText(),/غلط/);assert.match(await review.locator(".coachAnalysisSource").first().innerText(),/منبع/);}
        await review.locator(".coachAnalysisQuestions > summary").click();
        await review.getByRole("button",{name:"غلط",exact:true}).click();
        assert.equal(await review.locator(".coachAnalysisQuestionList > div").count(),score1.wrong);
        await review.getByRole("button",{name:"نزده",exact:true}).click();
        assert.equal(await review.locator(".coachAnalysisQuestionList > div").count(),score1.blank);
        await review.locator(".coachAnalysisQuestions > summary").click();
        await review.getByRole("button",{name:"ساخت چک‌لیست محلی"}).click();
        assert.match(await review.innerText(),/چک‌لیست محلی/);
        await review.getByRole("checkbox",{name:"انتخاب پیشنهاد ۱",exact:true}).check();
        await review.getByRole("button",{name:/مرور نهایی/}).click();
        assert.match(await review.innerText(),/برای دانش‌آموز ارسال نشده/);
        await review.getByRole("button",{name:"پیشنهاد تحلیل با AI"}).click();
        await review.getByText("پیشنهاد مدل بیرونی",{exact:true}).waitFor();
        assert.equal(modelCalls,1);
        assert.equal(await review.getByRole("button",{name:/مرور نهایی/}).isDisabled(),true);
        await review.getByRole("checkbox",{name:"انتخاب پیشنهاد ۱",exact:true}).check();
        const note=review.locator(".coachAnalysisDraftDetail").first();await note.locator(":scope > summary").click();
        await review.getByRole("textbox",{name:"یادداشت پیشنهاد ۱",exact:true}).fill("مرور نمونه");
        await note.locator(":scope > summary").click();
        await review.getByRole("button",{name:/مرور نهایی/}).click();
        assert.match(await review.getByRole("textbox",{name:"پیش‌نویس منتخب مشاور"}).inputValue(),/سؤال/);
        assert.match(await review.getByRole("textbox",{name:"پیش‌نویس منتخب مشاور"}).inputValue(),/مرور نمونه/);
        assert.equal(await review.getByRole("button",{name:"کپی متن",exact:true}).isEnabled(),true);
        await page.screenshot({path:resolve(out,scenario+"-"+name+"-coach-exam-model-draft.png"),fullPage:true,animations:"disabled"});
        await evidence.locator(".coachEvidencePicker select").selectOption("fixture-old-result");
        assert.equal(await review.locator(".coachAnalysisDraft").count(),0);
        await evidence.locator(".coachEvidencePicker select").selectOption("fixture-result");
        await page.screenshot({path:resolve(out,scenario+"-"+name+"-coach-evidence.png"),fullPage:true,animations:"disabled"});
      }
      const assistant=exam.locator(".examAnalysis");await assistant.locator(":scope > summary").click();
      if(scenario==="waiting")assert.match(await assistant.innerText(),/دستیار آنلاین غیرفعال است/);
      await assistant.locator(":scope > summary").click();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    }
    const toggle=page.getByRole("button",{name:"پوستهٔ تیره"});
    if(await toggle.count()){await toggle.click();await page.screenshot({path:resolve(out,scenario+"-"+name+"-exam-dark.png"),fullPage:true,animations:"disabled"});}
    const dom=await exam.boundingBox(),overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
    const buttons=plannerButtons;
    assert.equal(mutations,0);assert.equal(modelCalls,scenario==="active"?1:0);assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
    results.push({name,scenario,dom,overflow,buttons,errors,unknown,mutations,modelCalls});
   }catch(e){results.push({name,scenario,error:String(e),errors,unknown,mutations});throw e;}
   finally{await context.close();}
  }
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));}
console.log("Coach case fixture reviewed",JSON.stringify(results));
