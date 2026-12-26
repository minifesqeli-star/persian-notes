import {build} from "esbuild";
import express from "express";
import {mkdir,stat,writeFile,readFile} from "node:fs/promises";
import {resolve,basename} from "node:path";
import {pathToFileURL} from "node:url";
import {once} from "node:events";
import assert from "node:assert/strict";
if(process.env.NODE_ENV!=="test")throw Error("SYNTHETIC_SCM_PREVIEW_ONLY");
const output=resolve("build/scm-activity-pilot-preview"),assets=resolve(output,"assets");
await mkdir(assets,{recursive:true});
await build({entryPoints:["preview/scm-activity-pilot-entry.tsx"],bundle:true,format:"esm",platform:"browser",outdir:assets,
 entryNames:"scm-activity-pilot",external:["/fonts/*"],loader:{".woff2":"file",".ttf":"file",".png":"file",".svg":"file"},define:{"process.env.NODE_ENV":'"production"'}});
assert((await stat(resolve(assets,"scm-activity-pilot.css"))).size>1000);
await writeFile(resolve(output,"index.html"),'<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>تخصیص SCM نمونه</title><link rel="stylesheet" href="/preview-assets/scm-activity-pilot.css"><div id="root"></div><script type="module" src="/preview-assets/scm-activity-pilot.js"></script></html>');
// Portable private simulator: all fonts and brand art are embedded, CSP
// disables connections and excludes all external assets (no live service).
let css=await readFile(resolve(assets,"scm-activity-pilot.css"),"utf8");
const urls=[...new Set([...css.matchAll(/url\(([^)]+)\)/g)].map(v=>v[1]))];
for(const token of urls){
 const url=token.replace(/^["']|["']$/g,"");
 const path=url.startsWith("/fonts/")?resolve("public",url.slice(1)):resolve(assets,basename(url));
 const bytes=await readFile(path);const mime=url.endsWith(".ttf")?"font/ttf":"font/woff2";
 css=css.replaceAll("url("+token+")","url(data:"+mime+";base64,"+bytes.toString("base64")+")");
}
const mark="data:image/svg+xml;base64,"+(await readFile(resolve("public/mark.svg"))).toString("base64");
const js=(await readFile(resolve(assets,"scm-activity-pilot.js"),"utf8")).replaceAll("/mark.svg",mark).replaceAll("</script","<\\/script");
await writeFile(resolve(output,"Sampa-SCM-Offline-Simulator.html"),'<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; font-src data:; img-src data:; connect-src \'none\';"><title>شبیه‌ساز آفلاین SCM</title><style>'+css+'</style><div id="root"></div><script type="module">'+js+'</script></html>');
if(process.argv.includes("--compile-only")){console.log("Synthetic SCM allocation preview compiled only.");process.exit(0);}
const app=express();app.disable("x-powered-by");
app.get("/",(_req,res)=>res.sendFile(resolve(output,"index.html")));
app.use("/preview-assets",express.static(assets,{index:false}));
app.use("/fonts",express.static(resolve("public/fonts"),{index:false}));
app.get("/mark.svg",(_req,res)=>res.sendFile(resolve("public/mark.svg")));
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
   await page.getByLabel("سهمیه حداکثر تخصیص (SCM)").fill("3");
   await page.getByLabel("نرخ صریح نمونه SCM برای هر واحد").fill("1");
   await page.getByLabel("فعالیت دارای واحد مشخص").selectOption("C16");
   await page.getByLabel("نرخ صریح نمونه SCM برای هر واحد").fill("0.1");
   await page.getByLabel("فعالیت دارای واحد مشخص").selectOption("C04");
   await page.getByRole("button",{name:"شبیه‌سازی تخصیص"}).click();
   await page.getByText("تخصیص نمونه ثبت شد؛ هیچ کیف پول واقعی تغییر نکرد.",{exact:true}).waitFor();
   await page.getByRole("button",{name:"شبیه‌سازی تخصیص"}).click();
   await page.getByText("این شناسه قبلاً دقیقاً ثبت شده بود؛ مانده تغییر نکرد.",{exact:true}).waitFor();
   await page.getByLabel("فعالیت دارای واحد مشخص").selectOption("C16");
   await page.getByLabel("شناسه یکتا").fill("fixture_activity_2");
   await page.getByLabel("تعداد واحد").fill("10");
   await page.getByLabel("عضو نمونه").selectOption("fixture_coach_b");
   await page.getByRole("button",{name:"شبیه‌سازی تخصیص"}).click();
   await page.getByText("تخصیص نمونه ثبت شد؛ هیچ کیف پول واقعی تغییر نکرد.",{exact:true}).waitFor();
   await page.getByText("9998 SCM",{exact:true}).waitFor();
   await page.getByLabel("شناسه یکتا").fill("fixture_activity_3");
   await page.getByLabel("تعداد واحد").fill("11");
   await page.getByRole("button",{name:"شبیه‌سازی تخصیص"}).click();
   await page.getByText("سهمیه دوره یا مانده تخصیص‌نیافته کافی نیست.",{exact:true}).waitFor();
   await page.getByText("تعیین نشده",{exact:true}).waitFor();
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:resolve(output,d.name+"-allocation.png"),fullPage:true,animations:"disabled"});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
   assert.deepEqual(errors,[]);
   observations.push({device:d.name,passed:true,fixedSupply:true,explicitRate:true,replayUnchanged:true,budgetEnforced:true,priceUndefined:true});
  }catch(error){observations.push({device:d.name,passed:false,errors,visible:(await page.locator("body").innerText().catch(()=>"" )).slice(0,1000)});await page.screenshot({path:resolve(output,d.name+"-failure.png"),fullPage:true,animations:"disabled"}).catch(()=>{});throw error;}
  finally{await ctx.close();}
 }
 // Confirm the exact portable file works with no HTTP traffic.
 const local=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
 const offline=await local.newPage();const offlineErrors:string[]=[];
 offline.on("pageerror",error=>offlineErrors.push(error.message));
 await local.route("**/*",route=>["http:","https:"].includes(new URL(route.request().url()).protocol)?route.abort():route.continue());
 await offline.goto(pathToFileURL(resolve(output,"Sampa-SCM-Offline-Simulator.html")).href,{waitUntil:"load"});
 await offline.getByText("شبیه‌ساز تخصیص SCM بر اساس فعالیت",{exact:true}).waitFor();
 await offline.getByLabel("سهمیه حداکثر تخصیص (SCM)").fill("3");
 await offline.getByLabel("نرخ صریح نمونه SCM برای هر واحد").fill("1");
 await offline.getByRole("button",{name:"شبیه‌سازی تخصیص"}).click();
 await offline.getByText("9999 SCM",{exact:true}).waitFor();
 assert.deepEqual(offlineErrors,[]);await local.close();
 observations.push({device:"portable-file",passed:true,offlineNoHttp:true});
}finally{await browser.close();await new Promise<void>(r=>server.close(()=>r()));await writeFile(resolve(output,"observations.json"),JSON.stringify({scope:"synthetic allocation UI only, no real vault, policy or price",observations},null,2));}
console.log("SCM allocation pilot preview passed:",JSON.stringify(observations));
