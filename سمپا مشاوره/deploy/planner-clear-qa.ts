import {qaPanelButton} from "./qa-panel-destination";
/* Real advisor browser -> local Express -> ephemeral Mongo. No live accounts or provider requests. */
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
import {clearDraftWriting} from "../editing";
const {chromium}=createRequire(import.meta.url)("playwright");
const out=resolve("build/planner-clear-qa");await mkdir(out,{recursive:true});
process.env.CONSULT_EXTERNAL_AI_ENABLED="false";process.env.CONSULT_SAIE_EXTERNAL_ENABLED="false";delete process.env.OPENAI_API_KEY;
const replica=await MongoMemoryReplSet.create({replSet:{count:1}});await mongoose.connect(replica.getUri());
const {app,init}=await import("../api/app"),{db}=await import("../api/db");await init();const api=request(app);
async function actor(name:string){const {body}=await api.post("/api/auth/register").send({name,email:"clear-fixture-"+randomUUID()+"@example.org",password:randomUUID()}).expect(201);return {id:String(body.user.id),token:String(body.token),auth:"Bearer "+body.token};}
const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.listening?r():server.once("listening",()=>r()));const addr=server.address();assert.ok(addr&&typeof addr!=="string");const origin="http://127.0.0.1:"+addr.port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});const results:unknown[]=[];
try {
 for(const [name,width,height,locked,scheduled] of [["desktop",1366,900,true,true],["tablet",820,1180,true,false],["phone",390,844,false,false],["compact",320,720,false,false]] as const){
  const mobile=width<=760;
  const coach=await actor("مشاور آزمایشی "+name),student=await actor("دانش‌آموز آزمایشی "+name),other=await actor("دانش‌آموز دوم "+name),scope={student:student.id,coach:coach.id};
  await db("coaches").insertOne({uid:coach.id,name:"مشاور نمونه",active:true,capacity:4,bio:"نمونه"});
  for(const [account,slot,label] of [[student,1,"دانش‌آموز هدف"],[other,2,"دانش‌آموز دیگر"]] as const){
    const sc={student:account.id,coach:coach.id};
    await db("cases").insertOne({...sc,name:label,grade:"دوازدهم تجربی",goal:"کنکور",level:"متوسط",weekly:21,dailyMinutes:180,availability:"عصر",resources:"",consent:true,slot,created:new Date()});
    await db("orders").insertOne({...sc,number:"clear-fixture-"+randomUUID(),amount:1000000,payout:0,tier:"smart",paid:true,until:new Date(Date.now()+30*86400000),at:new Date()});
  }
  const p=newWeek("دانش‌آموز هدف","دوازدهم تجربی","مشاور نمونه");
  // Phones cover a legacy non-Saturday date that would be normalized if not explicitly pinned.
  p.startDate=schema.shape.startDate.parse(when(saturday(today()),mobile?-1:7));p.weeksCount=locked?2:1;
  p.parts=[{id:"fixture-a",duration:30},{id:"fixture-b",duration:30},{id:"fixture-c",duration:30}];
  p.meta.title="عنوان محفوظ";p.meta.notes="یادداشت قابل پاک کردن";
  p.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مطلب قابل پاک کردن",categoryId:"textbook"});
  p.cells["1_1"]=cell.parse({subject:"شیمی",topic:"تمرین قابل پاک کردن",categoryId:"edu_test",testCount:10});
  if(locked){p.cells["0_1"]=cell.parse({subject:"ریاضی",topic:"پارت قفل‌شده محفوظ",categoryId:"textbook",locked:true});p.cells["13_0"]=cell.parse({subject:"شیمی",topic:"تمرین هفته دوم",categoryId:"textbook"});p.days={2:{start:"09:00",gap:15,limit:2,capacity:90}};p.blocked=[3];p.busy=[{day:4,start:"12:00",end:"13:00",kind:"مدرسه"}];}
  insertGoals(p,1,["هدف روز نخست","هدف دوم"]);if(locked)insertGoals(p,12,["هدف هفته بعد"]);
  const published=structuredClone(p);published.cells={"0_0":cell.parse({subject:"زیست‌شناسی",topic:"تاریخچه منتشرشده محفوظ",categoryId:"textbook"})};published.goals={};published.meta.notes="نسخه منتشرشده";
  const prev=await db("versions").insertOne({...scope,rev:1,plan:published,at:new Date(Date.now()-86400000),reason:"آزمایش",inherited:{},changes:[]});
  await db("drafts").insertOne({...scope,plan:p,rev:2,at:new Date(),...(scheduled?{due:new Date(Date.now()+86400000)}:{})});
  const otherScope={student:other.id,coach:coach.id};await db("drafts").insertOne({...otherScope,plan:p,rev:1,at:new Date()});
  const priorOther=await db("drafts").findOne(otherScope);const priorPublished=await db("versions").findOne({_id:prev.insertedId});
  const expected=structuredClone(p);clearDraftWriting(expected);
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"});const errors:string[]=[],failed:string[]=[],posts:any[]=[];let nonPlanMutations=0;
  try {
   await context.addInitScript((data:{origin:string;token:string})=>{if(location.origin===data.origin)sessionStorage.setItem("sampa.consult.token",data.token);},{origin,token:coach.token});
   await context.route("**/*",async(r:any)=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();if(u.pathname.endsWith("/plan")&&r.request().method()==="POST")posts.push(r.request().postDataJSON());else if(u.pathname.startsWith("/api/")&&r.request().method()!=="GET")nonPlanMutations++;return r.continue();});
   const page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));page.on("response",(r:any)=>{if(r.url().startsWith(origin+"/api/")&&r.status()>=500)failed.push(r.url()+":"+r.status());});
   const enter=async()=>{await page.goto(origin+"/#/panel",{waitUntil:"load"});const roster=page.locator(".roster .profileLink").filter({hasText:"دانش‌آموز هدف"});await roster.waitFor();await roster.click();await page.locator(".studyHome .reportDesk").waitFor();const menu=mobile?page.locator(".mobile-tabs"):page.locator(".body aside");const nav=qaPanelButton(page,menu,mobile?"برنامه":"برنامه‌ساز",mobile);if(mobile&&!(await nav.isVisible()))await menu.getByRole("button",{name:"بیشتر",exact:true}).click();await nav.click();await page.locator(".planStudio").waitFor();};
   await enter();const planner=page.locator(".planStudio"),drawer=page.locator(".planDrawer[open]"),dialog=page.locator("dialog[open]:not(.planDrawer)");
   const shot=async(step:string)=>{await page.evaluate(()=>document.fonts.ready);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:resolve(out,name+"-"+step+".png"),animations:"disabled",fullPage:true});};
   const openCommands=async()=>{if(mobile){await planner.getByRole("button",{name:"گزینه‌های برنامه",exact:true}).click();await drawer.waitFor();return drawer;}return planner.locator(".editorUtilities");};
   let commands=await openCommands();let focus=commands.getByRole("button",{name:mobile?"حالت تمرکز":"تمرکز",exact:true});let clear=commands.getByRole("button",{name:"پاک کردن نوشته‌های برنامه",exact:true});await clear.waitFor();assert.equal(await clear.isEnabled(),true);
   assert(await focus.evaluate((el:HTMLElement)=>el.nextElementSibling?.classList.contains("clearWriting")));await shot("01-control");
   const before=await focus.boundingBox();await clear.hover();const after=await focus.boundingBox();assert.deepEqual(before,after,"Hover must not shift focus");
   await focus.click();await planner.locator("xpath=self::*[contains(@class,'studioFocus')]").waitFor();commands=await openCommands();clear=commands.getByRole("button",{name:"پاک کردن نوشته‌های برنامه",exact:true});await clear.click();await dialog.waitFor();assert.match(await dialog.innerText(),/پارت‌های قفل‌شده.*برنامهٔ منتشرشده حفظ می‌شوند/s);if(scheduled)assert.match(await dialog.innerText(),/زمان‌بندی انتشار.*لغو می‌شود/);await shot("02-confirm");
   await dialog.getByRole("button",{name:"انصراف",exact:true}).click();await dialog.waitFor({state:"detached"});await page.waitForTimeout(800);
   assert.equal(posts.length,0);assert.deepEqual((await db("drafts").findOne(scope))?.plan,p);
   await clear.click();await dialog.waitFor();await page.keyboard.press("Escape");await dialog.waitFor({state:"detached"});assert.equal(posts.length,0);
   await clear.click();await dialog.getByRole("button",{name:"پاک کردن نوشته‌ها",exact:true}).click();await dialog.waitFor({state:"detached"});
   const waitPlan=async(plan:typeof p,rev:number)=>{for(let i=0;i<80;i++){const saved=await db("drafts").findOne(scope);if(saved?.rev===rev){assert.deepEqual(saved.plan,schema.parse(plan));return saved;}await new Promise(r=>setTimeout(r,100));}throw Error("Draft save did not settle");};
   let saved=await waitPlan(expected,3);assert.equal(saved.due,undefined);assert.equal(posts.length,1);assert.equal(posts[0].mode,"draft");await shot("03-cleared");
   // Undo/redo uses existing normal draft history (not a separate DELETE endpoint).
   const undo=planner.locator('.editHistory button[aria-label="واگرد"]:visible');await undo.waitFor();await undo.click();await waitPlan(p,4);await shot("04-undo");
   const redo=planner.locator('.editHistory button[aria-label="بازانجام"]:visible');await redo.waitFor();await redo.click();await waitPlan(expected,5);assert.equal(posts.length,3);assert(posts.every(x=>x.mode==="draft"));
   // Reload from persisted draft, preserve the date on empty old periods, and disable clear when only locks remain.
   await page.reload({waitUntil:"load"});await planner.waitFor();commands=await openCommands();clear=commands.getByRole("button",{name:"پاک کردن نوشته‌های برنامه",exact:true});assert.equal(await clear.isDisabled(),true);await shot("05-reload");
   if(mobile)await drawer.getByRole("button",{name:"بستن",exact:true}).click();
   if(!locked){await planner.getByRole("button",{name:"انتشار برنامه",exact:true}).click();await drawer.waitFor();assert.match(await drawer.innerText(),/حداقل یک هدف یا پارت بنویس/);assert.equal(await drawer.locator('button[type="submit"]').count(),0);}
   assert.equal(await db("versions").countDocuments(scope),1);assert.deepEqual(await db("versions").findOne({_id:prev.insertedId}),priorPublished);assert.deepEqual(await db("drafts").findOne(otherScope),priorOther);
   const studentView=(await api.get("/api/study/"+student.id).set("Authorization",student.auth).expect(200)).body;assert.deepEqual(studentView.current.plan,published);assert.equal(studentView.draft,null);
   assert.equal(nonPlanMutations,0);assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);results.push({name,width,height,locked,scheduled,cancelWrites:0,draftWrites:posts.length,otherDraftUnchanged:true,publishedUnchanged:true,emptyDisabled:true,errors,failed});
  } finally {await context.close();}
 }
} finally {await browser.close();await new Promise<void>(r=>server.close(()=>r()));await mongoose.disconnect();await replica.stop();}
await writeFile(resolve(out,"results.json"),JSON.stringify(results,null,2));console.log("Planner clear-all verified",results);
