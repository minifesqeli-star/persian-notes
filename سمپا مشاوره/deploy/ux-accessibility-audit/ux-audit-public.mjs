import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,relative,extname,sep} from 'node:path';
import {domMetrics,ax,keyboard,motion,measureTextResize,auditCapture} from './ux-audit-measure.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const root=resolve(process.argv[2]||'dist');
const out=resolve(process.env.AUDIT_OUT||'build/ux-accessibility');
const origin='https://audit-sampa.invalid';
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf'};
await mkdir(out,{recursive:true});
export async function installLocalRoutes(context,{role='public',data}={}){
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url()),method=route.request().method();
  if(u.origin!==origin)return route.abort();
  if(u.pathname.startsWith('/api/')){
   const json=(value,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(value)});
   if(u.pathname==='/api/auth/features'&&method==='GET')return json({phoneVerification:true,emailVerification:true});
   if(u.pathname==='/api/auth/phone/start'&&method==='POST'&&route.request().postDataJSON()?.phone==='09120000000')return json({ok:true});
   if(role!=='public'&&data) {const v=data(u.pathname,method);if(v!==undefined)return json(v);}
   return json({error:'در حال بررسی محیط مصنوعی؛ دسترسی ارائه‌دهنده غیرفعال است.'},503);
  }
  if(method!=='GET')return route.abort();
  const p=resolve(root,u.pathname==='/'?'index.html':'.'+decodeURIComponent(u.pathname));
  const rel=relative(root,p);if(!rel||rel.startsWith('..'+sep))return route.abort();
  const bytes=await readFile(p).catch(()=>null);
  return bytes?route.fulfill({status:200,contentType:types[extname(p)]||'application/octet-stream',body:bytes}):route.fulfill({status:404,body:'Not found'});
 });
}
const sizes=els.map(e=>({e,size:parseFloat(getComputedStyle(e).fontSize)}));
  for(const {e,size} of sizes){e.setAttribute('data-audit-previous-style',e.getAttribute('style')||'');e.style.setProperty('font-size',(size*2)+'px','important')}
 });const after=await page.evaluate(domMetrics);await page.evaluate(()=>{for(const e of document.querySelectorAll('[data-audit-previous-style]')){e.setAttribute('style',e.getAttribute('data-audit-previous-style'));e.removeAttribute('data-audit-previous-style')}});
 return {before:{scrollWidth:before.scrollWidth,clippings:before.clippings},after:{scrollWidth:after.scrollWidth,clippings:after.clippings},method:'temporary computed 2x font size stress, not actual browser zoom'};
}
const sizes=[320,360,375,390,414,430,768,820,1024,1280,1366,1440,1920,2560];
const routes=['/','/#/signup','/#/login','/#/reset','/plans.html','/consulting.html','/terms.html','/privacy.html','/guides.html','/exam-analysis.html','/study-plan.html','/daily-study.html'];
const b=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
const results=[];
for(const route of routes){
 const widths=['/','/#/signup','/#/login'].includes(route)?sizes:[320,390,1366];
 for(const width of widths){
  const height=width<500?844:width<1024?1180:900;
  const c=await b.newContext({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
  try{await installLocalRoutes(c);const page=await c.newPage();await page.goto(origin+route,{waitUntil:'load'});await page.locator('body').waitFor();await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(180);
   const m=await page.evaluate(domMetrics);const a=await ax(page);
   const row={route,viewport:{width,height},theme:'light',scenario:'public inert API fixture',...m,ax:a,actualTitle:await page.title()};
   if([320,390,1366].includes(width)&&['/','/#/signup','/#/login','/plans.html'].includes(route)){row.keyboard=await keyboard(page,22);row.motionReduce=await motion(page);await page.emulateMedia({reducedMotion:'no-preference'});row.motionStandard=await motion(page);await page.emulateMedia({reducedMotion:'reduce'});row.textResize=await measureTextResize(page)}
   if([390,1366].includes(width))await auditCapture(page,{path:route.replace(/[^a-zA-Z0-9]+/g,'-')+'-'+width+'.png'});results.push(row);await writeFile(resolve(out,'public-measurements.json'),JSON.stringify(results,null,2));
  }catch(e){results.push({route,width,error:String(e)});}finally{await c.close()}
 }
}
await b.close();await writeFile(resolve(out,'public-measurements.json'),JSON.stringify(results,null,2));
console.log(JSON.stringify({rows:results.length,errors:results.filter(x=>x.error),contrastRows:results.filter(x=>x.contrasts?.length).length,overflow:results.filter(x=>x.scrollWidth>x.width+1).map(x=>[x.route,x.width,x.scrollWidth]),nameless:results.filter(x=>x.ax?.nameless.length).map(x=>[x.route,x.width,x.ax.nameless.length])},null,2));
