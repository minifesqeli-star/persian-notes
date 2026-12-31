/* Actual built application student plan; read-only synthetic HTTP route. */
import assert from "node:assert/strict";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,setGoals,tasksFor} from "../plan";
import type {RecordData,Report,Student,Version} from "../src/types";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.MOBILE_NAV_QA_OUT||"build/mobile-nav-regression-qa"),origin="https://student-plan-fixture.invalid";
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
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox","--disable-dev-shm-usage"]});
async function run(width:number,theme:string,large:boolean,exercise=false){
 const compact=width<=767,name=[width,theme,large?"large":"normal"].join("-");const ctx=await b.newContext({viewport:{width,height:844},serviceWorkers:"block",acceptDownloads:true,reducedMotion:"reduce",hasTouch:width<768});const errors:string[]=[],unknown:string[]=[],mutations:string[]=[];
 try{
 await ctx.addInitScript(`sessionStorage.setItem('sampa.consult.token','synthetic-only');localStorage.setItem('consult.theme','${theme}');`);
 await ctx.addInitScript("globalThis.__name=function(fn){return fn}");
 await ctx.route("**/*",async (route:any)=>{const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
  if(u.pathname.startsWith("/api/")){
    if(method==="POST"&&u.pathname===`/api/live/${student.student}/seen`)return json({ok:true});if(method!=="GET"){mutations.push(method+" "+u.pathname);return json({error:"read-only fixture"},409);}
    if(u.pathname==="/api/support-v03/tickets")return json({tickets:[],nextCursor:null,unreadTotal:0});
    if(u.pathname==="/api/support-v03/status")return json({available:true,telegramRelayAvailable:false});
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
    if(u.pathname.startsWith("/api/exams/"))return json({results:[],files:[],level:1});
    unknown.push(u.pathname);return json([]);
  }
  if(method!=="GET")return route.abort();const f=resolve(root,u.pathname==="/"?"index.html":"."+decodeURIComponent(u.pathname));if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
 });
 const p=await ctx.newPage();p.on("pageerror",(e:Error)=>errors.push(e.message));p.setDefaultTimeout(10000);await p.goto(origin+"/#/panel");await p.locator("main#content").waitFor();
 if(large)await p.addStyleTag({content:"html{font-size:200%!important}"});

 const nav=p.locator('.desk > .mobile-tabs');
 const assertCapsule=async(route:string)=>{
   const geo=await nav.evaluate((el:HTMLElement)=>{const a=el.querySelector('button[aria-current]')!,icon=a.querySelector('.mobileTabIcon')!;const rect=(e:Element)=>e.getBoundingClientRect().toJSON();return{class:el.className,order:[...el.querySelectorAll(':scope>button')].map(e=>e.getAttribute('data-route')),active:a.getAttribute('data-route'),mask:getComputedStyle(el,'::before').maskImage,iconTransform:getComputedStyle(icon).transform,root:rect(el),activeRect:rect(a),buttons:[...el.querySelectorAll(':scope>button')].map(rect),overflow:document.documentElement.scrollWidth>innerWidth+1,visible:getComputedStyle(el).display!=='none'};});
   assert(geo.visible&&geo.class.includes('phoneCapsuleNav'),JSON.stringify(geo));assert.equal(geo.mask,'none');assert.equal(geo.iconTransform,'none');assert.equal(geo.active,route);
   assert.deepEqual(geo.order,['آزمون','برنامه','خانه','گفت‌وگو','بیشتر']);assert(geo.buttons.every((r:any)=>r.width>=44&&r.height>=44),JSON.stringify(geo));assert(!geo.overflow,JSON.stringify(geo));
   assert(geo.activeRect.y>=geo.root.y&&geo.activeRect.bottom<=geo.root.bottom+1);results.push({name,route,...geo});
 };
 if(compact){
   await assertCapsule('خانه');
   await p.evaluate(()=>document.fonts.ready);
   await p.screenshot({path:resolve(out,name+'-home.png'),animations:'disabled'});
   if(exercise){
     for(const route of ['برنامه','بیشتر','خانه','آزمون','گفت‌وگو','خانه']){
       await nav.locator('button[data-route="'+route+'"]').click();await p.waitForTimeout(100);await assertCapsule(route);
       if(route==='گفت‌وگو'){
       await p.locator('.studentMobileConversation').waitFor();
       const composer=await p.locator('.compose').boundingBox(),bar=await nav.boundingBox();assert(composer&&bar&&composer.y+composer.height<=bar.y+1,JSON.stringify({composer,bar}));}
       if(route==='بیشتر'){await p.locator('.settingsCenter').waitFor();await p.screenshot({path:resolve(out,name+'-more.png'),animations:'disabled'});}
     }
     await p.setViewportSize({width:768,height:844});await p.waitForFunction(()=>!document.querySelector('.phoneCapsuleNav'));
     await p.setViewportSize({width:width,height:844});await p.waitForFunction(()=>!!document.querySelector('.phoneCapsuleNav'));await assertCapsule('خانه');
     await p.evaluate(()=>document.documentElement.setAttribute('data-keyboard',''));assert.equal(await nav.isVisible(),false);await p.evaluate(()=>document.documentElement.removeAttribute('data-keyboard'));await assertCapsule('خانه');
   }
 }else{
   assert.equal(await nav.locator('button[data-route="بیشتر"]').count(),0);
   assert(!(await nav.getAttribute('class'))?.includes('phoneCapsuleNav'));
   if(width<1120){assert(await nav.isVisible());assert.match(await nav.evaluate((el:HTMLElement)=>getComputedStyle(el,'::before').maskImage),/radial-gradient/);}
   else assert.equal(await nav.isVisible(),false);
   results.push({name,wide:true});
 }
 }finally{assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);assert.deepEqual(mutations,[]);await ctx.close();}
}
try{for(const width of (process.env.NAV_QA_WIDTH?[+process.env.NAV_QA_WIDTH]:[320,390,480,481,547,563,767]))for(const [theme,large] of [["light",false],["dark",false],["light",true],["dark",true]] as const)await run(width,theme,large,width===563&&theme==='light'&&!large);for(const w of [768,820,1366])await run(w,'light',false);}finally{await b.close();await writeFile(resolve(out,'nav-audit.json'),JSON.stringify(results,null,2));}console.log('PASS',results.length,'actual navigation checks');
