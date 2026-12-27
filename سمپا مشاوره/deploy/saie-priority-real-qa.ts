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
import {newWeek,saturday,today,when,cell,serial,sessions} from "../plan";
const {chromium}=createRequire(import.meta.url)("playwright");
const out=resolve("build/saie-priority-real-qa");await mkdir(out,{recursive:true});
process.env.CONSULT_EXTERNAL_AI_ENABLED="false";process.env.CONSULT_SAIE_EXTERNAL_ENABLED="false";delete process.env.OPENAI_API_KEY;
const replica=await MongoMemoryReplSet.create({replSet:{count:1}});await mongoose.connect(replica.getUri());
const {app,init}=await import("../api/app"),{db}=await import("../api/db"),{User}=await import("../../server/src/models/User.js");
await init();const api=request(app);
async function actor(name:string){const {body}=await api.post("/api/auth/register").send({name,email:"saie-fixture-"+randomUUID()+"@example.org",password:randomUUID()}).expect(201);return {id:String(body.user.id),token:String(body.token),auth:"Bearer "+body.token};}
const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.listening?r():server.once("listening",()=>r()));const addr=server.address();assert.ok(addr&&typeof addr!=="string");const origin="http://127.0.0.1:"+addr.port;
const browser=await chromium.launch(),results:unknown[]=[];
try{
for(const [device,width,height] of [["desktop",1366,900],["mobile",390,844]] as const)for(const [scenario,grade,cap,brief,lo,hi] of [
["field","دوازدهم ریاضی",480,"دانش آموز متوسط رشته ریاضی پایه دوازدهم، برنامه کنکور ۸ ساعت",105,120],
["priority","دوازدهم تجربی",480,"روی شیمی بیشتر کار کن",105,120],
["low","دوازدهم تجربی",180,"",0,74],
["only","دوازدهم تجربی",480,"فقط شیمی",0,74]
] as const){
 const name=device+"-"+scenario,coach=await actor("مشاور آزمایشی "+name),student=await actor("دانش‌آموز آزمایشی "+name),scope={student:student.id,coach:coach.id};
 await db("coaches").insertOne({uid:coach.id,name:"مشاور نمونه",active:true,capacity:2,bio:"نمونه"});
 await db("cases").insertOne({...scope,name:"دانش‌آموز نمونه",grade,goal:"کنکور",level:"متوسط",weekly:cap*7/60,dailyMinutes:cap,availability:"",resources:"",consent:true,slot:1,created:new Date()});
 await db("orders").insertOne({...scope,number:"priority-fixture-"+randomUUID(),amount:1000000,payout:0,tier:"smart",paid:true,until:new Date(Date.now()+30*86400000),at:new Date()});
 const p=newWeek("دانش‌آموز نمونه",grade,"مشاور نمونه");p.startDate=when(saturday(today()),7);
 await db("drafts").insertOne({...scope,plan:p,rev:1,at:new Date()});
 const context=await browser.newContext({viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"}),errors:string[]=[],bad:string[]=[],posts:any[]=[];let modelCalls=0;
 try{
 await context.addInitScript((data:{origin:string;token:string})=>{if(location.origin===data.origin)sessionStorage.setItem("sampa.consult.token",data.token);},{origin,token:coach.token});
 await context.route("**/*",async (r:any)=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();if(u.pathname.endsWith("/plan")&&r.request().method()==="POST")posts.push(r.request().postDataJSON());if(/plan-priority|saie-rank/.test(u.pathname)&&r.request().method()==="POST")modelCalls++;return r.continue();});
 const page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));page.on("response",(r:any)=>{if(r.url().startsWith(origin+"/api/")&&r.status()>=500)bad.push(r.url()+":"+r.status());});
 await page.goto(origin+"/#/panel",{waitUntil:"load"});const roster=page.locator(".roster .profileLink").first();await roster.waitFor();await roster.click();await page.locator(".studyHome .reportDesk").waitFor();
 const menu=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");const nav=menu.getByRole("button",{name:width<=760?"برنامه":"برنامه‌ساز",exact:true});if(width<=760&&!(await nav.isVisible()))await menu.getByRole("button",{name:"بیشتر",exact:true}).click();await nav.click();
 const planner=page.locator(".planStudio"),drawer=page.locator(".planDrawer[open]");await planner.waitFor();await planner.getByRole("button",{name:"ابزارها",exact:true}).click();await drawer.waitFor();await drawer.getByRole("button",{name:/دستیار برنامه‌ساز/}).click();
 const strategy=drawer.locator(".saieStrategy");await strategy.locator(".saieGenerate:enabled").waitFor();await strategy.getByLabel("هدف راهبرد").selectOption("konkur");await strategy.getByLabel("سقف روزانه راهبرد").fill(String(cap));await strategy.locator(".studyRequest textarea").fill(brief);
 await strategy.locator(".saieGenerate").click();const apply=drawer.locator(".assistantApply");await apply.waitFor({timeout:20000});const summary=await drawer.locator(".studySummary").innerText();
 assert.equal(posts.length,0,"preview must not mutate draft");assert.equal(await db("versions").countDocuments(scope),0);
 await page.screenshot({path:resolve(out,name+"-preview.png"),fullPage:true,animations:"disabled"});
 if(scenario==="only"||scenario==="low")assert.match(summary,/تست باقی‌مانده/);
 await apply.click();await drawer.waitFor({state:"hidden"});let saved:any;for(let i=0;i<80;i++){saved=await db("drafts").findOne(scope);if(saved?.plan&&Object.keys(saved.plan.cells).length>0)break;await new Promise(r=>setTimeout(r,100));}
 const rows=sessions(saved.plan);const tests=Array.from({length:7},(_,d)=>rows.filter(r=>r.day===d).reduce((a,r)=>a+r.tests,0));const subjects=[...new Set(rows.filter(r=>r.tests>0).map(r=>r.subject))];assert.equal(tests.length,7);assert(tests.every(t=>t>=lo&&t<=hi),JSON.stringify({name,tests,subjects}));assert(tests.some(t=>t>0));if(scenario==="only")assert.deepEqual(subjects,["شیمی"]);else if(cap===480)assert(subjects.length>=3,JSON.stringify(subjects));
 assert.equal(await db("versions").countDocuments(scope),0);assert.equal(posts.filter(x=>x.mode==="publish").length,0);assert.equal(modelCalls,0);assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);await page.screenshot({path:resolve(out,name+"-draft.png"),fullPage:true,animations:"disabled"});results.push({name,tests,subjects,summary,draftOnly:true,modelCalls,errors,bad});
 }finally{await context.close();}
}
}finally{await browser.close();await new Promise<void>(r=>server.close(()=>r()));await mongoose.disconnect();await replica.stop();}
await writeFile(resolve(out,"results.json"),JSON.stringify(results,null,2));console.log("Real priority scope verified",JSON.stringify(results));
