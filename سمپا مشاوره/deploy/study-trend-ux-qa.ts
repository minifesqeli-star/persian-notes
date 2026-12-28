/* Actual coach/student entry points, read-only synthetic study report fixtures. */
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, relative, extname, sep } from "node:path";
import { createRequire } from "node:module";
import { cell, newWeek, today, tasksFor } from "../plan";
import type { RecordData, Report, Student, Version } from "../src/types";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = resolve(process.argv[2] || "dist");
const out = resolve(process.env.STUDY_TREND_OUT || "build/study-trend-qa");
await mkdir(out,{recursive:true});
const origin="https://study-trend-fixture.invalid";
const types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه",grade:"دوازدهم تجربی",goal:"هدف نمونه",level:"متوسط",availability:"عصر",resources:"",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"};
const plan=newWeek(student.name,student.grade,"مشاور نمونه");
plan.startDate=today();plan.meta.title="برنامه هفتگی نمونه";
plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30}];
plan.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور نمونه",categoryId:"study",testCount:10});
plan.cells["0_1"]=cell.parse({subject:"شیمی",topic:"تمرین نمونه",categoryId:"study",testCount:10});
const now=Date.now(),at=new Date(now).toISOString(),version:Version={_id:"fixture-v",plan,at};
const tasks=tasksFor(plan).filter(t=>t.categoryId!=="rest");
function row(day:number, minutes:number, i=0): Report {
  return {version:version._id,key:day===0?tasks[i].key:"fixture-day-"+day,done:minutes>0,minutes,tests:minutes>0?4:0,...(minutes>0?{correct:3,wrong:1}:{}),subject:tasks[0].subject,topic:"گزارش مصنوعی",note:"",at,recorded:new Date(now-day*86400000).toISOString()};
}
const mixed=[
  row(0,40),row(0,20,1),row(1,20),row(2,0),row(4,120),
  row(7,55),row(13,30),row(21,90),row(29,85),row(30,10),row(40,150),row(59,45),row(60,999)
];
const fixtures={none:[],zero:[row(0,0)],mixed};
const check=process.env.STUDY_TREND_ASSERT==="1";
const browser=await chromium.launch(),results:unknown[]=[];
try{
 for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]] as const){
  for(const role of ["coach","student"] as const){
   for(const scenario of ["mixed","zero","none"] as const){
    const data:RecordData={current:version,versions:[version],draft:null,events:[],reports:fixtures[scenario],templates:[],planStatus:"published",expires:new Date(now+14*86400000).toISOString()};
    const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});
    const errors:string[]=[],unknown:string[]=[];let mutations=0;
    try{
     await context.addInitScript(()=>sessionStorage.setItem("sampa.consult.token","fixture-only"));
     await context.route("**/*",async(route:any)=>{
      const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
      const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
      if(u.pathname.startsWith("/api/")){
       if(method!=="GET"){mutations++;return json({error:"Read-only fixture"},409);}
       if(u.pathname==="/api/auth/me")return json({user:{id:role==="coach"?student.coach:student.student,name:role==="coach"?"مشاور نمونه":student.name,role:role==="coach"?"coach":"user"}});
       if(u.pathname==="/api/desk")return json({coach:role==="coach"?{uid:student.coach,name:"مشاور نمونه",bio:"نمونه",capacity:10,active:true,email:"fixture@example.invalid"}:null,economy:false,cases:[student]});
       if(u.pathname===("/api/study/"+student.student))return json(data);
       if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(version);
       if(u.pathname===("/api/live/"+student.student+"/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
       if(u.pathname===("/api/advisor/"+student.student+"/availability"))return json({eligible:false,consented:false});
       if(u.pathname.startsWith("/api/exams/"))return json({results:[],files:[],level:1});
       if(u.pathname==="/api/catalog"||u.pathname.includes("pulse"))return json([]);
       unknown.push(u.pathname);return json([]);
      }
      if(method!=="GET")return route.abort();
      const f=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
      if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();
      const bytes=await readFile(f).catch(()=>null);
      return bytes?route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
     });
     const page=await context.newPage();await page.clock.setFixedTime(new Date(now));page.on("pageerror",(e:Error)=>errors.push(e.message));
     await page.goto(origin+"/#/panel",{waitUntil:"load"});
     if(role==="coach"){const profile=page.locator(".roster .profileLink").first();await profile.waitFor();await profile.click();}
     const phone=role==="student"&&width<=480;const tab=page.locator(".homeTabs button").nth(phone?1:3);await tab.waitFor();await tab.click();if(phone)await page.locator(".phoneHubLinks button").nth(2).click();
     const fold=page.locator(".subjectHistoryFold");await fold.waitFor();
     assert.equal(await fold.evaluate((e:HTMLDetailsElement)=>e.open),false);
     await fold.locator(":scope > summary").click();
     assert.equal(await fold.evaluate((e:HTMLDetailsElement)=>e.open),true);
     await page.evaluate(()=>document.fonts.ready);
     const prefix=role+"-"+scenario+"-"+name;
     const shot=async(label:string)=>{
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
      await fold.screenshot({path:resolve(out,prefix+"-"+label+"-chart.png"),animations:"disabled"});
      await page.screenshot({path:resolve(out,prefix+"-"+label+"-page.png"),fullPage:true,animations:"disabled"});
     };
     await shot("light");
     if(check){
      const chart=fold.locator(".studyTrendBlocks"),section=fold.locator(".studyTrend");
      assert.equal(await chart.locator("button[data-day]").count(),60);
      assert.equal(await chart.locator("button[data-state='positive']").count(),scenario==="mixed"?10:0);
      assert.equal(await chart.locator("button[data-state='zero']").count(),scenario==="none"?0:1);
      assert.equal(await chart.locator("button[data-state='missing']").count(),scenario==="none"?60:scenario==="zero"?59:49);
      const current=()=>chart.locator("button[data-selected=\"true\"]"),selected=fold.locator(".studyTrendSelected");
      assert.match(await current().getAttribute("aria-label"),scenario==="mixed"?/۶۰ دقیقه/:scenario==="zero"?/۰ دقیقه/:/بدون گزارش/);
      assert.equal(await chart.locator("button[tabindex=\"0\"]").count(),1);
      assert.equal(await fold.locator(".subjectShareAction").count(),1);
      assert.equal(await section.locator(".studyTrendEmpty").count(),scenario==="none"?1:0);
      if(scenario==="mixed"){
       if(process.env.PANEL_DENSITY_ASSERT==="1"){assert.ok(await page.locator(".subjectAccuracyMetric").count()>0);assert.match(await page.locator(".subjectAccuracyMetric").first().innerText(),/۷۵٪/);}
       assert.match(await section.locator(".studyTrendRecord b").innerText(),/۱۵۰ دقیقه/);
       assert.doesNotMatch(await section.innerText(),/۹۹۹/);
       await current().focus();await current().press("End");
       assert.equal(await chart.locator("button[data-day='59']").getAttribute("data-selected"),"true");
       assert.match(await selected.innerText(),/۴۵ دقیقه/);
       await current().press("Home");await current().press("ArrowLeft");await current().press("ArrowLeft");
       assert.equal(await chart.locator("button[data-day='2']").getAttribute("data-selected"),"true");
       assert.match(await selected.innerText(),/۰ دقیقه/);
       assert.equal(await selected.locator("strong").getAttribute("data-state"),"zero");
       await shot("selected-zero");
       await current().press("ArrowLeft");
       assert.match(await selected.innerText(),/بدون گزارش/);
       assert.equal(await selected.locator("strong").getAttribute("data-state"),"missing");
       await current().press("Home");
       await chart.locator("button[data-day=\"40\"]").click();
       assert.match(await selected.innerText(),/۱۵۰ دقیقه/);
       assert.equal(await chart.locator("button[data-day=\"40\"]").getAttribute("data-level"),"4");
       await chart.locator("button[data-day=\"0\"]").click();
      }else if(scenario==="none"){
       assert.match(await section.locator(".studyTrendRecap h3").innerText(),/—/);
      }else{
       assert.match(await section.locator(".studyTrendRecap h3").innerText(),/۰/);
      }
      // Actual chart geometry within its parent, not a synthetic image.
      const bounds=await section.evaluate((e:HTMLElement)=>{
       const r=e.getBoundingClientRect(),grid=e.querySelector(".studyTrendBlocks")!,chart=grid.getBoundingClientRect(),cells=[...grid.querySelectorAll<HTMLButtonElement>("button[data-day]")];
       const b=cells[0].getBoundingClientRect();
       const columns=getComputedStyle(grid).gridTemplateColumns.split(" ").length;
       return {inside:chart.left>=r.left-1&&chart.right<=r.right+1&&chart.width>100,columns,square:Math.abs(b.width-b.height)<=1.5,cellWidth:b.width,cellHeight:b.height};
      });
      assert.ok(bounds.inside,"Chart must remain inside the visible section");
      // Owner-approved UX-101: eight columns only in the narrow student grid.
      const approvedStudentGrid=role==="student"&&width<=430;
      if(approvedStudentGrid){
       assert.equal(bounds.columns,8,"UX-101 narrow student grid must use 8 columns");
       assert.ok(bounds.cellWidth>=24&&bounds.cellHeight>=24,"UX-101 touch target must be at least 24×24 CSS px");
      }else{
       assert.ok([10,12,15].includes(bounds.columns),"Legacy coach and wider student column counts unchanged");
       assert.ok(bounds.cellWidth>=20,"Mobile blocks must remain selectable");
      }
      assert.ok(bounds.square,"All blocks must be square");
     }else{
      assert.equal(await fold.locator(".heat i").count(),60);
     }
     const theme=page.getByRole("button",{name:"پوستهٔ تیره"});await theme.click();await shot("dark");
     assert.equal(mutations,0);assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
     results.push({role,scenario,name,width,mutations,errors,unknown});
    }catch(e){results.push({role,scenario,name,width,error:String(e),mutations,errors,unknown});throw e;}
    finally{await context.close();}
   }
  }
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));}
console.log("Study trend fixture:",JSON.stringify(results));
