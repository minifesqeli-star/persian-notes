/* Built Consulting project only. Uses the real local Express app and real
 * Chromium service worker. Never reads or writes production/user data. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {mkdir} from "node:fs/promises";
const require=createRequire(import.meta.url),{chromium}=require("playwright");
const {app}=await import("../api/app.ts");
const server=app.listen(0,"127.0.0.1");await new Promise(r=>server.once("listening",r));
const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:["--no-sandbox"]});
const results=[],capture=process.env.ERROR_CAPTURE_DIR;
if(capture)await mkdir(capture,{recursive:true});
const expectStatus=async(p,status)=>{const res=await fetch(origin+p,{redirect:"manual"});assert.equal(res.status,status,p);return res;};
async function geometry(page,kind){
 await page.locator("main .visual img").evaluate(img=>img.decode());
 await page.evaluate(()=>document.fonts.ready);
 const g=await page.evaluate(()=>{
  const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
  return {scrollWidth:document.documentElement.scrollWidth,width:innerWidth,heading:rect(document.querySelector("h1")),art:rect(document.querySelector(".visual")),action:rect(document.querySelector(".action")),theme:rect(document.querySelector(".theme")),font:document.fonts.check("16px Sahel")&&document.fonts.check("32px Hasti"),kind:document.body.dataset.kind,decoded:document.querySelector(".visual img").naturalWidth>0};
 });
 assert.equal(g.kind,kind);assert.equal(g.font,true);assert.equal(g.decoded,true);assert.ok(g.scrollWidth<=g.width+1);assert.ok(g.action.width>=44&&g.action.height>=44&&g.theme.width>=44&&g.theme.height>=44);
 assert.ok(g.art.bottom<=g.heading.y+1||g.art.right<=g.heading.x+1||g.heading.right<=g.art.x+1,"Artwork must not overlap heading");
 return g;
}
try{
 for(const route of ["/not-a-page","/deep/unknown/route?test=1","/404.html","/missing-script.js"]){
   const res=await expectStatus(route,404);assert.match(res.headers.get("content-type")||"",/text\/html/);assert.match(res.headers.get("x-robots-tag")||"",/noindex/);assert.match(res.headers.get("cache-control")||"",/no-store/);assert.match(await res.text(),/این صفحه پیدا نشد/);
 }
 for(const route of ["/app/","/app/login/","/app/signup/","/guides.html","/offline.html","/errors/error.css","/errors/error.js","/errors/404.webp","/errors/offline.webp","/fonts/Hasti-Heavy.ttf","/fonts/sahel/Sahel.woff2","/sw.js"])await expectStatus(route,200);
 const api=await fetch(origin+"/api/unknown-error-fixture");assert.ok([401,404].includes(api.status));assert.match(api.headers.get("content-type")||"",/json/);
 const missingCoach=await expectStatus("/coach/invalid-uid",404);assert.doesNotMatch(await missingCoach.text(),/legacy-private|canonical/);
 const rel=await fetch(origin+"/downloads/consulting/latest.json");assert.ok([200,503].includes(rel.status));assert.match(rel.headers.get("content-type")||"",/json/);
 results.push("real-http-404-and-existing-routes");
 for(const viewport of [{width:320,height:568},{width:390,height:844},{width:1280,height:720}]){
  for(const dark of [false,true]){
   const context=await browser.newContext({viewport,serviceWorkers:"block"}),page=await context.newPage(),errors=[];
   page.on("pageerror",error=>errors.push(error.message));await context.route("**/*",route=>route.request().url().startsWith(origin+"/")?route.continue():route.abort());
   await context.addInitScript(dark=>{localStorage.setItem("consult.theme",dark?"dark":"light")},dark);
   try{
    const res=await page.goto(origin+"/deep/nested/not-a-page");assert.equal(res.status(),404);
    await geometry(page,"404");assert.equal(await page.evaluate(()=>document.documentElement.classList.contains("dark")),dark);
    assert.equal(await page.locator("a.action").getAttribute("href"),"/");
    if(capture)await page.screenshot({path:resolve(capture,"404-"+(dark?"dark":"light")+"-"+viewport.width+".png")});
    await page.locator(".theme").focus();await page.keyboard.press("Enter");assert.equal(await page.evaluate(()=>document.documentElement.classList.contains("dark")),!dark);
    assert.equal(await page.evaluate(()=>localStorage.getItem("consult.theme")),dark?"light":"dark");
    await page.goto(origin+"/offline.html");await geometry(page,"offline");
    if(capture)await page.screenshot({path:resolve(capture,"offline-"+(dark?"dark":"light")+"-"+viewport.width+".png")});
    assert.equal(await page.locator("a.action").getAttribute("href"),"");assert.ok(await page.locator('a.action[data-retry]').count());assert.deepEqual(errors,[]);
    results.push("render-"+viewport.width+"-"+(dark?"dark":"light"));
   }finally{await context.close()}
  }
 }
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"allow"}),page=await context.newPage();
 const errors=[];page.on("pageerror",error=>errors.push(error.message));
 try{
  await page.goto(origin+"/app/login/");await page.locator(".av-intro").waitFor();
  await page.evaluate(async()=>{await navigator.serviceWorker.ready});await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  const keys=await page.evaluate(async()=>{const cache=await caches.open("consult-shell-v3");return (await cache.keys()).map(x=>new URL(x.url).pathname).sort()});
  assert.deepEqual(keys,["/errors/error.css","/errors/error.js","/errors/offline.webp","/fonts/Hasti-Heavy.ttf","/fonts/sahel/Sahel-Bold.woff2","/fonts/sahel/Sahel.woff2","/offline.html"].sort());
  await page.evaluate(()=>localStorage.setItem("consult.theme","dark"));await context.setOffline(true);
  const expected=origin+"/app/signup/?plan=fixture-offline#preserve";
  const offline=await page.goto(expected);assert.equal(offline.status(),503);assert.equal(page.url(),expected);await geometry(page,"offline");
  assert.equal(await page.evaluate(()=>document.documentElement.classList.contains("dark")),true);
  assert.equal(await page.locator('link[rel=modulepreload]').count(),0);
  assert.equal(await page.evaluate(()=>fetch("/api/unknown-error-fixture").then(()=>false,()=>true)),true);
  let retried=page.waitForNavigation();await page.locator(".action").click();assert.equal((await retried).status(),503);assert.equal(page.url(),expected);await geometry(page,"offline");
  await context.setOffline(false);retried=page.waitForNavigation();await page.locator(".action").click();assert.equal((await retried).status(),200);assert.equal(page.url(),expected);await page.locator(".av-shell form[data-form=signup-contact]").waitFor({state:"visible"});assert.deepEqual(errors,[]);
  results.push("service-worker-real-offline-cached-art-and-original-url-retry");
 }finally{await context.close()}
 console.log(JSON.stringify({passed:results.length,results},null,2));
}finally{await browser.close();server.closeAllConnections();server.close()}
