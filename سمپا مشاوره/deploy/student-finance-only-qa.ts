import { chromium } from "playwright";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import {randomUUID} from "node:crypto";
import {once} from "node:events";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
if(process.env.NODE_ENV!=="test")throw Error("synthetic QA only");
delete process.env.CONSULT_PURCHASE_V2_ENABLED;
const {app,init}=await import("../api/app");
const {db}=await import("../api/db");
const mongo=await MongoMemoryServer.create();
await mongoose.connect(mongo.getUri());await init();
const server=app.listen(0,"127.0.0.1");await once(server,"listening");
const a=server.address();if(!a||typeof a==="string")throw Error("no port");
const origin="http://127.0.0.1:"+a.port;
const browser=await chromium.launch({headless:true});
await mkdir("build/student-lock",{recursive:true});
try{
 for(const width of [1366,390]){
  const {body}=await request(app).post("/api/auth/register").send({name:"دانش آموز نمونه",email:"gate-"+width+"@example.org",password:randomUUID()}).expect(201);
  const student=body.user.id,coach=new mongoose.Types.ObjectId().toHexString();
  await db("coaches").insertOne({uid:coach,name:"مشاور نمونه",active:true,capacity:10});
  await db("cases").insertOne({student,coach,name:"دانش آموز نمونه",grade:"دوازدهم تجربی",goal:"پزشکی",closed:false,updated:new Date()});
  await db("offers").updateOne({tier:"base"},{$set:{tier:"base",amount:1190000,days:30,share:40,enabled:true}},{upsert:true});
  const context=await browser.newContext({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390});
  await context.addInitScript(({token,student})=>{sessionStorage.setItem("sampa.consult.token",token);if(!history.state?.desk)history.replaceState({desk:student,page:"برنامه",sid:student},"","/#/panel");},{token:body.token,student});
  const page=await context.newPage();page.on("pageerror",e=>console.error("PAGE ERROR",e.message));await page.goto(origin+"/?plan=1#/panel");
  const finance=page.getByRole("main",{name:"امور مالی"});
  await finance.waitFor();await page.getByRole("region",{name:"انتخاب طرح"}).waitFor();
  const nav=width===390?page.getByRole("navigation",{name:"بخش‌های پنل"}):page.getByRole("complementary",{name:"منوی پنل"});
  assert.equal(await nav.getByRole("button").count(),1);
  assert.equal(await nav.getByRole("button",{name:"امور مالی"}).count(),1);
  await page.screenshot({path:"build/student-lock/"+width+"-unpaid.png"});
  await page.evaluate((student)=>{history.pushState({desk:student,page:"گفت‌وگو",sid:student},"","/#/panel");window.dispatchEvent(new PopStateEvent("popstate",{state:history.state}));},student);
  await finance.waitFor();assert.equal(await nav.getByRole("button").count(),1);
  // Verified paid cycle automatically restores the navigation in the open browser.
  const endsAt=Date.now()+60000;
  const receipt=await db("orders").insertOne({student,coach,tier:"base",paid:true,amount:1190000,days:30,payout:476000,ref:"fixture-"+randomUUID(),until:new Date(endsAt),at:new Date(),number:randomUUID()});
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await nav.getByRole("button",{name:"برنامه",exact:true}).waitFor({timeout:20000});
  await nav.getByRole("button",{name:"برنامه",exact:true}).click();
  await page.getByRole("main",{name:"برنامه"}).waitFor();
  await page.screenshot({path:"build/student-lock/"+width+"-active.png"});
  await db("orders").updateOne({_id:receipt.insertedId},{$set:{until:new Date(Date.now()-1)}});
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await finance.waitFor({timeout:20000});assert.equal(await nav.getByRole("button").count(),1);
  await page.getByRole("region",{name:"انتخاب طرح"}).waitFor();
  await page.screenshot({path:"build/student-lock/"+width+"-expired.png"});
  await page.reload();await finance.waitFor();await page.getByRole("region",{name:"انتخاب طرح"}).waitFor();assert.equal(await nav.getByRole("button").count(),1);
  // Known expiry fires without a new navigation or artificial focus event.
  await db("orders").insertOne({student,coach,tier:"base",paid:true,amount:1190000,days:30,payout:476000,ref:"short-fixture-"+randomUUID(),until:new Date(Date.now()+10000),at:new Date(),number:randomUUID()});
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await nav.getByRole("button",{name:"برنامه",exact:true}).waitFor({timeout:15000});
  await page.locator(".balance h2").filter({hasText:"همراه پایه"}).waitFor({timeout:15000});
  await page.locator(".balance h2").filter({hasText:"بدون اشتراک فعال"}).waitFor({timeout:20000});
  await page.getByRole("region",{name:"انتخاب طرح"}).waitFor();assert.equal(await nav.getByRole("button").count(),1);
  console.log("PASS ",width,"unpaid/deep link/history/renewal/expiry/reload");await context.close();
 }
}finally{await browser.close();await new Promise<void>(r=>server.close(()=>r()));await mongoose.disconnect();await mongo.stop();}
