// QA-only: actual candidate build, complete network isolation.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dest=process.env.AUTH_CAPTURE_DIR||'build/dark-auth';
fs.mkdirSync(dest,{recursive:true});
function lum(rgb){const nums=rgb.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return nums[0]*.2126+nums[1]*.7152+nums[2]*.0722}
const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});try{
 const ctx=await b.newContext({viewport:{width:1366,height:900},serviceWorkers:'block'});
 const p=await ctx.newPage();
 await p.route('**/*',async r=>{
 const u=new URL(r.request().url()),rel=u.pathname.slice(1)||'index.html';
 if(u.hostname!=='auth-fixture.test')return r.abort();
 if(rel.startsWith('api/')){
 const data=rel==='api/auth/features'?{emailVerification:true,phoneVerification:true}:rel==='api/auth/phone/start'?{}:rel==='api/auth/password/forgot'?{}:null;
 return r.fulfill({status:data?200:503,json:data||{error:'fixture only'}});
 }
 const file=path.resolve('dist',rel);if(!file.startsWith(path.resolve('dist')+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404});return r.fulfill({path:file});
 });
 async function checkField(sel,name){
 const f=p.locator(sel);await f.waitFor();
 const colors=await f.evaluate(e=>({placeholder:getComputedStyle(e,'::placeholder').color,bg:getComputedStyle(e).backgroundColor,icon:getComputedStyle(e.parentElement.querySelector('svg')).color}));
 const text=contrast(colors.placeholder,colors.bg),icon=contrast(colors.icon,colors.bg);
 assert.ok(text>=4.5,name+' placeholder contrast '+text);
 assert.ok(icon>=3,name+' icon contrast '+icon);
 assert.equal(await p.locator('.av-shell').evaluate(e=>e.scrollWidth<=e.clientWidth),true);
 await p.screenshot({path:path.join(dest,'dark-'+name+'.png'),fullPage:true,animations:'disabled'});
 console.log('DARK PASS',name,'placeholder',text.toFixed(2),'icon',icon.toFixed(2));
 }
 await p.goto('https://auth-fixture.test/#/login');await p.locator('#av-login-email').waitFor();
 if(!(await p.locator('html').getAttribute('class')||'').split(/\s+/).includes('dark')) await p.locator('.av-theme').click();
 assert.equal(await p.locator('html').evaluate(e=>e.classList.contains('dark')),true);
 await checkField('#av-login-email','desktop-login');
 const eye=p.locator('[data-action=toggle-login-pw]');
 await p.locator('#av-login-password').fill('fixture1234');await eye.click();assert.equal(await p.locator('#av-login-password').getAttribute('type'),'text');assert.equal(await eye.getAttribute('aria-pressed'),'true');await checkField('#av-login-password','desktop-login-eye');await eye.click();
 await p.locator('[data-action=to-signup]').click();await p.locator('#av-signup-phone').waitFor();await checkField('#av-signup-phone','desktop-signup-phone');
 await p.setViewportSize({width:390,height:844});assert.equal(await p.locator('html').evaluate(e=>e.classList.contains('dark')),true);
 await checkField('#av-signup-phone','mobile-signup-phone');await p.locator('#av-signup-phone').fill('۰۹۱۲۰۰۰۰۰۰۰');await p.locator('.av-form button[type=submit]').click();await p.locator('.av-otp input').first().waitFor();
 assert.equal(await p.locator('.av-otp input').count(),6);assert.equal(await p.locator('.av-shell').evaluate(e=>e.scrollWidth<=e.clientWidth),true);await p.screenshot({path:path.join(dest,'dark-mobile-otp.png'),fullPage:true});
 await p.locator('[data-action=to-login]').click();await checkField('#av-login-email','mobile-login');await p.locator('#av-login-email').fill('fixture@example.invalid');await p.locator('[data-action=forgot]').click();await checkField('#av-reset-email','mobile-reset-contact');await p.locator('.av-form button[type=submit]').click();await p.locator('.av-otp input').first().fill('123456');await p.locator('.av-form button[type=submit]').click();await checkField('#av-reset-password','mobile-new-password');await p.locator('[data-action=toggle-reset-pw]').click();assert.equal(await p.locator('#av-reset-password').getAttribute('type'),'text');await checkField('#av-reset-password','mobile-new-password-eye');await ctx.close();
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
