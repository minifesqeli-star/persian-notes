/** Test the generated public build, not the live site or personal accounts. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import express from "express";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve("dist"),out=resolve("build/seo-browser-qa");
await mkdir(out,{recursive:true});
const xml=await readFile(resolve(root,"sitemap.xml"),"utf8");
const urls=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(x=>new URL(x[1]));
assert.equal(urls.length,21);
const app=express();app.use("/api",(_req,res)=>res.status(401).json({error:"synthetic offline account"}));app.use(express.static(root));app.use((_req,res)=>res.status(404).send("Not found"));
const server=app.listen(0,"127.0.0.1");await new Promise(r=>server.listening?r():server.once("listening",r));const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
const results=[];
try{
 for(const [label,width,height,js] of [["desktop",1366,900,true],["mobile",390,844,true],["crawler",390,844,false]]){
  const context=await browser.newContext({viewport:{width,height},javaScriptEnabled:js,serviceWorkers:"block"});
  try{
   await context.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
   for(const url of urls){
     const path=url.pathname;
     const response=await page.goto(origin+path,{waitUntil:"load"});assert.equal(response?.status(),200,path);
     const initialHtml=await response.text();const expected=initialHtml.match(/<title>(.*?)<\/title>/s)[1];
     if(js){await page.locator("h1").first().waitFor();await page.evaluate(()=>document.fonts.ready);}
     assert.equal(await page.locator("h1").count(),1,path);
     assert.equal(await page.title(),expected,path+" title drift after rendering");
     assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"),url.href,path);
     assert.ok((await page.locator('meta[name=description]').getAttribute("content")).trim().length>0,path);
     assert.equal(await page.locator('meta[name=keywords]').count(),0);
     if(["/daily-test-count.html","/finals-konkur-plan.html","/study-report.html","/study-plan.html"].includes(path)){
        const bounds=await page.locator(".studyGuideTable").evaluate(el=>({width:el.getBoundingClientRect().width,scroll:el.scrollWidth,client:el.clientWidth,body:document.documentElement.scrollWidth,viewport:innerWidth}));
        assert.ok(bounds.width>0&&bounds.scroll<=bounds.client+2&&bounds.body<=bounds.viewport+2,JSON.stringify({path,label,bounds}));
        assert.ok(await page.locator(".studyGuideTable th[scope=row]").count());
        if(js)await page.screenshot({path:resolve(out,label+"-"+path.slice(1).replace(".html","")+".png"),fullPage:true});
     }
     if(path==="/guides.html")for(const slug of ["daily-test-count","finals-konkur-plan","study-report"])assert.ok(await page.locator('a[href="/'+slug+'.html"]').count());
     results.push({label,path,title:expected,canonical:url.href,headings:1});
   }
   assert.deepEqual(errors,[]);
   assert.equal((await page.goto(origin+"/unpublished-guide.html")).status(),404);
   for(const path of ["/retrieval-practice.html","/spaced-practice.html","/generation-effect.html","/selective-highlighting.html","/self-explanation.html","/interleaved-practice.html"])assert.equal((await page.goto(origin+path)).status(),404,path);
  }finally{await context.close();}
 }
 await writeFile(resolve(out,"results.json"),JSON.stringify(results,null,2));
 console.log("SEO browser acceptance: "+results.length+" rendered public page states, 6 drafts absent in all three modes");
}finally{await browser.close();await new Promise(r=>server.close(r));}
