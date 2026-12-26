// UX audit harness. Production assets are unmodified; synthetic public catalogue and contact.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,relative,extname,sep} from 'node:path';
import {createRequire} from 'node:module';
import {samplePhone, sampleEmail, signupFixtureResponse} from './signupVisualFixture.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve('dist'),out=resolve('build/ux-public-proposals');await mkdir(out,{recursive:true});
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

const registry=[],interactions=[],applied=[];
const rootFile=["src/AuthPage.tsx","public/auth-v2.css","public/auth-v2.js"];
const refs={
 contrast:"https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum",
 target:"https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum",
 material:"https://m3.material.io/foundations/designing/structure",
 errors:"https://www.nngroup.com/articles/errors-forms-design-guidelines/",
 forms:"https://www.nngroup.com/articles/web-form-design/",
 reflow:"https://www.w3.org/WAI/WCAG22/Understanding/reflow",
 nontext:"https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast"
};
const proposals=[
 {id:"UX-001",page:"ورود / ثبت‌نام / بازیابی",view:"login",component:"رنگ Placeholder",width:390,selector:".av-control input",css:".av-shell:not(.dark .av-shell) .av-control input::placeholder{color:#6c5d76!important}",description:"کنتراست متن نمونه در پوسته روشن از حد AA کمتر است؛ مثال‌ها، راست‌چین و جهت LTR اطلاعات عددی/لاتین حفظ شوند.",reason:"متن نمونه نیز مشمول 4.5:1 برای متن معمول است؛ کاربر باید شکل ورودی را تشخیص دهد.",reference:refs.contrast,priority:"P1",complexity:"کم",risk:"کم؛ رنگ محلی",files:rootFile,dependencies:[],textBefore:"a@example.com / 0912… | رمز عبور",textAfter:"بدون تغییر"},
 {id:"UX-002",page:"ثبت‌نام",view:"signup",component:"خوانایی مرحله ثبت‌نام",width:320,selector:".av-progress-text",css:".av-shell:not(.dark .av-shell) .av-progress-text{color:#70647a!important}",description:"شماره مرحله در متن کم‌رنگ، با اهمیت عملکردی، کمتر از کنتراست لازم.",reason:"موقعیت در فرایند باید به‌وضوح دیده شود؛ بدون افزودن متن یا تغییر طول مراحل.",reference:refs.contrast,priority:"P1",complexity:"کم",risk:"کم",files:rootFile,dependencies:[],textBefore:"مرحله ۱ از ۲",textAfter:"بدون تغییر"},
 {id:"UX-003",page:"ورود / ثبت‌نام / بازیابی",view:"login",component:"پیوندهای ثابت پایین فرم",width:390,selector:".av-foot a",css:".av-shell .av-foot a{display:inline-flex;align-items:center;min-height:44px;padding-inline:6px}.av-shell:not(.dark .av-shell) .av-foot{color:#70647a!important}",description:"سه پیوند قوانین/حریم خصوصی/پشتیبانی کم‌رنگ‌اند و هدف لمسی آن‌ها از دکمه‌های خود فرم کوچک‌تر است.",reason:"پیوندهای حقوقی/پشتیبانی نباید به علت سبک تزئینی دشوار شوند؛ هدف 44px توصیه کاربردی است نه حداقل AA.",reference:[refs.contrast,refs.target,refs.material],priority:"P1",complexity:"کم",risk:"کم؛ بررسی فضای کوتاه فرم لازم",files:rootFile,dependencies:[],textBefore:"پشتیبانی · حریم خصوصی · قوانین",textAfter:"بدون تغییر"},
 {id:"UX-004",page:"ورود / ثبت‌نام",view:"login",component:"مرز دیداری ورودی",width:390,selector:".av-control input",css:".av-shell:not(.dark .av-shell) .av-control input:not([aria-invalid=true]){border-color:#96849f!important}.av-shell:not(.dark .av-shell) .av-control input:focus{border-color:var(--av-accent-2)!important}",description:"مرز ورودی روشن با پس‌زمینهٔ بسیار نزدیک، برای کاربر کم‌بینا دشوار است.",reason:"مرز معمولی ورودی باید نسبت کافی برای تشخیص کنترل داشته باشد؛ فقط مرز روشن، نه ضخامت یا رنگ خطا، تغییر کند.",reference:refs.nontext,priority:"P1",complexity:"کم",risk:"کم؛ بررسی فوکوس و حالت خطا",files:rootFile,dependencies:[],textBefore:"بدون تغییر",textAfter:"بدون تغییر"},
 {id:"UX-005",page:"صفحه اصلی",view:"home",component:"آیکون منو و پوسته",width:320,selector:"header .sp-menu-btn,header button.icon",css:"@media(max-width:760px){.sp-root header .sp-menu-btn,.sp-root header button.icon{width:44px!important;height:44px!important;min-width:44px!important;min-height:44px!important}}",description:"دو کنترل اصلی 40×40 در کوچک‌ترین عرض، کمی کوچک‌تر از هدف لمسی فعلی فرم‌ها هستند.",reason:"افزایش حداقل هدف به 44px بدون بزرگ کردن آیکون و با حفظ جایگاه. 40px حد AA را رد نمی‌کند؛ پیشنهاد اختیاری کاربردی.",reference:refs.material,priority:"P3",complexity:"کم",risk:"کم؛ کنترل عدم هم‌پوشانی لوگو",files:["src/Landing.tsx","src/landing.css"],dependencies:[],textBefore:"منوی اصلی / پوسته",textAfter:"بدون تغییر"},
 {id:"UX-006",page:"پنجره بررسی طرح",view:"checkout",component:"بستن پنجره",width:320,selector:".sp-co-close",css:".sp-co-close{width:44px!important;height:44px!important;min-height:44px!important}",description:"دکمه بستن 38×38 است؛ در گوشی کوچک بستن پنجره باید هم‌سطح اهداف لمسی فرم‌ها باشد.",reason:"افزایش هدف لمسی، بدون دستکاری عملکرد لغو یا focus restore؛ 38px نقض WCAG نیست.",reference:refs.material,priority:"P3",complexity:"کم",risk:"کم",files:["src/CheckoutModal.tsx","src/landing.css"],dependencies:[],textBefore:"بستن پنجره",textAfter:"بدون تغییر"},
 {id:"UX-007",page:"پنجره بررسی طرح",view:"checkout-links",component:"پیوندهای حقوقی طرح",width:320,selector:".sp-co-actions .sp-co-note a",css:".sp-co-actions .sp-co-note{column-gap:8px;row-gap:4px}.sp-co-actions .sp-co-note a{display:inline-flex;align-items:center;min-height:36px;padding-inline:4px;white-space:normal}",description:"پیوندهای چهارگانه انتهای پنجره بسیار نزدیک و دارای ارتفاع 22px هستند؛ برخی در خط دوم می‌افتند.",reason:"دسترسی مستقل و فضای ضربه بیشتر برای هر پیوند. استثنای فاصله در AA ممکن است برقرار باشد؛ هدف 36px در پنجره فشرده یک پیشنهاد کاربردی است.",reference:[refs.target,refs.material],priority:"P2",complexity:"کم",risk:"کم؛ بلندتر شدن بدنه، اسکرول پنجره باقی بماند",files:["src/CheckoutModal.tsx","src/landing.css"],dependencies:[],textBefore:"جزئیات طرح‌ها · شرایط استفاده و پرداخت · حریم خصوصی · راهنمای پشتیبانی",textAfter:"بدون تغییر"},
 {id:"UX-008",page:"ثبت‌نام / اعتبارسنجی موبایل",view:"signup-error",component:"خطای ورودی شماره",width:320,selector:".av-field .av-error",css:"@media(max-width:380px){.av-shell form[data-form='signup-contact'] .av-field{padding-bottom:39px}.av-shell form[data-form='signup-contact'] .av-field .av-error{font-size:12px!important;line-height:1.55!important}}",description:"پیام خطای شماره در عرض 320 با 10.5px نمایش داده می‌شود. افزایش خوانایی پیام بدون حرکت وابسته به وضعیت فرم.",reason:"خطا باید قابل خواندن و نزدیک ورودی بماند؛ رزرو ثابت فضای دو خط از تغییر هندسه هنگام ظاهر شدن خطا جلوگیری می‌کند. حداقل فونت الزامی WCAG ندارد.",reference:refs.errors,priority:"P2",complexity:"کم",risk:"متوسط؛ فضای کوتاه/کیبورد و طول پیام",files:rootFile,dependencies:[],textBefore:"شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.",textAfter:"بدون تغییر"},
 {id:"UX-009",page:"مقایسه طرح‌ها",view:"plans-table",component:"جدول سه طرح",width:320,selector:".planCompare tbody td",css:"@media(max-width:670px){body.reading[data-page='plans'] .planCompare tbody td{font-size:14px!important;line-height:1.8;padding-inline:6px}}",description:"متن بدنه جدول در گوشی 12.8px است و ستون‌های کوتاه چندخطی هستند؛ اندکی افزایش خوانایی، نه تغییر ساختار جدول.",reason:"مقایسه طرح‌ها جزء تصمیم مالی است؛ هر سه ستون معنایی و عنوان سطر حفظ شود، با فونت 14 و بازچینی طبیعی.",reference:refs.reflow,priority:"P2",complexity:"کم",risk:"متوسط؛ ارتفاع جدول بیشتر می‌شود",files:["public/reading.css","seo/planComparison.mjs"],dependencies:[],textBefore:"بدون تغییر",textAfter:"بدون تغییر"}
];
async function navigate(page,view){
 if(view.startsWith("login")||view==="reset"){await page.goto(origin+"/#/login",{waitUntil:"load"});await page.locator(".av-shell input:visible").first().waitFor();if(view==="reset")await page.getByRole("button",{name:/رمزت رو فراموش کردی/}).click();}
 else if(view.startsWith("signup")){await page.goto(origin+"/#/signup",{waitUntil:"load"});await page.locator(".av-shell input:visible").first().waitFor();if(view==="signup-error"){
   const phone=page.locator("input[type=tel]:visible").first();if(!(await phone.isVisible()))await page.getByRole("button",{name:/شماره موبایل/}).first().click();await phone.fill("091");await page.getByRole("button",{name:/دریافت کد تأیید/}).first().click();await page.locator(".av-field .av-error").first().waitFor();}}
 else if(view==="plans-table"){await page.goto(origin+"/plans.html",{waitUntil:"load"});await page.locator(".planCompare").waitFor();await page.locator(".planCompare").evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));}
 else {await page.goto(origin+"/",{waitUntil:"load"});await page.locator("#plans .sp-plan-actions button:not([disabled])").first().waitFor();if(view.startsWith("checkout")){await page.locator("#plans .sp-plan-actions button:not([disabled])").first().click();await page.locator("dialog.sp-co-backdrop[open]").waitFor();if(view==="checkout-links")await page.locator(".sp-co-actions .sp-co-note").evaluate(el=>el.scrollIntoView({block:"end",behavior:"instant"}));}}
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
async function scrollSnapshot(page){return page.evaluate(()=>({window:[scrollX,scrollY],pane:[...document.querySelectorAll(".av-pane,.sp-co-sheet")].filter(e=>e.getBoundingClientRect().width>0).map(e=>[e.scrollLeft,e.scrollTop])}));}
async function restoreScroll(page,s){await page.evaluate(s=>{window.scrollTo(...s.window);[...document.querySelectorAll(".av-pane,.sp-co-sheet")].filter(e=>e.getBoundingClientRect().width>0).forEach((e,i)=>{if(s.pane[i])e.scrollTo(...s.pane[i]);});},s)}
async function pair(p){
 const viewport={width:p.width,height:p.width<480?844:900},context=await browser.newContext({viewport,deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});try{
 await local(context);const page=await context.newPage();await navigate(page,p.view);
 const before=await measure(page,p.selector);if(!before.length)throw Error("Target not present");
 const scroll=await scrollSnapshot(page);
 const beforeImage=p.id+"-before.png",afterImage=p.id+"-after.png";
 await page.screenshot({path:resolve(out,beforeImage),animations:"disabled"});
 const style=await page.addStyleTag({content:p.css});await restoreScroll(page,scroll);await page.waitForTimeout(100);
 const after=await measure(page,p.selector),afterScroll=await scrollSnapshot(page);
 await page.screenshot({path:resolve(out,afterImage),animations:"disabled"});
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
 const {css,view,width,...meta}=p;
 registry.push({...meta,viewport,beforeImage,afterImage,measurements:{before,after,scrollBefore:scroll,scrollAfter:afterScroll,horizontalOverflowAfter:overflow},status:"Pending Owner Approval",proposalCss:css});
 console.log("PAIR",p.id,JSON.stringify({before:before[0],after:after[0],overflow}));
 }catch(e){interactions.push({id:p.id,error:String(e)});console.log("PAIR ERROR",p.id,String(e));}finally{await context.close();}
}
try{
 // Recheck only the missed route and calculator at all requested widths. Actual path for recovery is a login interaction.
 for(const width of widths){for(const theme of ([390,1366].includes(width)?["light","dark"]:["light"])){
  const context=await browser.newContext({viewport:{width,height:heights(width)},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce"});try{
   await context.addInitScript(t=>localStorage.setItem("consult.theme",t),theme);await local(context);const page=await context.newPage();
   await navigate(page,"reset");await scan(page,"actual-reset",width,theme);
   await page.goto(origin+"/exam-percentage.html",{waitUntil:"load"});await page.locator("#exam-percent-tool").waitFor();await scan(page,"exam-percentage",width,theme);
   if([320,390,1366].includes(width)&&theme==="light"){
     const fields=page.locator("#exam-percent-tool input");for(let i=0;i<await fields.count();i++)await fields.nth(i).fill(i?"2":"12");interactions.push({name:"calculator-inputs",width,count:await fields.count()});
   }
  }catch(e){coverage.push({name:"reset/calculator",width,theme,error:String(e)})}finally{await context.close()}
 }}
 for(const p of proposals)await pair(p);
 // Complete proposed page combinations, preserving existing UI hierarchy.
 for(const [view,width,ids] of [["login",390,["UX-001","UX-003","UX-004"]],["signup",320,["UX-001","UX-002","UX-003","UX-004","UX-008"]],["reset",390,["UX-001","UX-003","UX-004"]],["home",320,["UX-005"]],["checkout",320,["UX-006","UX-007"]],["plans-table",320,["UX-009"]]]){
  const context=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});try{
   await local(context);const page=await context.newPage();await navigate(page,view);
   if(view==="plans-table")await page.evaluate(()=>scrollTo(0,0));
   for(const id of ids)await page.addStyleTag({content:proposals.find(p=>p.id===id).css});
   await page.screenshot({path:resolve(out,"full-after-"+view+"-"+width+".png"),fullPage:true,animations:"disabled"});
   applied.push({view,width,ids,image:"full-after-"+view+"-"+width+".png"});
  }catch(e){interactions.push({view,width,error:String(e)})}finally{await context.close()}
 }
 // Touch/keyboard lab only: no hardware keyboard; simulate reduced layout height. Measure actual control positions and visible focus.
 for(const viewport of [{width:390,height:420},{width:844,height:390},{width:1366,height:900}]){
  const context=await browser.newContext({viewport,deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});try{
   await local(context);const page=await context.newPage();await navigate(page,"login");
   const states=[];for(let i=0;i<7;i++){await page.keyboard.press("Tab");states.push(await page.evaluate(()=>{const e=document.activeElement,r=e.getBoundingClientRect(),c=getComputedStyle(e);return{tag:e.tagName,name:e.getAttribute("aria-label")||e.getAttribute("id")||e.innerText.slice(0,50),x:r.x,y:r.y,w:r.width,h:r.height,outline:c.outlineStyle,outlineColor:c.outlineColor,shadow:c.boxShadow,visible:r.top>=0&&r.bottom<=innerHeight}}));}
   interactions.push({name:"auth-keyboard",viewport,states});
   await page.screenshot({path:resolve(out,"keyboard-"+viewport.width+"x"+viewport.height+".png"),animations:"disabled"});
  }finally{await context.close()}
 }
}finally{await browser.close();await writeFile(resolve(out,"registry.json"),JSON.stringify(registry,null,2));await writeFile(resolve(out,"coverage.json"),JSON.stringify({base:"4959c3abb434e8afeb11b29d634e48378cfc8537",coverage,interactions,applied,scope:"Actual generated source, audit-only CSS overrides; no production requests or mutations"},null,2));await writeFile(resolve(out,"report.md"),"# بخش عمومی و ورود\n\nتمام تصاویر Before از رندر واقعی همین نسخه و تصاویر After صرفاً CSS پیشنهادی در همان محیط ایزوله هستند. وضعیت همهٔ پیشنهادها Pending Owner Approval. نسبت کنتراست از رنگ CSS و پس‌زمینهٔ مسطح محاسبه شده و برای گرادیان/تصویر گزارش نشده است. جزئیات کمی در registry.json. کنترل‌های 44-48 پیکسل توصیهٔ کاربردی‌اند، حداقل WCAG 2.2 AA در بسیاری از موارد 24 پیکسل با استثناهای فاصله است. هیچ داده‌ای از کاربران واقعی یا درگاه واقعی استفاده نشده است.")}