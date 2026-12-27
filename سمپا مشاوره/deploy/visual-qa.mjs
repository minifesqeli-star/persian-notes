// Local generated-build visual QA. No live site, credentials, or provider calls.
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile, stat } from "node:fs/promises";
import { resolve, relative, extname, sep } from "node:path";
import { createRequire } from "node:module";
import { localPerformanceSnapshot } from "./labPerformance.mjs";
import { samplePhone,sampleEmail,signupFixtureResponse } from "./signupVisualFixture.mjs";
const require=createRequire(import.meta.url);
let chromium;
try { ({chromium}=require("playwright")); } catch {
  throw Error("Install Playwright and its Chromium in the dedicated QA runner first.");
}
const [candidate = "dist", before] = process.argv.slice(2);
const destination = resolve("build/visual-qa");
await mkdir(destination, {recursive:true});
const origin="https://sampa-qa.invalid";
const types={".html":"text/html; charset=utf-8",".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".json":"application/json",".webmanifest":"application/manifest+json",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const sizes=[["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]];
async function installLocalRoutes(context,root,{signup=false,featureGate}={}) {
  await context.route("**/*",async route=>{
    const u=new URL(route.request().url()), method=route.request().method();
    if(u.origin!==origin) return route.abort();
    if(u.pathname.startsWith("/api/")) {
      if(signup&&method==="GET"&&u.pathname==="/api/auth/features"&&featureGate) await featureGate;
      let body;
      if(signup&&method==="POST"&&u.pathname==="/api/auth/phone/start") {
        try { body=route.request().postDataJSON(); } catch { body=null; }
      }
      const result=signup?signupFixtureResponse(method,u.pathname,body):
        {status:503,body:{error:"QA fixture: unavailable"}};
      return route.fulfill({status:result.status,contentType:"application/json",body:JSON.stringify(result.body)});
    }
    if(method!=="GET")return route.abort();
    const path=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
    if(!relative(root,path)||relative(root,path).startsWith(".."+sep))return route.abort();
    const content=await readFile(path).catch(()=>null);
    if(!content)return route.fulfill({status:404,body:"Not found"});
    return route.fulfill({status:200,contentType:types[extname(path)]||"application/octet-stream",body:content});
  });
}
async function overflow(page) {
  return page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
}
async function contactLayout(field) {
  const report=await field.evaluate(input=>{
    const c=getComputedStyle(input), p=getComputedStyle(input,"::placeholder");
    const icon=input.parentElement.querySelector(".av-ic,.auth-input > svg");
    const r=input.getBoundingClientRect(), i=icon?.getBoundingClientRect();
    const textRight=r.right-parseFloat(c.borderRightWidth)-parseFloat(c.paddingRight);
    return {direction:c.direction,alignment:c.textAlign,placeholderDirection:p.direction,
      placeholderAlignment:p.textAlign,iconClearance:i?i.left-textRight:null};
  });
  assert.equal(report.direction,"ltr","Contact value must be LTR");
  assert.equal(report.alignment,"right","Contact value must remain right-aligned");
  assert.equal(report.placeholderDirection,"ltr","Contact placeholder must be LTR");
  assert.equal(report.placeholderAlignment,"right","Contact placeholder must remain right-aligned");
  assert(report.iconClearance===null||report.iconClearance>=4,"Contact text can overlap icon");
  return report;
}
async function signupSuccess(browser,root,viewport,name) {
  const context=await browser.newContext({viewport,deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});
  try {
    await installLocalRoutes(context,root,{signup:true});
    const page=await context.newPage();
    await page.goto(origin+"/#/signup",{waitUntil:"load"});
    const phone=page.locator("input[type=tel]:visible").first();
    await phone.waitFor({state:"visible"});
    const nameField=page.locator('input[autocomplete=name]:visible').first();
    if(await nameField.count())await nameField.fill("دانش‌آموز نمونه");
    const layout=await contactLayout(phone);
    await phone.fill(samplePhone);
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:resolve(destination,"candidate-"+name+"-signup-phone-fixture.png"),animations:"disabled",fullPage:true});
    assert(!(await overflow(page)),"Phone signup overflow in "+name);
    await page.getByRole("button",{name:/دریافت کد تأیید/}).first().click();
    const digits=page.locator(".av-otp:visible input,.code-boxes:visible input");
    await digits.first().waitFor({state:"visible"});
    assert.equal(await digits.count(),6,"OTP must have six boxes");
    const number=page.locator(".av-verify-to:visible bdi,.auth-verify-to:visible bdi").first();
    await number.waitFor({state:"visible"});
    assert.equal(await number.getAttribute("dir"),"ltr");
    const displayed=(await number.innerText()).replace(/[۰-۹]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)));
    assert.equal(displayed,samplePhone,"Visible OTP destination differs from sample contact");
    assert(!(await overflow(page)),"OTP overflow in "+name);
    await page.screenshot({path:resolve(destination,"candidate-"+name+"-signup-otp-fixture.png"),animations:"disabled",fullPage:true});
    await page.getByRole("button",{name:/ویرایش شماره|تغییر شماره/}).first().click();
    await phone.waitFor({state:"visible"});
    assert.equal((await phone.inputValue()).replace(/\s/g,""),samplePhone);
    return {label:"candidate",viewport:name,route:"#/signup",scenario:"mock-phone-start",sixDigits:true,destinationLtr:true,editContact:true,contactLayout:layout,horizontalOverflow:false};
  } finally {await context.close();}
}
async function signupLateCapabilities(browser,root) {
  const context=await browser.newContext({viewport:{width:320,height:720},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});
  let release;
  const featureGate=new Promise(r=>{release=r;});
  try {
    await installLocalRoutes(context,root,{signup:true,featureGate});
    const page=await context.newPage();
    await page.goto(origin+"/#/signup",{waitUntil:"load"});
    const email=page.locator("input[type=email]:visible").first();
    await email.waitFor({state:"visible"});
    const layout=await contactLayout(email);
    await email.fill(sampleEmail);
    release();
    // Wait for the enabled mobile alternative rather than guessing elapsed time.
    await page.getByRole("button",{name:/ادامه با شماره موبایل|شماره موبایل/}).first().waitFor({state:"visible"});
    assert.equal(await email.inputValue(),sampleEmail);
    assert(!(await overflow(page)),"Late capability signup overflow");
    await page.screenshot({path:resolve(destination,"candidate-compact-signup-late-capability-fixture.png"),animations:"disabled",fullPage:true});
    return {label:"candidate",viewport:"compact",route:"#/signup",scenario:"mock-late-capability",emailPreserved:true,contactLayout:layout,horizontalOverflow:false};
  } finally {release();await context.close();}
}

async function verifyLandingInteraction(page,name) {
  await page.goto(origin+"/coaches.html");
  await page.locator("#coaches h1").waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const titleMeasurements=await page.locator("#coaches h1.sp-single-title").evaluateAll(els=>els.map(el=>{
    const range=document.createRange();range.selectNodeContents(el);
    const rect=range.getBoundingClientRect();
    const lines=[...range.getClientRects()].filter(r=>r.width>0);
    return {text:el.textContent,available:el.clientWidth,width:rect.width,lines:new Set(lines.map(r=>Math.round(r.top))).size,whiteSpace:getComputedStyle(el).whiteSpace};
  }));
  assert.equal(titleMeasurements.length,1,"Directory heading exists");
  for(const t of titleMeasurements) {
    assert.equal(t.whiteSpace,"nowrap",name+" "+t.text);
    assert.equal(t.lines,1,name+" wraps "+t.text);
    assert(t.width<=t.available+1,name+" title overflow "+JSON.stringify(t));
  }
  const top=page.locator('footer a[href="#page-top"]');
  await top.scrollIntoViewIfNeeded();
  await top.click();
  await page.waitForFunction(()=>window.scrollY<=1);
  await page.goto(origin+"/guides.html");
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await overflow(page),false,name+" journal overflow");
  const cards=page.locator(".reading-directory li:has(.guide-summary)"),count=await cards.count();
  assert(count>=3,"Expected journal articles");
  const heights=()=>cards.evaluateAll(els=>els.map(el=>({h:el.getBoundingClientRect().height,open:!!el.querySelector("details")?.open})));
  const initial=await heights();
  for(let i=0;i<count;i++){
    const summary=cards.nth(i).locator("summary");
    await summary.click();
    const opened=await heights();
    assert.equal(opened[i].open,true,name+" clicked article not open");
    for(let j=0;j<count;j++)if(j!==i){
      assert.equal(opened[j].open,initial[j].open,name+" neighbour opened unexpectedly");
      assert(Math.abs(opened[j].h-initial[j].h)<=1,name+" neighbour stretched "+j+" "+initial[j].h+"→"+opened[j].h);
    }
    await summary.click();
    const closed=await heights();
    assert.equal(closed[i].open,false,name+" article did not close");
  }
  console.log("PASS independent journal, single-line headings, footer top",name,JSON.stringify(titleMeasurements));
  return {titleMeasurements,independentJournal:count,footerBackToTop:true};
}

const results=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try {
  for (const [label, directory] of [["candidate",candidate],...(before?[["baseline",before]]:[])]) {
    const root=resolve(directory);
    assert((await stat(resolve(root,"index.html"))).isFile(),"Missing generated HTML");
    for (const [name,width,height] of sizes) {
      const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});
      let page;
      try {
        await context.addInitScript(()=>{
          const observed={supported:PerformanceObserver.supportedEntryTypes||[],lcp:[],shifts:[],longtasks:[]};
          window.__sampaLabObserved=observed;
          for(const type of ["largest-contentful-paint","layout-shift","longtask"]) {
            if(!observed.supported.includes(type))continue;
            try {
              const observer=new PerformanceObserver(list=>{
                for(const e of list.getEntries()) {
                  if(type==="largest-contentful-paint") observed.lcp.push(e.startTime);
                  if(type==="layout-shift") observed.shifts.push({startTime:e.startTime,value:e.value,hadRecentInput:e.hadRecentInput});
                  if(type==="longtask") observed.longtasks.push(e.duration);
                }
              });
              observer.observe({type,buffered:true});
            } catch { observed.supported=observed.supported.filter(t=>t!==type); }
          }
        });
        await installLocalRoutes(context,root);
        page=await context.newPage();
        await page.goto(origin+"/",{waitUntil:"load"});
        await page.locator("h1").first().waitFor({state:"visible"});
        await page.evaluate(()=>document.fonts.ready);
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        const lab=localPerformanceSnapshot(await page.evaluate(()=>window.__sampaLabObserved));
        await page.screenshot({path:resolve(destination,label+"-"+name+"-home.png"),fullPage:true,animations:"disabled"});
        const overflow=await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth+1);
        const planSection=page.locator("#plans");
        if(await planSection.count()) await planSection.screenshot({path:resolve(destination,label+"-"+name+"-plans.png"),animations:"disabled"});
        if(label==="candidate"){
          assert.equal(await page.locator("#faq").count(),0);
          await page.goto(origin+"/faq.html");
          await page.locator("#faq details summary").first().waitFor();
        }
        const summary=page.locator("#faq details summary").first();
        let accordion=null;
        if(await summary.count()){
          await summary.focus(); await summary.press("Enter");
          accordion=await summary.evaluate(el=>Boolean(el.closest("details")?.open));
        }
        results.push({label,viewport:name,route:"/",horizontalOverflow:overflow,faqKeyboardExpanded:accordion,localPerformance:lab});
        if(label==="candidate"){
          assert(!overflow,"Horizontal overflow on "+name);
          assert.equal(accordion,true,"FAQ keyboard activation failed on "+name);
          results.push({label,viewport:name,route:"/",...await verifyLandingInteraction(page,name)});
        }
        await page.goto(origin+"/#/signup",{waitUntil:"load"});
        await page.getByRole("heading",{level:1,name:/ثبت.?نام|ساخت حساب کاربری/}).waitFor({state:"visible"});
        await page.evaluate(()=>document.fonts.ready);
        await page.screenshot({path:resolve(destination,label+"-"+name+"-signup.png"),fullPage:true,animations:"disabled"});
        const signupOverflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
        const layout=label==="candidate" ? await contactLayout(page.locator('input[type=email]:visible').first()) : undefined;
        results.push({label,viewport:name,route:"#/signup",horizontalOverflow:signupOverflow,contactLayout:layout});
        if(label==="candidate") assert(!signupOverflow,"Signup horizontal overflow on "+name);
      } finally { await context.close(); }
    }
  }
  for(const [name,width,height] of sizes.filter(([name])=>["phone","compact"].includes(name)))
    results.push(await signupSuccess(browser,resolve(candidate),{width,height},name));
  results.push(await signupLateCapabilities(browser,resolve(candidate)));
} finally {
  await browser.close();
  await writeFile(resolve(destination,"observations.json"),JSON.stringify({scope:"generated builds with API outage plus separate candidate mock signup only; no SMS, verification, registration or production; manual review required",results},null,2));
}
