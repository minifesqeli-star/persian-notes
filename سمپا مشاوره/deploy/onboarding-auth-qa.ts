import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve("dist"),out=resolve("build/intake-auth-qa"),origin="https://intake-auth-fixture.invalid";
const types:Record<string,string>={".html":"text/html",".css":"text/css",".js":"application/javascript",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".woff2":"font/woff2",".ttf":"font/ttf"};
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 for(const width of [320,390,1366])for(const deferred of [false,true]){
  const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});let sent:any;
  try{
   await context.route("**/*",async(route:any)=>{
    const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();
    const json=(body:any,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(body)});
    if(u.pathname==="/api/auth/features")return json({phoneVerification:true,emailVerification:true,...(deferred?{consultDeferredName:true}:{})});
    if(u.pathname==="/api/auth/phone/start")return json({});
    if(u.pathname==="/api/auth/phone/confirm")return json({phoneProof:"synthetic-phone-proof"});
    if(u.pathname==="/api/auth/register"){sent=route.request().postDataJSON();return json({error:"Fixture: submit intercepted"},409);}
    if(u.pathname.startsWith("/api/"))return json({});
    const file=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
    if(file===root||relative(root,file).startsWith(".."+sep))return route.abort();
    const bytes=await readFile(file).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(file)]||"application/octet-stream",body:bytes}):route.fulfill({status:404});
   });
   const p=await context.newPage();await p.goto(origin+"/#/signup",{waitUntil:"load"});
   const contact=p.locator("#av-signup-phone");await contact.waitFor();await contact.fill("09120000000");await p.locator(".av-form button[type=submit]").click();
   await p.locator(".av-otp input").first().waitFor();await p.locator(".av-otp input").first().fill("123456");await p.locator("#av-signup-password").waitFor();
   assert.equal(await p.locator("#av-signup-name").count(),deferred?0:1);
   if(!deferred)await p.locator("#av-signup-name").fill("کاربر نمونه");
   await p.locator("#av-signup-password").fill("fixture-pass123");await p.locator("#av-signup-confirm").fill("fixture-pass123");
   await p.evaluate(()=>document.fonts.ready);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
   await p.screenshot({path:resolve(out,(deferred?"deferred":"legacy")+"-"+width+".png"),animations:"disabled",fullPage:true});
   await p.locator(".av-form button[type=submit]").click();await p.getByText("Fixture: submit intercepted").waitFor();
   assert.equal(sent.phoneProof,"synthetic-phone-proof");assert.equal(sent.acceptTerms,true);
   if(deferred){assert.equal(sent.deferName,true);assert.equal(sent.name,undefined);}else {assert.equal(sent.name,"کاربر نمونه");assert.equal(sent.deferName,undefined);}
   console.log("PASS auth",width,deferred?"deferred":"legacy");
  }finally{await context.close();}
 }
}finally{await browser.close();}
