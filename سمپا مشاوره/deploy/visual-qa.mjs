// Local generated-build visual QA. No live site, credentials, or provider calls.
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile, stat } from "node:fs/promises";
import { resolve, relative, extname, sep } from "node:path";
import { createRequire } from "node:module";
import { localPerformanceSnapshot } from "./labPerformance.mjs";
const require=createRequire(import.meta.url);
let chromium;
try { ({chromium}=require("playwright")); } catch {
  throw Error("Install Playwright and its Chromium in the dedicated QA runner first.");
}
const [candidate = "dist", before] = process.argv.slice(2);
const destination = resolve("build/visual-qa");
await mkdir(destination, {recursive:true});
const origin="https://sampa-qa.invalid";
const types={".html":"text/html; charset=utf-8",".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".json":"application/json",".webmanifest":"application/manifest+json",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const sizes=[["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]];
const results=[];
const browser=await chromium.launch();
try {
  for (const [label, directory] of [["candidate",candidate],...(before?[["baseline",before]]:[])]) {
    const root=resolve(directory);
    assert((await stat(resolve(root,"index.html"))).isFile(),"Missing generated HTML");
    for (const [name,width,height] of sizes) {
      const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});
      let page;
      try {
        await context.addInitScript(()=>{
          const observed={supported:PerformanceObserver.supportedEntryTypes||[],lcp:[],shifts:[],longtasks:[]};
          window.__sampaLabObserved=observed;
          for(const type of ["largest-contentful-paint","layout-shift","longtask"]) {
            if(!observed.supported.includes(type))continue;
            try {
              const observer=new PerformanceObserver(list=>{
                for(const e of list.getEntries()) {
                  if(type==="largest-contentful-paint") observed.lcp.push(e.startTime);
                  if(type==="layout-shift") observed.shifts.push({startTime:e.startTime,value:e.value,hadRecentInput:e.hadRecentInput});
                  if(type==="longtask") observed.longtasks.push(e.duration);
                }
              });
              observer.observe({type,buffered:true});
            } catch { observed.supported=observed.supported.filter(t=>t!==type); }
          }
        });
        await context.route("**/*",async route=>{
          const u=new URL(route.request().url());
          if(u.origin!==origin) return route.abort();
          // Explicit test-only failure state; do not invent customer or tariff records.
          if(u.pathname.startsWith("/api/")) return route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({error:"QA fixture: unavailable"})});
          if(route.request().method()!=="GET") return route.abort();
          const path=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
          if(!relative(root,path)||relative(root,path).startsWith(".."+sep))return route.abort();
          const content=await readFile(path).catch(()=>null);
          if(!content)return route.fulfill({status:404,body:"Not found"});
          return route.fulfill({status:200,contentType:types[extname(path)]||"application/octet-stream",body:content});
        });
        page=await context.newPage();
        await page.goto(origin+"/",{waitUntil:"load"});
        await page.locator("h1").first().waitFor({state:"visible"});
        await page.evaluate(()=>document.fonts.ready);
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        const lab=localPerformanceSnapshot(await page.evaluate(()=>window.__sampaLabObserved));
        await page.screenshot({path:resolve(destination,label+"-"+name+"-home.png"),fullPage:true,animations:"disabled"});
        const overflow=await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth+1);
        const planSection=page.locator("#plans");
        if(await planSection.count()) await planSection.screenshot({path:resolve(destination,label+"-"+name+"-plans.png"),animations:"disabled"});
        const summary=page.locator("#faq details summary").first();
        let accordion=null;
        if(await summary.count()){
          await summary.focus(); await summary.press("Enter");
          accordion=await summary.evaluate(el=>Boolean(el.closest("details")?.open));
        }
        results.push({label,viewport:name,route:"/",horizontalOverflow:overflow,faqKeyboardExpanded:accordion,localPerformance:lab});
        if(label==="candidate"){
          assert(!overflow,"Horizontal overflow on "+name);
          assert.equal(accordion,true,"FAQ keyboard activation failed on "+name);
        }
        await page.goto(origin+"/#/signup",{waitUntil:"load"});
        await page.getByRole("heading",{level:1,name:/ثبت.?نام|ساخت حساب کاربری/}).waitFor({state:"visible"});
        await page.evaluate(()=>document.fonts.ready);
        await page.screenshot({path:resolve(destination,label+"-"+name+"-signup.png"),fullPage:true,animations:"disabled"});
        const signupOverflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
        results.push({label,viewport:name,route:"#/signup",horizontalOverflow:signupOverflow});
        if(label==="candidate") assert(!signupOverflow,"Signup horizontal overflow on "+name);
      } finally { await context.close(); }
    }
  }
} finally {
  await browser.close();
  await writeFile(resolve(destination,"observations.json"),JSON.stringify({scope:"generated build with API unavailable; not production, manual review required",results},null,2));
}
