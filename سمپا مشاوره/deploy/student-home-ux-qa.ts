/* Fixture-only review of the actual authenticated student home bundle.
 * No accounts, real reports, messages or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,tasksFor,dayString} from "../plan";
import type {RecordData,Report,Student,Version} from "../src/types";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.STUDENT_QA_OUT||"build/student-home-qa");
await mkdir(out,{recursive:true});
const origin="https://student-home-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه با نام خانوادگی بلند",grade:"دوازدهم تجربی",goal:"هدف تحصیلی نمونه",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"};
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.startDate=today();plan.meta.title="برنامهٔ هفتگی نمونه";
plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30},{id:"fixture-c",duration:60}];
plan.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"study",testCount:10});
plan.cells["0_1"]=cell.parse({subject:"شیمی",topic:"تست آموزشی نمونه",categoryId:"study",testCount:15});
plan.cells["0_2"]=cell.parse({subject:"ریاضی",topic:"مرور خطاها و تمرین",categoryId:"study",testCount:12});
const now=new Date().toISOString(),version:Version={_id:"fixture-v",plan,at:now};
const oldPlan=structuredClone(plan);oldPlan.startDate=when(today(),-7);oldPlan.meta.title="برنامهٔ قبلی نمونه";
const older:Version={_id:"fixture-old",plan:oldPlan,at:new Date(Date.now()-7*86400000).toISOString()};
const tasks=tasksFor(plan).filter(t=>t.categoryId!=="rest"),reports:Report[]=tasks.slice(0,2).map((t,i)=>({version:version._id,key:t.key,done:i===0,minutes:i===0?45:15,tests:i===0?10:4,subject:t.subject,topic:t.topic,note:"",reason:i?"نیاز به ادامهٔ تمرین":"",at:now}));
const active:RecordData={current:version,versions:[version,older],draft:null,events:[{_id:"fixture-msg",kind:"message",author:"fixture-coach",body:"پیام آموزشی نمونه برای بررسی رابط",at:now}],reports,templates:[],planStatus:"published",expires:new Date(Date.now()+14*86400000).toISOString()};
const empty:RecordData={current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting"};
const browser=await chromium.launch(),results:unknown[]=[];const polish=process.env.STUDENT_POLISH_ASSERT==="1";
try{
 for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]] as const){
  for(const [scenario,data] of [["active",active],["waiting",empty]] as const){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});const errors:string[]=[],unknown:string[]=[];let mutations=0;
   try{
    await context.addInitScript(()=>sessionStorage.setItem("sampa.consult.token","fixture-only"));
    await context.route("**/*",async (route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
     const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
     if(u.pathname.startsWith("/api/")){
      if(method!=="GET"){mutations++;return json({error:"Read-only fixture"},409);}
      if(u.pathname==="/api/auth/me")return json({user:{id:student.student,name:student.name,role:"user"}});
      if(u.pathname==="/api/desk")return json({coach:null,economy:false,cases:[student]});
      if(u.pathname===("/api/study/"+student.student))return json(data);
      if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(u.pathname.endsWith("/"+older._id)?older:version);
      if(u.pathname==="/api/catalog")return json([{title:"آزمون نمونه",kind:"آزمون",date:dayString(when(today(),5))}]);
      if(u.pathname.includes("pulse"))return json([]);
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
    const tabs=page.locator(".homeTabs button");await tabs.first().waitFor();await page.evaluate(()=>document.fonts.ready);
    const phone=width<=480;
    assert.equal(await tabs.count(),phone?2:5);
    assert.equal(await page.locator(".homeTabs").getAttribute("role"),"tablist");
    await tabs.first().focus();
    await tabs.first().press("ArrowLeft");
    assert.equal(await tabs.nth(1).getAttribute("aria-selected"),"true");
    assert.equal(await tabs.nth(1).evaluate((e:HTMLElement)=>e===document.activeElement),true);
    await tabs.nth(1).press("ArrowRight");
    assert.equal(await tabs.first().getAttribute("aria-selected"),"true");
    const targets=await tabs.evaluateAll((els:HTMLElement[])=>els.map(el=>{const r=el.getBoundingClientRect();return {text:el.innerText,x:r.x,y:r.y,w:r.width,h:r.height,cursor:getComputedStyle(el).cursor};}));
    const tabsReports=[];
    for(const [index,label] of ["today","reports","follow","subjects","history"].entries()){
     
     const mainTab=tabs.nth(phone?Math.min(index,1):index);await mainTab.click();
     if(phone&&index>0)await page.locator(".phoneHubLinks button").nth(index-1).click();
     const activeAttr=await mainTab.getAttribute("aria-selected");
     assert.equal(activeAttr,"true");
     assert.equal(await page.locator(".homeTabPanel").getAttribute("aria-labelledby"),await mainTab.getAttribute("id"));
     assert.equal(await page.locator(".studentCover").count(),phone?0:1,"Contextual cover only outside compact phone home");
     if(!phone){
     assert.match(await page.locator(".studentCover h2").innerText(),[/سلام/,/گزارش‌های مطالعه/,/پیگیری برنامه/,/عملکرد در درس‌ها/,/تاریخچهٔ برنامه/][index]);
     assert.equal(await page.locator(".studentCover button").count(),index===0?1:0);
     if(polish&&index===0&&width>=1100){const g=await page.locator(".studentCover").evaluate((e:HTMLElement)=>{const a=e.querySelector("h2")!.getBoundingClientRect(),b=e.querySelector("button")!.getBoundingClientRect(),p=e.querySelector("p")!.getBoundingClientRect();return {heading:a.toJSON(),button:b.toJSON(),copy:p.toJSON()};});assert.ok(g.button.top<=g.copy.bottom&&g.button.bottom>=g.heading.top,"Day CTA must share the greeting copy line "+JSON.stringify(g));assert.ok(g.button.right<=Math.min(g.heading.left,g.copy.left)+1,"CTA must not overlap text "+JSON.stringify(g));}
     if(index>0)assert.doesNotMatch(await page.locator(".studentCover").innerText(),/سلام|هدف تحصیلی نمونه/);
     }
     if(index>0)assert.equal(await page.locator("main button").filter({hasText:"آخرین پیام"}).count(),0,"No duplicated day-only notice");
     const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
     assert.equal(overflow,false);
     const state=await page.locator("main").innerText();
     const buttons=await page.locator("main button:visible").evaluateAll((els:HTMLElement[])=>els.map(el=>{const r=el.getBoundingClientRect();return {text:(el.innerText||el.getAttribute("aria-label")||"").slice(0,90),w:r.width,h:r.height,cursor:getComputedStyle(el).cursor,disabled:(el as HTMLButtonElement).disabled};}));
     await page.evaluate(()=>window.scrollTo(0,0));
     await page.screenshot({path:resolve(out,scenario+"-"+name+"-"+label+".png"),fullPage:true,animations:"disabled"});
     await page.screenshot({path:resolve(out,scenario+"-"+name+"-"+label+"-viewport.png"),animations:"disabled"});
     if(index===1&&scenario==="active"){
      const stats=page.locator(".studyStats button");assert.equal(await stats.count(),3);
      await stats.last().click();assert.equal(await tabs.nth(phone?1:2).getAttribute("aria-selected"),"true");
      await tabs.nth(1).click();if(phone)await page.locator(".phoneHubLinks button").first().click();
      const lastWeek=page.getByRole("button",{name:"هفته قبل"});await lastWeek.click();
      const thisWeek=page.getByRole("button",{name:"این هفته"});assert.equal(await thisWeek.isDisabled(),false);
      await thisWeek.click();assert.equal(await thisWeek.isDisabled(),true);
     }
     if(index===2&&scenario==="active"){
      const rows=page.locator(".openActivity");
      assert((await rows.count())>0);
      await rows.first().click();assert.equal(await rows.first().getAttribute("aria-expanded"),"true");
      await rows.first().click();assert.equal(await rows.first().getAttribute("aria-expanded"),"false");
     }
     if(index===3){
      const section=page.locator(".subjectOverview");assert.equal(await section.count(),1);
      assert.equal(await section.locator(".weekReport").count(),0);
      assert.equal(await section.locator(".subjectProgressRow").count(),scenario==="active"?3:0);
      const fold=section.locator(".subjectHistoryFold");assert.equal(await fold.evaluate((e:HTMLDetailsElement)=>e.open),false);
      await fold.locator("summary").focus();await page.keyboard.press("Enter");
      assert.equal(await fold.evaluate((e:HTMLDetailsElement)=>e.open),true);
      assert.equal(await fold.locator(".studyTrendBlocks [data-day][data-state]").count(),60);
      assert.equal(await fold.locator(".studyTrendBlocks [data-selected=\"true\"]").count(),1);
      assert.equal(await fold.getByRole("button",{name:"اشتراک تصویر بدون نام"}).count(),1);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-subjects-expanded.png"),fullPage:true,animations:"disabled"});
      await fold.locator("summary").click();
     }
     if(index===4&&scenario==="active"){
      const archive=page.locator(".archiveOverview");assert.equal(await archive.count(),1);
      const summary=await archive.locator(".archiveSummary").boundingBox(),days=await archive.locator(".archiveDays").boundingBox();
      assert(summary&&days&&summary.y+summary.height<=days.y+1,"Archive summary and activities must not overlap");
      assert.equal(await archive.locator(".archiveSummary").evaluate((e:HTMLElement)=>getComputedStyle(e).borderRadius),"17px");
      assert.match(await archive.locator(".archiveDayCount").first().innerText(),/انجام شده/);
      const select=page.getByRole("combobox",{name:"تاریخچه برنامه"});
      assert.equal(await select.locator("option").count(),2);
      assert.equal(await archive.locator(".archiveDay[open]").count(),0);
      const day=archive.locator(".archiveDay").first();
      await day.locator(":scope > summary").focus();await page.keyboard.press("Enter");
      assert.equal(await day.evaluate((e:HTMLDetailsElement)=>e.open),true);
      assert((await day.locator(".archiveActivity").count())>0);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-history-expanded.png"),fullPage:true,animations:"disabled"});
      await select.selectOption(older._id);
      await archive.getByRole("heading",{name:"برنامهٔ قبلی نمونه"}).waitFor();
      assert.equal(await archive.locator(".archiveDay[open]").count(),0);
      await select.selectOption(version._id);
      await archive.getByRole("heading",{name:"برنامهٔ هفتگی نمونه"}).waitFor();
      assert.equal(await archive.getByRole("button",{name:"دانلود PDF",exact:true}).count(),1);
      const formats=archive.locator(".archiveExports");
      await formats.locator("summary").click();
      assert.equal(await formats.getByRole("button").count(),5);
      await formats.locator("summary").click();
     }
     if(index===4&&scenario==="waiting")assert.match(await page.locator(".homeTabPanel").innerText(),/هنوز نسخه‌ای از برنامه منتشر نشده/);
     if(index===3||index===4){
       const toggle=page.getByRole("button",{name:"پوستهٔ تیره"});
       if(await toggle.count()){
         await toggle.click();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
         await page.screenshot({path:resolve(out,scenario+"-"+name+"-"+label+"-dark.png"),fullPage:true,animations:"disabled"});
         await toggle.click();
       }
     }
     tabsReports.push({label,activeAttr,overflow,buttonCount:buttons.length,smallTargets:buttons.filter(x=>x.h<40||x.w<24),disabledPointer:buttons.filter(x=>x.disabled&&x.cursor==="pointer"),head:state.slice(0,220)});
    }
    assert.equal(mutations,0);assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
    assert(targets.every(x=>x.h>=44&&x.w>=44&&x.cursor==="pointer"));
    results.push({name,scenario,targets,tabsReports,errors,unknown,mutations});
   }catch(e){results.push({name,scenario,error:String(e),errors,unknown,mutations});throw e;}
   finally{await context.close();}
  }
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));}
console.log("Student home UX verified",JSON.stringify(results));
