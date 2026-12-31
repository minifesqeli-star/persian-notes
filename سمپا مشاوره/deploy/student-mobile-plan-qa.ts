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
const now=new Date().toISOString(),at=(d:number)=>new Date(Date.parse(now)+d*86400000).toISOString();
function fixture(weeks:1|2=1,start=0):RecordData{
 const p=newWeek(student.name,student.grade,"مشاور نمونه");p.startDate=when(today(),start);p.meta.title="برنامهٔ هفتگی نمونه";p.meta.notes="یادداشت برنامهٔ منتشرشده";p.weeksCount=weeks;p.parts=[{id:"a",duration:45},{id:"b",duration:30},{id:"c",duration:60}];
 p.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"study",testCount:10});p.cells["0_1"]=cell.parse({subject:"شیمی",topic:"تست آموزشی نمونه",categoryId:"study",testCount:15,source:"خیلی سبز",grade:"دوازدهم",chapter:"اسید و باز",pages:"۱۰ تا ۱۵",testsRange:"۱ تا ۱۵",instruction:"تحلیل پاسخ",exercise:"تمرین تشریحی"});p.cells["0_2"]=cell.parse({subject:"ریاضی",topic:"مرور خطاها و تمرین",categoryId:"study",testCount:12});
 p.blocked=[2];p.busy=[{day:1,start:"15:00",end:"16:00",kind:"مدرسه"}];setGoals(p,1,"مرور هدف روزانه");p.cells["1_1"]=cell.parse({categoryId:"rest",topic:"استراحت"});p.cells["1_2"]=cell.parse({subject:"فیزیک",topic:"تمرین و تحلیل پاسخ",testCount:10,floating:true});if(weeks===2)p.cells["13_0"]=cell.parse({subject:"شیمی",topic:"آخرین روز هفته دوم",testCount:15});
 const current:Version={_id:"published-v",plan:p,at:now,inherited:{"0_1":"previous-v"}};
 const base={done:false,minutes:15,tests:4,note:"گزارش نمونه",reason:"نیاز به ادامهٔ تمرین",subject:"شیمی",topic:"تست آموزشی نمونه",at:now};const reports:Report[]=[{...base,version:current._id,key:"0_0",done:true,minutes:45,tests:10},{...base,version:"previous-v",key:"0_1"},{...base,version:"unrelated-v",key:"0_2",done:true,note:"گزارش نامرتبط محرمانه"}];
 return {current,versions:[current],draft:{rev:1,plan:{...p,meta:{...p.meta,title:"پیش نویس محرمانه"}}},events:[{_id:"meeting1",kind:"meeting",author:student.coach,body:"جلسه قبلی",date:at(-2),at:at(-3)},{_id:"meeting2",kind:"meeting",author:student.coach,body:"جلسه بعدی",date:at(3),at:now},{_id:"analysis",kind:"analysis",author:student.coach,body:"تحلیل ثبت شده",at:now},{_id:"draft",kind:"analysisDraft",author:student.coach,body:"تحلیل محرمانه",at:now},{_id:"wrong",kind:"analysis",author:"wrong-coach",body:"تحلیل شخص دیگر",at:now}],reports,templates:[],planStatus:"published"};
}
const active=fixture(),empty:RecordData={current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting"},results:any[]=[];
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/tmp/chromium",args:["--no-sandbox","--disable-dev-shm-usage"]});
async function run(width:number,theme:string,large:boolean,scenario:string,data:RecordData,exercise=false){
 const name=[width,theme,large?"large":"normal",scenario].join("-");const ctx=await b.newContext({viewport:{width,height:844},serviceWorkers:"block",acceptDownloads:true,reducedMotion:"reduce",hasTouch:width<500});const errors:string[]=[],unknown:string[]=[],mutations:string[]=[];let fail=scenario==="error",wait=scenario==="loading";let pending:any;
 try{
 await ctx.addInitScript(`sessionStorage.setItem('sampa.consult.token','synthetic-only');localStorage.setItem('consult.theme','${theme}');`);
 await ctx.route("**/*",async (route:any)=>{const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
  if(u.pathname.startsWith("/api/")){
    if(method!=="GET"){mutations.push(method+" "+u.pathname);return json({error:"read-only fixture"},409);}
    if(u.pathname==="/api/auth/me")return json({user:{id:student.student,name:student.name,role:"user"}});
    if(u.pathname==="/api/desk")return json({coach:null,cases:[student],economy:false,serviceEndsAt:Date.now()+864000000,avatar:{enabled:true,path:"/avatars/clay-boy-01.webp",preference:"boy"}});
    if(u.pathname==="/api/student-access")return json({endsAt:Date.now()+864000000});
    if(u.pathname.endsWith("/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
    if(u.pathname===`/api/study/${student.student}`){if(wait){pending=route;return;}if(fail){return json({error:"خطای آزمایشی"},503);}return json(data);}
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
 const p=await ctx.newPage();p.on("pageerror",(e:Error)=>errors.push(e.message));p.setDefaultTimeout(10000);await p.goto(origin+"/#/panel");await p.locator("main#content").waitFor();await p.getByRole("button",{name:"برنامه",exact:true}).first().click();
 if(large)await p.addStyleTag({content:"html{font-size:200%!important}"});
 const capture=async(tag:string)=>{await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:resolve(out,name+"-"+tag+".png"),animations:"disabled"});};
 const geo=async(tag:string)=>{const g=await p.evaluate(()=>{let main=document.querySelector('main#content')!,dialog=document.querySelector('dialog[open]');let target=dialog||document.querySelector('.student-plan')!;const active=[...target.querySelectorAll('button:not(:disabled),a[href],summary')].filter(e=>e.getClientRects().length);return {overflow:document.documentElement.scrollWidth>innerWidth+1,main:main.scrollWidth,mainWidth:main.clientWidth,dialog:dialog?.scrollWidth,dialogWidth:dialog?.clientWidth,small:active.filter(e=>{const r=e.getBoundingClientRect();return r.width<43||r.height<43}).map(e=>[e.textContent,e.getBoundingClientRect().toJSON()])}});assert(!g.overflow&&g.main<=g.mainWidth+1&&(!g.dialog||g.dialog<=g.dialogWidth!+1)&&g.small.length===0,JSON.stringify(g));results.push({name,tag,...g});};
 if(scenario==="loading"){await p.locator('[aria-label="در حال بارگذاری"]').waitFor();await capture("loading");wait=false;await pending?.fulfill({status:200,contentType:"application/json",body:JSON.stringify(data)});return;}
 if(scenario==="error"){await p.getByText("برنامه بارگذاری نشد",{exact:true}).waitFor();await capture("error");fail=false;await p.getByRole("button",{name:"تلاش دوباره"}).click();}
 if(width>767){await p.locator('.planDelivery').waitFor();assert.equal(await p.locator('.student-plan').count(),0);await capture('desktop');return;}
 const sp=p.locator('.student-plan');await sp.waitFor();await capture("delivery");await geo("delivery");const text=await sp.innerText();assert(!text.includes("سوابق ثبت‌شده، تأیید انجام تعهدات قراردادی نیست."));assert(!text.includes("محرمانه"));
 if(!data.current){assert.equal(await sp.getByRole("button",{name:/دانلود PDF/}).count(),0);assert.equal(await sp.locator('.sp-empty img').count(),1);return;}
 assert.equal(await sp.getByRole("button",{name:/دانلود PDF/}).count(),1);assert.equal(await sp.locator('.sp-doc-top').count(),1);
 await sp.getByRole("button",{name:"فرمت‌های دیگر"}).click();let dialog=p.locator('dialog[open]');await dialog.waitFor();assert.equal(await dialog.locator('.ptei-export').count(),5);await capture("formats");await geo("formats");
 if(exercise){
  await p.evaluate(()=>{const original=HTMLCanvasElement.prototype.getContext;let once=true;HTMLCanvasElement.prototype.getContext=function(...args:any[]){if(once&&args[0]==="2d"){once=false;return null;}return original.apply(this,args as any)} as typeof original;});
  await dialog.getByRole("button",{name:/عمودی/}).click();await dialog.locator('[role=alert]').waitFor();await capture('download-error');
  for(const [label,file] of [["عمودی","vertical.pdf"],["موبایل","mobile.pdf"],["کم‌مصرف","mono.pdf"],["افقی","horizontal.pdf"],["افزودن به تقویم","plan.ics"]]){const [dl]=await Promise.all([p.waitForEvent('download',{timeout:90000}),dialog.getByRole('button',{name:new RegExp(label)}).click()]);await dl.saveAs(resolve(out,file));const bytes=await readFile(resolve(out,file));assert(bytes.toString().startsWith(file.endsWith('ics')?'BEGIN:VCALENDAR':'%PDF'));}
 }
 await p.keyboard.press('Escape');assert(await sp.getByRole('button',{name:'فرمت‌های دیگر'}).evaluate((e:HTMLElement)=>e===document.activeElement));
 if(exercise){const [dl]=await Promise.all([p.waitForEvent('download',{timeout:90000}),sp.getByRole('button',{name:/دانلود PDF/}).click()]);await dl.saveAs(resolve(out,'default.pdf'));assert((await readFile(resolve(out,'default.pdf'))).subarray(0,4).toString()==='%PDF');}
 await sp.getByRole('button',{name:'مشاهدهٔ برنامه'}).click();await sp.locator('.sp-preview-title').waitFor();await capture('day');await geo('day');assert(!((await sp.innerText()).includes('محرمانه')));assert(!await sp.getByRole('button',{name:/ثبت گزارش|ویرایش گزارش/}).count());
 if(scenario==='active'||scenario==='revision-writing'||scenario==='revision-scheduled'){
  assert.equal(await sp.locator('.sp-task-row').count(),3);assert((await sp.locator('.sp-task-row').nth(0).innerText()).includes('انجام‌شده'));assert((await sp.locator('.sp-task-row').nth(1).innerText()).includes('ناتمام'));assert((await sp.locator('.sp-task-row').nth(2).innerText()).includes('گزارش ثبت نشده'));
  await sp.locator('.sp-task-row').nth(1).click();await dialog.waitFor();assert((await dialog.innerText()).includes('خیلی سبز'));assert((await dialog.innerText()).includes('نیاز به ادامه'));assert(!((await dialog.innerText()).includes('محرمانه')));await capture('detail');await geo('detail');await p.keyboard.press('Escape');assert(await sp.locator('.sp-task-row').nth(1).evaluate((e:HTMLElement)=>e===document.activeElement));
 }
 await sp.getByRole('button',{name:'هفتگی',exact:true}).click();assert.equal(await sp.locator('.sp-week-row').count(),data.current.plan.weeksCount*7);await capture('week');await geo('week');
 await sp.locator('.sp-week-row').nth(1).click();assert((await sp.innerText()).includes('مرور هدف روزانه'));assert((await sp.innerText()).includes('استراحت'));assert((await sp.innerText()).includes('فیزیک'));assert((await sp.innerText()).includes('مدرسه'));assert(!(await sp.innerText()).includes('15:00'));await sp.getByRole('button',{name:'روز بعد'}).click();assert((await sp.innerText()).includes('روز تعطیل'));await capture('blocked');await geo('blocked');await sp.getByRole('button',{name:'روز بعد'}).click();assert((await sp.innerText()).includes('ثبت نشده'));await capture('blank');await geo('blank');
 await sp.locator('.sp-date').click();await dialog.waitFor();assert.equal(await dialog.locator('.sp-week-row').count(),data.current.plan.weeksCount*7);await capture('day-picker');await geo('day-picker');await dialog.locator('.sp-week-row').last().click();if(data.current.plan.weeksCount===2)assert((await sp.innerText()).includes('آخرین روز هفته دوم'));
 assert.equal(await p.locator('.sampa-page-back[aria-label="بازگشت به برنامه"]').count(),1);await p.locator('.sampa-page-back[aria-label="بازگشت به برنامه"]').click();await p.waitForFunction(()=>document.activeElement?.textContent?.includes('مشاهدهٔ برنامه'));
 }finally{assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);assert.deepEqual(mutations,[]);await ctx.close();}
}
try{for(const width of [320,360,390,430])for(const [theme,large] of [["light",false],["dark",false],["light",true]] as const)await run(width,theme,large,"active",active,width===390&&theme==='light'&&!large);for(const [scenario,data] of Object.entries({waiting:empty,writing:{...empty,planStatus:"writing"},scheduled:{...empty,planStatus:"scheduled"},"revision-writing":{...active,planStatus:"writing"},"revision-scheduled":{...active,planStatus:"scheduled"},future:fixture(1,14),stale:fixture(1,-14),twoWeeks:fixture(2),noService:{...active,events:[]},error:active,loading:active}) as [string,RecordData][])await run(390,"light",false,scenario,data);await run(820,"light",false,"desktop",active);await run(1366,"light",false,"desktop",active);}finally{await b.close();await writeFile(resolve(out,"audit.json"),JSON.stringify(results,null,2));}console.log('PASS',results.length,'actual mobile plan states');
