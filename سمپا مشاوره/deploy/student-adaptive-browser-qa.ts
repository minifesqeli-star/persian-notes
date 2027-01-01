/* Real compiled application; entirely synthetic fixtures, no provider or live data.
   Width is the available CSS window (tablet/Windows snap/phone), not user agent. */
import assert from "node:assert/strict";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,tasksFor} from "../plan";
import {score,type Result} from "../academic";
import type {RecordData,Report,Student,Version} from "../src/types";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.ADAPTIVE_QA_OUT||"build/student-adaptive-qa"),origin="https://adaptive-student-fixture.invalid";
await mkdir(out,{recursive:true});
const types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"آریا نمونه",grade:"دوازدهم تجربی",goal:"آمادگی کنکور",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active",coachName:"سینا نمونه"};
const now=Date.now(),at=(d:number)=>new Date(now+d*86400000).toISOString();
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.startDate=today();plan.meta.title="برنامهٔ هفتگی نمونه";plan.meta.notes="مرور مطالب و تحلیل تست‌ها";plan.parts=[{id:"a",duration:45},{id:"b",duration:30},{id:"c",duration:60}];
for(const [i,subject,topic,tests] of [[0,"زیست‌شناسی","مرور فصل نمونه",10],[1,"شیمی","تست آموزشی",15],[2,"ریاضی","تحلیل خطاهای تمرین",12]] as const)plan.cells["0_"+i]=cell.parse({subject,topic,categoryId:"study",testCount:tests,source:"کتاب نمونه"});
plan.cells["1_0"]=cell.parse({subject:"فیزیک",topic:"تمرین و تحلیل پاسخ",testCount:20});
const version:Version={_id:"fixture-v",plan,at:at(0)},oldPlan=structuredClone(plan);oldPlan.startDate=when(today(),-7);oldPlan.meta.title="برنامهٔ قبلی نمونه";const older:Version={_id:"fixture-old",plan:oldPlan,at:at(-7)};
const tasks=tasksFor(plan).filter(t=>t.categoryId!=="rest"),reports:Report[]=[
 ...tasks.slice(0,2).map((t,i)=>({version:version._id,key:t.key,done:i===0,minutes:i===0?45:15,tests:i===0?10:4,subject:t.subject,topic:t.topic,note:"",reason:i?"نیاز به ادامهٔ تمرین":"",at:at(0),recorded:at(0)})),
 ...[1,2,4,7,13,21,29,30,40,59].map((d,i)=>({version:older._id,key:"historical-"+d,done:i!==1,minutes:i===1?0:60+i*15,tests:i===1?0:12,subject:"زیست‌شناسی",topic:"مرور نمونه",note:"",at:at(-d),recorded:at(-d)}))
];
const data:RecordData={current:version,versions:[version,older],draft:null,events:[{_id:"msg1",kind:"message",author:"fixture-coach",body:"سلام آریا، تمرین شیمی رو پس از مرور یادداشت‌ها ادامه بده.",at:at(-1),seen:at(-1)},{_id:"msg2",kind:"message",author:student.student,body:"ممنون، گزارش مطالعهٔ امروز رو ثبت می‌کنم.",at:at(0),seen:at(0)},{_id:"analysis1",kind:"analysis",author:"fixture-coach",body:"تحلیل نمونه: پاسخ‌های غلط را مرور کن.",at:at(0),seen:at(0)},{_id:"meeting1",kind:"meeting",author:"fixture-coach",body:"جلسهٔ بررسی پیشرفت",at:at(0),date:at(3)}],reports,templates:[],planStatus:"published",expires:at(14)};
const questions=Array.from({length:6},(_,i)=>({subject:i<4?"زیست‌شناسی":"شیمی",topic:i<4?"مبحث نمونه":"مرور نمونه",difficulty:"متوسط" as const,answer:1}));
const scores:Result[]=[{...score(questions,[1,1,2,0,1,0]),title:"آزمون هفتگی نمونه",_id:"fixture-result",at:at(0),source:"مدرسه",examDate:"2026-12-21",scoringRule:"four-choice-negative-third-v1",scaled:5800,rank:120},{...score(questions,[1,2,2,2,0,0]),title:"آزمون قبلی نمونه",_id:"fixture-old-result",at:at(-7),source:"سایر",scoringRule:"four-choice-negative-third-v1"}];
const offers=[{tier:"base",amount:1190000,share:0,days:30,enabled:true},{tier:"smart",amount:1790000,share:0,days:30,enabled:true},{tier:"all",amount:2690000,share:0,days:30,enabled:true}];
const orders=[{_id:"fixture-order-1",student:student.student,coach:student.coach,number:"fixture-001",tier:"smart",amount:1790000,payout:0,at:at(-16),paid:true,until:at(14),receipt:"fixture-receipt"}];
const ticket={id:"12345678-1234-1234-1234-123456789abc",category:"technical",subject:"پرسش درباره برنامه",status:"waiting",createdAt:at(-1),updatedAt:at(0),version:2,readVersion:2,unreadCount:0,preview:"پاسخ نمونه پشتیبانی",lastDirection:"support"};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]}),results:any[]=[];
async function run(width:number,height:number,theme:string,shots:boolean,zoom=false,role="student",touch=false){
 const label=width+"x"+height+"-"+theme+(zoom?"-200pct":"")+(role!=="student"?"-"+role:"")+(touch?"-touch":""),context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,serviceWorkers:"block",acceptDownloads:true,reducedMotion:"reduce"}),errors:string[]=[],mutations:string[]=[],loadedAssets:string[]=[];
 const record=width===1920?structuredClone(data):data;
 if(width===1920&&record.current)record.current.plan.weeksCount=2;
 const page=await context.newPage();page.setDefaultTimeout(7500);page.on("pageerror",(e:Error)=>errors.push(e.message));
 await context.addInitScript(({theme})=>{sessionStorage.setItem("sampa.consult.token","fixture-only");localStorage.setItem("consult.theme",theme)}, {theme});
 await context.route("**/*",async (route:any)=>{
  const u=new URL(route.request().url()),method=route.request().method();if(u.pathname.startsWith("/assets/"))loadedAssets.push(u.pathname);if(u.origin!==origin)return route.abort();
  const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
  if(u.pathname.startsWith("/api/")){
   if(method!=="GET"){if(/\/seen$/.test(u.pathname))return json({ok:true});mutations.push(method+" "+u.pathname);return json({error:"Read-only fixture"},409);}
   if(u.pathname==="/api/auth/me")return json({user:{id:role==="coach"?student.coach:student.student,name:student.name,role:role==="coach"?"coach":"user"}});
   if(u.pathname==="/api/desk")return json({coach:role==="coach"?{uid:student.coach,name:"سینا نمونه",active:true,capacity:3}:null,cases:[student],economy:false,serviceEndsAt:now+14*86400000,avatar:{enabled:true,path:"/avatars/clay-boy-01.webp",preference:"boy"}});
   if(u.pathname==="/api/student-access")return json({endsAt:now+14*86400000});
   if(u.pathname.endsWith("/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
   if(u.pathname==="/api/study/"+student.student)return json(record);
   if(u.pathname.includes("/history/"))return json(u.pathname.endsWith(older._id)?older:version);
   if(u.pathname==="/api/exams/"+student.student)return json({results:scores,files:[{_id:"fixture-file",name:"کارنامه نمونه.pdf",at:at(0)}],level:1});
   if(u.pathname==="/api/catalog")return json([{_id:"fixture-resource",kind:"منبع",title:"منبع آموزشی نمونه",date:"",body:"محتوای نمونه برای بررسی رابط"}]);
   if(u.pathname==="/api/billing")return json({offers,orders,level:2,on:true,eligibility:"ready",provider:"signed",pending:null});
   if(u.pathname==="/api/coaches")return json([{uid:student.coach,name:"سینا نمونه"}]);
   if(u.pathname==="/api/account-notifications")return json({messages:true,study:true,meetings:true,exams:true,renewals:true,preview:false});
   if(u.pathname.endsWith("/availability"))return json({eligible:false,consented:false,available:false,examAvailable:false,planningAvailable:false});
   if(u.pathname==="/api/support-v03/status")return json({telegramRelayAvailable:false});
   if(u.pathname==="/api/support-v03/tickets")return json({tickets:[ticket],nextCursor:null,unreadTotal:0});
   if(u.pathname==="/api/support-v03/tickets/"+ticket.id)return json({ticket:{...ticket,messages:[{id:"m1",direction:"user",text:"چطور برنامه را مشاهده کنم؟",at:at(-1),version:1},{id:"m2",direction:"support",text:"از تب برنامه، مشاهدهٔ برنامه را انتخاب کنید.",at:at(0),version:2}]}});
   return json([]);
  }
  if(method!=="GET")return route.abort();
  const pathname=u.pathname.endsWith("/")?u.pathname+"index.html":u.pathname;
  const f=resolve(root,"."+decodeURIComponent(pathname));if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
 });
 const wide=width>=768,desktop=width>=1024&&role==="student"&&!touch;
 const section=async(name:string)=>{
  if(wide)return page.locator(".body>aside").getByRole("button",{name,exact:true}).click();
  if(["پرونده","امور مالی","پشتیبانی"].includes(name)){
   await page.locator(".mobile-tabs [data-route='بیشتر']").click();await page.locator("#settings-content [data-route='"+name+"']").click();return;
  }
  await page.locator(".mobile-tabs [data-route='"+name+"']").click();
 };
 async function check(name:string){
  await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(100);
  const g=await page.evaluate(()=>{
   const main=[...document.querySelectorAll("main")].find((e:any)=>e.getClientRects().length&&e.closest(".desk")) as HTMLElement;
   const vw=innerWidth,rail=document.querySelector(".desk>.body>aside") as HTMLElement|null,nav=document.querySelector(".desk>.mobile-tabs") as HTMLElement|null,box=main?.getBoundingClientRect();
   return {viewport:vw,scroll:document.documentElement.scrollWidth,mainScroll:main?.scrollWidth,mainWidth:main?.clientWidth,mainBox:box?.toJSON(),rail:rail&&rail.getClientRects().length>0?rail.getBoundingClientRect().toJSON():null,nav:nav&&nav.getClientRects().length>0?nav.getBoundingClientRect().toJSON():null,active:document.querySelectorAll(".desk>header .sampa-page-context").length,railMin:rail?Math.min(...[...rail.querySelectorAll("button")].filter(b=>b.getClientRects().length).map(b=>Math.min(b.getBoundingClientRect().width,b.getBoundingClientRect().height))):0};
  });
  assert(g.scroll<=g.viewport+1, label+" "+name+" overflow "+JSON.stringify(g));
  if(g.mainScroll!>g.mainWidth!+2){console.log("Overflow elements",await page.locator(".desk main").first().evaluate((m:HTMLElement)=>{const a=m.getBoundingClientRect();return [...m.querySelectorAll("*")].filter(e=>e.getClientRects().length).map(e=>({class:e.getAttribute("class"),text:e.textContent?.slice(0,20),left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right})).filter(e=>e.left<a.left-2||e.right>a.right+2).slice(0,15)}));await page.screenshot({path:resolve(out,label+"-overflow-"+name+".png")})}
  assert(g.mainScroll!<=g.mainWidth!+2,label+" "+name+" main overflow "+JSON.stringify(g));
  if(wide){assert(g.rail&&g.rail.x>=g.mainBox!.right-1,label+" right rail "+JSON.stringify(g));assert.equal(g.nav,null);assert(g.railMin>=44,label+" rail touch target");}
  else if(name==="support-detail"){assert.equal(g.nav,null,label+" support composer hides navbar by design");assert(await page.locator(".sampa-page-back").isVisible(),label+" support back")}else assert(g.nav,label+" phone navbar");
  if(desktop){const tableOverflows=await page.locator(".desktopDataTable").evaluateAll((tables:HTMLTableElement[])=>tables.filter(t=>t.getClientRects().length).map(t=>{const box=t.getBoundingClientRect(),parent=t.parentElement!.getBoundingClientRect();return {width:box.width,parent:parent.width,over:box.left<parent.left-2||box.right>parent.right+2,heading:t.querySelector("th")?.textContent}}).filter(x=>x.over));assert.deepEqual(tableOverflows,[],label+" "+name+" no clipped desktop table cells");}
  if(shots)await page.screenshot({path:resolve(out,label+"-"+name+".png"),animations:"disabled",fullPage:false});
  results.push({label,name,...g});console.log("PASS",label,name);
 }
 try{
 async function checkJump(){
  const trigger=page.locator(".deskJump"),dialog=page.locator(".deskFinder[open]");
  await trigger.click();
  const input=dialog.locator("input");
  assert(await input.evaluate((e:Element)=>e===document.activeElement));
  await input.fill(role==="coach"?"آريا":"تنظيمات ظاهر");
  const matches=dialog.locator(".deskResults button");
  assert.equal(await matches.count(),1,label+" normalized Persian search");
  await input.press("ArrowDown");
  assert(await matches.first().evaluate((e:Element)=>e===document.activeElement));
  if(shots)await page.screenshot({path:resolve(out,label+"-jump.png"),animations:"disabled"});
  await page.keyboard.press("Escape");
  assert(await trigger.evaluate((e:Element)=>e===document.activeElement),label+" focus restored");
  await page.keyboard.press("Control+k");
  await input.fill(role==="coach"?"آریا":"امور مالی");
  await input.press("Enter");
  await page.locator(role==="coach"?".navStudent":".accountFinanceMobile").waitFor();
  assert.equal(await dialog.count(),0);
 }
 await page.goto(origin+"/app/");
 if(role!=="student"){
   await page.locator(".mentorDesk").waitFor();
   assert.equal(await page.locator(".studentAdaptive").count(),0);
   if(width>=1024&&!touch)await checkJump();
   return;
 }
 await page.locator(desktop?".desktopDayBand":".phoneDaySummary").waitFor();if(zoom)await page.addStyleTag({content:"html{font-size:200%!important}"});
 assert.equal(await page.locator(".studentAdaptive").count(),wide?1:0);assert.equal(await page.locator(".studentDesktop").count(),desktop?1:0);assert.equal(loadedAssets.some(p=>/studentDesktop-.*\.css$/.test(p)),desktop,label+" desktop CSS requested only on desktop");await check("home");if(desktop){assert.equal(await page.locator(".desktopDataTable tbody tr").count(),3);await page.locator(".desktopTaskSelect").first().click();assert.match(await page.locator(".desktopTaskInspector").innerText(),/زیست‌شناسی/);await page.locator(".desktopTaskSelect").nth(1).click();}
 if(desktop){
   const rows=page.locator(".desktopTaskTable tbody tr"),selected=page.locator(".desktopTaskSelect[aria-pressed=true]");
   const status=await rows.last().locator("td").last().boundingBox();
   assert(status);
   await page.mouse.click(status.x+status.width/2,status.y+status.height/2);
   assert.equal(await rows.last().getAttribute("data-selected"),"true",label+" full row activation");
   await selected.press("Home");
   assert.equal(await rows.first().getAttribute("data-selected"),"true");
   await selected.press("End");
   await selected.press("ArrowUp");
   assert.equal(await rows.nth(1).getAttribute("data-selected"),"true");
   assert.equal(await rows.locator("button[tabindex='0']").count(),1);
   await page.locator(".desktopFilter").click();
   assert.equal(await rows.count(),2);
   await page.locator(".desktopFilter").click();
   await checkJump();
   await page.locator(".desk>.body>aside button[aria-label='خانه']").click();
   await page.locator(".desktopDayBand").waitFor();
 }else assert.equal(await page.locator(".deskJump").count(),0);
 if(wide){const first=page.locator(".homeTabs button").first();await first.focus();await first.press("ArrowLeft");await page.locator(".mobileReportJournal").waitFor();assert.equal(await page.locator(".homeTabs button").nth(1).getAttribute("aria-selected"),"true");await page.locator(".homeTabs button").nth(1).press("ArrowRight");await page.locator(desktop?".desktopDayBand":".phoneDaySummary").waitFor();}
 const homeTab=async(index:number)=>{if(wide)await page.locator(".homeTabs button").nth(index).click();else{await page.locator(".homeTabs button").nth(1).click();await page.locator(".phoneHubLinks button").nth(index-1).click()}};
 const back=async()=>{if(!wide)await page.locator(".sampa-page-back").click()};
 await homeTab(1);await page.locator(".mobileReportJournal").waitFor();await check("reports");if(desktop){assert.equal(await page.locator(".desktopReportRows tbody tr").count(),3);await page.locator(".desktopReportRows tbody tr button").first().click();await page.locator(".quickStudyReport[open]").waitFor();if(shots)await page.screenshot({path:resolve(out,label+"-report-editor.png"),animations:"disabled",fullPage:false});await page.keyboard.press("Escape");}
 await page.getByRole("tab",{name:"روند هفتگی"}).click();await page.locator(".mr-bar").first().waitFor();await check("weekly-report");if(desktop){await page.locator(".mr-bar").first().click();await page.locator(".mr-record").waitFor();await check("weekly-selected-day");}await back();
 await homeTab(2);await page.locator(".mobileFollow").waitFor();await check("follow");if(desktop){await page.locator(".desktopFollowWorkspace tbody button").first().click();assert(await page.locator(".desktopFollowInspector").isVisible());
   await page.locator(".mobileFollow .mh-tabs button").nth(1).click();
   assert.equal(await page.locator(".desktopFollowWorkspace tr[data-selected]").count(),1);
   assert.doesNotMatch(await page.locator(".desktopFollowInspector .desktopCommand").innerText(),/انجام شده/);
   await page.locator(".mobileFollow .mh-tabs button").first().click();}await back();
 await homeTab(3);await page.locator(".mobileSubjects").waitFor();await check("subjects");if(desktop){await page.locator(".desktopSubjectWorkspace tbody button").first().click();assert(await page.locator(".desktopSubjectInspector").isVisible());}await page.locator(".mst-entry").click();await page.locator(".mobileStudyTrend").waitFor();
 await page.locator(".mst-periods button").last().click();assert.equal(await page.locator(desktop?".mst-cubes .desktopHeatCell":".mst-cubes i").count(),60);
 const rtl=await page.locator(desktop?".mst-cubes .desktopHeatCell":".mst-cubes i").evaluateAll((els:HTMLElement[])=>{const [a,b]=els;return a.getBoundingClientRect().x>b.getBoundingClientRect().x});assert(rtl,"heatmap must start top-right");await check("trend");if(desktop){await page.locator(".desktopHeatCell").first().click();assert(await page.locator(".desktopTrendDetail").isVisible());await check("trend-day");await page.locator(".desktopTrendDetail button",{hasText:"بستن"}).click();}
 await page.locator(".sampa-page-back").click();await back();
 await homeTab(4);await page.locator(".mobileHistory").waitFor();await check("history");
 await page.locator(".mh-version-list button").last().click();await page.locator(".mh-version-detail").waitFor();await check("archive-detail");
 await section("برنامه");await page.locator(".student-plan .sp-delivery").waitFor();await check("program");if(desktop){await page.locator(".desktopPlanPreviewDays button").first().waitFor();assert.equal(await page.locator(".desktopPlanPreviewDays button").count(),7);assert(await page.locator(".desktopPlanPreviewDays button").first().isVisible());}
 if(desktop&&width===1920){
  const preview=page.locator(".desktopPlanPreview");
  await preview.getByRole("button",{name:"هفتهٔ بعد"}).click();
  assert.match(await preview.locator("h2").innerText(),/۲/);
  assert(await preview.getByRole("button",{name:"هفتهٔ بعد"}).isDisabled());
  await preview.getByRole("button",{name:"هفتهٔ قبل"}).click();
  assert.match(await preview.locator("h2").innerText(),/۱/);
 }
 await page.getByRole("button",{name:"مشاهدهٔ برنامه"}).click();await page.locator(".sp-view").waitFor();await check("program-detail");if(desktop){await page.locator(".sp-tabs button").last().click();assert.equal(await page.locator(".desktopCalendarGrid>article").count(),record.current!.plan.weeksCount*7);await check("program-week");await page.locator(".desktopCalendarDay").first().click();await page.locator(".sp-main-day").waitFor();}await page.getByRole("button",{name:"روز بعد"}).click();assert.match(await page.locator(".sp-view").innerText(),/فیزیک/);
 if(desktop&&width===1440&&!zoom){await page.setViewportSize({width:900,height:768});await page.locator(".studentAdaptive:not(.studentDesktop)").waitFor();assert.match(await page.locator(".sp-view").innerText(),/فیزیک/);await page.setViewportSize({width,height});await page.locator(".studentDesktop").waitFor();assert.match(await page.locator(".sp-view").innerText(),/فیزیک/);}
 if(wide&&width===820&&!zoom){await page.setViewportSize({width:390,height:844});await page.locator(".mobile-tabs").waitFor();assert.match(await page.locator(".sp-view").innerText(),/فیزیک/);await page.setViewportSize({width,height});await page.locator(".studentAdaptive").waitFor();assert.match(await page.locator(".sp-view").innerText(),/فیزیک/);}
 await page.locator(".sampa-page-back").click();await page.getByRole("button",{name:"فرمت‌های دیگر"}).click();await page.locator("dialog[open]").waitFor();assert.equal(await page.locator("dialog[open] .ptei-export").count(),5);await page.keyboard.press("Escape");
 await section("آزمون");await page.locator(".phoneExamSecondary").waitFor();await page.locator(".examResultList").waitFor();await check("exam-results");
 if(!wide){await page.locator(".studentExamResult summary").first().click();await page.locator(".phoneExamResult").waitFor();await check("exam-detail");await page.locator(".sampa-page-back").click()}
 else {await page.locator(".adaptiveExamDetail").waitFor();await page.locator(desktop?".desktopExamSelect":".studentExamResult summary").last().click();assert.match(await page.locator(".adaptiveExamDetail h3").innerText(),/قبلی/);await check("exam-detail");
   if(desktop){
     await page.locator(".findResult").fill("هفتگی");
     assert.match(await page.locator(".adaptiveExamDetail h3").innerText(),/هفتگی/);
     await page.locator(".findResult").fill("xxx");
     assert.equal(await page.locator(".adaptiveExamDetail").count(),0);
     await page.locator(".findResult").fill("");
   }
 }
 if(desktop){await page.locator(".examSections button").first().click();await page.locator(".examSheet").waitFor();await check("exam-answer-sheet");
 const answerGeometry=await page.locator(".examSheet .sheetBoard").evaluate((board:HTMLElement)=>({width:board.clientWidth,first:[...board.querySelectorAll<HTMLButtonElement>(".sheetRow button")].slice(0,5).map(b=>({x:b.getBoundingClientRect().x,w:b.getBoundingClientRect().width,h:b.getBoundingClientRect().height}))}));assert(answerGeometry.width>=300&&answerGeometry.first.every(b=>b.w>=44&&b.h>=44)&&new Set(answerGeometry.first.map(b=>b.x)).size===5,label+" desktop answer board geometry: "+JSON.stringify(answerGeometry));
 await page.locator(".sheetRow button").first().click();assert.equal(await page.locator(".sheetRow button").first().getAttribute("aria-pressed"),"true");await page.locator(".sampa-page-back").click();}await page.locator(".examSections button").nth(2).click();await check("exam-analysis");
 await page.locator(".examSections button").nth(3).click();await page.locator(".phoneResourceList").waitFor();await check("exam-resources");
 await section("گفت‌وگو");await page.locator(".studentConversation").waitFor();await page.locator(".chatItems .bubbleMsg").first().waitFor();await check("chat");
 if(desktop){await page.getByRole("button",{name:"جست‌وجو",exact:true}).click();await page.locator(".chatSearch").waitFor();await page.locator(".chatSearch").fill("تمرین");await check("chat-search");await page.keyboard.press("Escape");await page.locator(".flowNav").waitFor();}
 await page.locator(".flowNav button").nth(1).click();await page.waitForTimeout(150);await check("chat-meetings");
 await section("پرونده");await page.locator(".mobileIntakeOverview").waitFor();await check("profile");
 if(desktop){await page.locator(".mobileProfileRows[data-profile-group=study] button").first().click();await page.locator(".mobileIntakeEditor").waitFor();await check("profile-edit");await page.locator(".sampa-page-back").click();await page.locator(".mobileIntakeOverview").waitFor();
 await page.locator(".mobileProfileRows[data-profile-group=service] button").first().click();await page.locator("#student-service-rating:not([hidden])").waitFor();await check("profile-rating");await page.locator(".sampa-page-back").click();await page.locator(".mobileIntakeOverview").waitFor();}
 await section("امور مالی");await page.locator(".accountFinanceMobile").waitFor();await check("finance");if(desktop)assert.equal(await page.locator(".accountFinanceHistory table tbody tr").count(),1);
 await section("بیشتر");await page.locator(".settingsCenter[data-settings-root]").waitFor();await check("more");
 await page.getByRole("button",{name:"ظاهر و دسترسی‌پذیری"}).click();await page.locator(".settingsThemes").waitFor();await check("appearance");if(desktop){assert(await page.locator(".desktopSettingsNav").isVisible());
 await page.locator(".desktopSettingsNav").getByRole("button",{name:"حساب کاربری"}).click();await page.locator(".settingsIdentityStatic").waitFor();await check("settings-account");
 await page.locator(".desktopSettingsNav").getByRole("button",{name:"اعلان‌ها"}).click();await page.locator(".settingsCenterGroup[aria-label='دسته‌های اعلان حساب']").waitFor();await check("settings-notifications");
 await page.locator(".desktopSettingsNav").getByRole("button",{name:"حریم خصوصی"}).click();await page.locator(".settingsCenterGroup[aria-label='اطلاعات و حریم خصوصی']").waitFor();await check("settings-privacy");}
 await page.locator(".sampa-page-back").click();await page.locator("#settings-content [data-route='پشتیبانی']").click();await page.locator(".support03-item").waitFor();await check("support");if(desktop)assert.match(await page.locator(".desktopSupportSummary").innerText(),/۱ مورد/);
 await page.locator(".support03-item").click();await page.locator(".support03-thread").waitFor();await check("support-detail");if(desktop){assert(await page.locator(".desktopSupportNav").isVisible());await page.locator(".sampa-page-back").click();await page.getByRole("button",{name:"سؤال جدید",exact:true}).click();await page.locator("#support03-question").waitFor();await check("support-new");}
 assert.deepEqual(errors,[]);assert.deepEqual(mutations,[]);
 }finally{await context.close()}
}
try{
 const cases:[[number,number],string,boolean][]=[[[320,720],"light",false],[[390,844],"dark",false],[[768,1024],"light",false],[[820,1180],"light",true],[[820,1180],"dark",true],[[1024,768],"light",true],[[1024,768],"dark",true],[[1280,720],"light",true],[[1280,720],"dark",true],[[1440,900],"light",true],[[1440,900],"dark",true],[[1920,1080],"light",true],[[1920,1080],"dark",true]];
 const filter=process.env.ADAPTIVE_WIDTH_FILTER;
 for(const [size,theme,shots] of cases)if(!filter||filter.split(",").includes(String(size[0])))await run(size[0],size[1],theme,shots);
 if(!filter||filter==="extra"){await run(768,1024,"light",false,true);await run(1280,720,"light",false,true);await run(1280,720,"light",false,false,"coach");await run(1024,768,"light",true,false,"student",true);}
}finally{await browser.close();await writeFile(resolve(out,"qa.json"),JSON.stringify(results,null,2))}
console.log("PASS",results.length,"student adaptive route layouts");
