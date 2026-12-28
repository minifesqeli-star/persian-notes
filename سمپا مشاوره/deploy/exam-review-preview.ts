import {build} from "esbuild";
import {createRequire} from "node:module";
import express from "express";
import {mkdir,stat,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {once} from "node:events";
import assert from "node:assert/strict";
if(process.env.NODE_ENV!=="test")throw Error("SYNTHETIC_EXAM_PREVIEW_ONLY");
const output=resolve("build/exam-review-preview"),assets=resolve(output,"assets");
await mkdir(assets,{recursive:true});
await build({entryPoints:["preview/exam-review-entry.tsx"],bundle:true,format:"esm",platform:"browser",outdir:assets,
 entryNames:"exam-review",external:["/fonts/*"],loader:{".woff2":"file",".ttf":"file",".png":"file",".svg":"file"},define:{"process.env.NODE_ENV":'"production"'}});
assert((await stat(resolve(assets,"exam-review.css"))).size>1000);
await writeFile(resolve(output,"index.html"),'<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>تحلیل آزمون نمونه</title><link rel="stylesheet" href="/preview-assets/exam-review.css"><div id="root"></div><script type="module" src="/preview-assets/exam-review.js"></script></html>');
if(process.argv.includes("--compile-only")){console.log("Synthetic exam review compiled only.");process.exit(0);}
const app=express();app.disable("x-powered-by");
app.get("/",(_req,res)=>res.sendFile(resolve(output,"index.html")));
app.use("/preview-assets",express.static(assets,{index:false}));
app.use("/fonts",express.static(resolve("public/fonts"),{index:false}));
const server=app.listen(0,"127.0.0.1");await once(server,"listening");
const address=server.address();assert(address&&typeof address!=="string");
const origin="http://127.0.0.1:"+address.port;
const {chromium}=createRequire(import.meta.url)("playwright"),browser=await chromium.launch();
const observations:unknown[]=[];
try{
 for(const d of [{name:"desktop",width:1366,height:900},{name:"phone",width:390,height:844},{name:"compact",width:320,height:720}]){
  const ctx=await browser.newContext({viewport:{width:d.width,height:d.height},reducedMotion:"reduce",serviceWorkers:"block"});const page=await ctx.newPage();const errors:string[]=[];
  try{
   await ctx.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   page.on("pageerror",error=>errors.push(error.message));await page.goto(origin+"/",{waitUntil:"load"});
   await page.locator(".examEvidencePanel").waitFor();
   await page.getByLabel("انتخاب کارنامه").selectOption("previous");
   await page.getByText("درس نمونه · مبحث قبلی",{exact:true}).first().waitFor();
   await page.getByText("درس نمونه · مبحث درست",{exact:true}).waitFor();
   await page.getByLabel("نمایش مباحث").selectOption("review");
   assert.equal(await page.getByText("درس نمونه · مبحث درست",{exact:true}).count(),0);
   await page.locator("summary",{hasText:"چک‌لیست بازبینی مشاور"}).click();
   await page.locator(".coachEvidenceChecklist > div").first().waitFor();
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:resolve(output,d.name+"-review.png"),fullPage:true,animations:"disabled"});
   await page.getByLabel("انتخاب کارنامه").selectOption("unsupported");
   await page.getByText("اطلاعات پاسخ‌ها ناقص یا ناسازگار است",{exact:false}).waitFor();
   assert.equal(await page.locator("summary",{hasText:"چک‌لیست بازبینی مشاور"}).count(),0);
   await page.getByLabel("انتخاب کارنامه").selectOption("latest");
   await page.getByText("درس نمونه · مبحث جدید",{exact:true}).first().waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
   assert.deepEqual(errors,[]);
   observations.push({device:d.name,passed:true,selectedHistoricalResult:true,reviewFilter:true,unsupportedWithheld:true,manualReviewOnly:true});
  }catch(error){observations.push({device:d.name,passed:false,errors,visible:(await page.locator("body").innerText().catch(()=>"" )).slice(0,1000)});await page.screenshot({path:resolve(output,d.name+"-failure.png"),fullPage:true}).catch(()=>{});throw error;}
  finally{await ctx.close();}
 }
}finally{await browser.close();await new Promise<void>(r=>server.close(()=>r()));await writeFile(resolve(output,"observations.json"),JSON.stringify({scope:"actual exam evidence panel with synthetic score fixtures only",observations},null,2));}
console.log("Exam review preview passed:",JSON.stringify(observations));
