import {qaPanelButton} from "./qa-panel-destination";
/** Real coach panel -> local planner -> explicit draft save -> ephemeral Mongo. */
import assert from "node:assert/strict";
import { mkdir,writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { newWeek,saturday,today,when,cell,sessions,scheduleError,type Plan } from "../plan";
const {chromium}=createRequire(import.meta.url)("playwright");
const out=resolve("build/saie-coach-target-browser-qa");await mkdir(out,{recursive:true});
process.env.CONSULT_EXTERNAL_AI_ENABLED="false";process.env.CONSULT_SAIE_EXTERNAL_ENABLED="false";delete process.env.OPENAI_API_KEY;
const replica=await MongoMemoryReplSet.create({replSet:{count:1}});await mongoose.connect(replica.getUri());
const {app,init}=await import("../api/app"),{db}=await import("../api/db");
await init();const api=request(app);
async function actor(name:string){const {body}=await api.post("/api/auth/register").send({name,email:"load-fixture-"+randomUUID()+"@example.org",password:randomUUID()}).expect(201);return {id:String(body.user.id),token:String(body.token)};}
const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.listening?r():server.once("listening",()=>r()));const addr=server.address();assert.ok(addr&&typeof addr!=="string");const origin="http://127.0.0.1:"+addr.port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});
const results=[];
try{
 for(const [name,width,height] of [["desktop",1366,900],["mobile",390,844]] as const){
  const coach=await actor("مشاور نمونه "+name),student=await actor("دانش‌آموز نمونه "+name),scope={student:student.id,coach:coach.id};
  await db("coaches").insertOne({uid:coach.id,name:"مشاور نمونه",active:true,capacity:2,bio:"نمونه"});
  await db("cases").insertOne({...scope,name:"دانش‌آموز نمونه",grade:"دوازدهم تجربی",goal:"کنکور و نهایی",level:name==="mobile"?"":"متوسط",weekly:21,dailyMinutes:180,availability:"",resources:"",consent:true,slot:1,created:new Date()});
  await db("orders").insertOne({...scope,number:"fixture-"+randomUUID(),amount:1000000,payout:0,tier:"smart",paid:true,until:new Date(Date.now()+7*86400000),at:new Date()});
  const p=newWeek("نمونه","دوازدهم تجربی","مشاور نمونه");p.startDate=saturday(today());
  p.parts=Array.from({length:name==="mobile"?6:3},(_,i)=>({id:"p"+i,duration:60}));
  p.cells["0_0"]=cell.parse({locked:true,subject:"کار ثبت‌شده",topic:"مرور",duration:20,categoryId:"textbook"});
  const prior=newWeek("نمونه","دوازدهم تجربی","مشاور نمونه");prior.startDate=when(today(),-7);
  prior.parts=Array.from({length:2},(_,i)=>({id:"old"+i,duration:60}));
  const subjects=["زیست‌شناسی","شیمی","فیزیک","ریاضی"];
  for(let d=0;d<7;d++)for(let i=0;i<2;i++)prior.cells[d+"_"+i]=cell.parse({subject:subjects[(d*2+i)%4],topic:"مرور مبحث نمونه "+d+"-"+i,duration:75,categoryId:"textbook",testCount:"0"});
  const v=await db("versions").insertOne({...scope,plan:prior,at:new Date(Date.now()-7*86400000),rev:1});
  for(const [key,c] of Object.entries(prior.cells))await db("reports").insertOne({...scope,version:String(v.insertedId),key,subject:c.subject,topic:c.topic,done:false,minutes:15,tests:0,note:"",at:new Date(Date.now()-86400000)});
  await db("drafts").insertOne({...scope,plan:p,rev:2,at:new Date()});
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"}),errors:string[]=[],failed:string[]=[],posts:any[]=[];
  try{
   await context.addInitScript((data:{origin:string;token:string})=>{if(location.origin===data.origin)sessionStorage.setItem("sampa.consult.token",data.token);},{origin,token:coach.token});
   await context.route("**/*",async (r:any)=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();if(u.pathname.endsWith("/plan")&&r.request().method()==="POST")posts.push(r.request().postDataJSON());return r.continue();});
   const page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));page.on("response",(r:any)=>{if(r.url().startsWith(origin+"/api/")&&r.status()>=500)failed.push(r.url()+":"+r.status());});
   await page.goto(origin+"/#/panel");await page.locator(".roster .profileLink").first().click();await page.locator(".studyHome .reportDesk").waitFor();
   const menu=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");const tab=qaPanelButton(page,menu,width<=760?"برنامه":"برنامه‌ساز",width<=760);if(width<=760&&!(await tab.isVisible()))await menu.getByRole("button",{name:"بیشتر",exact:true}).click();await tab.click();
   const planner=page.locator(".planStudio"),drawer=page.locator(".planDrawer[open]");await planner.getByRole("button",{name:"ابزارها",exact:true}).click();await drawer.getByRole("button",{name:/دستیار برنامه‌ساز/}).click();
   await drawer.locator(".saieGenerate:enabled").waitFor({timeout:20000});
   const level=drawer.getByLabel("سطح راهبرد");
   const target=drawer.getByLabel("سقف روزانه راهبرد");
   const en=(s:string)=>s.replace(/[۰-۹]/g,x=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(x))).replace(/٫/g,".").replace(/٬/g,"");
   const generate=async(n:number)=>{
     await level.selectOption("average");await target.fill(String(n));
     await drawer.locator(".saieGenerate:enabled").click();await drawer.locator(".assistantApply").waitFor({timeout:20000});
     const summary=await drawer.locator(".studySummary").innerText(),daily=await drawer.locator(".studyTask h4 small").allTextContents();
     const average=Number(en(summary).match(/میانگین روزانه ([0-9.]+) تست/)?.[1]);assert.ok(Number.isFinite(average),summary);
     assert.equal(daily.length,7);
     const counts=daily.map((line:string)=>{const m=en(line).match(/(\d+) تست · (\d+) از (\d+) دقیقه/);assert.ok(m,line);return {tests:+m[1],minutes:+m[2],cap:+m[3]};});
     assert.ok(counts.every(d=>d.cap===n&&d.minutes<=n),JSON.stringify(counts));
     return {summary,counts,average};
   };
   assert.equal(await target.getAttribute("placeholder"),"180");
   const low=await generate(180);
   await page.screenshot({path:resolve(out,name+"-180-review.png"),fullPage:true});
   await drawer.getByRole("button",{name:"تغییر تنظیمات",exact:true}).click();
   await drawer.locator(".saieGenerate:enabled").waitFor();
   assert.equal((await db("drafts").findOne(scope))?.rev,2);assert.equal(posts.length,0);
   const high=await generate(480),summary=high.summary;
   assert.ok(high.average>=low.average+30,JSON.stringify({low,high}));
   assert.ok(high.counts.every(d=>d.tests>=75&&d.tests<=120&&d.minutes>=380),JSON.stringify(high));
   await page.screenshot({path:resolve(out,name+"-review.png"),fullPage:true});
   const versions=await db("versions").countDocuments(scope);await drawer.locator(".assistantApply").click();await drawer.waitFor({state:"hidden"});
   let saved:Plan|undefined;
   for(let i=0;i<60;i++){const d=await db("drafts").findOne(scope);if(d?.plan&&Object.keys(d.plan.cells).length>1){saved=d.plan;break;}await new Promise(r=>setTimeout(r,100));}
   assert.ok(saved);assert.equal(scheduleError(saved),"");assert.ok(saved.parts.length>p.parts.length);assert.deepEqual(saved.parts.slice(0,p.parts.length),p.parts);
   const profile=await db("cases").findOne(scope);assert.equal(profile?.dailyMinutes,180);assert.equal(profile?.weekly,21);
   for(const r of sessions(saved)){assert.ok(r.tests>0||r.duration>=20,JSON.stringify(r));assert.equal(r.duration%5,0);assert.equal(r.tests%5,0);}
   assert.deepEqual(saved.cells["0_0"],p.cells["0_0"]);
   const counts=Array.from({length:7},(_,d)=>{const rows=sessions(saved!).filter(r=>r.day===d);return{tests:rows.reduce((n,r)=>n+r.tests,0),minutes:rows.reduce((n,r)=>n+r.duration,0)};});
   assert.ok(counts.every(d=>d.tests>=75&&d.tests<=120&&d.minutes<=480&&d.minutes>=380),JSON.stringify(counts));
   assert.equal(await db("versions").countDocuments(scope),versions);assert.equal(posts.filter(x=>x.mode==="publish").length,0);assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
   results.push({name,low,high,counts,summary,draftSaved:true,profileUnchanged:true});console.log(name,JSON.stringify({low,high,counts}));
  }finally{await context.close();}
 }
 await writeFile(resolve(out,"results.json"),JSON.stringify(results,null,2));
}finally{await browser.close();await new Promise<void>(r=>server.close(()=>r()));await mongoose.disconnect();await replica.stop();}
