import {qaPanelButton} from "./qa-panel-destination";
/* Real advisor browser -> local Express -> disposable Mongo. Synthetic accounts only. */
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createRequire} from "node:module";
import mongoose from "mongoose";
import {MongoMemoryReplSet} from "mongodb-memory-server";
import request from "supertest";
import {randomUUID} from "node:crypto";
import {newWeek,saturday,today,when,cell,schema} from "../plan";
import {insertGoals} from "../goalEditing";
const {chromium}=createRequire(import.meta.url)("playwright");
const baseline=process.env.PLANNER_DOCK_BASELINE==="1",out=resolve(process.env.PLANNER_DOCK_OUT||"build/planner-dock-qa");await mkdir(out,{recursive:true});
process.env.CONSULT_EXTERNAL_AI_ENABLED="false";process.env.CONSULT_SAIE_EXTERNAL_ENABLED="false";delete process.env.OPENAI_API_KEY;
const replica=await MongoMemoryReplSet.create({replSet:{count:1}});await mongoose.connect(replica.getUri());
const {app,init}=await import("../api/app"),{db}=await import("../api/db");await init();const api=request(app);
async function actor(name:string){const {body}=await api.post("/api/auth/register").send({name,email:"dock-fixture-"+randomUUID()+"@example.org",password:randomUUID()}).expect(201);return {id:String(body.user.id),token:String(body.token),auth:"Bearer "+body.token};}
const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.listening?r():server.once("listening",()=>r()));const addr=server.address();assert.ok(addr&&typeof addr!=="string");const origin="http://127.0.0.1:"+addr.port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});const results:unknown[]=[];
const variants=baseline?[["desktop-before",1366,900,"light",false],["tablet-before",820,1180,"light",false]]:[["desktop",1366,900,"light",true],["desktop-dark",1440,900,"dark",true],["tablet",820,1180,"light",true],["tablet-dark",1024,768,"dark",true],["narrow-tablet",768,1024,"light",false],["phone",390,844,"dark",false],["compact",320,720,"light",false]];
try {
 for(const row of variants){
  const [name,width,height,theme,exhaustive]=row as [string,number,number,string,boolean];const mobile=width<=760;
  const coach=await actor("مشاور آزمایشی "+name),student=await actor("دانش‌آموز آزمایشی "+name),scope={student:student.id,coach:coach.id};
  await db("coaches").insertOne({uid:coach.id,name:"مشاور نمونه",active:true,capacity:4,bio:"نمونه"});
  await db("cases").insertOne({...scope,name:"دانش‌آموز نمونه",grade:"دوازدهم تجربی",goal:"کنکور",level:"متوسط",weekly:21,dailyMinutes:180,availability:"عصر",resources:"خیلی سبز",consent:true,slot:1,created:new Date()});
  await db("orders").insertOne({...scope,number:"dock-fixture-"+randomUUID(),amount:1000000,payout:0,tier:"smart",paid:true,until:new Date(Date.now()+30*86400000),at:new Date()});
  const p=newWeek("دانش‌آموز نمونه","دوازدهم تجربی","مشاور نمونه");p.startDate=schema.shape.startDate.parse(when(saturday(today()),7));p.parts=[{id:"fixture-1",duration:30},{id:"fixture-2",duration:30},{id:"fixture-3",duration:30}];
  p.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور اولیه",categoryId:"textbook"});p.cells["0_1"]=cell.parse({subject:"شیمی",topic:"تمرین قفل‌شده",categoryId:"edu_test",testCount:10,locked:true});
  insertGoals(p,0,["هدف نمونه"]);const goalId=p.goals![0][0].id;
  await db("drafts").insertOne({...scope,plan:p,rev:1,at:new Date()});
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce",colorScheme:theme as "dark"|"light"});const errors:string[]=[],failed:string[]=[],posts:any[]=[];let nonPlanMutations=0;
  try {
   await context.addInitScript((data:{origin:string;token:string;theme:string})=>{if(location.origin===data.origin){sessionStorage.setItem("sampa.consult.token",data.token);localStorage.setItem("consult.theme",data.theme);}}, {origin,token:coach.token,theme});
   await context.route("**/*",async(r:any)=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();if(u.pathname.endsWith("/plan")&&r.request().method()==="POST")posts.push(r.request().postDataJSON());else if(u.pathname.startsWith("/api/")&&r.request().method()!=="GET")nonPlanMutations++;return r.continue();});
   const page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));page.on("response",(r:any)=>{if(r.url().startsWith(origin+"/api/")&&r.status()>=500)failed.push(r.url()+":"+r.status());});
   await page.goto(origin+"/#/panel",{waitUntil:"load"});const roster=page.locator(".roster .profileLink").first();await roster.waitFor();await roster.click();await page.locator(".studyHome .reportDesk").waitFor();
   const menu=mobile?page.locator(".mobile-tabs"):page.locator(".body aside");const nav=qaPanelButton(page,menu,mobile?"برنامه":"برنامه‌ساز",mobile);if(mobile&&!(await nav.isVisible()))await menu.getByRole("button",{name:"بیشتر",exact:true}).click();await nav.click();
   const planner=page.locator(".planStudio"),drawer=page.locator(".planDrawer[open]"),goal=planner.locator(`textarea[data-goal="${goalId}"]`);await planner.waitFor();await goal.waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.classList.contains("dark")),theme==="dark");
   const shot=async(step:string)=>{await page.evaluate(()=>document.fonts.ready);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,"Document overflow "+name+"/"+step);await page.screenshot({path:resolve(out,name+"-"+step+".png"),animations:"disabled",fullPage:true});};
   const geometry=()=>planner.evaluate((el:HTMLElement)=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width};});
   const close=async()=>{await drawer.getByRole("button",{name:"بستن",exact:true}).click();await drawer.waitFor({state:"detached"});};
   const open=async()=>{await planner.getByRole("button",{name:"ابزارها",exact:true}).click();await drawer.waitFor();assert.equal(await drawer.getAttribute("aria-label"),"ابزارها");};
   const tool=async(name:string)=>{await drawer.locator(`button[data-tool="${name}"]`).click();await page.waitForFunction(t=>document.querySelector("dialog.planDrawer[open]")?.getAttribute("aria-label")===t,name);};
   const back=async(keyboard=false)=>{if(keyboard)await page.keyboard.press("Escape");else await drawer.getByRole("button",{name:"بازگشت",exact:true}).click();await page.waitForFunction(()=>document.querySelector("dialog.planDrawer[open]")?.getAttribute("aria-label")==="ابزارها");};
   const state=async()=>drawer.evaluate((d:HTMLDialogElement)=>({dock:d.hasAttribute("data-dock"),modal:d.matches(":modal"),left:d.getBoundingClientRect().left,right:d.getBoundingClientRect().right,width:d.getBoundingClientRect().width,scroll:d.scrollWidth-d.clientWidth,aria:d.getAttribute("aria-modal")}));
   const checkDock=async(shouldDock:boolean)=>{const d=await state();assert.equal(d.dock,shouldDock,name+" dock");assert.equal(d.modal,!shouldDock,name+" modal");assert.equal(d.aria,String(!shouldDock));assert(d.left>=-1&&d.right<=(await page.evaluate(()=>innerWidth))+1);assert(d.scroll<=1);const g=await geometry();if(shouldDock){assert(g.left>=d.right-1,"Editor must not overlap left dock");const header=await planner.locator(".editorHeader").boundingBox();assert(header&&header.height<=90,"Docked toolbar must remain a single row: "+header?.height);const navState=await page.locator(".body > aside").evaluate((a:HTMLElement)=>({width:a.getBoundingClientRect().width,labels:[...a.querySelectorAll<HTMLElement>(".deskNavText")].map(l=>getComputedStyle(l).display),accessible:[...a.querySelectorAll("button")].every(b=>b.hasAttribute("aria-label")),targets:[...a.querySelectorAll("button")].map(b=>b.getBoundingClientRect().height)}));assert(navState.width<=62&&navState.labels.length>0&&navState.labels.every(d=>d==="none")&&navState.accessible&&navState.targets.every(t=>t>=44),JSON.stringify(navState));}return g;};
   if(!mobile){const focus=planner.getByRole("button",{name:"تمرکز",exact:true}),clear=planner.getByRole("button",{name:"پاک کردن نوشته‌های برنامه",exact:true});assert(await focus.evaluate(el=>el.nextElementSibling?.classList.contains("clearWriting")));assert(await clear.isVisible());const b=await focus.boundingBox();await clear.hover();assert.deepEqual(await focus.boundingBox(),b);}
   const before=await geometry();await shot("01-closed");await open();await shot("02-index");
   if(baseline){const root=await state();await tool("قالب‌ها");const child=await state();assert.equal(root.dock,width>=1120);assert.equal(child.modal,true);if(width>=1120)assert((await geometry()).width>before.width-2,"Old child releases dock geometry");await shot("03-child-modal");results.push({name,baseline:true,root,child});continue;}
   const docked=width>=820;const root=await checkDock(docked);if(docked)assert(root.width<before.width,"Opening a dock reflows the editor");
   if(docked&&!mobile){const focus=planner.getByRole("button",{name:"تمرکز",exact:true}),clear=planner.getByRole("button",{name:"پاک کردن نوشته‌های برنامه",exact:true});assert(await focus.evaluate(el=>el.nextElementSibling?.classList.contains("clearWriting")));assert(await clear.isVisible());const b=await focus.boundingBox();await clear.hover();assert.deepEqual(await focus.boundingBox(),b);}
   const names=await drawer.locator("button[data-tool]:enabled").evaluateAll((buttons:HTMLButtonElement[])=>buttons.map(b=>b.dataset.tool!));const checked:string[]=[];
   for(const nameTool of exhaustive?names:["قالب‌ها","دستیار برنامه‌ساز","مدیریت داده‌ها"]){await tool(nameTool);const child=await checkDock(docked);assert(Math.abs(child.width-root.width)<=1&&Math.abs(child.left-root.left)<=1,"Child must preserve dock layout: "+nameTool);assert.equal(await drawer.locator("h2").innerText(),nameTool);checked.push(nameTool);if(["قالب‌ها","دستیار برنامه‌ساز","مدیریت داده‌ها","تنظیم برنامه"].includes(nameTool))await shot("child-"+checked.length);await back(nameTool==="قالب‌ها");await checkDock(docked);}
   assert.equal(posts.length,0,"Opening/closing tools never writes");
   if(docked){
    // Live reference stays usable. Editing during a transactional preview invalidates it, never overwrites the new text.
    await tool("پرونده");await goal.fill("هدف با پنل پرونده باز");assert.equal(await drawer.getAttribute("aria-label"),"پرونده");await back();
    await tool("توزیع مطالعه");await drawer.locator('input[name="subject"]').fill("ریاضی");await drawer.locator('input[name="topic"]').fill("تمرین جدید");await drawer.locator('input[name="total"]').fill("15");await drawer.locator('input[name="duration"]').fill("30");await drawer.getByRole("button",{name:"محاسبه و پیش‌نمایش"}).click();await drawer.getByRole("button",{name:"افزودن به پیش‌نویس"}).waitFor();
    await goal.fill("هدف تازه با ابزار باز");await drawer.getByRole("button",{name:"بازخوانی ابزار",exact:true}).waitFor();assert.equal(await drawer.getByRole("button",{name:"افزودن به پیش‌نویس"}).count(),0);await shot("04-stale-safe");
    await drawer.getByRole("button",{name:"بازخوانی ابزار",exact:true}).click();await drawer.locator('input[name="subject"]').waitFor();await back();
    await tool("فعالیت‌ها");await drawer.locator('input[name="cat"]').fill("فعالیت جدید آزمایشی");await drawer.getByRole("button",{name:"افزودن فعالیت",exact:true}).click();await drawer.waitFor({state:"detached"});
    let saved:any;for(let i=0;i<80;i++){saved=await db("drafts").findOne(scope);if(saved?.plan.categories.some((c:any)=>c.label==="فعالیت جدید آزمایشی"))break;await new Promise(r=>setTimeout(r,100));}assert.equal(saved.plan.goals[0][0].text,"هدف تازه با ابزار باز");assert.deepEqual(saved.plan.cells,p.cells);assert(saved.plan.categories.some((c:any)=>c.label==="فعالیت جدید آزمایشی"));
    await open();await tool("توزیع مطالعه");const subject=drawer.locator('input[name="subject"]');await subject.fill("تست تغییر اندازه");await page.setViewportSize({width:768,height:1024});await page.waitForFunction(()=>document.querySelector("dialog.planDrawer[open]")?.matches(":modal"));assert.equal(await subject.inputValue(),"تست تغییر اندازه");await page.setViewportSize({width:1366,height:900});await page.waitForFunction(()=>document.querySelector("dialog.planDrawer[open]")?.hasAttribute("data-dock"));assert.equal(await subject.inputValue(),"تست تغییر اندازه");await back();await close();
    const focus=planner.getByRole("button",{name:"تمرکز",exact:true});await focus.click();await planner.locator("xpath=self::*[contains(@class,'studioFocus')]").waitFor();await open();await tool("قالب‌ها");assert.equal((await state()).dock,true);assert.equal((await state()).modal,false);await shot("05-focus-child");await back();await close();
    await planner.getByRole("button",{name:"پاک کردن نوشته‌های برنامه",exact:true}).click();const confirm=page.locator("dialog[open]:not(.planDrawer)");await confirm.getByRole("button",{name:"انصراف",exact:true}).click();await confirm.waitFor({state:"detached"});
   }else await close();
   assert.equal(nonPlanMutations,0);assert(posts.every(x=>x.mode==="draft"));assert.equal(await db("versions").countDocuments(scope),0);assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);results.push({name,width,height,theme,docked,toolsChecked:checked,posts:posts.length,errors,failed});
  } finally {await context.close();}
 }
} finally {await browser.close();await new Promise<void>(r=>server.close(()=>r()));await mongoose.disconnect();await replica.stop();}
await writeFile(resolve(out,"results.json"),JSON.stringify(results,null,2));console.log("Planner dock verified",JSON.stringify(results));
