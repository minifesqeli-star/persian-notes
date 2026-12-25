/* Actual generated plan comparison, no payment or external request. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const candidate=resolve(process.argv[2]||"dist"),baseline=process.argv[3]&&resolve(process.argv[3]);
const out=resolve("build/plans-page-qa");await mkdir(out,{recursive:true});
const origin="https://plans-page-fixture.invalid",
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
    const page=await context.newPage();await page.goto(origin+"/plans.html",{waitUntil:"load"});await page.evaluate(()=>document.fonts.ready);
    const cmp=page.locator(".planCompare"),table=page.getByRole("table").first();
    await table.waitFor();
    assert.equal(await table.getByRole("columnheader").count(),4);
    assert.equal(await table.getByRole("rowheader").count(),7);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    const geom=await cmp.evaluate(el=>({visible:el.clientWidth,scroll:el.scrollWidth,height:el.getBoundingClientRect().height}));
    await page.screenshot({path:resolve(out,label+"-"+name+"-plans.png"),fullPage:true,animations:"disabled"});
    if(label==="after"){
     assert.equal(await page.locator('header a[href="/#plans"]').count(),1);
     assert.equal(await cmp.locator('a[href="/#plans"]').count(),1);
     assert.match(await page.locator("article").innerText(),/هزینهٔ اشتراک جدید برای کل دوره یکجا پرداخت می‌شود/);
     assert.match(await page.locator("article").innerText(),/تمدید خودکار وجود ندارد/);
     assert.equal(await page.getByRole("heading",{name:"همراه پایه",exact:true}).count(),0,"No duplicated plan sections");
     const toc=page.locator("details.reading-contents");assert.equal(await toc.evaluate(e=>e.open),false);
     await toc.locator("summary").focus();await page.keyboard.press("Enter");assert.equal(await toc.evaluate(e=>e.open),true);
     const link=toc.locator("a").first();let hash=await link.getAttribute("href");await link.click();assert.equal(new URL(page.url()).hash,hash);
     const price=cmp.locator('a[href="/#plans"]');assert.equal(await price.evaluate(e=>getComputedStyle(e).cursor),"pointer");
     assert((await price.boundingBox()).height>=44);
     if(width<=670){
      assert(geom.scroll<=geom.visible+1,"Comparison must not require horizontal scrolling");
      const spanWidths=await table.locator("tbody td[colspan]").evaluateAll(els=>els.map(e=>e.getBoundingClientRect().width));
      assert(spanWidths.every(w=>w>=geom.visible-2),"Full-width footer cells must not inherit planner max-width");
      assert.equal(await table.locator("tbody td").first().evaluate(e=>getComputedStyle(e).borderRadius),"0px");
      const rows=await table.locator("tbody tr").evaluateAll(els=>els.map(tr=>Array.from(tr.children).map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};})));
      for(const row of rows.slice(0,5)){
       const [th,...td]=row;
       assert(td.every(e=>Math.abs(e.y-td[0].y)<2),"Three plans must align on same row");
       assert(td.every(e=>e.y>=th.y+th.h-1&&e.x>=0&&e.x+e.w<=width+1));
       assert(td.every(e=>e.w>=70),"Readable plan columns");
      }
     }
    }
    results.push({label,name,...geom,overflow:false});
   }finally{await context.close();}
  }
 }
 if(baseline)assert(results.filter(x=>x.label==="before"&&["phone","compact"].includes(x.name)).every(x=>x.scroll>x.visible),"Baseline must reproduce former horizontal table scroll");
}finally{await browser.close();}
await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));console.log("Plans UX verified",JSON.stringify(results));
