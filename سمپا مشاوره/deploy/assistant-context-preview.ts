import {build} from "esbuild";
import express from "express";
import {mkdir,stat,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {once} from "node:events";
import assert from "node:assert/strict";
if(process.env.NODE_ENV!=="test")throw Error("SYNTHETIC_ASSISTANT_PREVIEW_ONLY");
const output=resolve("build/assistant-context-preview"),assets=resolve(output,"assets");
await mkdir(assets,{recursive:true});
await build({entryPoints:["preview/assistant-context-entry.tsx"],bundle:true,format:"esm",platform:"browser",outdir:assets,
 entryNames:"assistant-context",external:["/fonts/*"],loader:{".woff2":"file",".ttf":"file",".png":"file",".svg":"file"},define:{"process.env.NODE_ENV":'"production"'}});
assert((await stat(resolve(assets,"assistant-context.css"))).size>1000);
await writeFile(resolve(output,"index.html"),'<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>دستیار نمونه</title><link rel="stylesheet" href="/preview-assets/assistant-context.css"><div id="root"></div><script type="module" src="/preview-assets/assistant-context.js"></script></html>');
if(process.argv.includes("--compile-only")){console.log("Synthetic assistant preview compiled only.");process.exit(0);}
const app=express();app.disable("x-powered-by");
app.get("/",(_req,res)=>res.sendFile(resolve(output,"index.html")));
app.use("/preview-assets",express.static(assets,{index:false}));
app.use("/fonts",express.static(resolve("public/fonts"),{index:false}));
app.get("/api/advisor/fixture-student/availability",(_req,res)=>res.json({available:false}));
const server=app.listen(0,"127.0.0.1");await once(server,"listening");
const address=server.address();assert(address&&typeof address!=="string");
const origin="http://127.0.0.1:"+address.port;
const {chromium}=await import("playwright"),browser=await chromium.launch();
const observations:unknown[]=[];
try{
 for(const d of [{name:"desktop",width:1366,height:900},{name:"phone",width:390,height:844},{name:"compact",width:320,height:720}]){
  const ctx=await browser.newContext({viewport:{width:d.width,height:d.height},reducedMotion:"reduce",serviceWorkers:"block"});const page=await ctx.newPage();const errors:string[]=[];
  try{
   await ctx.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   page.on("pageerror",error=>errors.push(error.message));await page.goto(origin+"/",{waitUntil:"load"});
   await page.getByLabel("درس",{exact:true}).fill("درس نمونه");await page.getByLabel("مبحث",{exact:true}).fill("مرور نمونه");
   await page.getByLabel("مدت مطالعه (دقیقه)").fill("45");await page.getByLabel("تعداد تست").fill("0");
   await page.getByRole("button",{name:"ساخت پیش‌نویس محلی"}).click();
   await page.getByRole("button",{name:/اعمال .* پیشنهاد/}).waitFor();
   await page.getByRole("button",{name:"تغییر ظرفیت نمونه"}).click();
   await page.getByText("برنامه یا ظرفیت تغییر کرده است؛ پیش‌نویس قبلی قابل اعمال نیست. پیشنهاد تازه بساز.",{exact:true}).waitFor();
   assert.equal(await page.getByRole("button",{name:/اعمال .* پیشنهاد/}).count(),0);
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:resolve(output,d.name+"-stale.png"),fullPage:true,animations:"disabled"});
   await page.getByRole("button",{name:"ساخت پیش‌نویس محلی"}).click();
   await page.getByRole("button",{name:/اعمال .* پیشنهاد/}).waitFor();
   await page.getByRole("button",{name:"ویرایش نمونه برنامه"}).click();
   await page.getByText("برنامه یا ظرفیت تغییر کرده است؛ پیش‌نویس قبلی قابل اعمال نیست. پیشنهاد تازه بساز.",{exact:true}).waitFor();
   assert.equal(await page.getByRole("button",{name:/اعمال .* پیشنهاد/}).count(),0);
   await page.getByRole("button",{name:"ساخت پیش‌نویس محلی"}).click();
   await page.getByRole("button",{name:/اعمال .* پیشنهاد/}).click();
   await page.getByText("ظرفیت: 120 دقیقه · تعداد پارت: 2",{exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
   assert.deepEqual(errors,[]);
   observations.push({device:d.name,passed:true,capacityInvalidation:true,planInvalidation:true,rebuildAndManualApply:true});
  }catch(error){observations.push({device:d.name,passed:false,errors,visible:(await page.locator("body").innerText().catch(()=>"" )).slice(0,1000)});await page.screenshot({path:resolve(output,d.name+"-failure.png"),fullPage:true}).catch(()=>{});throw error;}
  finally{await ctx.close();}
 }
}finally{await browser.close();await new Promise<void>(r=>server.close(()=>r()));await writeFile(resolve(output,"observations.json"),JSON.stringify({scope:"actual Assistant with local-only synthetic fixture",observations},null,2));}
console.log("Assistant context preview passed:",JSON.stringify(observations));
