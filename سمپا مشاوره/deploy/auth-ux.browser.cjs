/* Run from built SamPa project (npm run build). All external URLs denied and all
 * API responses synthetic. AUTH_COMPARE_BASE=<git SHA> takes baseline screenshots
 * from that exact committed auth assets, using the same built entry point.
 * AUTH_CAPTURE_DIR=<directory> enables PNG screenshot evidence.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const root = process.cwd();
const dir = process.env.AUTH_CAPTURE_DIR;
if (dir) fs.mkdirSync(dir, { recursive: true });
const variants = [{
  label: 'after',
  js: fs.readFileSync('public/auth-v2.js', 'utf8'),
  css: fs.readFileSync('public/auth-v2.css', 'utf8')
}];
variants.push({...variants[0],label:"after-dark",dark:true});
if (process.env.AUTH_COMPARE_BASE) {
  const sha = process.env.AUTH_COMPARE_BASE;
  assert.match(sha, /^[0-9a-f]{7,40}$/);
  const read = f => execFileSync('git', ['show', sha + ':سمپا مشاوره/public/' + f], {encoding:'utf8'});
  variants.unshift({label:'before', js:read('auth-v2.js'), css:read('auth-v2.css')});
}
const dimensions = [[320,640],[390,844],[820,900],[1352,770],[1366,768]];
async function verifyFields(page, selector, expected=true) {
  const result=await page.locator(selector).evaluateAll(inputs=>inputs.map(input=>{
    const style=getComputedStyle(input),placeholder=getComputedStyle(input,'::placeholder');
    const r=input.getBoundingClientRect(),rightIcon=input.parentElement.querySelector('.av-ic,.auth-input > svg');
    const eye=input.parentElement.querySelector('.av-eye,.auth-eye');
    const rightEdge=r.right-parseFloat(style.paddingRight)-parseFloat(style.borderRightWidth);
    const leftEdge=r.left+parseFloat(style.paddingLeft)+parseFloat(style.borderLeftWidth);
    const context=document.createElement('canvas').getContext('2d');
    context.font=[placeholder.fontWeight||style.fontWeight,placeholder.fontSize||style.fontSize,placeholder.fontFamily||style.fontFamily].join(' ');
    return {id:input.id,text:input.placeholder,alignment:style.textAlign,placeholderAlignment:placeholder.textAlign,
      direction:style.direction,placeholderDirection:placeholder.direction,declaredDirection:input.getAttribute('dir'),
      rightClearance:rightIcon?rightIcon.getBoundingClientRect().left-rightEdge:null,
      leftClearance:eye?leftEdge-eye.getBoundingClientRect().right:null,
      textWidth:context.measureText(input.placeholder).width,available:leftEdge<rightEdge?rightEdge-leftEdge:0};
  }));
  assert.ok(result.length>0,'Expected actual form fields');
  for(const field of result) {
    assert.ok(field.text,field.id+' placeholder missing');
    assert.equal(field.alignment,'right',field.id+' input alignment');
    assert.equal(field.placeholderAlignment,'right',field.id+' placeholder alignment');
    assert.equal(field.direction,field.declaredDirection,field.id+' bidi input direction');
    assert.equal(field.placeholderDirection,field.declaredDirection,field.id+' bidi placeholder direction');
    assert.ok(field.rightClearance===null||field.rightClearance>=4,field.id+' right icon clearance '+field.rightClearance);
    assert.ok(field.leftClearance===null||field.leftClearance>=4,field.id+' eye clearance '+field.leftClearance);
    assert.ok(field.textWidth<=field.available+1,field.id+' placeholder clipped: '+field.textWidth+' > '+field.available);
  }
}


// Measure while pointer is held, not just after a click. The generic button
// press transform previously replaced the eye's centering translation.
async function verifyEyeStable(page, inputSelector, eyeSelector) {
  const input=page.locator(inputSelector),eye=page.locator(eyeSelector);
  await input.fill('fixture1234');
  await eye.scrollIntoViewIfNeeded();
  await page.mouse.move(0,0);
  const measure=()=>eye.evaluate(e=>{
    const f=e.parentElement.querySelector('input'),r=e.getBoundingClientRect(),i=f.getBoundingClientRect();
    const s=getComputedStyle(e);
    return {x:r.left-i.left,y:r.top-i.top,w:r.width,h:r.height,fieldW:i.width,fieldH:i.height,
      transform:s.transform,transition:s.transitionDuration,animation:s.animationName};
  });
  const origin=await measure();
  const stable=async(label)=>{
    const g=await measure();
    for(const k of ['x','y','w','h','fieldW','fieldH']) assert.ok(Math.abs(g[k]-origin[k])<=0.75,inputSelector+' '+label+' moved '+k+': '+origin[k]+' → '+g[k]);
    assert.ok(g.x>=-0.75&&g.y>=-0.75&&g.x+g.w<=g.fieldW+0.75&&g.y+g.h<=g.fieldH+0.75,inputSelector+' eye outside field '+JSON.stringify(g));
    assert.ok(Math.abs(g.y+g.h/2-g.fieldH/2)<=0.75,inputSelector+' eye not vertically centered');
  };
  const rect=await eye.boundingBox();
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
  await stable('hover');
  try {
    await page.mouse.down();
    await stable('press');
    await page.waitForTimeout(120);
    await stable('held');
  } finally {await page.mouse.up();}
  await stable('released');
  assert.equal(await input.getAttribute('type'),'text');
  assert.equal(await input.inputValue(),'fixture1234');
  assert.equal(await eye.getAttribute('aria-pressed'),'true');
  await page.waitForTimeout(150);
  await stable('revealed');
  await eye.focus();
  await page.keyboard.down('Space');
  try {await page.waitForTimeout(120);await stable('keyboard held');} finally {await page.keyboard.up('Space');}
  await stable('keyboard released');
  assert.equal(await input.getAttribute('type'),'password');
  assert.equal(await eye.getAttribute('aria-pressed'),'false');
  assert.equal(await input.inputValue(),'fixture1234');
  const g=await measure();
  assert.equal(g.transform,'none');
  assert.equal(g.transition,'0s');
  assert.equal(g.animation,'none');
  console.log('PASS stationary eye',inputSelector,page.viewportSize().width);
}


async function measureAuthLayout(page, fallback=false) {
  return page.evaluate(f=>{
    const shell=document.querySelector(f?".auth-shell":".av-shell");
    const card=shell.querySelector(f?".auth-box":".av-card");
    const pane=card.querySelector(f?".auth-pane":".av-pane");
    const r=card.getBoundingClientRect(),pr=pane.getBoundingClientRect();
    const fields=[...pane.querySelectorAll(f?".auth-input input":".av-control input")].map(e=>{
      const v=e.getBoundingClientRect();
      return {id:e.id,y:v.top-pr.top+pane.scrollTop,x:v.left-pr.left,h:v.height,w:v.width};
    });
    const footer=shell.querySelector(f?".auth-top":".av-foot").getBoundingClientRect();
    const pos=shell.scrollTop;shell.scrollTop=pos+1;const shellCanScroll=shell.scrollTop!==pos;shell.scrollTop=pos;
    return {frame:{x:r.x,y:r.y,w:r.width,h:r.height},fields,footerY:footer.y,outer:document.scrollingElement.scrollTop,shellScroll:shell.scrollTop,shellCanScroll,outerOverflow:shell.scrollHeight-shell.clientHeight,paneScroll:pane.scrollTop,paneOverflow:pane.scrollHeight-pane.clientHeight};
  },fallback);
}
function assertAuthLayoutStable(before,after,label,{fields=true,outer=true}={}) {
  for(const k of Object.keys(before.frame))assert.ok(Math.abs(before.frame[k]-after.frame[k])<=0.75,label+" card "+k+" changed "+before.frame[k]+" → "+after.frame[k]);
  assert.ok(Math.abs(before.footerY-after.footerY)<=0.75,label+" fixed outer area moved");
  if(outer) {assert.equal(after.outer,0,label+" document scrolled");assert.equal(after.shellScroll,0,label+" shell scrolled");assert.equal(after.shellCanScroll,false,label+" outer shell remains scrollable");}
  if(fields) for(const b of before.fields){const a=after.fields.find(x=>x.id===b.id);if(!a)continue;for(const k of ["y","x","h","w"])assert.ok(Math.abs(b[k]-a[k])<=0.75,label+" "+b.id+" "+k+" changed "+b[k]+" → "+a[k]);}
}
async function verifyAuthValidationStability(page, kind, current=true, fallback=false) {
  const selector=fallback?".auth-form button[type=submit]":".av-form button[type=submit]";
  const prefix=fallback?"#auth-":kind==="details"?"#av-signup-":kind==="contact"?"#av-signup-":"#av-login-";
  const first=prefix+(kind==="details"?"name":"email");
  if(kind==="details")await page.locator(prefix+"password").fill("bad");
  const before=await measureAuthLayout(page,fallback);
  try{
    await page.locator(selector).click();
    await page.locator(first).evaluate(el=>{if(!el.hasAttribute("aria-invalid"))throw Error("Expected validation state");});
    const invalid=await measureAuthLayout(page,fallback);
    assertAuthLayoutStable(before,invalid,kind+" error");
    await page.locator(first).fill(kind==="details"?"کاربر نمونه":"fixture@example.invalid");
    assertAuthLayoutStable(before,await measureAuthLayout(page,fallback),kind+" corrected first");
    if(kind==="details"||kind==="login"){
      await page.locator(prefix+"password").fill("fixture1234");
      assertAuthLayoutStable(before,await measureAuthLayout(page,fallback),kind+" corrected password");
      if(kind==="details"){await page.locator(prefix+"confirm").fill("fixture1234");assertAuthLayoutStable(before,await measureAuthLayout(page,fallback),kind+" corrected confirmation");}
    }
    const clean=await measureAuthLayout(page,fallback);
    if(current&&!fallback&&kind==="details"&&page.viewportSize().width>=390)assert.ok(clean.paneOverflow<=1,"Normal viewport details needs scrolling "+clean.paneOverflow);
    console.log("PASS stable auth layout",kind,page.viewportSize().width,JSON.stringify({height:clean.frame.h,paneOverflow:clean.paneOverflow,outerOverflow:clean.outerOverflow,shellCanScroll:clean.shellCanScroll}));
  }catch(e){if(current)throw e;console.warn("BASELINE AUTH LAYOUT SHIFT",kind,page.viewportSize().width,String(e));}
}

async function verifySignupTopInset(page,stage,fallback=false) {
  const size=page.viewportSize();
  const inset=await page.evaluate(f=>{
    const pane=document.querySelector(f?".auth-pane":".av-pane");
    const leading=pane.querySelector(f?"h1":".av-progress-row");
    const p=pane.getBoundingClientRect(), l=leading.getBoundingClientRect();
    return {top:l.top-p.top+pane.scrollTop,padding:parseFloat(getComputedStyle(pane).paddingTop)};
  },fallback);
  if(size.height>520){
    const min=stage==="details"?28:40;
    assert.ok(inset.top>=min-1,stage+" insufficient top breathing room "+JSON.stringify(inset));
    assert.ok(inset.padding>=min-1,stage+" insufficient configured padding");
  }
  console.log("PASS signup top inset",stage,size.width,JSON.stringify(inset));
}
const balanceRecords=[];
const snapshot = async (page,variant,width,stage) => {
  const fallback=variant.startsWith('fallback');
  const geometry=await page.evaluate(f=>{
    const pane=document.querySelector(f?'.auth-pane':'.av-pane');
    const card=pane.closest(f?'.auth-box':'.av-card');
    const content=f?[...pane.children].filter(e=>e.getBoundingClientRect().height>0):[pane.querySelector('.av-wrap')];
    const p=pane.getBoundingClientRect(),c=card.getBoundingClientRect();
    const boxes=content.map(e=>e.getBoundingClientRect());
    const top=Math.min(...boxes.map(r=>r.top))-p.top+pane.scrollTop;
    const bottom=p.height-(Math.max(...boxes.map(r=>r.bottom))-p.top+pane.scrollTop);
    return {top,bottom,overflow:pane.scrollHeight-pane.clientHeight,paneHeight:p.height,card:{x:c.x,y:c.y,w:c.width,h:c.height},scroll:pane.scrollTop};
  },fallback);
  balanceRecords.push({variant,width,height:page.viewportSize().height,stage,...geometry});
  if(width>760&&variant!=='before'&&geometry.overflow<=1){
    // Short registration stages retain their existing reserved top insets; all
    // surplus height should now be shared, rather than only left at the bottom.
    const tolerance=(fallback?65:20)+.75;
    assert.ok(Math.abs(geometry.top-geometry.bottom)<=tolerance,variant+' '+width+' '+stage+' unbalanced '+JSON.stringify(geometry));
  }
  if(variant==='after'&&process.env.AUTH_COMPARE_BASE){
    const before=balanceRecords.find(r=>r.variant==='before'&&r.width===width&&r.height===page.viewportSize().height&&r.stage===stage);
    if(before){for(const k of Object.keys(geometry.card))assert.ok(Math.abs(before.card[k]-geometry.card[k])<=.75,stage+' outer card '+k+' moved');}
    if(stage==='05-login'&&width===1352){
      assert.ok(before,'Exact previous 1352×770 login screenshot/geometry is required');
      assert.ok(Math.abs(geometry.top-geometry.bottom)<Math.abs(before.top-before.bottom)-50,'Login whitespace did not improve substantially');
      console.log('AUTH_BALANCE_SCREENSHOT',JSON.stringify({before,after:geometry}));
    }
  }
  if (dir) await page.screenshot({path:path.join(dir,variant+'-'+width+'-'+stage+'.png'),fullPage:true});
  if (dir) fs.writeFileSync(path.join(dir,'balance-geometry.json'),JSON.stringify(balanceRecords,null,2));
};
(async () => {
  const browser = await chromium.launch({
    ...(process.env.BROWSER_BIN ? {executablePath:process.env.BROWSER_BIN}:{}),
    args:['--no-sandbox','--disable-dev-shm-usage']
  });
  try {
    for (const variant of variants) for (const [width,height] of dimensions) {
      const context = await browser.newContext({viewport:{width,height}, serviceWorkers:'block'});
      const p = await context.newPage();
      const requests = [];
      const current = variant.label.startsWith('after');
      await context.addInitScript(()=>{sessionStorage.setItem("sampa.introSeen","1");history.replaceState({...history.state,sampaAuthIntent:"continue"},"",location.href)});
      if(variant.dark) await context.addInitScript(()=>{localStorage.setItem('consult.theme','dark');});
      await p.route('**/*', async route => {
        const u = new URL(route.request().url()), rel = u.pathname.slice(1) || 'index.html';
        if(u.hostname !== 'auth-fixture.test') return route.abort();
        if(rel.startsWith('api/')) {
          requests.push(rel);
          const data = rel==='api/auth/features' ? {emailVerification:true,phoneVerification:false}
            : rel==='api/auth/email/start' ? {}
            : rel==='api/auth/email/confirm' ? {emailProof:'fixture-only'}
            : rel==='api/auth/password/forgot' ? {}
            : null;
          if(rel==='api/auth/email/start') await new Promise(resolve=>setTimeout(resolve,200));
          return route.fulfill({status:data?200:400,json:data||{error:'پاسخ نمونه'}});
        }
        if(rel==='auth-v2.js') return route.fulfill({contentType:'text/javascript',body:variant.js});
        if(rel==='auth-v2.css') return route.fulfill({contentType:'text/css',body:variant.css});
        const f=path.resolve(root,'dist',rel);
        if(!f.startsWith(path.resolve(root,'dist')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()) return route.fulfill({status:404});
        return route.fulfill({path:f});
      });
      try {
      await p.goto('https://auth-fixture.test/#/signup');
      const submit = p.locator('.av-form button[type=submit]');
      const email = p.locator('#av-signup-email');
      const otp = p.locator('.av-otp input');
      await email.waitFor();
      if(variant.dark){await p.evaluate(()=>document.documentElement.classList.add('dark'));assert.equal(await p.locator('html').evaluate(e=>e.classList.contains('dark')),true);}
      await p.waitForFunction(()=>!document.querySelector('.av-form button[type=submit]').disabled);
      await p.evaluate(()=>document.fonts.ready);
      if(current)await verifySignupTopInset(p,'contact');
      await snapshot(p,variant.label,width,'01-signup');
      await verifyAuthValidationStability(p,'contact',current);
      await email.fill('');
      if(current) {
        await verifyFields(p,'.av-control input');
        assert.equal(await email.getAttribute('dir'),'ltr');
        assert.equal(await p.locator('.av-form .av-terms').count(),0);
        assert.equal(await p.locator('.av-foot-legal a[href="/privacy.html"]').isVisible(),true);
        assert.equal(await p.locator('.av-foot-legal a[href="/terms.html"]').isVisible(),true);
        assert.equal(await p.locator('.av-aside-kicker').count(),0);
        assert.equal(await p.locator('.av-aside-copy p').count(),0);
        assert.equal(await p.locator('.av-shell').getAttribute('dir'),'rtl');
        assert.equal(await p.locator('.av-card').evaluate(e=>getComputedStyle(e).zoom),'1');
        assert.equal(await p.locator('.av-shell').evaluate(e=>e.scrollWidth<=e.clientWidth),true);
        assert.equal(await email.evaluate(e=>getComputedStyle(e).cursor),'text');
        const rest = await email.evaluate(e=>getComputedStyle(e).borderColor);
        await email.hover();
        await p.waitForFunction(color=>getComputedStyle(document.querySelector("#av-signup-email")).borderColor!==color,rest);
        await email.focus();
        assert.notEqual(await email.evaluate(e=>getComputedStyle(e).boxShadow),'none');
      }
      await submit.click();
      await p.locator('#av-signup-email[aria-invalid="true"]').waitFor();
      await snapshot(p,variant.label,width,'02-validation');
      await email.fill('fixture@example.invalid');
      if(current) assert.equal(await email.getAttribute('aria-describedby'),null);
      await submit.click();
      if(current) {
        await p.locator('.av-form[aria-busy=true]').waitFor();
        assert.equal(await email.isDisabled(),true);
        assert.equal(await submit.evaluate(e=>getComputedStyle(e).cursor),'not-allowed');
      }
      await otp.first().waitFor();
      if(current)await verifySignupTopInset(p,'verify');
      await snapshot(p,variant.label,width,'03-otp');
      if(current) assert.equal(await p.locator('.av-terms').count(),0);
      if(current) {
        await otp.nth(2).fill('۳۴');
        assert.equal(await otp.nth(2).inputValue(),'3');
        assert.equal(await otp.nth(3).inputValue(),'4');
        await otp.nth(3).press('ArrowLeft');
        assert.equal(await otp.nth(2).evaluate(e=>document.activeElement===e),true);
        assert.equal(await otp.first().evaluate(e=>getComputedStyle(e).direction),'ltr');
        assert.equal(await otp.count(),6);
      }
      await otp.first().fill('۱۲۳۴۵۶');
      await p.locator('#av-signup-name').waitFor();
      assert.equal(requests.filter(x=>x==='api/auth/email/confirm').length,1);
      if(current)await verifySignupTopInset(p,'details');
      await snapshot(p,variant.label,width,'04-details');
      await verifyAuthValidationStability(p,'details',current);
      if(current){ assert.equal(await p.locator('.av-form .av-terms').count(),1); assert.equal(await p.locator('.av-form .av-terms a[href="/terms.html"]').count(),1); assert.equal(await p.locator('.av-form .av-terms a[href="/privacy.html"]').count(),1); assert.equal(await p.locator('#av-signup-confirm').getAttribute('placeholder'),'تکرار رمز عبور');await verifyFields(p,'.av-control input'); assert.equal(await p.locator('.av-foot-legal').isVisible(),false); }
      await p.locator('#av-signup-name').fill('کاربر نمونه');
      if(current){await verifyEyeStable(p,'#av-signup-password','[data-action=toggle-signup-pw]');await verifyEyeStable(p,'#av-signup-confirm','[data-action=toggle-signup-confirm]');}else {try{await verifyEyeStable(p,'#av-signup-password','[data-action=toggle-signup-pw]');}catch(e){console.warn('BASELINE EYE MOTION',width,String(e));if(await p.locator('#av-signup-password').getAttribute('type')==='text')await p.locator('[data-action=toggle-signup-pw]').click();}}
      await p.locator('#av-signup-password').fill('fixture1234');
      await p.locator('[data-action=toggle-signup-pw]').click();
      assert.equal(await p.locator('#av-signup-password').getAttribute('type'),'text');
      if(current) assert.ok((await p.locator('[data-action=toggle-signup-pw]').boundingBox()).width>=44);
      await snapshot(p,variant.label,width,"04-details-reveal");
      await p.locator("[data-action=toggle-signup-pw]").click();
      assert.equal(await p.locator("#av-signup-password").getAttribute("type"),"password");
      await p.locator('[data-action=to-login]').click();
      await p.locator('#av-login-email').waitFor();
      await snapshot(p,variant.label,width,'05-login');
      await verifyAuthValidationStability(p,'login',current);
      if(current) {assert.equal(await p.locator('#av-login-password').getAttribute('placeholder'),'رمز عبور');await verifyFields(p,'.av-control input');}
      if(current)await verifyEyeStable(p,"#av-login-password","[data-action=toggle-login-pw]");
      await p.locator("#av-login-password").fill("fixture1234");
      await p.locator("[data-action=toggle-login-pw]").click();
      assert.equal(await p.locator("#av-login-password").getAttribute("type"),"text");
      await snapshot(p,variant.label,width,"05-login-reveal");
      await p.locator("[data-action=toggle-login-pw]").click();
      await p.locator('#av-login-email').fill('fixture@example.invalid');
      await p.locator('[data-action=forgot]').click();
      await p.locator('#av-reset-email').waitFor();
      await snapshot(p,variant.label,width,'06-recovery-contact');
      if(current) {assert.equal(await p.locator('.av-sub').count(),0);await verifyFields(p,'.av-control input');}
      await submit.click();
      await otp.first().waitFor();
      await snapshot(p,variant.label,width,'07-recovery-otp');
      if(current) assert.equal((await p.locator('.av-verify-to').innerText()).trim(),'fixture@example.invalid');
      await otp.first().fill('123456');
      await submit.click();
      await p.locator('#av-reset-password').waitFor();
      await snapshot(p,variant.label,width,'08-recovery-password');
      if(current) {assert.equal(await p.locator('.av-sub').count(),0);assert.equal(await p.locator('#av-reset-password').getAttribute('placeholder'),'حداقل ۸ کاراکتر');await verifyFields(p,'.av-control input');}
      if(current){await verifyEyeStable(p,"#av-reset-password","[data-action=toggle-reset-pw]");await verifyEyeStable(p,"#av-reset-confirm","[data-action=toggle-reset-confirm]");}
      await p.locator("#av-reset-password").fill("fixture1234");
      await p.locator("[data-action=toggle-reset-pw]").click();
      assert.equal(await p.locator("#av-reset-password").getAttribute("type"),"text");
      await snapshot(p,variant.label,width,"08-recovery-reveal");
      await p.locator("[data-action=toggle-reset-pw]").click();
      if(current) {
        const geometry=await p.locator("#av-reset-password").evaluate(e=>({left:parseFloat(getComputedStyle(e).paddingLeft),right:parseFloat(getComputedStyle(e).paddingRight)}));
        assert.ok(geometry.left>=54 && geometry.right>=45);
        if(width<=390){await p.setViewportSize({width,height:400}); await p.locator("#av-reset-password").focus(); assert.equal(await p.locator(".av-card").evaluate(e=>getComputedStyle(e).zoom),"1"); await snapshot(p,variant.label,width,"09-keyboard-height"); await p.setViewportSize({width,height});}
        await p.locator('[data-action=reset-edit-code]').click();
        await otp.first().waitFor();
        assert.equal(await otp.first().inputValue(),'1');
        assert.equal(await otp.nth(5).inputValue(),'6');
        assert.equal(await p.locator('.av-shell').evaluate(e=>e.scrollWidth<=e.clientWidth),true);
      }
      assert.equal(requests.some(x=>x==='api/auth/register'||x==='api/auth/password/reset'),false);
      console.log('PASS',variant.label,width,height,requests.join(' '));
      } catch (error) {
        if(current) throw error;
        console.warn('BASELINE OBSERVED FAILURE',width,height,String(error));
        await snapshot(p,variant.label,width,'observed-failure');
      } finally { await context.close(); }
    }
    // Phone registration synthetic provider and email-without-verification fixtures.
    for (const variant of variants) for (const width of [390,1366]) for (const phoneEnabled of [true,false]) {
      const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
      await context.addInitScript(()=>{sessionStorage.setItem("sampa.introSeen","1");history.replaceState({...history.state,sampaAuthIntent:"continue"},"",location.href)});
      if(variant.dark) await context.addInitScript(()=>{localStorage.setItem('consult.theme','dark');});
      const page=await context.newPage();
      const requests=[];
      try {
        await page.route('**/*',async route=>{
          const u=new URL(route.request().url()),rel=u.pathname.slice(1)||'index.html';
          if(u.hostname!=='auth-fixture.test') return route.abort();
          if(rel.startsWith('api/')){
            let body={};try{body=route.request().postDataJSON()||{}}catch{}
            requests.push({rel,body});
            const data=rel==='api/auth/features'?{phoneVerification:phoneEnabled,emailVerification:phoneEnabled}
              : rel==='api/auth/phone/start'&&body.phone==='09120000000'?{}
              : rel==='api/auth/phone/confirm'&&body.code==='123456'&&body.phone==='09120000000'?{phoneProof:'fixture-only'}
              : rel==='api/auth/email/start'&&body.email==='fixture@example.invalid'?{}
              :null;
            return route.fulfill({status:data?200:400,json:data||{error:'fixture only'}});
          }
          if(rel==='auth-v2.js') return route.fulfill({contentType:'text/javascript',body:variant.js});
          if(rel==='auth-v2.css') return route.fulfill({contentType:'text/css',body:variant.css});
          const f=path.resolve(root,'dist',rel);
          if(!f.startsWith(path.resolve(root,'dist')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return route.fulfill({status:404});
          return route.fulfill({path:f});
        });
        await page.goto('https://auth-fixture.test/#/signup');
        const field=page.locator(phoneEnabled?'#av-signup-phone':'#av-signup-email');
        await field.waitFor();
        if(variant.dark){await page.evaluate(()=>document.documentElement.classList.add('dark'));assert.equal(await page.locator('html').evaluate(e=>e.classList.contains('dark')),true);}
        await page.waitForFunction(()=>!document.querySelector('.av-form button[type=submit]').disabled);
        assert.equal(await field.getAttribute('dir'),'ltr'); if(variant.label.startsWith('after'))await verifyFields(page,'.av-control input');
        await snapshot(page,variant.label,width,phoneEnabled?'10-phone-contact':'11-feature-off-contact');
        await field.fill(phoneEnabled?'۰۹۱۲ ۰۰۰ ۰۰۰۰':'fixture@example.invalid');
        await page.locator('.av-form button[type=submit]').click();
        if(phoneEnabled){
          await page.locator('.av-otp input').first().waitFor();
          await snapshot(page,variant.label,width,'10-phone-otp');
          await page.locator('.av-otp input').first().fill('۱۲۳۴۵۶');
        }
        await page.locator('#av-signup-name').waitFor();
        assert.equal(requests.some(x=>x.rel==='api/auth/register'),false);
        if(phoneEnabled){
          assert.ok(requests.some(x=>x.rel==='api/auth/phone/start'&&x.body.phone==='09120000000'));
          assert.ok(requests.some(x=>x.rel==='api/auth/phone/confirm'&&x.body.code==='123456'));
        } else {
          assert.equal(requests.some(x=>x.rel.startsWith('api/auth/phone/')),false);
          if(variant.label.startsWith('after')) assert.ok(!(await page.locator('.av-verified').innerText()).includes('تأیید شد'));
        }
        await snapshot(page,variant.label,width,phoneEnabled?'10-phone-details':'11-feature-off-details');
        console.log('PASS',variant.label,width,phoneEnabled?'phone':'feature disabled');
      } catch(error){
        if(variant.label.startsWith('after'))throw error;
        console.warn('BASELINE OBSERVED PHONE/FEATURE FAILURE',width,phoneEnabled,String(error));
        await snapshot(page,variant.label,width,'phone-observed-failure');
      }finally{await context.close()}
    }
    // Simulate a failed standalone script. The real React entry point must still
    // expose both public auth forms and an independently functioning eye control.
    for(const dark of [false,true]) for(const [fw,fh] of dimensions){
    const fallback=await browser.newContext({viewport:{width:fw,height:fh},serviceWorkers:'block'});
    if(dark)await fallback.addInitScript(()=>{localStorage.setItem('consult.theme','dark');});
    const page=await fallback.newPage();
    await page.route('**/*',async route=>{
      const u=new URL(route.request().url()), rel=u.pathname.slice(1)||'index.html';
      if(u.hostname!=='auth-fixture.test') return route.abort();
      if(rel==='auth-v2.js') return route.fulfill({contentType:'text/javascript',body:''});
      if(rel==='api/auth/features') return route.fulfill({json:{emailVerification:true,phoneVerification:false}});
      if(rel.startsWith('api/')) return route.fulfill({status:503,json:{error:'fixture only'}});
      const f=path.resolve(root,'dist',rel);
      if(!f.startsWith(path.resolve(root,'dist')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()) return route.fulfill({status:404});
      return route.fulfill({path:f});
    });
    await page.goto('https://auth-fixture.test/#/login');
    await page.locator('#auth-email').waitFor();
    if(dark)await page.evaluate(()=>document.documentElement.classList.add('dark'));
    await page.evaluate(()=>document.fonts.ready);await verifyFields(page,'.auth-input input');
    await verifyAuthValidationStability(page,'login',true,true);
    await verifyEyeStable(page,'#auth-password','.auth-eye');
    await page.locator('#auth-password').fill('fixture1234');
    await page.locator('.auth-eye').first().click();
    assert.equal(await page.locator('#auth-password').getAttribute('type'),'text');
    assert.equal(await page.locator('.auth-eye').first().getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('.auth-eye-crossed').count(),1);
    await snapshot(page,dark?'fallback-dark':'fallback',fw,'login-reveal');
    await page.getByRole('button',{name:'ثبت‌نام کن'}).click();
    await page.locator('#auth-name').waitFor();
    assert.equal(await page.locator('.auth-legal-links a[href="/privacy.html"]').isVisible(),true);
    assert.equal(await page.locator('.auth-legal-links a[href="/terms.html"]').isVisible(),true);
    await verifyFields(page,'.auth-input input');await verifySignupTopInset(page,'contact',true);await snapshot(page,dark?'fallback-dark':'fallback',fw,'signup');
    await fallback.close();
    console.log('PASS React auth fallback',dark?'dark':'light',fw,fh);
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
