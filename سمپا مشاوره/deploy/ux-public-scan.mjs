// UX audit harness. Production assets are unmodified; synthetic public catalogue and contact.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,relative,extname,sep} from 'node:path';
import {createRequire} from 'node:module';
import {samplePhone, sampleEmail, signupFixtureResponse} from './signupVisualFixture.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve('dist'),out=resolve('build/ux-public-scan');await mkdir(out,{recursive:true});
const origin='https://sampa-ux-fixture.invalid';
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.json':'application/json'};
const offers=[{tier:'base',amount:1990000,firstMonth:1190000,days:30},{tier:'smart',amount:2490000,firstMonth:1790000,days:30},{tier:'all',amount:3490000,firstMonth:2690000,days:30}];
const widths=[320,360,375,390,414,430,768,820,1024,1280,1366,1440,1920,2560];
const heights=w=>w<480?844:w<900?1180:w<1600?900:1080;
const staticPages=['plans.html','consulting.html','about.html','terms.html','privacy.html','guides.html','math-books.html','study-plan.html','daily-study.html','exam-analysis.html','parent-checklist.html','percent-calculator.html','offline.html'];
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
try{
 for(const width of widths){for(const theme of ([390,1366].includes(width)?['light','dark']:['light'])){
 const context=await browser.newContext({viewport:{width,height:heights(width)},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});try{
 await context.addInitScript(t=>localStorage.setItem('consult.theme',t),theme);await local(context);const page=await context.newPage();
 for(const name of ['home','signup','login','reset']){try{await page.goto(origin+(name==='home'?'/':'/#/'+name),{waitUntil:'load'});await page.locator('h1:visible').first().waitFor({timeout:4000});if(name==='home'){await page.locator('#plans .sp-plan-actions button:not([disabled])').first().waitFor({timeout:3000});}await scan(page,name,width,theme,false);
 if(name==='home'){await page.locator('#plans .sp-plan-actions button:not([disabled])').first().scrollIntoViewIfNeeded();await scan(page,'homepage-plans',width,theme);await page.locator('#plans .sp-plan-actions button:not([disabled])').first().click();await page.locator('dialog.sp-co-backdrop[open]').waitFor();await scan(page,'checkout',width,theme);await page.keyboard.press('Escape');await page.locator('#coaches').scrollIntoViewIfNeeded();await scan(page,'homepage-coaches',width,theme);}
 if(name==='signup'&&[320,390,820,1366].includes(width)){const phoneOption=page.getByRole('button',{name:/ادامه با شماره موبایل|شماره موبایل/}).first();if(await phoneOption.isVisible())await phoneOption.click();const input=page.locator('input[type=tel]:visible').first();if(await input.isVisible()){const n=page.locator('input[autocomplete=name]:visible').first();if(await n.isVisible())await n.fill('دانش‌آموز نمونه');await input.fill(samplePhone);await scan(page,'signup-phone',width,theme);await page.getByRole('button',{name:/دریافت کد تأیید/}).first().click();await page.locator('.av-otp:visible input,.code-boxes:visible input').first().waitFor();await scan(page,'signup-otp',width,theme);}}
 }catch(e){coverage.push({name,width,theme,error:String(e)});console.log('SCAN ERROR',name,width,theme,String(e))}}
 for(const path of staticPages){try{const response=await page.goto(origin+'/'+path,{waitUntil:'load'});if(response.status()!==200){coverage.push({name:path,width,theme,status:response.status()});continue}await scan(page,path.replace('.html',''),width,theme,false);}catch(e){coverage.push({name:path,width,theme,error:String(e)})}}
 }finally{await context.close()}}}
}finally{await browser.close();await writeFile(resolve(out,'coverage.json'),JSON.stringify({base:'4959c3abb434e8afeb11b29d634e48378cfc8537',scope:'Actual generated development build with synthetic catalogue/contact only, no production requests, no mutations; screenshots viewport only at representative widths; metrics from actual computed DOM; approximate contrast excludes background images and gradients',coverage},null,2))}
