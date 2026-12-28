// Runs the actual coach evidence React component only with fixed synthetic
// data. No production API, accounts, or actual study reports are read.
import {build} from "esbuild";
import express from "express";
import {mkdir,stat,readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {once} from "node:events";
import assert from "node:assert/strict";
import {score} from "../academic";
if(process.env.NODE_ENV!=="test")throw Error("SYNTHETIC_COACH_PREVIEW_ONLY");
const output=resolve("build/coach-evidence-preview"),assets=resolve(output,"assets");
await mkdir(assets,{recursive:true});
await build({entryPoints:["preview/coach-evidence-entry.tsx"],bundle:true,format:"esm",platform:"browser",outdir:assets,
 entryNames:"coach-evidence",external:["/fonts/*"],loader:{".woff2":"file",".ttf":"file",".png":"file",".svg":"file"},define:{"process.env.NODE_ENV":'"production"'}});
assert((await stat(resolve(assets,"coach-evidence.css"))).size>1000);
assert((await readFile(resolve(assets,"coach-evidence.js"),"utf8")).length>10000);
await writeFile(resolve(output,"index.html"),'<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>شواهد مشاور نمونه</title><link rel="stylesheet" href="/preview-assets/coach-evidence.css"><div id="root"></div><script type="module" src="/preview-assets/coach-evidence.js"></script></html>');
if(process.argv.includes("--compile-only")){console.log("Coach evidence preview compiled; no browser or server started.");process.exit(0);}
const {chromium}=await import("playwright");
const make=(topic:string,count:number,answers:number[])=>score(Array.from({length:count},()=>({subject:"درس نمونه",topic,answer:1,difficulty:"متوسط" as const})),answers);
const result=[
 {_id:"fixture-result-valid",title:"نتیجه نمونه با شواهد کافی",at:"2026-12-19T12:00:00Z",...make("مبحث با شواهد کافی",5,[1,2,0,1,1]),scoringRule:"four-choice-negative-third-v1"},
 {_id:"fixture-result-small",title:"نتیجه نمونه کوچک",at:"2026-12-18T12:00:00Z",...make("مبحث کم‌نمونه",2,[1,0]),scoringRule:"four-choice-negative-third-v1"},
 {_id:"fixture-result-unsupported",title:"نتیجه با قاعده نامشخص",at:"2026-12-17T12:00:00Z",...make("مبحث با قاعده نامشخص",5,[1,2,0,1,1]),scoringRule:"fixture-unsupported-rule"},
];
const app=express();app.disable("x-powered-by");
app.get("/",(_req,res)=>res.sendFile(resolve(output,"index.html")));
app.use("/preview-assets",express.static(assets,{index:false}));
app.use("/fonts",express.static(resolve("public/fonts"),{index:false}));
app.get("/mark.svg",(_req,res)=>res.sendFile(resolve("public/mark.svg")));
app.get("/api/exams/fixture-student",(_req,res)=>res.set("Cache-Control","no-store").json({results:result}));
const server=app.listen(0,"127.0.0.1");await once(server,"listening");
const address=server.address();assert(address&&typeof address!=="string");
const origin="http://127.0.0.1:"+address.port;
const browser=await chromium.launch();
const observations:unknown[]=[];
try{
 for(const device of [{name:"desktop",width:1366,height:900},{name:"phone",width:390,height:844},{name:"compact",width:320,height:720}]){
  const ctx=await browser.newContext({viewport:{width:device.width,height:device.height},reducedMotion:"reduce",serviceWorkers:"block"});
  const page=await ctx.newPage();const errors:string[]=[];
  try{
   await ctx.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   page.on("pageerror",error=>errors.push(error.message));
   await page.goto(origin+"/",{waitUntil:"load"});
   await page.getByText("مقایسه زمان دو هفته هنوز قابل اتکا نیست؛ پوشش گزارش یا زمان برنامه کامل نیست.").waitFor();
   await page.getByText("نتیجه نمونه با شواهد کافی",{exact:false}).first().waitFor();
   const missing=page.locator("details").filter({has:page.locator("summary",{hasText:"فعالیت‌های بدون گزارش"})});
   await missing.locator("summary").click();
   await missing.getByText("فعالیت بدون گزارش",{exact:false}).waitFor();
   assert.equal(await missing.getByRole("button").count(),0);
   await page.locator("summary",{hasText:"نتیجه نمونه کوچک"}).click();
   await page.getByText("نمونه محدود؛ نیازمند بررسی بیشتر",{exact:false}).waitFor();
   await page.locator("summary",{hasText:"نتیجه با قاعده نامشخص"}).click();
   await page.getByText("شواهد سؤال‌به‌سؤال کامل یا سازگار نیست؛ پیشنهاد موضوعی ارائه نمی‌شود.").waitFor();
   const adequate=page.locator("details.examTask").filter({hasText:"مبحث با شواهد کافی"});
   assert.equal(await adequate.count(),1);
   await adequate.locator("summary").click();
   await adequate.getByRole("button",{name:"＋ مرور در روز انتخابی"}).click();
   await page.getByRole("complementary",{name:"پیشنهاد دستی"}).getByText("مبحث با شواهد کافی",{exact:false}).waitFor();
   await page.evaluate(()=>document.fonts.ready);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
   const geometry=await page.evaluate(()=>{
    const rows=[...document.querySelectorAll(".loadDays button")];
    const validRows=rows.every(el=>{
      const [label,bar,value]=[...el.children].map(child=>child.getBoundingClientRect());
      return label.width>0&&bar.width>=30&&value.width>0&&label.left>=bar.right-1&&bar.left>=value.right-1&&
        getComputedStyle(el).display==="grid"&&getComputedStyle(el.children[0]).whiteSpace==="nowrap";
    });
    const panel=document.querySelector(".planningEvidence")!,footer=document.querySelector(".qa-chosen")!;
    const last=panel.lastElementChild!;
    return {validRows,panelContainsLast:panel.getBoundingClientRect().bottom>=last.getBoundingClientRect().bottom-1,footerBelowPanel:footer.getBoundingClientRect().top>=panel.getBoundingClientRect().bottom+4};
   });
   assert.deepEqual(geometry,{validRows:true,panelContainsLast:true,footerBelowPanel:true});
   assert.deepEqual(errors,[]);
   await page.screenshot({path:resolve(output,device.name+"-coach-evidence.png"),fullPage:true,animations:"disabled"});
   observations.push({device:device.name,passed:true,missingNotCarried:true,smallSampleNotProposed:true,unsupportedScoreWithheld:true,manualReviewedAction:true,geometry});
  }catch(error){observations.push({device:device.name,passed:false,errors,visible:(await page.locator("body").innerText().catch(()=>"")).slice(0,800)});
    await page.screenshot({path:resolve(output,device.name+"-failure.png"),fullPage:true}).catch(()=>{});throw error;
  }finally{await ctx.close();}
 }
}finally{await browser.close();await new Promise<void>(r=>server.close(()=>r()));await writeFile(resolve(output,"observations.json"),JSON.stringify({scope:"actual coach evidence component, synthetic data and local mock data endpoint only",observations},null,2));}
console.log("Coach evidence preview passed:",JSON.stringify(observations));
