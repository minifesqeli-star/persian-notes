/* Actual static public page from built site. No email is sent. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const candidate=resolve(process.argv[2]||"dist"),baseline=process.argv[3]&&resolve(process.argv[3]);
const out=resolve("build/about-support-qa");await mkdir(out,{recursive:true});
const origin="https://support-page-fixture.invalid",
 types={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const browser=await chromium.launch(),results=[];
try{
 for(const [label,root] of [...(baseline?[["before",baseline]]:[]),["after",candidate]]){
  for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]]){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});
   try{
    await context.route("**/*",async route=>{
     const u=new URL(route.request().url());if(u.origin!==origin||route.request().method()!=="GET")return route.abort();
     const f=resolve(root,"."+decodeURIComponent(u.pathname));
     if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();
     const bytes=await readFile(f).catch(()=>null);
     if(!bytes)return route.fulfill({status:404,body:"not found"});
     return route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes});
    });
    const page=await context.newPage();await page.goto(origin+"/about.html",{waitUntil:"load"});await page.evaluate(()=>document.fonts.ready);
    const mail=page.locator(".reading-support-contact a"),toc=page.locator(".reading-contents");
    await mail.waitFor();
    assert.equal(await mail.count(),1);assert.equal(await mail.getAttribute("href"),"mailto:sampaforstudy@gmail.com");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    const box=await mail.boundingBox(),support=await page.locator(".reading-support").boundingBox();
    await page.screenshot({path:resolve(out,label+"-"+name+"-about.png"),fullPage:true,animations:"disabled"});
    if(label==="after"){
     assert.equal(await page.locator('header a[href="/#/login"]').count(),1);
     assert.equal(await page.locator(".reading-support h2").innerText(),"ایمیل پشتیبانی");
     assert(box.height>=44&&box.x>=0&&box.x+box.width<=width+1);
     assert.equal(await mail.evaluate(e=>getComputedStyle(e).cursor),"pointer");
     const normal=await mail.evaluate(e=>getComputedStyle(e).borderColor);
     await mail.hover();await page.waitForFunction(c=>getComputedStyle(document.querySelector(".reading-support-contact a")).borderColor!==c,normal);
     await toc.locator("summary").focus();
     await page.keyboard.press("Enter");assert.equal(await toc.evaluate(e=>e.open),true);
     const links=toc.locator("a");assert((await links.count())>=5);
     const href=await links.last().getAttribute("href");assert.match(href,/^#reading-section-/);
     await links.last().click();assert.equal(new URL(page.url()).hash,href);
     assert.equal(await page.locator(href).count(),1);
     await toc.locator("summary").scrollIntoViewIfNeeded();
     await toc.locator("summary").click();assert.equal(await toc.evaluate(e=>e.open),false);
     assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)));
    }
    results.push({label,name,mailTop:Math.round(box.y),supportHeight:Math.round(support.height),overflow:false});
   }finally{await context.close();}
  }
 }
 if(baseline)for(const name of ["phone","compact"]){
  const before=results.find(r=>r.label==="before"&&r.name===name),after=results.find(r=>r.label==="after"&&r.name===name);
  assert(before.mailTop-after.mailTop>=70,"Support contact must be easier to reach");
 }
}finally{await browser.close();}
await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));console.log("Support UX verified",JSON.stringify(results));
