import assert from "node:assert/strict";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve("dist"),out=resolve("build/ux-approved-accessibility/auth");
await mkdir(out,{recursive:true});
const origin="https://ux-approved-auth-fixture.invalid";
const types={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const api={
 "/api/offers":[{tier:"base",amount:1990000,firstMonth:1190000,days:30},{tier:"smart",amount:2490000,firstMonth:1790000,days:30},{tier:"all",amount:3490000,firstMonth:2690000,days:30}],
 "/api/coaches":[{uid:"000000000000000000000001",name:"مشاور نمونه یک",bio:"متن آزمایشی مشاور رشته تجربی"}],
 "/api/auth/features":{emailVerification:true,phoneVerification:true},
 "/api/purchase-v2/public":{available:false},
 "/api/bridge":{enabled:false},"/api/bridge/status":{enabled:false},
 "/api/auth/me":{user:null}
};
const scenarios=[["signup","/#/signup"],["signup-email","/#/signup"],["login","/#/login"],["reset","/#/login"]];
const browser=await chromium.launch(),results=[];
async function run(name,path,width,height,theme,readable) {
 const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",colorScheme:theme==="dark"?"dark":"light"});
 const errors=[],writes=[],unknown=[];
 try{
 await context.addInitScript(({theme,readable})=>{localStorage.setItem("consult.theme",theme);localStorage.setItem("consult.readable",String(readable))},{theme,readable});
 await context.route("**/*",async route=>{
  const u=new URL(route.request().url()),method=route.request().method();
  if(u.origin!==origin)return route.abort();
  const json=(value,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
  if(method!=="GET"){writes.push(method+" "+u.pathname);return json({error:"Read-only fixture"},409);}
  if(u.pathname.startsWith("/api/")){
   if(Object.hasOwn(api,u.pathname))return json(api[u.pathname]);
   unknown.push(u.pathname);return json({error:"fixture not mapped"},404);
  }
  const f=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
  if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();
  const bytes=await readFile(f).catch(()=>null);
  return bytes?route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
 });
 const page=await context.newPage();page.on("pageerror",e=>errors.push(String(e)));
 await page.goto(origin+path,{waitUntil:"load"});
 await page.locator(".av-shell").waitFor({state:"visible",timeout:5000});
 if(name==="signup"||name==="signup-email"){
   await page.locator("#av-signup-phone").waitFor({state:"visible",timeout:5000});
   if(name==="signup-email"){await page.locator("[data-action=use-email]").click();await page.locator("#av-signup-email").waitFor({state:"visible",timeout:5000});}
 }
 if(name==="reset"){await page.locator("[data-action=forgot]").click();await page.locator("#av-reset-email").waitFor({state:"visible",timeout:5000});}
 await page.evaluate(()=>document.fonts.ready);
 const current=await page.evaluate(()=>{
  const els=[...document.querySelectorAll(".av-shell .av-label,.av-shell .av-control input")].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility==="visible");
  return {root:parseFloat(getComputedStyle(document.documentElement).fontSize),docWidth:document.documentElement.scrollWidth,width:innerWidth,readable:document.documentElement.classList.contains("readable"),dark:document.documentElement.classList.contains("dark"),items:els.map(e=>{
   const r=e.getBoundingClientRect(),s=getComputedStyle(e);
   const item={tag:e.tagName,text:(e.textContent||e.placeholder||"").trim(),fontSize:parseFloat(s.fontSize),w:r.width,h:r.height,x:r.x,y:r.y,clientWidth:e.clientWidth,scrollWidth:e.scrollWidth};
   if(e.tagName==="INPUT"){const p=getComputedStyle(e,"::placeholder"),c=document.createElement("canvas").getContext("2d");c.font=[p.fontWeight,p.fontSize,p.fontFamily].join(" ");item.placeholderWidth=c.measureText(e.placeholder).width;item.available=e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight);}
   return item;
  })};
 });
 assert.equal(current.readable,readable,"actual preference");assert.equal(current.dark,theme==="dark","actual theme");
 assert.ok(current.items.some(i=>i.tag==="INPUT")&&current.items.some(i=>i.tag!=="INPUT"),"actual form inputs and labels");
 assert.ok(current.docWidth<=width+1,"document overflow");
 for(const a of current.items){assert.ok(a.x>=-.5&&a.x+a.w<=width+.5,"form bounds");assert.ok((a.placeholderWidth??0)<=(a.available??1)+1,"placeholder clipping");assert.ok(a.scrollWidth<=a.clientWidth+1,"internal clipping");}
 assert.deepEqual(errors,[],"no JS errors");assert.deepEqual(writes,[],"no mutations");
 const image=name+"-"+theme+"-"+width+"-"+(readable?"readable":"normal")+".png";
 await page.screenshot({path:resolve(out,image),animations:"disabled"});
 return {...current,image,unknown};
 }finally{await context.close();}
}
try{
 for(const theme of ["light","dark"])for(const [name,path] of scenarios)for(const [width,height] of [[320,720],[390,844],[1366,900]]){
  const normal=await run(name,path,width,height,theme,false),readable=await run(name,path,width,height,theme,true);
  assert.ok(Math.abs(readable.root/normal.root-1.15)<.01,"existing 115% root scale");
  assert.equal(readable.items.length,normal.items.length,"same form");
  for(let i=0;i<normal.items.length;i++){
   const a=normal.items[i],b=readable.items[i];
   assert.equal(a.text,b.text,"same text");
   assert.equal(a.tag,b.tag,"same control");
   assert.ok(b.fontSize>=a.fontSize*1.13,name+" readable enlargement: "+JSON.stringify({a,b}));
   assert.ok(Math.abs(b.fontSize-readable.root*(b.tag==="INPUT"?1:(width<=760?.8125:.78125)))<.12,"actual approved rem size");
   if(b.tag==="INPUT"){assert.ok(Math.abs(b.w-a.w)<1&&Math.abs(b.h-a.h)<1,"input dimensions preserved");}
   else{assert.ok(Math.abs(a.fontSize-(width<=760?13:12.5))<.1,"default label remains baseline");}
  }
  results.push({id:"UX-500",name,width,height,theme,normal,readable,accepted:true});
  console.log("UX-500",theme,name,width,normal.items.map(i=>i.fontSize),readable.items.map(i=>i.fontSize));
 }
}finally{await browser.close();await writeFile(resolve(out,"measurements.json"),JSON.stringify(results,null,2));}
assert.equal(results.length,24);
console.log("UX-500 24 normal/readable comparisons passed.");
