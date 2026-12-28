/* Real compiled React homepage. All network traffic is intercepted, all offers
 * and coaches fictitious. Baseline is optional exact built source directory. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import { resolve,relative,extname,sep } from "node:path";
import { createRequire } from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const candidate=resolve(process.argv[2]||"dist"),baseline=process.argv[3]&&resolve(process.argv[3]),out=resolve("build/home-page-qa");
await mkdir(out,{recursive:true});
const origin="https://home-ux-fixture.invalid",
 types={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const offers=[{tier:"base",amount:1990000,days:30,firstMonth:1190000},{tier:"smart",amount:2490000,days:30,firstMonth:1790000},{tier:"all",amount:3490000,days:30,firstMonth:2690000}];
const coaches=Array.from({length:5},(_,i)=>({uid:String(i+1).padStart(24,"0"),name:"مشاور نمونه "+(i+1)}));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined}),results=[];
try{
 for(const [label,root] of [...(baseline?[["before",baseline]]:[]),["after",candidate]]){
  for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]]){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});let offerQueries=0, coachQueries=0;
   try{
    await context.route("**/*",async route=>{
     const u=new URL(route.request().url());if(u.origin!==origin||route.request().method()!=="GET")return route.abort();
     const json=(data,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(data)});
     if(label==="after" && u.pathname==="/api/purchase-v2/public" && name!=="compact"){
      return json({available:name==="phone"});
     }
     if(u.pathname==="/api/offers"){offerQueries++;return json(offers);}
     if(u.pathname==="/api/coaches"){ coachQueries++;return json(coaches); }
     if(u.pathname.startsWith("/api/"))return json({},503);
     const f=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
     if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();
     const content=await readFile(f).catch(()=>null);
     if(!content)return route.fulfill({status:404,body:"not found"});
     return route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:content});
    });
    const page=await context.newPage();await page.goto(origin+"/",{waitUntil:"load"});
    const plan=page.getByRole("button",{name:"انتخاب طرح",exact:true}).first();await plan.waitFor({state:"visible"});
    await page.evaluate(()=>document.fonts.ready);
    const hero=page.locator(label==="after"?".sp-intro":".sp-intro, .sp-hero"),stage=page.locator(".sp-desk-stage"),detail=page.locator(".sp-hero .sp-w-trackbody");
    const geometry=await hero.boundingBox();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:resolve(out,label+"-"+name+"-full.png"),fullPage:true,animations:"disabled"});
    await hero.screenshot({path:resolve(out,label+"-"+name+"-hero.png"),animations:"disabled"});
    await page.locator("#plans").screenshot({path:resolve(out,label+"-"+name+"-plans.png"),animations:"disabled"});
    if(label==="after"){
     assert.equal(offerQueries,1);
     assert.equal(coachQueries,0);
     assert.equal(await page.locator(".sp-desk-stage, #coaches, #services, #faq, .sp-showcase-frame").count(),0);
     const image=hero.locator(".sp-intro-art img");
     await image.evaluate(img=>img.decode());
     const source=await image.evaluate(img=>img.currentSrc);
     assert(source.endsWith("/study-hero-titles-560.webp"),"1x viewport should only request the compact hero");
     const graphic=await image.boundingBox(), copy=await hero.locator(".sp-intro-copy").boundingBox();
     if(width<=760) assert(graphic.y+graphic.height<=copy.y,"Art overlaps mobile copy");
     else assert(graphic.x+graphic.width<=copy.x,"Art overlaps RTL copy");
     assert(geometry.y+geometry.height<=height,"Hero actions must fit the first screen");
     for(const id of ["week-heading","plans"]){
      await hero.locator('a[href="#'+id+'"]').click();
      await page.waitForFunction(target=>{
       const y=document.getElementById(target).getBoundingClientRect().top;
       return y>=document.getElementById("site-header").getBoundingClientRect().bottom && y<innerHeight/3;
      },id);
     }
     assert.equal(await page.locator("#plans .sp-first-price").count(),3);
     assert.equal(await page.locator("#plans .sp-renew").count(),3);
     const cards=page.locator(".sp-plan");
     const mobile=width<=760;
     assert.equal(await page.locator(".sp-plan-info:visible").count(), mobile?1:3);
     if(mobile){
      for(const index of [0,2,1]){
       const button=cards.nth(index).locator(".sp-plan-toggle");
       await button.click();
       assert.equal(await button.getAttribute("aria-expanded"),"true");
       assert.equal(await cards.nth(index).locator(".sp-plan-actions button").isVisible(),true);
       assert.equal(await page.locator(".sp-plan-info:visible").count(),1);
      }
     }
     await plan.click();const dialog=page.locator("dialog[open]");await dialog.waitFor();
     assert.equal(await dialog.locator(".sp-co-preview-info").count(),0);
     assert.equal(await dialog.locator("form,input,select").count(),0);
     assert.match(await dialog.locator(".sp-co-summary").innerText(),/تومان/);
     assert.match(await dialog.locator(".sp-co-summary").innerText(),/حساب‌های واجد شرایط|تعرفهٔ اعلام‌شده/);
     assert.equal(await dialog.locator(".sp-co-actions button").count(),2);
     assert.match(await dialog.locator(".sp-co-actions").innerText(),/ساخت حساب و ادامه/);
     assert.match(await dialog.locator(".sp-co-actions").innerText(),/حساب دارم؛ وارد شو/);
     assert.doesNotMatch(await dialog.innerText(),/اینجا هیچ سفارشی|پس از تکمیل پرونده و تخصیص مشاور/);
     const buttons=await dialog.locator(".sp-co-actions button").evaluateAll(els=>els.map(e=>e.getBoundingClientRect().toJSON()));
     assert(buttons[1].top-buttons[0].bottom>=11);
     if(width<=1024) {
       const links=await dialog.locator(".sp-co-note a").evaluateAll(els=>els.map(e=>e.getBoundingClientRect().toJSON()));
       assert.equal(links.length,4);
       assert.equal(links[0].top,links[1].top);
       assert.equal(links[2].top,links[3].top);
       assert(links[2].top>=links[0].bottom);
       assert(links.every(link=>link.height>=44 && link.left>=0 && link.right<=width));
     }
     await dialog.screenshot({path:resolve(out,label+"-"+name+"-checkout.png"),animations:"disabled"});
     await page.keyboard.press("Escape");await dialog.waitFor({state:"detached"});
     assert.equal(await plan.evaluate(el=>document.activeElement===el),true);
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
     const guide=page.locator(".sp-start-guide ol");
     assert.match(await guide.innerText(),name==="compact"?/مراحل پنل/:name==="phone"?/پس از تأیید پرداخت/:/بعد از تعیین مشاور/);
     assert.equal(await page.locator(".sp-week-guide li").count(),3);
     await page.locator(".sp-team-invite").scrollIntoViewIfNeeded();
     await page.locator(".sp-team-invite img").evaluate(img=>img.decode());
     const questions=page.locator(".sp-answers summary");
     assert.equal(await questions.count(),3);
     for(const question of await questions.all()){
      await question.press("Enter");
      assert(await question.evaluate(el=>el.parentElement.open));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
      await question.press("Enter");
     }
     await page.locator('.sp-home-end a[href="#plans"]').click();
     await page.waitForFunction(()=> {
      const box = document.getElementById("plans").getBoundingClientRect();
      return box.top>=document.getElementById("site-header").getBoundingClientRect().bottom && box.top<innerHeight/3;
     });
     const footer = page.locator("footer.sp-footer");
     const checkFooter = async () => {
      await footer.scrollIntoViewIfNeeded();
      assert.equal(await footer.locator("nav").count(),2);
      assert(await footer.locator("a").evaluateAll(links=>links.length>0 && links.every(link=>{
       const {left,right,height}=link.getBoundingClientRect();
       return height>=44 && left>=0 && right<=innerWidth;
      })), "Footer links should be on screen and easy to tap");
      const support=footer.locator('a[href="/about.html"]');
      await support.hover();
      assert.equal(await support.evaluate(a=>getComputedStyle(a).textDecorationLine),"none");
      const up=footer.locator('a[href="#page-top"]');
      await up.press("Enter");
      await page.waitForFunction(()=>window.scrollY<=1);
     };
     await checkFooter();
     // Verification remains accessible even when the external logo cannot load.
     assert(await footer.locator(".sp-enamad").isVisible());
     await footer.locator('a[href="/plans.html"]').click();
     await page.waitForURL(origin+"/plans.html");
     await page.evaluate(()=>document.fonts.ready);
     assert.equal(await footer.locator(".sp-enamad img").count(),0);
     await checkFooter();
     await page.goto(origin+"/features.html");
     await page.locator("#services .sp-service-list article").first().waitFor();
     await page.evaluate(()=>document.fonts.ready);
    const service=page.locator("#services");await service.scrollIntoViewIfNeeded();
    await service.screenshot({path:resolve(out,label+"-"+name+"-services.png"),animations:"disabled"});

     assert.equal(await service.locator(".sp-service-list article").count(),6);
     assert(await service.locator(".sp-service-head").evaluate(head=>{
       const bounds=head.getBoundingClientRect();
       return [...head.querySelectorAll("h1,p,a")].every(child=>{
         const box=child.getBoundingClientRect();
         return box.top>=bounds.top && box.bottom<=bounds.bottom;
       });
     }),"Feature headline and demo link must fit inside the banner");
     const item=service.locator(".sp-service-list details").first();
     await item.locator("summary").click();
     await item.locator("p").waitFor();
     await item.locator("summary").click();
     assert.equal(await service.locator(".sp-service-plans dt").count(),3);
     assert.equal(await service.locator('a[href="/student-panel.html"]').count(),1);
     assert.equal(await page.locator("#how li").count(),3);
     assert.equal(await footer.locator(".sp-foot-brand p").count(),0);
     if(width<=1024) {
       const seal = await footer.locator(".sp-enamad").boundingBox();
       const row = await footer.locator(".sp-foot-row").boundingBox();
       assert(seal && row && Math.abs(seal.x+seal.width/2-row.x-row.width/2)<2);
     }
     await page.goto(origin+"/student-panel.html");
     await stage.waitFor();
     await page.evaluate(()=>document.fonts.ready);
     const toggle=page.locator(".sp-hero-preview-toggle");
     if(width<=780){
      assert.equal(await toggle.isVisible(),true);assert.equal(await toggle.getAttribute("aria-expanded"),"false");
      assert.equal(await detail.isVisible(),false);
      const h=await stage.boundingBox();
      await toggle.click();assert.equal(await toggle.getAttribute("aria-expanded"),"true");assert.equal(await detail.isVisible(),true);
      assert((await stage.boundingBox()).height>h.height+100);
      await page.locator(".sp-hero .sp-desk-aside").getByRole("button",{name:"برنامه",exact:true}).click();
      assert.equal(await page.locator(".sp-hero .sp-desk-aside button.active").innerText(),"برنامه");
      await toggle.click();assert.equal(await detail.isVisible(),false);
      assert.equal(await page.locator(".sp-header-login").isVisible(),true);
      const menu=page.locator(".sp-menu-btn");await menu.click();
      assert.equal(await menu.getAttribute("aria-expanded"),"true");
      await page.keyboard.press("Escape");assert.equal(await menu.getAttribute("aria-expanded"),"false");
     }else{assert.equal(await toggle.isVisible(),false);assert.equal(await detail.isVisible(),true);}
     const tabs=page.locator(".sp-showcase-tabs [role=tab]");await tabs.first().scrollIntoViewIfNeeded();await tabs.first().focus();
     await tabs.first().press("ArrowLeft");assert.equal(await tabs.nth(1).getAttribute("aria-selected"),"true");
     await page.goto(origin+"/faq.html");
     await page.locator(".sp-faq-item").first().waitFor();
     const faq=page.locator(".sp-faq-item").first();await faq.locator("summary").click();assert.equal(await faq.evaluate(e=>e.open),true);
     await faq.locator("summary").click();assert.equal(await faq.evaluate(e=>e.open),false);
     assert.equal(offerQueries,1);
     assert.equal(coachQueries,0);
     if(mobile){
      // A partial catalogue still opens a purchasable plan after retry.
      await page.route("**/api/offers",route=>route.fulfill({json:[offers[0]]}));
      await page.route("**/api/offers",route=>route.fulfill({status:503,json:{}}),{times:1});
      await page.locator('.sp-more a[href="/#plans"]').click();
      await page.waitForURL(origin+"/#plans");
      const retry=page.locator(".sp-catalog-alert button");
      await retry.waitFor();
      assert.equal(await page.locator(".sp-plan-actions button").count(),0);
      assert((await page.locator("#plans").boundingBox()).y<150,"Plan anchor must survive rendering");
      await retry.click();
      await page.locator("#info-base button").waitFor();
      assert.equal(await page.locator(".sp-plan-actions button").count(),1);
     }
    }
    if(label==="after") {
     for(const slug of ["student-panel","features","guides","coaches"]) {
       await page.goto(origin+"/"+slug+".html");
       const title=page.locator("main h1").first();
       await title.waitFor();
       await page.evaluate(()=>document.fonts.ready);
       assert(await title.evaluate(h=>{
         const style=getComputedStyle(h);
         return h.getBoundingClientRect().height <= parseFloat(style.lineHeight)+3 &&
           h.scrollWidth<=h.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth+1;
       }),slug+" heading fits "+width);
     }
    }
    results.push({label,name,heroHeight:geometry.height,offerQueries,overflow:false});
   }finally{await context.close();}
  }
 }
}finally{await browser.close();}
await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));console.log("Home UX verified",JSON.stringify(results));
