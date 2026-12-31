/* Actual built application student plan; read-only synthetic HTTP route. */
import assert from "node:assert/strict";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,setGoals,tasksFor} from "../plan";
import type {RecordData,Report,Student,Version} from "../src/types";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.STUDENT_PLAN_QA_OUT||"build/student-plan-mobile-qa"),origin="https://student-plan-fixture.invalid";
await mkdir(out,{recursive:true});
const types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"آریا نمونه",grade:"دوازدهم تجربی",goal:"کنکور",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"};
const endsAt=Date.now()+864000000;
const now=new Date().toISOString(),at=(d:number)=>new Date(Date.parse(now)+d*86400000).toISOString();
function fixture(weeks:1|2=1,start=0):RecordData{
 const p=newWeek(student.name,student.grade,"مشاور نمونه");p.startDate=when(today(),start);p.meta.title="برنامهٔ هفتگی نمونه";p.meta.notes="یادداشت برنامهٔ منتشرشده";p.weeksCount=weeks;p.parts=[{id:"a",duration:45},{id:"b",duration:30},{id:"c",duration:60}];
 p.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"study",testCount:10});p.cells["0_1"]=cell.parse({subject:"شیمی",topic:"تست آموزشی نمونه",categoryId:"study",testCount:15,source:"خیلی سبز",grade:"دوازدهم",chapter:"اسید و باز",pages:"۱۰ تا ۱۵",testsRange:"۱ تا ۱۵",instruction:"تحلیل پاسخ",exercise:"تمرین تشریحی"});p.cells["0_2"]=cell.parse({subject:"ریاضی",topic:"مرور خطاها و تمرین",categoryId:"study",testCount:12});
 p.blocked=[2];p.busy=[{day:1,start:"15:00",end:"16:00",kind:"مدرسه"}];setGoals(p,1,"مرور هدف روزانه");p.cells["1_1"]=cell.parse({categoryId:"rest",topic:"استراحت"});p.cells["1_2"]=cell.parse({subject:"فیزیک",topic:"تمرین و تحلیل پاسخ",testCount:10,floating:true});if(weeks===2)p.cells["13_0"]=cell.parse({subject:"شیمی",topic:"آخرین روز هفته دوم",testCount:15});
 const current:Version={_id:"published-v",plan:p,at:now,inherited:{"0_1":"previous-v"}};
 const base={done:false,minutes:15,tests:4,note:"گزارش نمونه",reason:"نیاز به ادامهٔ تمرین",subject:"شیمی",topic:"تست آموزشی نمونه",at:now};const reports:Report[]=[{...base,version:current._id,key:"0_0",done:true,minutes:45,tests:10},{...base,version:"previous-v",key:"0_1"},{...base,version:"unrelated-v",key:"0_2",done:true,note:"گزارش نامرتبط محرمانه"}];
 return {current,versions:[current],draft:{rev:1,plan:{...p,meta:{...p.meta,title:"پیش نویس محرمانه"}}},events:[{_id:"meeting1",kind:"meeting",author:student.coach,body:"جلسه قبلی",date:at(-2),at:at(-3)},{_id:"meeting2",kind:"meeting",author:student.coach,body:"جلسه بعدی",date:at(3),at:now},{_id:"analysis",kind:"analysis",author:student.coach,body:"تحلیل ثبت شده",at:now},{_id:"draft",kind:"analysisDraft",author:student.coach,body:"تحلیل محرمانه",at:now},{_id:"wrong",kind:"analysis",author:"wrong-coach",body:"تحلیل شخص دیگر",at:now}],reports,templates:[],planStatus:"published"};
}
const active=fixture(),old=fixture(2,-14).current!;old._id="previous-v";old.at=at(-14);old.plan.meta.title="برنامهٔ پیشین نمونه";active.versions.push(old);
const before=process.env.PLAN_EXPORT_BEFORE==="1",results:any[]=[];
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/tmp/chromium",args:["--no-sandbox","--disable-dev-shm-usage"]});
async function run(width:number,theme:string,large:boolean,exercise=false){
 const compact=width<=767,name=[width,theme,large?"large":"normal"].join("-");const ctx=await b.newContext({viewport:{width,height:844},serviceWorkers:"block",acceptDownloads:true,reducedMotion:"reduce",hasTouch:width<768});const errors:string[]=[],unknown:string[]=[],mutations:string[]=[];
 try{
 await ctx.addInitScript(`sessionStorage.setItem('sampa.consult.token','synthetic-only');localStorage.setItem('consult.theme','${theme}');`);
 await ctx.route("**/*",async (route:any)=>{const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
  if(u.pathname.startsWith("/api/")){
    if(method!=="GET"){mutations.push(method+" "+u.pathname);return json({error:"read-only fixture"},409);}
    if(u.pathname==="/api/auth/me")return json({user:{id:student.student,name:student.name,role:"user"}});
    if(u.pathname==="/api/desk")return json({coach:null,cases:[student],economy:false,serviceEndsAt:endsAt,avatar:{enabled:true,path:"/avatars/clay-boy-01.webp",preference:"boy"}});
    if(u.pathname==="/api/student-access")return json({endsAt});
    if(u.pathname.endsWith("/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
    if(u.pathname===`/api/study/${student.student}`)return json(active);
    if(u.pathname===`/api/study/${student.student}/history/${old._id}`)return json(old);
    if(u.pathname==="/api/catalog"||u.pathname==="/api/pulse"||u.pathname==="/api/service")return json([]);
    if(u.pathname==="/api/account-notifications")return json({messages:true,study:true,meetings:true,exams:true,renewals:true,preview:false});
    if(u.pathname.startsWith("/api/advisor/"))return json({eligible:false,consented:false,available:false,examAvailable:false,planningAvailable:false});
    if(u.pathname==="/api/coaches")return json([{uid:student.coach,name:"مشاور نمونه"}]);
    if(u.pathname==="/api/bridge/status")return json({enabled:false,linked:false});
    if(u.pathname==="/api/billing")return json({offers:[],orders:[],level:2,on:true});
    if(u.pathname.startsWith("/api/exams/"))return json({results:[]});
    unknown.push(u.pathname);return json([]);
  }
  if(method!=="GET")return route.abort();const f=resolve(root,u.pathname==="/"?"index.html":"."+decodeURIComponent(u.pathname));if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
 });
 const p=await ctx.newPage();p.on("pageerror",(e:Error)=>errors.push(e.message));p.setDefaultTimeout(10000);await p.goto(origin+"/#/panel");await p.locator("main#content").waitFor();
 if(large)await p.addStyleTag({content:"html{font-size:200%!important}"});
 const capture=async(tag:string)=>{await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:resolve(out,name+"-"+tag+".png"),animations:"disabled"});};
 const record=async(tag:string,selector:string)=>{const g=await p.evaluate(String.raw`((selector)=>{const root=document.querySelector(selector),nav=document.querySelector('.mobile-tabs'),main=document.querySelector('main#content');const rect=(e)=>e?.getBoundingClientRect().toJSON();const btns=[...root.querySelectorAll('button:not(:disabled),a[href],summary')].filter(e=>e.getClientRects().length);const c=(e)=>getComputedStyle(e).color,bg=(e)=>getComputedStyle(e).backgroundColor;const rgb=(s)=>s.match(/[\d.]+/g)?.map(Number)||[];const lum=(a)=>a.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);const background=(e)=>{const a=rgb(bg(e));return a.length===3||a[3]===1?a:e.parentElement?background(e.parentElement):[255,255,255]};const contrast=[...root.querySelectorAll('.ptei-export b,.ptei-export small')].map(e=>{const f=lum(rgb(c(e))),b=lum(background(e));return {label:e.textContent,ratio:(Math.max(f,b)+.05)/(Math.min(f,b)+.05),fg:c(e),bg:background(e)}});return {overflow:document.documentElement.scrollWidth>innerWidth+1,main:main.scrollWidth,mainWidth:main.clientWidth,root:rect(root),nav:rect(nav),rootScroll:root.scrollWidth,rootWidth:root.clientWidth,offenders:[...main.querySelectorAll("*")].filter(e=>e.getClientRects().length&&e.scrollWidth>e.clientWidth+1&&e.clientWidth>0).map(e=>({c:e.className?.baseVal||e.className,tag:e.tagName,text:e.textContent?.slice(0,40),scroll:e.scrollWidth,client:e.clientWidth})).slice(0,15),contrast,controls:btns.map(e=>({label:e.textContent?.trim(),rect:rect(e),color:c(e),background:bg(e)}))}})`+"("+JSON.stringify(selector)+")");if(!before){assert(!g.overflow&&g.main<=g.mainWidth+1&&g.rootScroll<=g.rootWidth+1,JSON.stringify(g));assert(g.controls.every((x:any)=>x.rect.width>=43&&x.rect.height>=43),JSON.stringify(g));assert(g.contrast.every((x:any)=>x.ratio>=4.5),JSON.stringify(g.contrast));}results.push({name,tag,...g});};
 async function sampleFiles(scope:any,tag:string,link:boolean){
  const trigger=scope.getByRole('button',{name:'فرمت‌های دیگر',exact:true});await trigger.scrollIntoViewIfNeeded();
  if(!before){const box=await trigger.boundingBox(),nav=await p.locator('.mobile-tabs').boundingBox();assert(box&&(!nav||box.y+box.height<=nav.y+2),JSON.stringify({name,tag,box,nav}));}
  await trigger.click();const dialog=p.locator('dialog[open]');await dialog.waitFor();assert.equal(await dialog.locator('.ptei-export').count(),link?6:5);await capture(tag+'-formats');await record(tag+'-formats','dialog[open]');assert(!(await dialog.innerText()).includes('لینک، برنامهٔ منتشرشده'));
  if(exercise){
   if(link){await dialog.getByRole('button',{name:/کپی لینک برنامه/}).click();await p.waitForTimeout(100);assert((await dialog.innerText()).includes('https://sampastudy.ir/?plan=1#/login')||(await dialog.innerText()).includes('لینک برنامه کپی شد'));}
   for(const [label,file] of [["عمودی","vertical.pdf"],["موبایل","mobile.pdf"],["کم‌مصرف","mono.pdf"],["افقی","horizontal.pdf"],["افزودن به تقویم","plan.ics"]]){const [dl]=await Promise.all([p.waitForEvent('download',{timeout:90000}),dialog.getByRole('button',{name:new RegExp(label)}).click()]);await dl.saveAs(resolve(out,tag+'-'+file));const bytes=await readFile(resolve(out,tag+'-'+file));assert(bytes.toString().startsWith(file.endsWith('ics')?'BEGIN:VCALENDAR':'%PDF'));}
  }
  await p.keyboard.press('Escape');assert(await trigger.evaluate((e:HTMLElement)=>e===document.activeElement));
  if(exercise){const [dl]=await Promise.all([p.waitForEvent('download',{timeout:90000}),scope.getByRole('button',{name:/دانلود PDF/}).click()]);await dl.saveAs(resolve(out,tag+'-default.pdf'));assert((await readFile(resolve(out,tag+'-default.pdf'))).subarray(0,4).toString()==='%PDF');}
 }
 await p.getByRole('button',{name:'برنامه',exact:true}).first().click();let sp=p.locator('.student-plan');
 if(!before&&compact){await sp.waitFor();await capture('program');await record('program','.student-plan');assert(!(await sp.innerText()).includes('سوابق ثبت‌شده، تأیید انجام تعهدات قراردادی نیست.'));await sampleFiles(sp,'program',false);await sp.getByRole('button',{name:'مشاهدهٔ برنامه'}).click();await sp.getByRole('button',{name:'هفتگی',exact:true}).click();assert.equal(await sp.locator('.sp-week-row').count(),7);assert.equal(await p.locator('.sampa-page-back[aria-label="بازگشت به برنامه"]').count(),1);await p.locator('.sampa-page-back[aria-label="بازگشت به برنامه"]').click();}
 else {await p.locator('.planDelivery').waitFor();assert.equal(await sp.count(),0);await capture('program-legacy');await p.locator('.deliveryFormats summary').click();await capture('program-legacy-formats');}
 await p.getByRole('button',{name:'خانه',exact:true}).first().click();const history=p.getByRole('tab',{name:'تاریخچه',exact:true});await p.locator('.reportDesk').waitFor();
 if(await history.count())await history.click();else {await p.getByRole('tab',{name:'گزارش و روند',exact:true}).click();await p.getByRole('button',{name:'تاریخچه برنامه'}).click();await p.locator('.mh-version-list button').first().click();}
 let archive=p.locator('.archiveOverview');await archive.waitFor();await archive.scrollIntoViewIfNeeded();await capture('history-current');
 if(!before&&compact){assert.equal(await archive.locator('details.archiveExports').count(),0);await record('history-current','.archiveFileActions');const btn=await archive.getByRole('button',{name:/دانلود PDF/}).boundingBox(),actions=await archive.locator('.archiveFileActions').boundingBox();assert(btn&&actions&&btn.width>=actions.width-28,JSON.stringify({btn,actions}));await sampleFiles(archive,'history-current',true);}
 else {await archive.locator('.archiveExports summary').click();await archive.locator('.archiveExports').scrollIntoViewIfNeeded();await capture('history-current-legacy-formats');}
 if(await p.locator('.archiveVersionSelect select').count())await p.locator('.archiveVersionSelect select').selectOption(old._id);else {await p.getByRole('button',{name:'بازگشت',exact:true}).click();await p.locator('.mh-version-list button').nth(1).click();}
 await archive.getByText('برنامهٔ پیشین نمونه',{exact:true}).waitFor();await archive.scrollIntoViewIfNeeded();await capture('history-previous');
 if(!before&&compact){assert.equal(await archive.locator('details.archiveExports').count(),0);await sampleFiles(archive,'history-previous',true);}
 else assert.equal(await archive.locator('details.archiveExports').count(),1);
 assert(!(await archive.innerText()).includes('محرمانه'));
 }finally{assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);assert.deepEqual(mutations,[]);await ctx.close();}
}
try{if(before)await run(547,"light",false);else {for(const width of (process.env.PLAN_EXPORT_WIDTH?[+process.env.PLAN_EXPORT_WIDTH]:[320,390,481,547,563,767]))for(const [theme,large] of [["light",false],["dark",false],["light",true]] as const)await run(width,theme,large,width===547&&theme==='light'&&!large);if(!process.env.PLAN_EXPORT_WIDTH){await run(768,"light",false);await run(820,"dark",false);await run(1366,"light",false);}}}finally{await b.close();await writeFile(resolve(out,"export-audit.json"),JSON.stringify(results,null,2));}console.log('PASS',results.length,'actual export width checks');
