/* Actual generated local-only calculator. No provider, account or payment. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const candidate=resolve(process.argv[2]||"dist"),baseline=process.argv[3]&&resolve(process.argv[3]);
const out=resolve("build/calculator-page-qa");await mkdir(out,{recursive:true});
const origin="https://calculator-page-fixture.invalid",
 types={".html":"text/html; charset=utf-8",".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const browser=await chromium.launch(),results=[];
try{
 for(const [label,root] of [...(baseline?[["before",baseline]]:[]),["after",candidate]]){
  for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]]){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});let apiRequests=0;
   try{
    await context.route("**/*",async route=>{
     const u=new URL(route.request().url());if(u.origin!==origin||route.request().method()!=="GET")return route.abort();
     if(u.pathname.startsWith("/api/")){apiRequests++;return route.abort();}
     const f=resolve(root,"."+decodeURIComponent(u.pathname));
     if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();
     const bytes=await readFile(f).catch(()=>null);
     if(!bytes)return route.fulfill({status:404,body:"not found"});
     return route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes});
    });
    const page=await context.newPage();await page.goto(origin+"/exam-percentage.html",{waitUntil:"load"});await page.evaluate(()=>document.fonts.ready);
    const form=page.locator("#exam-percent-tool"),inputs=form.locator("input"),go=form.locator("[data-calculate]"),result=form.locator("[data-result]"),error=form.locator("[data-error]");
    assert.equal(await inputs.count(),3);
    await page.screenshot({path:resolve(out,label+"-"+name+"-initial.png"),fullPage:true,animations:"disabled"});
    const geom=await inputs.evaluateAll(xs=>xs.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};}));
    if(label==="after"){
     assert.equal(await error.isVisible(),false,"No empty error card before input");
     assert.equal(await form.locator("[data-percent]").innerText(),"—٪");
     assert.equal(await form.locator("[data-total]").innerText(),"—");
     const reset=form.getByRole("button",{name:"پاک کردن"});
     const [primaryBox,resetBox]=await Promise.all([go.boundingBox(),reset.boundingBox()]);
     assert(primaryBox.width>resetBox.width*1.35&&primaryBox.height>=48&&resetBox.height>=44,"Primary should be visually dominant");
     assert(primaryBox.x>=resetBox.x+resetBox.width-1,"Primary and secondary must align in RTL");
     assert.equal(await go.evaluate(e=>getComputedStyle(e).backgroundImage),"none","Calculate uses solid brand colour, not gradient");
     assert.equal(await reset.evaluate(e=>getComputedStyle(e).backgroundColor),"rgba(0, 0, 0, 0)","Reset must not be a competing filled box");
     assert(geom.every(r=>Math.abs(r.y-geom[0].y)<2&&r.w>=60&&r.h>=44),"Three reachable numeric fields on one row");
     for(const i of [0,1,2]){
      const f=inputs.nth(i);assert.equal(await f.getAttribute("placeholder"),"۰");assert.equal(await f.inputValue(),"");
      assert.deepEqual(await f.evaluate(e=>{const a=getComputedStyle(e),b=getComputedStyle(e,"::placeholder");return [a.direction,a.textAlign,b.textAlign,a.cursor];}),["ltr","right","right","text"]);
      const contrast=await f.evaluate(e=>{
       const style=getComputedStyle(e);
       const rgb=v=>v.match(/[\d.]+/g).slice(0,3).map(Number);
       const lum=c=>c.map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
       const a=lum(rgb(style.color)),b=lum(rgb(style.backgroundColor));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      });
      assert(contrast>=4.5,"Input digits must be readable");
     }
    }
    await inputs.nth(0).fill("۱۲");await inputs.nth(1).fill("۳");await inputs.nth(2).fill("۵");
    if(label==="after")await inputs.nth(2).press("Enter");else await go.click();
    await page.waitForFunction(()=>document.querySelector("[data-result]").textContent.includes("۵۵"));
    assert.match(await result.innerText(),/۵۵٪/);
    await page.screenshot({path:resolve(out,label+"-"+name+"-result.png"),fullPage:true,animations:"disabled"});
    if(label==="after"){
     assert.equal(await form.locator("[data-percent]").innerText(),"۵۵٪");
     assert.equal(await form.locator("[data-total]").innerText(),"۲۰");
     await inputs.nth(0).fill("abc");await go.click();
     assert.equal(await error.isVisible(),true);assert.equal(await inputs.nth(0).getAttribute("aria-invalid"),"true");
     assert.equal(await inputs.nth(0).evaluate(e=>e===document.activeElement),true);
     assert.equal(await inputs.nth(0).getAttribute("aria-describedby"),"exam-percent-error");
     await inputs.nth(0).fill("۱۲");assert.equal(await error.isVisible(),false);assert.equal(await inputs.nth(0).getAttribute("aria-invalid"),null);
     await form.getByRole("button",{name:"پاک کردن"}).click();
     for(const i of [0,1,2])assert.equal(await inputs.nth(i).inputValue(),"");
     assert.equal(await result.innerText(),"");
     assert.equal(await form.locator("[data-percent]").innerText(),"—٪");
     assert.equal(await form.locator("[data-total]").innerText(),"—");
     await go.click();assert.equal(await error.isVisible(),true);assert.match(await error.innerText(),/مجموع سؤال/);
     await inputs.nth(1).fill("۳");await go.click();
     const negative=await result.innerText();assert.match(negative,/[-−]۳۳٫۳/);assert.match(negative,/۳٪/);
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
     assert.equal(apiRequests,0);
    }
    results.push({label,name,geom,apiRequests,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)});
   }finally{await context.close();}
  }
}
}finally{await browser.close();}
await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));console.log("Calculator UX verified",JSON.stringify(results));
