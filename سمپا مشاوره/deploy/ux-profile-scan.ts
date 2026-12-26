/* Actual local Express/Mongo synthetic profile routes, plus compiled baseline
 * landing comparison. All contacts and credentials are generated fixtures. */
import assert from "node:assert/strict";
import {mkdir,readFile,writeFile,cp,rm} from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import mongoose from "mongoose";
import {MongoMemoryServer} from "mongodb-memory-server";
import {reviewedCoachProfile} from "../coachPublicProfile";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve("dist"),baseline=process.argv[2]?resolve(process.argv[2]):null,out=resolve("build/public-coach-profile-qa");
await mkdir(out,{recursive:true});
const mongo=await MongoMemoryServer.create();await mongoose.connect(mongo.getUri());
const {app}=await import("../api/app");const {db}=await import("../api/db");const {User}=await import("../../server/src/models/User.js");
const people=await User.create([
 {name:"مشاور نمونه با نام خانوادگی طولانی",email:"fixture-approved@example.invalid",passwordHash:"synthetic"},
 {name:"مشاور نمونه بدون عکس",email:"fixture-minimal@example.invalid",passwordHash:"synthetic"},
 {name:"معرفی در انتظار تأیید",email:"fixture-draft@example.invalid",passwordHash:"synthetic"},
 {name:"مشاور غیرفعال",email:"fixture-inactive@example.invalid",passwordHash:"synthetic"},
]);
const uid=String(people[0]._id),minimal=String(people[1]._id),draft=String(people[2]._id),inactive=String(people[3]._id);
const approved=reviewedCoachProfile({fields:["تجربی","ریاضی"],education:"دانشجوی رشته نمونه در دانشگاه نمونه",rank:752,rankContext:"آزمون نمونه، سال نمونه",followUp:"پیگیری برنامهٔ هفتگی، بررسی گزارش‌های روزانه و جلسهٔ مرور آزمون.",photoPath:"/coaches/qa-fixture-portrait.jpg"},true,"2026-12-25T00:00:00Z");
const short=reviewedCoachProfile({fields:["انسانی"]},true,"2026-12-25T00:00:00Z");
await db("coaches").insertMany(people.map((u,i)=>({uid:String(u._id),name:u.name,bio:"legacy-only",email:u.email,active:i!==3,capacity:2,publicProfileDraft:approved,...(i!==2?{publicProfile:i===1?short:approved}:{})})));
await mkdir(resolve(root,"coaches"),{recursive:true});await cp(resolve(root,"sampa-consulting.jpg"),resolve(root,"coaches/qa-fixture-portrait.jpg"));
const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.listening?r():server.once("listening",()=>r()));
const addr=server.address();assert.ok(addr&&typeof addr!=="string");const origin="http://127.0.0.1:"+addr.port;
const browser=await chromium.launch(),results:any[]=[],coverage:any[]=[];
async function metrics(page, name,width,theme){return page.evaluate("("+"({name,width,theme})=>{\n const round=n=>Math.round(n*10)/10,rect=el=>{let r=el.getBoundingClientRect();return{x:round(r.x),y:round(r.y),w:round(r.width),h:round(r.height),right:round(r.right),bottom:round(r.bottom)}};\n const visible=e=>{let r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>0&&r.height>0&&c.visibility!=='hidden'&&c.display!=='none'&&Number(c.opacity)>0&&!(e.closest('[inert],[aria-hidden=true]'))};\n const text=e=>(e.innerText||e.getAttribute('aria-label')||e.getAttribute('placeholder')||e.getAttribute('title')||'').trim().slice(0,120);\n const desc=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className.trim()?'.'+e.className.trim().split(/\\s+/).join('.'):'');\n const rgb=x=>{let m=x.match(/rgba?\\(([^)]+)\\)/);if(!m)return null;return m[1].split(/[ ,/]+/).map(Number)};\n const blend=(top,bottom)=>top.slice(0,3).map((v,i)=>v*(top[3]??1)+bottom[i]*(1-(top[3]??1)));\n const lum=x=>x.map(n=>{n/=255;return n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4)}).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);\n const bg=e=>{let parts=[],unknown=false;for(let p=e;p;p=p.parentElement){const c=getComputedStyle(p);if(c.backgroundImage!=='none')unknown=true;const b=rgb(c.backgroundColor);if(b){parts.push(b);if((b[3]??1)===1)break;}}let fill=[255,255,255];for(const b of parts.reverse())fill=blend(b,fill);return{fill,unknown}};\n const contrast=(e,c)=>{let fg=rgb(c),b=bg(e);if(!fg||b.unknown)return null;let f=lum(blend(fg,b.fill)),l=lum(b.fill);return round((Math.max(f,l)+.05)/(Math.min(f,l)+.05))};\n const elements=[...document.querySelectorAll('a[href],button,input,select,textarea,summary,label,h1,h2,h3,h4,p,small,span')].filter(visible);\n const controls=elements.filter(e=>e.matches('a[href],button,input,select,textarea,summary')).map(e=>{let c=getComputedStyle(e),p=getComputedStyle(e,'::placeholder');return{selector:desc(e),text:text(e),rect:rect(e),font:c.fontSize,weight:c.fontWeight,line:c.lineHeight,dir:c.direction,align:c.textAlign,cursor:c.cursor,padding:c.padding,radius:c.borderRadius,contrast:contrast(e,c.color),placeholder:e.getAttribute('placeholder'),placeholderContrast:e.hasAttribute('placeholder')?contrast(e,p.color):null,placeholderColor:p.color,color:c.color,background:c.backgroundColor,disabled:e.disabled??false,tabIndex:e.tabIndex}});\n const leaf=elements.filter(e=>e.matches('h1,h2,h3,h4,p,small,label,span')&&e.children.length===0&&text(e));\n const typography=leaf.map(e=>{let c=getComputedStyle(e),r=rect(e);return{selector:desc(e),text:text(e),rect:r,font:c.fontSize,weight:c.fontWeight,line:c.lineHeight,color:c.color,background:c.backgroundColor,ratio:contrast(e,c.color),overflow:round(e.scrollWidth-e.clientWidth)}});\n const overflowElements=[...document.querySelectorAll('main *,section *,header *,footer *,dialog *,.av-shell *')].filter(e=>visible(e)&&getComputedStyle(e).position!=='fixed').map(e=>({selector:desc(e),text:text(e),rect:rect(e)})).filter(({rect:r})=>r.x<-1||r.right>innerWidth+1).slice(0,30);\n const counts={};for(const e of elements){const c=getComputedStyle(e);for(const [k,v] of Object.entries({font:c.fontSize,line:c.lineHeight,radius:c.borderRadius,gap:c.gap,padding:c.padding,transition:c.transitionDuration,shadow:c.boxShadow,color:c.color})){counts[k]??={};counts[k][v]=(counts[k][v]||0)+1;}}\n return {name,width,height:innerHeight,theme,dir:document.documentElement.dir,scrollWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,controls,typography:typography.filter(t=>t.ratio!==null&&t.ratio<4.5||t.overflow>1||parseFloat(t.font)<12).slice(0,80),overflowElements,counts};\n }"+")("+JSON.stringify({name,width,theme})+")")}

const mime:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf",".json":"application/json"};
try{
 for(const [name,width,height] of [320,360,375,390,414,430,768,820,1024,1280,1366,1440,1920,2560].map(w=>[String(w),w,w<480?844:w<900?1180:w<1600?900:1080] as const)){
  for(const variant of [390,1366].includes(width)?["after-light","after-dark"]:["after-light"]){
    const before=variant==="before",dark=variant==="after-dark",context=await browser.newContext({viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"});const errors:string[]=[],writes:string[]=[];
    try{
      await context.addInitScript((dark:boolean)=>localStorage.setItem("consult.theme",dark?"dark":"light"),dark);
      await context.route("**/*",async(route:any)=>{const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();if(route.request().method()!=="GET"){writes.push(u.pathname);return route.abort();}
        if(!before||u.pathname.startsWith("/api/")||u.pathname.startsWith("/coaches/"))return route.continue();
        const file=resolve(baseline!,"."+ (u.pathname==="/"?"/index.html":decodeURIComponent(u.pathname)));if(relative(baseline!,file).startsWith(".."+sep))return route.abort();
        const data=await readFile(file).catch(()=>null);return data?route.fulfill({status:200,contentType:mime[extname(file)]||"application/octet-stream",body:data}):route.fulfill({status:404,body:"not found"});
      });
      const page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));await page.goto(origin+"/#coaches",{waitUntil:"load"});const roster=page.locator("#coaches");await roster.locator(".sp-coach").first().waitFor();await roster.scrollIntoViewIfNeeded();await page.evaluate(()=>document.fonts.ready);
      coverage.push(await metrics(page,"public-coach-roster",width,variant));
      const selected=roster.locator(".sp-coach").filter({hasText:people[0].name});const links=selected.locator('a[href="/coach/'+uid+'"]');
      if(before){assert.equal(await links.count(),0);results.push({variant,name,roster:true,profile:false});continue;}
      assert.equal(await links.count(),1);assert.equal(await roster.locator('a[href="/coach/'+minimal+'"]').count(),1);assert.equal(await roster.locator('a[href="/coach/'+draft+'"]').count(),0);assert.equal(await roster.locator('a[href="/coach/'+inactive+'"]').count(),0);
      await links.click();await page.waitForURL(origin+"/coach/"+uid);await page.locator(".pc-profile").waitFor();await page.evaluate(()=>document.fonts.ready);
      assert.equal(await page.locator("h1").innerText(),people[0].name);assert.equal(await page.locator(".pc-fields li").count(),2);assert.match(await page.locator(".pc-facts").innerText(),/۷۵۲/);assert.match(await page.locator(".pc-follow").innerText(),/گزارش‌های روزانه/);await page.locator(".pc-photo").evaluate((img:HTMLImageElement)=>img.decode());assert.ok(await page.locator(".pc-photo").evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0));assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex, follow");assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"),"https://sampastudy.ir/coach/"+uid);
      assert.equal(await page.evaluate(()=>document.documentElement.classList.contains("dark")),dark);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));const boxes=await page.locator(".pc-profile,.pc-request,.pc-identity,.pc-portrait,.pc-identity-body,.pc-primary,.pc-secondary").evaluateAll((els:HTMLElement[])=>els.map(el=>{const r=el.getBoundingClientRect();return {class:el.className,x:r.x,right:r.right,w:r.width,h:r.height,overflow:el.scrollWidth-el.clientWidth};}));assert.ok(boxes.every((r:any)=>r.x>=-1&&r.right<=width+1&&r.overflow<=2),JSON.stringify(boxes));assert.ok(boxes.filter((r:any)=>r.class==="pc-primary"||r.class==="pc-secondary").every((r:any)=>r.h>=44));
      coverage.push(await metrics(page,"public-coach",width,variant));if([320,390,820,1366,2560].includes(width))await page.screenshot({path:resolve(out,variant+"-"+name+"-02-profile.jpg"),type:"jpeg",quality:80,fullPage:true,animations:"disabled"});
      await page.goto(origin+"/coach/"+minimal);await page.locator(".pc-profile").waitFor();assert.equal(await page.locator(".pc-photo,.pc-facts,.pc-follow").count(),0);assert.equal(await page.locator(".pc-fields li").count(),1);coverage.push(await metrics(page,"public-coach-minimal",width,variant));
      const hidden=await page.goto(origin+"/coach/"+draft);assert.equal(hidden.status(),404);assert.equal(await page.locator(".pc-profile,.pc-primary[href*='coach=']").count(),0);coverage.push(await metrics(page,"public-coach-notfound",width,variant));
      if(name==="desktop"&&!dark){await page.goto(origin+"/coach/"+uid);await page.locator(".pc-primary").click();await page.waitForFunction((id:string)=>sessionStorage.getItem("preferred")===id,uid);assert.match(page.url(),/coach=/);}
      assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);results.push({variant,name,boxes,profile:true});
      console.log("PUBLIC COACH PROFILE PASS",variant,name);
    }finally{await context.close();}
  }
 }
 const sitemap=await readFile(resolve(root,"sitemap.xml"),"utf8");assert.doesNotMatch(sitemap,/\/coach\//);
 await db("coaches").updateOne({uid},{$unset:{publicProfile:""}});
 const revoked=await fetch(origin+"/coach/"+uid);assert.equal(revoked.status,404);assert.match(revoked.headers.get("cache-control")||"",/no-store/);
}finally{await browser.close();await new Promise<void>((r,j)=>server.close(e=>e?j(e):r()));await mongoose.disconnect();await mongo.stop();await rm(resolve(root,"coaches/qa-fixture-portrait.jpg"),{force:true});await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));await writeFile(resolve(out,"coverage.json"),JSON.stringify({base:"4959c3abb434e8afeb11b29d634e48378cfc8537",scope:"Actual local Express/Mongo, synthetic reviewed advisor fixtures, no real account",coverage},null,2));}
