import {qaPanelButton} from "./qa-panel-destination";
/* Actual authenticated browser -> Express -> ephemeral Mongo.
 * Synthetic educational data only, no provider network or live account. */
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createRequire} from "node:module";
import mongoose from "mongoose";
import {MongoMemoryReplSet} from "mongodb-memory-server";
import request from "supertest";
import {randomUUID} from "node:crypto";
import {newWeek,saturday,today,when,cell,serial} from "../plan";
const {chromium}=createRequire(import.meta.url)("playwright");
const out=resolve("build/planner-recovery-qa");await mkdir(out,{recursive:true});
process.env.CONSULT_EXTERNAL_AI_ENABLED="false";process.env.CONSULT_SAIE_EXTERNAL_ENABLED="false";delete process.env.OPENAI_API_KEY;
const replica=await MongoMemoryReplSet.create({replSet:{count:1}});await mongoose.connect(replica.getUri());
const {app,init}=await import("../api/app"),{db}=await import("../api/db"),{User}=await import("../../server/src/models/User.js");
await init();const api=request(app);
async function actor(name:string){const {body}=await api.post("/api/auth/register").send({name,email:"saie-fixture-"+randomUUID()+"@example.org",password:randomUUID()}).expect(201);return {id:String(body.user.id),token:String(body.token),auth:"Bearer "+body.token};}
const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.listening?r():server.once("listening",()=>r()));const addr=server.address();assert.ok(addr&&typeof addr!=="string");const origin="http://127.0.0.1:"+addr.port;
const browser=await chromium.launch(),results:unknown[]=[];
try{
 for(const [name,width,height,kind] of [["fresh-part",390,844,"part"],["legacy-day",1366,900,"day"],["legacy-week",820,1180,"week"]] as const){
  const fresh=name==="fresh-part",probe=process.env.PLANNER_BASELINE_PROBE==="1";
  const coach=await actor("مشاور آزمایشی "+name),student=await actor("دانش‌آموز آزمایشی "+name),scope={student:student.id,coach:coach.id};
  await db("coaches").insertOne({uid:coach.id,name:"مشاور نمونه",active:true,capacity:2,bio:"نمونه"});
  await db("cases").insertOne({...scope,name:"دانش‌آموز نمونه",grade:"دوازدهم تجربی",goal:"کنکور",level:"متوسط",weekly:21,...(!fresh&&{dailyMinutes:180}),availability:"عصر",resources:"",consent:true,slot:1,created:new Date()});
  await db("orders").insertOne({...scope,number:"planner-fixture-"+randomUUID(),amount:1000000,payout:0,tier:"smart",paid:true,until:new Date(Date.now()+30*86400000),at:new Date()});
  const p=newWeek("دانش‌آموز نمونه","دوازدهم تجربی","مشاور نمونه");
  if(fresh){p.startDate=when(saturday(today()),7);}
  else{
   p.startDate=when(saturday(today()),-1);p.weeksCount=2;
   p.parts=[{id:"recovery-a",duration:30},{id:"recovery-b",duration:30},{id:"recovery-c",duration:30}];
   p.cells["0_0"]=cell.parse({subject:"شیمی",topic:"پارت قفل‌شدهٔ جمعه",categoryId:"textbook",locked:true});
   const fromDay=serial(today())-serial(p.startDate);p.blocked=[fromDay+1];
  }
  await db("drafts").insertOne({...scope,plan:p,rev:1,at:new Date()});
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"}),errors:string[]=[],failed:string[]=[],posts:any[]=[];let modelCalls=0;
  try{
   await context.addInitScript((data:{origin:string;token:string})=>{if(location.origin===data.origin)sessionStorage.setItem("sampa.consult.token",data.token);},{origin,token:coach.token});
   await context.route("**/*",async (r:any)=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();if(u.pathname.endsWith("/plan")&&r.request().method()==="POST")posts.push(r.request().postDataJSON());if(/plan-priority|saie-rank/.test(u.pathname)&&r.request().method()==="POST")modelCalls++;return r.continue();});
   const page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));page.on("response",(r:any)=>{if(r.url().startsWith(origin+"/api/")&&r.status()>=500)failed.push(r.url()+":"+r.status());});
   await page.goto(origin+"/#/panel",{waitUntil:"load"});
   const roster=page.locator(".roster .profileLink").first();await roster.waitFor();await roster.click();await page.locator(".studyHome .reportDesk").waitFor();
   const menu=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");const nav=qaPanelButton(page,menu,width<=760?"برنامه":"برنامه‌ساز",width<=760);if(width<=760&&!(await nav.isVisible()))await menu.getByRole("button",{name:"بیشتر",exact:true}).click();await nav.click();
   const planner=page.locator(".planStudio"),drawer=page.locator(".planDrawer[open]");await planner.waitFor();
   const shot=async(step:string)=>{await page.evaluate(()=>document.fonts.ready);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:resolve(out,name+"-"+step+".png"),animations:"disabled",fullPage:true});};
   await planner.getByRole("button",{name:"ابزارها",exact:true}).click();await drawer.waitFor();
   const assistant=drawer.getByRole("button",{name:/دستیار برنامه‌ساز/});
   if(probe&&fresh){assert.equal(await assistant.count(),0,"Baseline should hide local assistant for new plan");await shot("baseline-hidden");results.push({name,baselineHidden:true});continue;}
   await assistant.click();
   const scopeOptions=drawer.locator(".assistantScopeOptions");
   await scopeOptions.waitFor();
   const fromDay=Math.max(0,serial(today())-serial(p.startDate));
   if(probe){const target=drawer.getByRole("combobox",{name:"هفته هدف"});assert.equal(await target.inputValue(),"0","Legacy initial week remains the old Friday");await shot("baseline-old-friday");results.push({name,baselineFriday:true});continue;}
   // The current quick-draft setup deliberately keeps the legacy/evidence tools
   // and expert manual controls collapsed. Test their actual disclosure path,
   // then produce a clearly scoped manual-only draft with the current CTA.
   const legacy=drawer.locator(".studyLegacy");
   const openLegacy=async()=>{if(!(await legacy.evaluate((d:HTMLDetailsElement)=>d.open)))await legacy.locator(":scope > summary").click();};
   if(fresh){
    await drawer.locator(".saieGenerate:enabled").waitFor();await openLegacy();
    await drawer.getByRole("button",{name:"تنظیم پارت‌بندی",exact:true}).waitFor();await shot("01-no-parts");
    await drawer.getByRole("button",{name:"تنظیم پارت‌بندی",exact:true}).click();
    await drawer.locator('input[name="n"]').fill("3");await drawer.locator('input[name="minutes"]').fill("30");
    await drawer.getByRole("button",{name:"ساخت پارت‌ها",exact:true}).click();await scopeOptions.waitFor();
    await scopeOptions.getByRole("button",{name:"یک روز",exact:true}).click();await drawer.getByRole("combobox",{name:"روز هدف"}).selectOption("2");
    await openLegacy();await drawer.getByRole("button",{name:"تنظیم ظرفیت روز",exact:true}).click();
    await drawer.locator('input[name="capacity"]').fill("120");
    await drawer.getByRole("button",{name:"تنظیم همین روز",exact:true}).click();await scopeOptions.waitFor();
    await scopeOptions.getByRole("button",{name:"یک پارت",exact:true}).click();await drawer.getByRole("combobox",{name:"روز هدف"}).selectOption("2");await drawer.getByRole("combobox",{name:"پارت هدف"}).selectOption("1");
   }else{
    const week=drawer.getByRole("combobox",{name:"هفته هدف"});
    // Friday's original record is preserved; local default must be this calendar week, not old Friday.
    assert.equal(await week.inputValue(),"1");
    if(kind==="day"){
     await scopeOptions.getByRole("button",{name:"یک روز",exact:true}).click();
     const dayPicker=drawer.getByRole("combobox",{name:"روز هدف"});
     const target=fromDay+2;
     const nativeOptions=await dayPicker.locator("option").evaluateAll((options:HTMLOptionElement[])=>options.map(o=>({value:o.value,disabled:o.disabled,text:o.textContent})));
     assert.equal(nativeOptions.find(o=>o.value===String(fromDay+1))?.disabled,true,JSON.stringify(nativeOptions));
     assert.equal(nativeOptions.find(o=>o.value===String(target))?.disabled,false,JSON.stringify(nativeOptions));await dayPicker.selectOption(String(target));
    }else{
     // The quick-draft engine can intentionally edit a historical period.
     // Explicitly choose the upcoming calendar week to verify future scoping.
     await week.selectOption("8");
    }
   }
   const strategy=drawer.locator(".saieStrategy");await strategy.locator(".saieGenerate:enabled").waitFor();
   await strategy.getByLabel("هدف راهبرد").selectOption("konkur");
   await strategy.locator(".studyExpert > summary").click();
   const manual=strategy.locator(".saieManual");await manual.locator(":scope > summary").click();
   for(let i=0;i<(kind==="week"?3:1);i++){
    await strategy.getByLabel("درس راهبردی").fill(["ریاضی","فیزیک","زیست‌شناسی"][i]);await strategy.getByLabel("مبحث راهبردی").fill("مبحث واقعی تعیین‌شده توسط مشاور نمونه "+i);await strategy.getByLabel("مدت فعالیت راهبردی").fill("25");await strategy.getByLabel("تست فعالیت راهبردی").fill("0");await strategy.getByRole("button",{name:"افزودن فعالیت به پیشنهاد"}).click();
   }
   await strategy.getByRole("checkbox",{name:"فقط فعالیت‌های دستی",exact:true}).check();
   await shot("02-ready");
   await strategy.locator(".saieGenerate").click();
   const apply=drawer.locator(".assistantApply");await apply.waitFor();
   const generated=await drawer.locator(".assistantReview .studyRow").count();
   assert.equal(generated,kind==="week"?3:1);assert.equal(await db("versions").countDocuments(scope),0);assert.equal(posts.filter(x=>x.mode==="publish").length,0);
   await shot("03-preview");await apply.click();await drawer.waitFor({state:"hidden"});
   let saved:any;for(let i=0;i<60;i++){saved=await db("drafts").findOne(scope);if(saved?.plan&&Object.keys(saved.plan.cells).length>Object.keys(p.cells).length)break;await new Promise(r=>setTimeout(r,100));}
   assert.equal(Object.keys(saved.plan.cells).length,Object.keys(p.cells).length+generated);
   if(fresh){assert.ok(saved.plan.cells["2_1"]);assert.equal(saved.plan.days["2"].capacity,120);}
   else{assert.deepEqual(saved.plan.cells["0_0"],p.cells["0_0"]);assert.equal(serial(saved.plan.startDate),serial(p.startDate));assert.ok(Object.keys(saved.plan.cells).every(k=>k==="0_0"||(!p.blocked.includes(+k.split("_")[0])&&+k.split("_")[0]>=fromDay)));}
   assert.equal(await db("versions").countDocuments(scope),0);assert.equal(posts.filter(x=>x.mode==="publish").length,0);assert.equal(modelCalls,0);assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
   await shot("04-draft");results.push({name,kind,generated,draftOnly:true,modelCalls,errors,failed});
  }finally{await context.close();}
 }
}finally{await browser.close();await new Promise<void>(r=>server.close(()=>r()));await mongoose.disconnect();await replica.stop();}
await writeFile(resolve(out,"results.json"),JSON.stringify(results,null,2));console.log("Planner recovery verified",results);
