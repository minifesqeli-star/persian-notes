/* Fixture-only review of the actual authenticated student exam page bundle.
 * No accounts, real reports, messages or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,tasksFor,dayString} from "../plan";
import type {RecordData,Report,Student,Version} from "../src/types";
import {score,type Result} from "../academic";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.STUDENT_EXAM_QA_OUT||"build/student-exam-qa");
await mkdir(out,{recursive:true});
const origin="https://student-exam-fixture.invalid",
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
const active:RecordData={current:version,versions:[version],draft:null,events:[
  {_id:"fixture-exam",kind:"exam",author:student.student,body:"کارنامه برای بررسی",at:now,seen:now},
  {_id:"fixture-analysis",kind:"analysis",author:student.coach,paper:"fixture-paper",body:"تحلیل نمونه: پاسخ‌های غلط را مرور کن.",at:now,seen:now},
],reports,templates:[],planStatus:"published",expires:new Date(Date.now()+14*86400000).toISOString()};
const empty:RecordData={current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting"};
const serviceEndsAt=Date.now()+86400000;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined}),results:unknown[]=[];
const check=process.env.STUDENT_EXAM_ASSERT==="1";
try{
 for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]] as const){
  for(const [scenario,data] of [["active",active],["waiting",empty]] as const){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});const errors:string[]=[],unknown:string[]=[];let mutations=0,stale=false;const submissions:Record<string,string>[]=[];
   try{
    await context.addInitScript(()=>sessionStorage.setItem("sampa.consult.token","fixture-only"));
    await context.route("**/*",async (route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
     const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
     if(u.pathname.startsWith("/api/")){
      if(method==="POST"&&u.pathname==="/api/exams/"+student.student+"/external"){
        submissions.push(route.request().postDataJSON());
        stale=scenario==="waiting";
        return json({ok:true});
      }
      if(stale&&u.pathname==="/api/exams/"+student.student){stale=false;return json({error:"Reload failed"},503);}
      if(method!=="GET"){mutations++;return json({error:"Read-only fixture"},409);}
      if(u.pathname==="/api/auth/me")return json({user:{id:student.student,name:student.name,role:"user"}});
      if(u.pathname==="/api/student-access")return json({endsAt:serviceEndsAt});
      if(u.pathname==="/api/desk")return json({serviceEndsAt,coach:null,economy:false,cases:[student]});
      if(u.pathname===("/api/study/"+student.student))return json(data);
      if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(version);
      if(u.pathname===("/api/live/"+student.student+"/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
      if(u.pathname===("/api/advisor/"+student.student+"/availability"))return json({eligible:false,consented:false});
      if(u.pathname===("/api/exams/"+student.student))return json({results:submissions.length?[{...score1,_id:"new-result",title:submissions[0].title},...(scenario==="active"?[score1,score2]:[])]:scenario==="active"?[score1,score2]:[],files:scenario==="active"?[{_id:"fixture-file",at:now}]:[],level:1});
      if(u.pathname==="/api/exams/"+student.student+"/test/fixture-paper")return json({
        title:"آزمون آمادگی",items:[1,2].map(n=>({prompt:"پرسش "+n,options:["الف","ب","ج","د"]})),
      });
      if(u.pathname==="/api/catalog")return json(scenario==="active"?[{_id:"fixture-resource",kind:"منبع",title:"منبع آموزشی نمونه",date:"",body:"محتوای نمونه برای بررسی رابط"}]:[]);
      if(u.pathname.includes("pulse"))return json([]);
      if(u.pathname.startsWith("/api/exams/"))return json({results:[]});
      unknown.push(u.pathname);return json([],200);
     }
     if(method!=="GET")return route.abort();
     const f=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
     if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();
     const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
    });
    const page=await context.newPage();page.setDefaultTimeout(7500);page.on("pageerror",(e:Error)=>errors.push(e.message));
    await page.goto(origin+"/#/panel",{waitUntil:"load"});
    const nav=page.getByRole("button",{name:"آزمون",exact:true});await nav.first().waitFor();await nav.first().click();
    const exam=page.locator(".examsPage");await exam.waitFor();await exam.locator(".examSections").waitFor();await page.evaluate(()=>document.fonts.ready);
    const dom=await exam.boundingBox(),overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
    const buttons=await page.locator("main button:visible").evaluateAll((els:HTMLElement[])=>els.map(el=>{const r=el.getBoundingClientRect();return {text:el.innerText,w:r.width,h:r.height,cursor:getComputedStyle(el).cursor};}));
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-exam.png"),fullPage:true,animations:"disabled"});
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-exam-viewport.png"),animations:"disabled"});
    if(check){
      assert.equal(overflow,false);
      assert.equal(await exam.locator(".studentExamResult").count(),scenario==="active"?2:0);
      assert.equal(await exam.locator(".studentExamResults").count(),1);
      const stats=await exam.locator(".examSections button").evaluateAll((els:HTMLElement[])=>els.map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height})));
      assert.equal(stats.length,4);assert(Math.max(...stats.map(x=>x.w))-Math.min(...stats.map(x=>x.w))<2);
      if(scenario==="active"){
        const search=exam.getByRole("searchbox",{name:"جست‌وجو در کارنامه‌ها"});
        await search.fill("قبلي");
        assert.equal(await exam.locator(".studentExamResult").count(),1);
        assert.match(await exam.locator(".studentExamResult summary").first().innerText(),/قبلی/);
        await search.fill("");
        const result=exam.locator(".studentExamResult").first();
        await result.locator(":scope > summary").focus();await page.keyboard.press("Enter");
        assert.equal(await result.evaluate((e:HTMLDetailsElement)=>e.open),true);
        assert.equal(await result.locator(".examResultCounts > div").count(),3);
        assert.match(await result.innerText(),/تراز/);
        const fold=result.locator(".examQuestionFold");await fold.locator("summary").click();
        assert.equal(await fold.locator(".examQuestionLine").count(),6);
        for (const [label,count] of [["غلط",score1.wrong],["نزده",score1.blank],["همه",6]] as const) {
          await fold.getByRole("button",{name:label,exact:true}).click();
          assert.equal(await fold.locator(".examQuestionLine").count(),count);
        }
        await page.screenshot({path:resolve(out,scenario+"-"+name+"-result-expanded.png"),fullPage:true,animations:"disabled"});
        await result.locator(":scope > summary").click();
      }
    }
    const sections=exam.locator(".examSections button");
    assert.equal(await sections.count(),4);
    if(scenario==="active") {
      await exam.locator(".assignedExam").click();
      const task=page.locator(".taskPage");
      const progress=task.getByRole("progressbar",{name:"پیشرفت آزمون"});
      await progress.waitFor();
      assert.equal(await progress.getAttribute("value"),"0");
      const question=task.locator(".paperQuestion").first();
      await question.getByRole("radio",{name:"الف",exact:true}).check();
      assert.equal(await progress.getAttribute("value"),"1");
      await task.locator(".taskHeading button").click();
      await page.locator(".promptActions button").first().click();
      assert.equal(await question.getByRole("radio",{name:"الف",exact:true}).isChecked(),true);
      await question.getByRole("radio",{name:"بدون پاسخ"}).check();
      assert.equal(await progress.getAttribute("value"),"0");
      await task.locator(".taskHeading button").click();
      await task.waitFor({state:"detached"});
      const earlier=exam.locator(".studentExamResult").nth(1);
      await earlier.locator(":scope > summary").click();
      await earlier.locator(".analyzeScore").click();
      const picker=exam.locator(".examEvidencePanel > label select").first();
      assert.equal(await picker.inputValue(),score2._id);
      await picker.selectOption(score1._id);
      await exam.locator(".examPageHead button").click();
      const room=page.locator('.conversation[data-room="exam"]');
      await room.waitFor();
      assert.equal(await room.locator(".bubbleMsg").count(),2);
      await room.locator(".analysis").getByRole("button",{name:"پاسخ",exact:true}).click();
      assert.equal(await room.isVisible(),true);
      assert.match(await room.locator(".chatReplyChip").innerText(), /تحلیل نمونه/);
      await room.locator(".chatReplyChip").click();
      await room.locator("#composer").fill("سؤال دربارهٔ کارنامه");
      await room.locator(".chatFilter").click();
      await exam.locator(".examSections").waitFor();
      await exam.locator(".examPageHead button").click();
      assert.equal(await room.locator("#composer").inputValue(),"سؤال دربارهٔ کارنامه");
      await room.locator(".chatFilter").click();
      await exam.locator(".examSections").waitFor();
      await earlier.locator(":scope > summary").click();
      await earlier.locator(".discussScore").click();
      const draft = await room.locator("#composer").inputValue();
      assert.ok(draft.startsWith("سؤال دربارهٔ کارنامه"));
      assert.ok(draft.includes(score2.title));
      await room.locator(".chatFilter").click();
      await exam.locator(".examSections").waitFor();
    }
    await sections.nth(1).click();
    await exam.getByRole("button",{name:"ارسال کارنامه",exact:true}).click();
    await exam.locator("input[type=file]").waitFor();
    await sections.nth(1).click();
    await exam.getByRole("button",{name:"ثبت پاسخ‌نامه",exact:true}).click();
    const sheet=exam.locator(".examSheet");
    const rows=sheet.locator(".sheetRow");
    const size=sheet.getByRole("textbox",{name:"تعداد سؤال"});
    const modes=sheet.locator(".sheetMode button");
    const pick=(n:number,v:number)=>sheet.locator('[data-index="'+(n-1)+'"] button').nth(v-1);
    assert.equal(await rows.count(),10);
    assert.equal(await rows.locator("button").count(),40);
    assert.equal(await sheet.locator("input[name=answers],input[name=key]").count(),0);
    const box=await pick(1,1).boundingBox();assert(box&&box.width>=40&&Math.abs(box.width-box.height)<1);
    await size.fill("۲۰۰");
    await sheet.getByRole("combobox",{name:"بازهٔ سؤال‌ها"}).selectOption("19");
    await pick(200,4).click();
    await sheet.getByRole("button",{name:"سؤال‌های قبلی"}).click();
    await sheet.getByRole("button",{name:"سؤال‌های بعدی"}).click();
    assert.equal(await pick(200,4).getAttribute("aria-pressed"),"true");
    await size.fill("۱۰");
    await sheet.locator("[name=title]").fill("آزمون زیست‌شناسی");
    await sheet.locator("[name=subject]").fill("زیست‌شناسی");
    await sheet.locator("[name=topic]").fill("ژنتیک");
    for(const [i,n] of [1,2,4,0,3,2,1,3,0,4].entries())if(n)await pick(i+1,n).click();
    await page.mouse.move(1,1);
    await page.evaluate(()=>window.scrollTo(0,0));
    if(name==="phone"&&scenario==="waiting"){
      await page.setViewportSize({width,height:1460});
      await page.screenshot({path:resolve(out,"sheet-mobile.png"),animations:"disabled"});
      await page.setViewportSize({width,height});
    }
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-sheet.png"),fullPage:true,animations:"disabled"});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    await size.fill("٤");
    await pick(3,4).click();
    await pick(2,3).click();
    await pick(2,2).focus();await page.keyboard.press("Space");
    assert.equal(await rows.locator('[aria-pressed="true"]').count(),2);
    await sheet.locator("button[type=submit]").click();
    assert.equal(await modes.last().getAttribute("aria-pressed"),"true");
    assert.equal(await sheet.getByRole("alert").count(),0);
    assert.equal(await rows.locator('[aria-pressed="true"]').count(),0);
    await pick(1,1).click();
    await sheet.locator("button[type=submit]").click();
    await sheet.getByRole("alert").waitFor();
    assert.equal(await pick(2,1).evaluate((b:HTMLElement)=>document.activeElement===b),true);
    for(const i of [2,3,4])await pick(i,1).click();
    assert.match(await sheet.locator(".sheetScore").innerText(),/۱۶[٫٬.،]۷/);
    await sheet.locator("button[type=submit]").click();
    assert.equal(submissions.length,0);
    await sheet.locator("[name=confirmRule]").check();
    if(name==="desktop"&&scenario==="waiting"){
      await page.mouse.move(1,1);
      await sheet.screenshot({path:resolve(out,"sample-answer-sheet.png"),animations:"disabled"});
    }
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-key.png"),fullPage:true,animations:"disabled"});
    if(scenario==="active"){
      await sections.nth(2).click();
      const evidence=exam.locator(".examEvidencePanel");
      await evidence.waitFor();
      assert.ok(await evidence.locator(".coachEvidenceSubject").count()>0);
      const filter=evidence.getByRole("combobox",{name:"نمایش مباحث"});
      await filter.selectOption("review");
      assert.ok(await evidence.locator(".examEvidenceTopic").count()>0);
      await filter.selectOption("all");
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-evidence.png"),fullPage:true,animations:"disabled"});
      await sections.first().click();
      await sections.nth(1).click();
      await exam.getByRole("searchbox",{name:"جست‌وجو در کارنامه‌ها"}).fill("قبلی");
      await sections.first().click();
      await modes.first().click();
      assert.equal(await pick(2,2).getAttribute("aria-pressed"),"true");
      await sheet.locator("details summary").click();
      await sheet.locator("[name=rank]").fill("15");
      await sheet.locator("[name=source]").selectOption("ماز");
    }
    await sheet.locator("button[type=submit]").click();
    if(scenario==="waiting")await exam.getByRole("button",{name:"دریافت مجدد کارنامه‌ها"}).click();
    await exam.locator(".studentExamResult").filter({hasText:"آزمون زیست‌شناسی"}).waitFor();
    await sections.nth(2).click();
    assert.equal(await exam.locator(".coachEvidencePicker select").inputValue(),"new-result");
    assert.equal(submissions.length,1);
    assert.equal(submissions[0].answers,"1200");
    assert.equal(submissions[0].key,"1111");
    assert.equal(submissions[0].scoringRule,"four-choice-negative-third-v1");
    assert.equal(submissions[0].source,scenario==="active"?"ماز":"نامشخص");
    assert.equal(submissions[0].rank,scenario==="active"?"15":undefined);
    await sections.first().click();
    assert.equal(await rows.locator('[aria-pressed="true"]').count(),0);
    const toggle=page.getByRole("button",{name:"پوستهٔ تیره"});
    if(await toggle.count()){await toggle.click();await page.screenshot({path:resolve(out,scenario+"-"+name+"-dark.png"),fullPage:true,animations:"disabled"});}
    assert.equal(mutations,0);assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
    results.push({name,scenario,dom,overflow,buttons,errors,unknown,mutations});
   }catch(e){results.push({name,scenario,error:String(e),errors,unknown,mutations});throw e;}
   finally{await context.close();}
  }
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));}
console.log("Student exam fixture reviewed",JSON.stringify(results));
