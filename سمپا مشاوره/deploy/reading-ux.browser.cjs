/* Actual built public reading routes only; every request intercepted from local files. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const [candidate='dist',before]=process.argv.slice(2);
const dest=process.env.READING_CAPTURE_DIR||'build/reading-visual-qa';
const origin='https://reading-fixture.invalid';
const pages=['guides','math-books','study-plan','daily-study','exam-analysis','parent-checklist','consulting','terms','privacy'];
const untouched=['about','plans','exam-percentage'];
const dimensions=[[320,720],[390,844],[820,1180],[1366,900]];
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.json':'application/json','.webmanifest':'application/manifest+json'};
const variants=[{label:'after-light',root:path.resolve(candidate),dark:false},{label:'after-dark',root:path.resolve(candidate),dark:true}];
if(before)variants.unshift({label:'before-light',root:path.resolve(before),dark:false});
const report=[];
const legalBaseline=new Map();
const normalize=s=>s.replace(/\s+/g,' ').trim();
async function install(context,root){
  await context.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.origin!==origin||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
    const f=path.resolve(root,u.pathname==='/'?'index.html':'.'+decodeURIComponent(u.pathname));
    if(!f.startsWith(root+path.sep))return r.abort();
    const data=await fs.readFile(f).catch(()=>null);
    return r.fulfill({status:data?200:404,contentType:mime[path.extname(f)]||'application/octet-stream',body:data||'not found'});
  });
}
async function capture(p,label,width,slug,full=false){
  await p.screenshot({path:path.join(dest,label+'-'+width+'-'+slug+(full?'-full':'')+'.png'),animations:'disabled',fullPage:full});
}
(async()=>{
 await fs.mkdir(dest,{recursive:true});
 const browser=await chromium.launch({args:['--no-sandbox']});
 try{
  for(const v of variants)for(const [width,height] of dimensions){
   const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
   await context.addInitScript(d=>localStorage.setItem('consult.theme',d?'dark':'light'),v.dark);
   await install(context,v.root);
   const p=await context.newPage();
   try{
    for(const slug of [...pages,...untouched]){
      const target=origin+'/'+slug+'.html';
      await p.goto(target,{waitUntil:'load'});
      await p.evaluate(()=>document.fonts.ready);
      const actual=await p.locator('article h1').innerText();
      assert.ok(actual.trim());
      const result=await p.evaluate(()=>{
        const art=document.querySelector('article').cloneNode(true);
        art.querySelectorAll('aside,nav,details').forEach(n=>n.remove());
        if(document.body.dataset.page==='exam-percentage')art.querySelector('#exam-percent-tool')?.remove(); // calculator form intentionally redesigned; its behavior is tested separately
        return {theme:document.documentElement.classList.contains('dark'),body:art.textContent,h1:document.querySelector('article h1').textContent,overflow:document.documentElement.scrollWidth-innerWidth,links:[...document.querySelectorAll('a[href]')].map(a=>({href:a.getAttribute('href'),local:a.origin===location.origin,pathname:a.pathname,hash:a.hash})),robots:document.querySelector('meta[name=robots]')?.content};
      });
      const key=slug+'-'+width;
      if(v.label==='before-light')legalBaseline.set(key,normalize(result.body));
      else if(before)assert.equal(normalize(result.body),legalBaseline.get(key),slug+' article body changed');
      assert.match(result.robots,/^index,follow/);
      await capture(p,v.label,width,slug);
      if((width===390||width===1366)&&pages.includes(slug)&&!v.dark)await capture(p,v.label,width,slug,true);
      if(v.label.startsWith('after')){
        assert.ok(result.overflow<=1,slug+' horizontal overflow '+width+': '+result.overflow);
        assert.equal(result.theme,v.dark,slug+' theme preference');
        const theme=p.locator('[data-reading-theme]');
        assert.equal(await theme.isVisible(),true);
        const box=await theme.boundingBox();assert.ok(box.width>=44&&box.height>=44,slug+' theme target size');
        assert.equal(await theme.evaluate(e=>getComputedStyle(e).cursor),'pointer');
        assert.equal(await theme.getAttribute('aria-pressed'),String(v.dark));
        const bg=await p.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor);
        await theme.focus();await theme.press('Enter');
        assert.equal(await p.locator('html').evaluate(e=>e.classList.contains('dark')),!v.dark);
        assert.equal(await p.evaluate(()=>localStorage.getItem('consult.theme')),v.dark?'light':'dark');
        assert.notEqual(await p.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor),bg);
        await theme.press('Enter');
        assert.equal(await p.locator('html').evaluate(e=>e.classList.contains('dark')),v.dark);
        const toc=p.locator('details.reading-contents');
        if((pages.includes(slug)&&slug!=='guides')||slug==='exam-percentage'){
          assert.equal(await toc.count(),1,slug+' missing collapsed TOC');
          assert.equal(await toc.evaluate(e=>e.open),false);
          const summary=toc.locator('summary');assert.equal(await summary.evaluate(e=>getComputedStyle(e).cursor),'pointer');
          await summary.focus();await summary.press('Enter');assert.equal(await toc.evaluate(e=>e.open),true);
          const first=toc.locator('a').first();const href=await first.getAttribute('href');
          await first.click();assert.equal(await p.evaluate(h=>Boolean(document.getElementById(h.slice(1))),href),true);
          await summary.press('Enter');assert.equal(await toc.evaluate(e=>e.open),false);
        }
        if(slug==='exam-percentage'){
          const input=p.locator('#correct-count');assert.equal(await input.getAttribute('placeholder'),'۰');
          await input.fill('۱۲');await p.locator('#wrong-count').fill('۳');await p.locator('#blank-count').fill('۵');await p.locator('[data-calculate]').click();
          assert.match(await p.locator('[data-result]').innerText(),/۵۵|55/);
          await p.locator('button[type=reset]').click();assert.equal(await input.inputValue(),'');
          const y=await input.evaluate(e=>e.getBoundingClientRect().top+scrollY);report.push({variant:v.label,width,slug,firstInputY:y,calculatorFixture:true});
        }
        if(slug==='guides'){
          const rows=p.locator('.reading-directory li a');
          assert.ok(await rows.count()>=5);
          for(const row of await rows.all()) {assert.equal(await row.evaluate(e=>getComputedStyle(e).cursor),'pointer');assert.ok((await row.boundingBox()).height>=44);}
          const first=rows.first();assert.deepEqual(await first.evaluate(e=>{const c=getComputedStyle(e,'::after');return [c.borderLeftWidth,c.borderRightWidth];}),['2px','0px']);await first.focus();const outline=await first.evaluate(e=>getComputedStyle(e).outlineStyle);assert.notEqual(outline,'none');
        }
        for(const link of result.links){
          if(!link.local)continue;
          if(link.pathname===new URL(target).pathname&&link.hash)assert.equal(await p.evaluate(h=>Boolean(document.getElementById(decodeURIComponent(h.slice(1)))),link.hash),true,slug+' broken local anchor '+link.hash);
          else if(link.pathname.endsWith('.html'))assert.ok(await fs.stat(path.join(v.root,link.pathname)).then(s=>s.isFile()).catch(()=>false),slug+' missing target '+link.pathname);
        }
        if(slug==='terms') assert.match(await p.locator('.reading-legal-status').innerText(),/مبلغ و شرایط دقیق هر سفارش/);
        if(slug==='privacy') assert.match(await p.locator('.reading-legal-status').innerText(),/نحوهٔ فعلی استفاده از اطلاعات/);
        if(['terms','privacy'].includes(slug))assert.doesNotMatch(await p.locator('.reading-legal-status').innerText(),/تأیید نشده|متن پیشنهادی|تصویب حقوقی|منتشر نشده/);
        if(pages.includes(slug)&&await p.locator('.reading-editorial-meta').count())assert.doesNotMatch(await p.locator('.reading-editorial-meta').innerText(),/تاریخ آخرین بازبینی: ثبت نشده/);
      }
      report.push({variant:v.label,width,slug,overflow:result.overflow,theme:result.theme,links:result.links.length,bodyPreserved:before&&v.label.startsWith('after')});
      console.log('READING PASS',v.label,width,slug,'overflow',result.overflow);
    }
    await p.goto(origin+'/offline.html');
    const robots=await p.locator('meta[name=robots]').getAttribute('content');
    assert.match(robots,/noindex/);
    assert.equal(await p.locator('form,input').count(),0);
    assert.equal(await p.locator('a[href="/"]').count(),1);
    if(v.label.startsWith('after'))assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await capture(p,v.label,width,'offline');
    console.log('OFFLINE PASS',v.label,width,robots);
   }finally{await context.close()}
  }
 }finally{await browser.close();await fs.writeFile(path.join(dest,'observations.json'),JSON.stringify(report,null,2))}
})().catch(e=>{console.error(e);process.exitCode=1});
