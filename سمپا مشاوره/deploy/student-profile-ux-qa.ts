/* Actual authenticated student profile. Synthetic network fixtures only; no live accounts. */
import assert from "node:assert/strict";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),baseline=process.argv[3]?resolve(process.argv[3]):null;
const out=resolve(process.env.STUDENT_PROFILE_QA_OUT||"build/student-profile-qa");
await mkdir(out,{recursive:true});
const origin="https://student-profile-fixture.invalid";
const types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const basic={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه",grade:"دوازدهم تجربی",goal:"هدف تحصیلی نمونه",school:"مدرسه نمونه",average:"۱۸٫۵",level:"متوسط",availability:"عصر",resources:"منابع نمونه",books:"کتاب نمونه",preferred:"0123456789abcdef01234567",weekly:21,dailyMinutes:180,serviceState:"active",subjects:[{subject:"زیست‌شناسی",rating:"متوسط",strong:"تمرین نمونه",weak:"مرور نمونه"}]};
const empty={current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting"};
const variants=[{label:"after-light",root,dark:false},{label:"after-dark",root,dark:true}];
if(baseline)variants.unshift({label:"before-light",root:baseline,dark:false});
const sizes=[["compact",320,720],["phone",390,844],["tablet",820,1180],["desktop",1366,900]] as const;
const rosterOnly=process.env.COACH_ROSTER_QA_ONLY==="1";
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined}),report:unknown[]=[];
try{
 for(const v of variants)for(const [size,width,height] of sizes)for(const scenario of rosterOnly?["active"]:["active","incomplete"]){
  const current=v.label.startsWith("after"),context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});
  let cases:any[]=scenario==="active"?[structuredClone(basic)]:[],writes:any[]=[],errors:string[]=[],unknown:string[]=[],coachCalls=0;
  let failedCoach=current&&scenario==="active"&&width===390&&v.dark;let p:any;
  try{
   await context.addInitScript((dark:boolean)=>{sessionStorage.setItem("sampa.consult.token","fixture-only");localStorage.setItem("consult.theme",dark?"dark":"light");},v.dark);
   await context.route("**/*",async(route:any)=>{
    const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
    const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
    if(u.pathname.startsWith("/api/")){
      if(method!=="GET"){
        if(u.pathname!=="/api/profile"){unknown.push(method+" "+u.pathname);return json({error:"Synthetic mutation blocked"},409);}
        const body=route.request().postDataJSON();writes.push(body);
        if(!body.consent||!body.grade?.trim()||!body.goal?.trim())return json({error:"Synthetic validation"},400);
        await new Promise(r=>setTimeout(r,350));
        cases=[{...basic,...body,serviceState:scenario==="active"?"active":undefined}];
        return json({ok:true});
      }
      if(u.pathname==="/api/auth/me")return json({user:{id:basic.student,name:basic.name,role:"user"}});
      if(u.pathname==="/api/desk")return json({coach:null,economy:false,cases,serviceEndsAt:scenario==="active"?Date.now()+86400000:null});
      if(u.pathname==="/api/study/"+basic.student)return json(empty);
      if(u.pathname==="/api/coaches"){coachCalls++;return failedCoach&&coachCalls===1?json({error:"Synthetic unavailable"},503):json([{uid:basic.preferred,name:"مشاور نمونه",bio:"نمونه",profile:{approvedAt:"2026-12-25T00:00:00Z",fields:["تجربی"],education:"",rankContext:"",followUp:""}},{uid:"0123456789abcdef01234568",name:"سینا پیرزاد",bio:"نمونه"},{uid:"0123456789abcdef01234569",name:"آرمین کهندل",bio:"نمونه"},{uid:"0123456789abcdef01234570",name:"مشاور معرفی‌نشده",bio:"نمونه"}]);}
      if(u.pathname==="/api/bridge/status")return json({enabled:false,linked:false});
      if(u.pathname==="/api/service")return json([]);
      if(u.pathname==="/api/catalog"||u.pathname.includes("pulse"))return json([]);
      if(u.pathname.startsWith("/api/exams/"))return json({results:[]});
      unknown.push(u.pathname);return json([],200);
    }
    if(method!=="GET")return route.abort();const f=resolve(v.root,u.pathname==="/"?"index.html":"."+decodeURIComponent(u.pathname));
    if(f===v.root||relative(v.root,f).startsWith(".."+sep))return route.abort();
    const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
   });
   p=await context.newPage();p.on("pageerror",(e:Error)=>errors.push(e.message));
   await p.goto(origin+"/#/panel",{waitUntil:"load"});
   if(scenario==="active"){
     await p.locator("main#content").waitFor();
     const nav=p.getByRole("button",{name:"پرونده",exact:true}).or(p.locator("#settings-content [data-route='پرونده']")).filter({visible:true});
     const more=p.locator(".mobile-tabs").getByRole("button",{name:"بیشتر",exact:true});
     if(await more.isVisible()&&!(await nav.first().isVisible()))await more.click();
     await nav.first().waitFor();await nav.first().click();
   }
   const profile=p.locator(".profileForm"),form=profile.locator(":scope > form"),submit=form.locator("button[type=submit]");
   if(rosterOnly){
     await profile.waitFor();
     for(const grade of ["دوازدهم تجربی","یازدهم ریاضی","دهم انسانی"]){
       await profile.locator(".profileSteps button").first().click();
       await form.locator('[name=grade]').fill(grade);
       for(let i=0;i<3;i++)await submit.click();
       const select=form.locator('[name=preferred]');
       if(await form.getByRole("button",{name:"تلاش مجدد"}).count())await form.getByRole("button",{name:"تلاش مجدد"}).click();
       await select.waitFor();
       await p.waitForFunction(()=>!document.querySelector<HTMLSelectElement>('[name=preferred]')?.disabled);
       const labels=await select.locator("option").allTextContents();
       if(grade.includes("انسانی")){
         assert.ok(labels.some((x:string)=>x.includes("آرمین کهندل")&&x.includes("انسانی")));
         assert.ok(!labels.some((x:string)=>x.includes("سینا پیرزاد")));
       }else{
         assert.ok(labels.some((x:string)=>x.includes("سینا پیرزاد")&&x.includes("ریاضی‌فیزیک، تجربی")));
         assert.ok(!labels.some((x:string)=>x.includes("آرمین کهندل")));
       }
       assert.ok(!labels.some((x:string)=>x.includes("مشاور معرفی‌نشده")));
       assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
     }
     assert.deepEqual(errors,[]);assert.equal(writes.length,0);
     report.push({variant:v.label,size,scenario,fieldChecks:3});
     continue;
   }
   await profile.waitFor();await p.evaluate(()=>document.fonts.ready);
   if(current)assert.equal(await p.locator("html").evaluate((e:HTMLElement)=>e.classList.contains("dark")),v.dark);
   const file=(stage:string)=>resolve(out,v.label+"-"+size+"-"+scenario+"-"+stage+".png");
   const metrics:unknown[]=[];
   const snap=async(stage:string)=>{await p.evaluate(()=>window.scrollTo(0,0));const geometry=await p.locator("main#content").evaluate((main:HTMLElement)=>{const panel=main.querySelector(".studentProfileWorkspace>.profileForm:not([hidden]),.studentServicePage:not([hidden])") as HTMLElement|null;const wrap=main.querySelector(".studentProfileWorkspace") as HTMLElement|null;return {main:main.getBoundingClientRect().toJSON(),mainOverflow:getComputedStyle(main).overflowY,wrapper:wrap?.getBoundingClientRect().toJSON(),wrapperOverflow:wrap&&getComputedStyle(wrap).overflowY,panel:panel?.getBoundingClientRect().toJSON(),panelOverflow:panel&&getComputedStyle(panel).overflowY,panelScroll:panel?panel.scrollHeight-panel.clientHeight:null};});metrics.push({stage,...geometry});if(current&&process.env.STUDENT_POLISH_ASSERT==="1"&&width>760&&geometry.panel&&geometry.wrapper){assert.ok(Math.abs(geometry.panel.width-geometry.wrapper.width)<=1,"Profile card fills available width "+JSON.stringify(geometry));assert.equal(geometry.mainOverflow,"visible");assert.equal(geometry.wrapperOverflow,"visible");assert.equal(geometry.panelOverflow,"visible");assert.ok((geometry.panelScroll??0)<=1);}await p.screenshot({path:file(stage),fullPage:true,animations:"disabled"});if(current)assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),stage+" overflow "+width);};
   const fields=async()=>{
     const inputs=await form.locator("input:not([type=checkbox]),textarea").evaluateAll((els:HTMLInputElement[])=>els.map(e=>({name:e.name,placeholder:e.placeholder,align:getComputedStyle(e).textAlign,placeholderAlign:getComputedStyle(e,"::placeholder").textAlign,dir:getComputedStyle(e).direction,placeholderDir:getComputedStyle(e,"::placeholder").direction,declared:e.getAttribute("dir"),height:e.getBoundingClientRect().height,cursor:getComputedStyle(e).cursor})));
     if(current)for(const f of inputs){assert.ok(f.placeholder,f.name+" missing placeholder");assert.equal(f.align,"right",f.name+" alignment");assert.equal(f.placeholderAlign,"right",f.name+" placeholder alignment");assert.equal(f.dir,f.declared);assert.equal(f.placeholderDir,f.declared);assert.ok(f.height>=44);assert.equal(f.cursor,"text");}
     return inputs;
   };
   await snap("01-goal");const goalFields=await fields();
   if(current){
     assert.equal(await profile.locator(".profileSteps button").first().getAttribute("aria-current"),"step");
     const fill=form.locator("[name=grade]");
     await fill.focus();assert.notEqual(await fill.evaluate((e:HTMLElement)=>getComputedStyle(e).outlineStyle),"none");
     const primary=await submit.evaluate((e:HTMLElement)=>getComputedStyle(e).backgroundImage);assert.equal(primary,"none");
     if(scenario==="incomplete"){await submit.click();await form.locator('[name="grade"][aria-invalid=true]').waitFor();await p.waitForFunction(()=>document.activeElement===document.querySelector(".profileForm > form [name=grade]"));assert.equal(await fill.evaluate((e:HTMLElement)=>e===document.activeElement),true);assert.equal(writes.length,0);await snap("01-invalid");}
   }
   if(scenario==="incomplete"){await form.locator('[name=grade]').fill("یازدهم ریاضی");await form.locator('[name=goal]').fill("هدف نمونه ۱۴۰۷");}
   if(current&&process.env.STUDENT_POLISH_ASSERT==="1"){
     // Ordinary keyboard/step navigation still announces and focuses its heading.
     await submit.click();await form.locator('[name=hours]').waitFor();
     await p.waitForFunction(()=>document.activeElement===document.querySelector(".profileForm > form > h3"));
     await profile.locator(".profileSteps button").first().click();await form.locator('[name=grade]').waitFor();
     await p.waitForFunction(()=>document.activeElement===document.querySelector(".profileForm > form > h3"));
     // Focus immediately on commit, before go()'s queued animation frame.
     // This models a fast user who starts typing in the newly rendered field.
     await p.evaluate(()=>{const form=document.querySelector(".profileForm > form")!;const watch=new MutationObserver(()=>{const hours=form.querySelector<HTMLInputElement>('[name=hours]');if(hours){hours.focus();watch.disconnect();}});watch.observe(form,{childList:true,subtree:true});form.querySelector<HTMLButtonElement>('button[type=submit]')!.click();});
     await form.locator('[name=hours]').waitFor();await p.waitForTimeout(100);
     assert.equal(await form.locator('[name=hours]').evaluate((e:HTMLElement)=>e===document.activeElement),true,"Queued heading focus cannot steal the learner's input focus");
   }else {await submit.click();await form.locator('[name=hours]').waitFor();}
   await snap("02-time");
   const timeFields=await fields();
   if(current){
     await form.locator('[name=hours]').fill("۲۵");assert.equal(await form.locator('[name=hours]').inputValue(),"25");await submit.click();await form.locator('[name=hours][aria-invalid=true]').waitFor();assert.equal(writes.length,0);
     await snap("02-invalid");
     await form.locator(".profileChoices button").nth(1).click();assert.equal(await form.locator('[name=hours]').inputValue(),"4");assert.equal(await form.locator(".profileChoices button").nth(1).getAttribute("aria-pressed"),"true");
   }else{await form.locator('[name=hours]').fill("4");}
   await form.locator('[name=minutes]').fill("۳۰");
   await submit.click();await form.locator('[name=courses]').waitFor();await snap("03-resources");const resourceFields=await fields();
   await form.locator('[name=courses]').fill("کلاس نمونه");
   await submit.click();await form.locator('[name=preferred]').waitFor();await snap("04-review");
   if(current){
     assert.match(await form.locator(".profileReview").innerText(),/۴ ساعت و ۳۰ دقیقه/);
     if(failedCoach){
       await form.getByRole("button",{name:"تلاش مجدد"}).click();await form.locator('[name=preferred]:enabled').waitFor();assert.equal(coachCalls,2);
     }else await form.locator('[name=preferred]:enabled').waitFor();
     const preferred=form.locator('[name=preferred]'),originalPreference=await preferred.inputValue();
     await preferred.selectOption(basic.preferred);const publicLink=form.locator(".profileCoachPublicLink");
     assert.equal(await publicLink.getAttribute("href"),"/coach/"+basic.preferred);assert.equal(await publicLink.getAttribute("target"),"_blank");
     await snap("04a-reviewed-coach-profile-link");
     assert.equal(await preferred.locator('option[value="0123456789abcdef01234569"]').count(),0);
     assert.equal(await preferred.locator('option[value="0123456789abcdef01234570"]').count(),0);
     assert.match(await preferred.locator('option[value="0123456789abcdef01234568"]').innerText(),/ریاضی‌فیزیک، تجربی/);
     await preferred.selectOption("0123456789abcdef01234568");assert.equal(await publicLink.count(),0);
     await preferred.selectOption(originalPreference);
     await submit.click();const consent=form.locator('[name=consent]');await form.locator('[name="consent"][aria-invalid="true"]').waitFor();assert.equal(writes.length,0);await snap("04-consent-required");
     assert.equal(await form.locator('a[href="/privacy.html"]').count(),1);
     if(scenario==="active"){
       const requestNav=p.locator(".studentServiceNav").getByRole("button",{name:"درخواست‌های من",exact:true});await requestNav.focus();await requestNav.press("Enter");await p.locator("#student-service-requests").waitFor();assert.equal(await profile.isVisible(),false);await snap("05-requests");await p.locator(".studentServiceNav").getByRole("button",{name:"پرونده",exact:true}).click();await form.locator('[name="consent"]').waitFor();assert.equal(await form.locator('[name="consent"]').getAttribute("aria-invalid"),"true");
     }
     await consent.check();await submit.click();// form itself gets aria-busy; await actual pending response
     await p.waitForFunction(()=>document.querySelector(".profileForm > form")?.getAttribute("aria-busy")==="true");
     assert.equal(await consent.isDisabled(),true);assert.equal(await submit.isDisabled(),true);
     await p.waitForFunction(()=>!document.querySelector(".profileForm"));
     assert.equal(writes.length,1);assert.equal(writes[0].consent,true);assert.equal(writes[0].dailyMinutes,270);assert.equal(writes[0].courses,"کلاس نمونه");
     if(scenario==="active"){assert.equal(writes[0].preferred,basic.preferred);assert.equal(writes[0].subjects.length,1);}
   }else assert.equal(writes.length,0);
   assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
   report.push({variant:v.label,size,scenario,goalFields,timeFields,resourceFields,metrics,writes:writes.length,coachCalls});
   console.log("PROFILE PASS",v.label,size,scenario,writes.length);
  }catch(e){if(p)await p.screenshot({path:resolve(out,v.label+"-"+size+"-"+scenario+"-failure.png"),fullPage:true}).catch(()=>{});report.push({variant:v.label,size,scenario,error:String(e),errors,unknown,writes:writes.length});throw e;}
  finally{await context.close();}
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(report,null,2));}
