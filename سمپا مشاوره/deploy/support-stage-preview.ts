import {build} from "esbuild";
import express from "express";
import {mkdir,stat,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {once} from "node:events";
import assert from "node:assert/strict";
import {MongoClient} from "mongodb";
import {MongoMemoryServer} from "mongodb-memory-server";
import {createSupportStageService} from "../api/supportStageService";
import {createSupportTicketFixture} from "../api/supportTicketFixture";
import {createSupportStageRouter} from "../api/supportStageRouter";
if(process.env.NODE_ENV!=="test")throw Error("SYNTHETIC_SUPPORT_PREVIEW_ONLY");
const output=resolve("build/support-stage-preview"),assets=resolve(output,"assets");
await mkdir(assets,{recursive:true});
await build({entryPoints:["preview/support-stage-entry.tsx"],bundle:true,format:"esm",platform:"browser",outdir:assets,
 entryNames:"support-stage",external:["/fonts/*"],loader:{".woff2":"file",".ttf":"file",".png":"file",".svg":"file"},define:{"process.env.NODE_ENV":'"production"'}});
assert((await stat(resolve(assets,"support-stage.css"))).size>1000);
await writeFile(resolve(output,"index.html"),'<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>پشتیبانی نمونه</title><link rel="stylesheet" href="/preview-assets/support-stage.css"><div id="root"></div><script type="module" src="/preview-assets/support-stage.js"></script></html>');
if(process.argv.includes("--compile-only")){console.log("Synthetic support preview compiled only.");process.exit(0);}
const mongo=await MongoMemoryServer.create(),db=new MongoClient(mongo.getUri());await db.connect();
const app=express();app.disable("x-powered-by");app.use(express.json({limit:"4kb"}));
app.get("/",(_req,res)=>res.sendFile(resolve(output,"index.html")));
app.use("/preview-assets",express.static(assets,{index:false}));
app.use("/fonts",express.static(resolve("public/fonts"),{index:false}));
app.get("/mark.svg",(_req,res)=>res.sendFile(resolve("public/mark.svg")));
const devices=[{name:"desktop",width:1366,height:900},{name:"phone",width:390,height:844},{name:"compact",width:320,height:720}];
for(const d of devices){
 let now=1000,seq=0;
 const fixture=createSupportTicketFixture(db,"fixture-support-preview-"+d.name);
 const service=createSupportStageService({store:fixture,now:()=>now++,nextId:()=>"fixture_ticket_"+(++seq),approvedTargetFor:()=>undefined});
 app.use("/fixture/"+d.name,createSupportStageRouter(service,async(req)=>{
   const scope=req.header("X-Fixture-Scope");
   if(scope==="student")return {role:"student",subjectRef:"fixture_subject_demo"};
   if(scope==="reviewer")return {role:"support",id:"fixture_reviewer_demo"};
   if(scope==="independent")return {role:"independent",id:"fixture_independent_demo"};
   return undefined;
 }));
}
const server=app.listen(0,"127.0.0.1");await once(server,"listening");
const address=server.address();assert(address&&typeof address!=="string");
const origin="http://127.0.0.1:"+address.port;
const {chromium}=await import("playwright"),browser=await chromium.launch();
const observations:unknown[]=[];
try{
 for(const d of devices){
  const ctx=await browser.newContext({viewport:{width:d.width,height:d.height},reducedMotion:"reduce",serviceWorkers:"block"});
  const page=await ctx.newPage();const errors:string[]=[];
  try{
   await ctx.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   page.on("pageerror",error=>errors.push(error.message));
   await page.goto(origin+"/?device="+d.name,{waitUntil:"load"});
   await page.getByText("درخواستی ثبت نشده است.",{exact:true}).waitFor();
   await page.getByLabel("توضیح درخواست").fill("توضیح آزمایشی برای بررسی وضعیت برنامه");
   await page.getByRole("button",{name:"ثبت درخواست آزمایشی"}).click();
   await page.getByText("دریافت شد",{exact:true}).waitFor();
   await page.getByLabel("موضوع درخواست").selectOption("privacy");
   await page.getByLabel("توضیح درخواست").fill("درخواست مصنوعی مربوط به اطلاعات");
   await page.getByRole("button",{name:"ثبت درخواست آزمایشی"}).click();
   await page.locator("article").getByText("اطلاعات و حریم خصوصی",{exact:true}).waitFor();
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:resolve(output,d.name+"-student.png"),fullPage:true,animations:"disabled"});
   await page.getByRole("button",{name:"پشتیبان نمونه"}).click();
   const queue=page.getByRole("region",{name:"صف پشتیبانی"});
   await queue.getByText("مشکل فنی",{exact:true}).waitFor();
   assert.equal(await queue.getByText("اطلاعات و حریم خصوصی",{exact:true}).count(),0);
   await queue.getByRole("button",{name:"پذیرش رسیدگی آزمایشی"}).click();
   await page.getByText("توضیح آزمایشی برای بررسی وضعیت برنامه",{exact:true}).waitFor();
   await page.getByLabel("متن نتیجه").fill("نتیجه رسیدگی آزمایشی");
   await page.screenshot({path:resolve(output,d.name+"-operator.png"),fullPage:true,animations:"disabled"});
   await page.getByRole("button",{name:"ثبت نتیجه آزمایشی"}).click();
   await queue.getByText("نتیجه ثبت شد",{exact:true}).waitFor();
   await page.getByRole("button",{name:"دانش‌آموز نمونه"}).click();
   await page.getByText("نتیجه رسیدگی آزمایشی",{exact:true}).waitFor();
   await page.getByRole("button",{name:"ثبت اعتراض آزمایشی"}).click();
   await page.getByText("اعتراض ثبت شد",{exact:true}).waitFor();
   await page.getByRole("button",{name:"رسیدگی مستقل"}).click();
   const independent=page.getByRole("region",{name:"رسیدگی مستقل"});
   await independent.getByText("اعتراض ثبت شد",{exact:true}).waitFor();
   await independent.getByText("اطلاعات و حریم خصوصی",{exact:true}).waitFor();
   await page.screenshot({path:resolve(output,d.name+"-independent.png"),fullPage:true,animations:"disabled"});
   const layout=await page.evaluate(()=>{
    const brand=document.querySelector(".support-brand")!.getBoundingClientRect();
    const nav=document.querySelector(".support-scope")!.getBoundingClientRect();
    const heading=document.querySelector(".support-section-heading")!.getBoundingClientRect();
    const list=document.querySelector(".sampa-support-preview>.row")!.getBoundingClientRect();
    return {brandAboveNav:brand.bottom<=nav.top-4,headingAboveList:heading.bottom<=list.top-4,viewportFits:document.documentElement.scrollWidth<=innerWidth+1};
   });
   assert.deepEqual(layout,{brandAboveNav:true,headingAboveList:true,viewportFits:true});

   assert.deepEqual(errors,[]);
   observations.push({device:d.name,passed:true,receipt:true,assignedDescription:true,independentAppeal:true,privacyQueueSeparate:true,layout});
  }catch(error){observations.push({device:d.name,passed:false,errors,visible:(await page.locator("body").innerText().catch(()=>"")).slice(0,1000)});await page.screenshot({path:resolve(output,d.name+"-failure.png"),fullPage:true}).catch(()=>{});throw error;}
  finally{await ctx.close();}
 }
}finally{await browser.close();await new Promise<void>(r=>server.close(()=>r()));await db.close();await mongo.stop();await writeFile(resolve(output,"observations.json"),JSON.stringify({scope:"actual React and local synthetic support HTTP/DB",observations},null,2));}
console.log("Synthetic support preview passed:",JSON.stringify(observations));
