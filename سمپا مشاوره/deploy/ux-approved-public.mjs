// Persistent, actual-product acceptance of UX-001–009; no transient CSS.
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,relative,extname,sep} from 'node:path';
import {createRequire} from 'node:module';
import {samplePhone, sampleEmail, signupFixtureResponse} from './signupVisualFixture.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve('dist'),out=resolve('build/ux-approved-public');await mkdir(out,{recursive:true});
const origin='https://sampa-ux-fixture.invalid';
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.json':'application/json'};
const offers=[{tier:'base',amount:1990000,firstMonth:1190000,days:30},{tier:'smart',amount:2490000,firstMonth:1790000,days:30},{tier:'all',amount:3490000,firstMonth:2690000,days:30}];
const widths=[320,360,375,390,414,430,768,820,1024,1280,1366,1440,1920,2560];
const heights=w=>w<480?844:w<900?1180:w<1600?900:1080;
const staticPages=['plans.html','consulting.html','about.html','terms.html','privacy.html','guides.html','math-books.html','study-plan.html','daily-study.html','exam-analysis.html','parent-checklist.html','exam-percentage.html','offline.html'];
const browser=await chromium.launch();const coverage=[];
async function local(context, gate=false){
 await context.route('**/*',async route=>{
 const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
 const json=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 if(u.pathname.startsWith('/api/')){
 if(u.pathname==='/api/offers')return json(offers);if(u.pathname==='/api/coaches')return json([{uid:'111111111111111111111111',name:'مشاور نمونه با نام خانوادگی طولانی',bio:''},{uid:'222222222222222222222222',name:'مشاور نمونه دوم',bio:''}]);
 if(u.pathname==='/api/purchase-v2/public')return json({available:gate});
 if(u.pathname==='/api/auth/features')return json({phoneVerification:true,emailVerification:true});
 let body;try{body=route.request().postDataJSON()}catch{};const result=signupFixtureResponse(method,u.pathname,body);return json(result.body,result.status);
 }
 if(method!=='GET')return route.abort();
 const file=resolve(root,u.pathname==='/'?'index.html':'.'+decodeURIComponent(u.pathname));
 if(file===root||relative(root,file).startsWith('..'+sep))return route.abort();const bytes=await readFile(file).catch(()=>null);
 return bytes?route.fulfill({status:200,contentType:types[extname(file)]||'application/octet-stream',body:bytes}):route.fulfill({status:404,body:'not found'});
 });
}
async function metrics(page, name, width,theme){
 return page.evaluate(({name,width,theme})=>{
 const round=n=>Math.round(n*10)/10,rect=el=>{let r=el.getBoundingClientRect();return{x:round(r.x),y:round(r.y),w:round(r.width),h:round(r.height),right:round(r.right),bottom:round(r.bottom)}};
 const visible=e=>{let r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>0&&r.height>0&&c.visibility!=='hidden'&&c.display!=='none'&&Number(c.opacity)>0&&!(e.closest('[inert],[aria-hidden=true]'))};
 const text=e=>(e.innerText||e.getAttribute('aria-label')||e.getAttribute('placeholder')||e.getAttribute('title')||'').trim().slice(0,120);
 const desc=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className.trim()?'.'+e.className.trim().split(/\s+/).join('.'):'');
 const rgb=x=>{let m=x.match(/rgba?\(([^)]+)\)/);if(!m)return null;return m[1].split(/[ ,/]+/).map(Number)};
 const blend=(top,bottom)=>top.slice(0,3).map((v,i)=>v*(top[3]??1)+bottom[i]*(1-(top[3]??1)));
 const lum=x=>x.map(n=>{n/=255;return n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4)}).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);
 const bg=e=>{let parts=[],unknown=false;for(let p=e;p;p=p.parentElement){const c=getComputedStyle(p);if(c.backgroundImage!=='none')unknown=true;const b=rgb(c.backgroundColor);if(b){parts.push(b);if((b[3]??1)===1)break;}}let fill=[255,255,255];for(const b of parts.reverse())fill=blend(b,fill);return{fill,unknown}};
 const contrast=(e,c)=>{let fg=rgb(c),b=bg(e);if(!fg||b.unknown)return null;let f=lum(blend(fg,b.fill)),l=lum(b.fill);return round((Math.max(f,l)+.05)/(Math.min(f,l)+.05))};
 const elements=[...document.querySelectorAll('a[href],button,input,select,textarea,summary,label,h1,h2,h3,h4,p,small,span')].filter(visible);
 const controls=elements.filter(e=>e.matches('a[href],button,input,select,textarea,summary')).map(e=>{let c=getComputedStyle(e),p=getComputedStyle(e,'::placeholder');return{selector:desc(e),text:text(e),rect:rect(e),font:c.fontSize,weight:c.fontWeight,line:c.lineHeight,dir:c.direction,align:c.textAlign,cursor:c.cursor,padding:c.padding,radius:c.borderRadius,contrast:contrast(e,c.color),placeholder:e.getAttribute('placeholder'),placeholderContrast:e.hasAttribute('placeholder')?contrast(e,p.color):null,placeholderColor:p.color,color:c.color,background:c.backgroundColor,disabled:e.disabled??false,tabIndex:e.tabIndex}});
 const leaf=elements.filter(e=>e.matches('h1,h2,h3,h4,p,small,label,span')&&e.children.length===0&&text(e));
 const typography=leaf.map(e=>{let c=getComputedStyle(e),r=rect(e);return{selector:desc(e),text:text(e),rect:r,font:c.fontSize,weight:c.fontWeight,line:c.lineHeight,color:c.color,background:c.backgroundColor,ratio:contrast(e,c.color),overflow:round(e.scrollWidth-e.clientWidth)}});
 const overflowElements=[...document.querySelectorAll('main *,section *,header *,footer *,dialog *,.av-shell *')].filter(e=>visible(e)&&getComputedStyle(e).position!=='fixed').map(e=>({selector:desc(e),text:text(e),rect:rect(e)})).filter(({rect:r})=>r.x<-1||r.right>innerWidth+1).slice(0,30);
 const counts={};for(const e of elements){const c=getComputedStyle(e);for(const [k,v] of Object.entries({font:c.fontSize,line:c.lineHeight,radius:c.borderRadius,gap:c.gap,padding:c.padding,transition:c.transitionDuration,shadow:c.boxShadow,color:c.color})){counts[k]??={};counts[k][v]=(counts[k][v]||0)+1;}}
 return {name,width,height:innerHeight,theme,dir:document.documentElement.dir,scrollWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,controls,typography:typography.filter(t=>t.ratio!==null&&t.ratio<4.5||t.overflow>1||parseFloat(t.font)<12).slice(0,80),overflowElements,counts};
 },{name,width,theme});
}
async function scan(page,name,width,theme,full=false){
 await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(100);const data=await metrics(page,name,width,theme);coverage.push(data);
 if([320,390,820,1366,2560].includes(width)&&theme==='light'||[390,1366].includes(width)&&theme==='dark')await page.screenshot({path:resolve(out,name+'-'+theme+'-'+width+'.jpg'),type:'jpeg',quality:78,fullPage:full,animations:'disabled'});
 console.log('SCAN',name,width,theme,data.scrollWidth,'controls',data.controls.length);
}

async function navigate(page,view){
 if(view.startsWith("login")||view==="reset"){await page.goto(origin+"/#/login",{waitUntil:"load"});await page.locator(".av-shell input:visible").first().waitFor();if(view==="reset")await page.getByRole("button",{name:/رمزت رو فراموش کردی/}).click();}
 else if(view.startsWith("signup")){await page.goto(origin+"/#/signup",{waitUntil:"load"});await page.locator(".av-shell input:visible").first().waitFor();if(view==="signup-error"){
   const phone=page.locator("input[type=tel]:visible").first();if(!(await phone.isVisible()))await page.getByRole("button",{name:/شماره موبایل/}).first().click();await phone.fill("091");await page.getByRole("button",{name:/دریافت کد تأیید/}).first().click();await page.locator(".av-field .av-error").first().waitFor();}}
 else if(view==="plans-table"){await page.goto(origin+"/plans.html",{waitUntil:"load"});await page.locator(".planCompare").waitFor();await page.locator(".planCompare").evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));}
 else {await page.goto(origin+"/",{waitUntil:"load"});await page.locator("#plans .sp-plan-actions button:not([disabled]):visible").first().waitFor();if(view.startsWith("checkout")){await page.locator("#plans .sp-plan-actions button:not([disabled]):visible").first().click();await page.locator("dialog.sp-co-backdrop[open]").waitFor();if(view==="checkout-links")await page.locator(".sp-co-actions .sp-co-note").evaluate(el=>el.scrollIntoView({block:"end",behavior:"instant"}));}}
 await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(150);
}
async function measure(page,selector){
 return page.locator(selector).evaluateAll(els=>els.filter(e=>{let r=e.getBoundingClientRect();return r.width>0&&r.height>0;}).slice(0,20).map(e=>{
 const c=getComputedStyle(e),p=getComputedStyle(e,"::placeholder"),r=e.getBoundingClientRect();
 const R=x=>Math.round(x*100)/100,clr=s=>{let m=s.match(/rgba?\(([^)]+)\)/);return m?m[1].split(/[ ,/]+/).map(Number):[255,255,255]};
 const blend=(a,b)=>a.slice(0,3).map((n,i)=>n*(a[3]??1)+b[i]*(1-(a[3]??1)));
 let bg=[255,255,255],stack=[],unknown=false;for(let x=e;x;x=x.parentElement){const cc=getComputedStyle(x);if(cc.backgroundImage!=="none")unknown=true;let v=clr(cc.backgroundColor);stack.push(v);if((v[3]??1)===1)break;}for(const v of stack.reverse())bg=blend(v,bg);
 const L=a=>a.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0),ratio=value=>{if(unknown)return null;let a=L(blend(clr(value),bg)),b=L(bg);return R((Math.max(a,b)+.05)/(Math.min(a,b)+.05))};
 return{tag:e.tagName,className:typeof e.className==="string"?e.className:"",text:(e.innerText||e.getAttribute("placeholder")||e.getAttribute("aria-label")||"").trim().slice(0,150),x:R(r.x),y:R(r.y),width:R(r.width),height:R(r.height),font:c.fontSize,lineHeight:c.lineHeight,padding:c.padding,border:c.borderColor,borderWidth:c.borderWidth,background:c.backgroundColor,color:c.color,placeholderColor:p.color,placeholderContrast:e.hasAttribute("placeholder")?ratio(p.color):null,contrast:ratio(c.color),borderContrast:ratio(c.borderTopColor),direction:c.direction,textAlign:c.textAlign,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,cursor:c.cursor};
 }));
}

const assertSize=(metrics,n,kind="both")=>{assert.ok(metrics.length>0,"Target absent");for(const m of metrics){assert.ok(m.height>=n-.1,JSON.stringify(m));if(kind==="both")assert.ok(m.width>=n-.1,JSON.stringify(m));}};
async function check(p,name,w,theme){
 const add=async(id,selector,validate)=>{const values=await measure(p,selector);assert.ok(values.length>0,id+" target not found");validate(values);coverage.push({id,width:w,theme,values});if([320,390,1366].includes(w))await p.screenshot({path:resolve(out,id+"-"+w+"-"+theme+".png"),animations:"disabled"});};
 if(name==="login"){
  await add("UX-001",".av-control input",ms=>{for(const m of ms)if(m.placeholderContrast!==null){assert.ok(m.placeholderContrast>=4.5,JSON.stringify(m));assert.equal(m.textAlign,"right");}});
  await add("UX-003",".av-foot a",ms=>{assertSize(ms,44,"height");if(theme==="light")for(const m of ms)assert.ok(m.contrast===null||m.contrast>=4.5,JSON.stringify(m));});
 }else if(name==="signup"){
  await add("UX-002",".av-progress-text",ms=>{if(theme==="light")for(const m of ms)assert.ok(m.contrast!==null&&m.contrast>=4.5,JSON.stringify(m));});
 }else if(name==="signup-error"){
  await add("UX-008",".av-field .av-error",ms=>{for(const m of ms)assert.equal(m.font,"12px");});
  const field=p.locator("form[data-form='signup-contact'] .av-field").first();assert.equal(await field.evaluate(e=>getComputedStyle(e).paddingBottom),"23px");
 }else if(name==="home"){
  await add("UX-005","header .sp-menu-btn,header button.icon",ms=>assertSize(ms,44));
 }else if(name==="checkout-links"){
  await add("UX-006",".sp-co-close",ms=>assertSize(ms,44));
  await add("UX-007",".sp-co-actions .sp-co-note a",ms=>{assert.equal(ms.length,4);assertSize(ms,36,"height");});
  await p.locator(".sp-co-close").click();assert.equal(await p.locator("dialog.sp-co-backdrop[open]").count(),0);
 }else if(name==="plans-table"){
  await add("UX-009",".planCompare tbody td",ms=>{for(const m of ms)assert.equal(m.font,"14px");});
 }
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" overflow "+w);
}
try{
 for(const theme of ["light","dark"]) for(const w of widths.filter(w=>theme==="light"||[320,390,768,1366].includes(w))){
  const ctx=await browser.newContext({viewport:{width:w,height:heights(w)},serviceWorkers:"block",reducedMotion:"reduce"});
  try {
   await ctx.addInitScript(()=>{sessionStorage.setItem("sampa.introSeen","1");history.replaceState({...history.state,sampaAuthIntent:"continue"},"",location.href)});
   if(theme==="dark")await ctx.addInitScript(()=>localStorage.setItem("consult.theme","dark"));
   await local(ctx);const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
   const views=["login","signup","checkout-links",...(w<=380?["signup-error"]:[]),...(w<=760?["home"]:[]),...(w<=670?["plans-table"]:[])];
   for(const name of views){await navigate(p,name);await check(p,name,w,theme);}
   assert.deepEqual(errors,[]);
  }finally{await ctx.close();}
 }
 console.log("UX public actual-product assertions",coverage.length);
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(coverage,null,2));}
