/* Run on the shipping bundle, with entirely synthetic/read-only account routes. */
import assert from "node:assert/strict";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import type {Student,RecordData} from "../src/types";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.AVATAR_NAV_QA_OUT||"build/avatar-nav-qa"),origin="https://avatar-navbar-fixture.invalid";
const types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"آریا نمونه",coachName:"آرمین نمونه با نام خانوادگی بلند",grade:"دوازدهم تجربی",goal:"هدف نمونه",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"};
const serviceEndsAt=Date.now()+864000000,record:RecordData={current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting"};
const mascot="/mascot.webp",clay="/avatars/clay-girl-01.webp",results:unknown[]=[];
await mkdir(out,{recursive:true});
const launch=()=>chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--disable-software-rasterizer","--use-gl=disabled","--disable-vulkan","--disable-gpu-compositing","--single-process","--no-zygote"]});
async function check(width:number,mode:"neutral"|"selected"|"broken"|"all-broken",theme="light"){
 const browser=await launch();
 const mobile=width<=767,context=await browser.newContext({viewport:{width,height:width>767?900:844},serviceWorkers:"block",reducedMotion:"reduce",hasTouch:mobile,deviceScaleFactor:1});
 const errors:string[]=[],mutations:string[]=[];
 try {
  await context.addInitScript(({theme})=>{sessionStorage.setItem("sampa.consult.token","synthetic-only");localStorage.setItem("consult.theme",theme);},{theme});
  await context.addInitScript("globalThis.__name=function(fn){return fn}");
  await context.route("**/*",async(route:any)=>{const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
   if(u.pathname.startsWith("/api/")){
    if(method==="POST"&&u.pathname===`/api/live/${student.student}/seen`)return json({ok:true});
    if(method!=="GET"){mutations.push(method+" "+u.pathname);return json({error:"read-only fixture"},409);}
    if(u.pathname==="/api/support-v03/tickets")return json({tickets:[],nextCursor:null,unreadTotal:0});
    if(u.pathname==="/api/support-v03/status")return json({available:true,telegramRelayAvailable:false});
    if(u.pathname==="/api/auth/me")return json({user:{id:student.student,name:student.name,role:"user"}});
    if(u.pathname==="/api/desk")return json({coach:null,cases:[mode==="all-broken"?{...student,coachName:undefined}:student],economy:false,serviceEndsAt,avatar:{enabled:true,path:mode==="neutral"?undefined:clay,preference:mode==="neutral"?"none":"girl"}});
    if(u.pathname==="/api/student-access")return json({endsAt:serviceEndsAt});
    if(u.pathname===`/api/study/${student.student}`)return json(record);
    if(u.pathname.endsWith("/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
    if(u.pathname==="/api/catalog"||u.pathname==="/api/pulse"||u.pathname==="/api/service")return json([]);
    if(u.pathname.startsWith("/api/advisor/"))return json({eligible:false,consented:false,available:false,examAvailable:false,planningAvailable:false});
    if(u.pathname==="/api/account-notifications")return json({messages:true,study:true,meetings:true,exams:true,renewals:true,preview:false});
    if(u.pathname==="/api/coaches")return json([{uid:student.coach,name:"مشاور نمونه"}]);
    if(u.pathname==="/api/bridge/status")return json({enabled:false,linked:false});
    if(u.pathname==="/api/billing")return json({offers:[],orders:[],level:2,on:true});
    if(u.pathname.startsWith("/api/exams/"))return json({results:[],files:[],level:1});return json([]);
   }
   if(method!=="GET")return route.abort();
   if((mode==="broken"||mode==="all-broken")&&u.pathname===clay||mode==="all-broken"&&u.pathname===mascot)return route.fulfill({status:404,body:"synthetic image failure"});
   const file=resolve(root,u.pathname==="/"?"index.html":"."+decodeURIComponent(u.pathname));if(file===root||relative(root,file).startsWith(".."+sep))return route.abort();const bytes=await readFile(file).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(file)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
  });
  const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(10000);await page.goto(origin+"/#/panel");await page.locator("main#content").waitFor();
  const nav=page.locator(".desk > .mobile-tabs");
  let gap:number|undefined;
  if(mobile){await nav.waitFor();gap=await nav.evaluate((el:HTMLElement)=>innerHeight-el.getBoundingClientRect().bottom);assert(Math.abs(gap-3)<1,"Phone capsule gap: "+gap);assert(await nav.locator(":scope>button").evaluateAll((buttons:HTMLElement[])=>buttons.every(b=>b.getBoundingClientRect().width>=44&&b.getBoundingClientRect().height>=44)));await nav.locator('[data-route="بیشتر"]').click();}
  else if(width<1120){await nav.waitFor();gap=await nav.evaluate((el:HTMLElement)=>innerHeight-el.getBoundingClientRect().bottom);assert(Math.abs(gap-5)<1,"Tablet notch unchanged: "+gap);}
  else assert.equal(await nav.isVisible(),false);
  const box=mobile?page.locator(".settingsAvatar").first():page.locator("button.account .avatar").first();await box.waitFor();
  const expected=mode==="selected"?clay:mascot;
  if(mode==="all-broken"){await box.locator("img").waitFor({state:"detached"});assert.match(await box.innerText(),/آ/);}else{const img=box.locator('img[src="'+expected+'"]');await img.waitFor();await page.waitForFunction(({expected,sel})=>Array.from(document.querySelectorAll<HTMLImageElement>(sel)).some(i=>i.getAttribute("src")===expected&&i.naturalWidth>0),{expected,sel:mobile?".settingsAvatar img":"button.account .avatar img"});assert.equal(await img.getAttribute("alt"),"");}
  if(mobile){await page.locator(".settingsIdentity").first().click();assert.equal(await page.getByLabel("ظاهر آواتار",{exact:true}).inputValue(),mode==="neutral"?"none":"girl");await nav.locator('[data-route="گفت‌وگو"]').click();await page.locator(".conversation").waitFor();const heading=page.locator(".conversation .flowHead h3");assert.equal(await heading.innerText(),mode==="all-broken"?"مشاور":student.coachName);assert.equal(await heading.getAttribute("title"),mode==="all-broken"?"مشاور":student.coachName);const [composer,bar]=await Promise.all([page.locator(".compose").boundingBox(),nav.boundingBox()]);assert(composer&&bar&&composer.y+composer.height<=bar.y+1,"Composer must clear nav: "+JSON.stringify({composer,bar}));}
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  assert.deepEqual(errors,[]);assert.deepEqual(mutations,[]);results.push({width,mode,theme,gap});await page.screenshot({path:resolve(out,width+"-"+mode+".png"),animations:"disabled"});
 }finally{await context.close().catch(()=>{});await browser.close().catch(()=>{});}
}
try{for(const scenario of [[320,"neutral","light"],[390,"selected","dark"],[547,"broken","light"],[390,"all-broken","light"],[820,"neutral","light"],[1366,"neutral","light"]] as const)await check(...scenario);}finally{await writeFile(resolve(out,"results.json"),JSON.stringify(results,null,2));}
console.log("PASS neutral/selected/failed avatar, phone capsule gap, tablet/desktop unchanged, composer clearance",results);
