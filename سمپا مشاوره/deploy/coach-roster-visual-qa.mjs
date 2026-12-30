// Browser check of the actual generated app. All data and routes are local fixtures.
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import { resolve,relative,extname,sep } from "node:path";
import { createRequire } from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve("build/coach-roster-qa");
await mkdir(out,{recursive:true});
const origin="https://roster-fixture.invalid";
const types={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const fixtureRoster=Array.from({length:5},(_,i)=>({uid:String(i+1).padStart(24,"0"),name:"مشاور نمونه "+(i+1),bio:"متن قدیمی تکراری "+(i+1),...(i===0?{publicProfile:{fields:["ریاضی","تجربی"],education:"تحصیلات نمونه",rank:1234,rankContext:"آزمون نمونه",followUp:"پیگیری نمونه",photoPath:"/coaches/missing-fixture.webp",approvedAt:"2026-12-25T00:00:00Z"}}:{})}));
const ownerRoster=process.env.OWNER_ROSTER_QA==="1";
const names=["آرمین کهندل","پرهام حاجی آقا","سینا پیرزاد","مهدیس مالکی","سارا اصولی"];
const roster=ownerRoster?await (async()=>{
 const {rosterPublicationCandidates}=await import("../coachRosterPublication.ts");
 const {APPROVED_ROSTER_UIDS}=await import("../coachRosterPublication.ts");
 const rows=names.map(name=>({name,uid:APPROVED_ROSTER_UIDS[name],active:true}));
 return rosterPublicationCandidates(rows,new Set(rows.map(r=>r.uid)),"2026-12-28T13:50:00Z").map(({uid,name,profile})=>({uid,name,profile}));
})():fixtureRoster;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
const evidence=[];
try{
 for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]]){
  const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});
  try{
   await context.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin||route.request().method()!=="GET")return route.abort();
    if(url.pathname==="/api/coaches")return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(roster)});
    if(url.pathname==="/api/purchase-v2/public")return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({available:true})});
    if(url.pathname.startsWith("/api/"))return route.fulfill({status:503,contentType:"application/json",body:"{}"});
    const p=resolve(root,url.pathname==="/"? "index.html": "."+decodeURIComponent(url.pathname));
    if(relative(root,p).startsWith(".."+sep)||p===root)return route.abort();
    const bytes=await readFile(p).catch(()=>null);
    if(!bytes)return route.fulfill({status:404,body:"not found"});
    return route.fulfill({status:200,contentType:types[extname(p)]||"application/octet-stream",body:bytes});
   });
   const page=await context.newPage();
   await page.goto(origin+(name==="phone"?"/#coaches":"/coaches.html"),{waitUntil:"load"});
   await page.waitForURL(origin+"/coaches.html");
   const cards=page.locator(".sp-coach");
   await cards.first().waitFor({state:"visible"});
   assert.equal(await cards.count(),5);
   assert.equal(await page.locator("#coaches .sp-sec-head p").innerText(),"اینجا درباره مشاورات اطلاعات کسب کن!");
   await page.evaluate(()=>document.fonts.ready);
   await cards.first().scrollIntoViewIfNeeded();
   const geometry=await cards.evaluateAll(xs=>xs.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};}));
   if(name==="desktop")assert(geometry.every(r=>Math.abs(r.y-geometry[0].y)<3&&Math.abs(r.h-geometry[0].h)<3),"Five desktop cards should share a row and height");
   assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)),"Roster overflow on "+name);
   assert.doesNotMatch(await page.locator(".sp-coaches").innerText(),/متن قدیمی تکراری|پیگیری نمونه|سلام، من مهدیس هستم|سلام! من دانشجوی دندان‌پزشکی/);
   assert.equal(await page.locator(".sp-coach-details small:not(.sp-coach-rank)").count(),0);
   if(!ownerRoster)assert.match(await cards.first().innerText(),/رتبه/);
   if(ownerRoster){
    assert.equal(await page.locator(".sp-coach-avatar img").count(),5);
    for(const card of await cards.all()){await card.scrollIntoViewIfNeeded();await card.locator("img").evaluate(img=>img.decode());}
    for(let i=0;i<names.length;i++){
     const card=cards.filter({has:page.getByRole("heading",{name:names[i],exact:true})});
     assert.equal(await card.count(),1);
     assert.match(await card.locator(".sp-coach-name").innerText(),i===0?/دانشجوی فقه و حقوق تهران/:/دانشجوی دندان‌پزشکی (?:دانشگاه علوم پزشکی )?ارومیه/);
     assert.equal(await card.locator("img").getAttribute("src"),roster[i].profile.photoPath);
     assert.equal(await card.getByRole("button",{name:"انتخاب مشاور",exact:true}).count(),0);
     const introduction=card.getByRole("link",{name:"معرفی مشاوران: "+names[i],exact:true});
     assert.equal(await introduction.count(),1);
     assert.equal(await introduction.getAttribute("href"),"/coach/"+roster[i].uid);
     assert.ok((await introduction.getAttribute("class")).includes("sp-btn-primary"));
     assert.equal(await card.locator("a.sp-btn").count(),1);
     assert.equal(await card.locator(".sp-coach-details").count(),roster[i].profile.rank?1:0);
     if(roster[i].profile.rank)assert.match(await card.locator(".sp-coach-rank").innerText(),/رتبه/);
     assert.ok((await introduction.boundingBox()).height>=44);
    }
    assert.doesNotMatch(await page.locator(".sp-coaches").innerText(),/مشاور تحصیلی|ثبت ترجیح مشاور/);
   }else{
    assert.match(await cards.last().innerText(),/مشاور تحصیلی/);
    await page.locator(".sp-coach-avatar img[hidden]").waitFor({state:"attached"});
   }
   await page.locator("#coaches").screenshot({path:resolve(out,name+"-roster.png"),animations:"disabled"});
   await page.goto(origin+"/about.html",{waitUntil:"load"});
   assert.equal(await page.locator(".reading-support-contact a").count(),1);
   const ordered=await page.evaluate(()=>document.querySelector(".reading-support").compareDocumentPosition(document.querySelector(".reading-contents"))&Node.DOCUMENT_POSITION_FOLLOWING);
   assert(ordered,"Support card must precede article table of contents");
   assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)),"Support overflow on "+name);
   await page.screenshot({path:resolve(out,name+"-support.png"),animations:"disabled"});
   evidence.push({name,geometry,supportBeforeContents:true,approvedOnly:true,overflow:false});
  }finally{await context.close();}
 }
}finally{await browser.close();}
await writeFile(resolve(out,"evidence.json"),JSON.stringify(evidence,null,2));
console.log("Roster and support visuals verified at four viewports on local synthetic fixtures.");
