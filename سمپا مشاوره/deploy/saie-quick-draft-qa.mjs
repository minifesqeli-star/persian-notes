// Browser regression using the real Assistant component in a self-contained synthetic fixture.
// Run node deploy/saie-draft-preview.mjs, then this script (Playwright installed separately).
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
const out=resolve("build/saie-quick-draft-qa");
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
const results=[];
try {
 for(const [name,width,height] of [["desktop",1366,900],["phone",390,844]]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:"reduce"});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  const open=async()=>{await page.goto(pathToFileURL(resolve("build/saie-draft.html")).href);await page.locator(".saieGenerate:enabled").waitFor();};
  const generate=async()=>{await page.locator(".saieGenerate").click();await page.locator(".assistantApply").waitFor({timeout:8000});assert.equal(await page.locator("[role=alert]:visible").count(),0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);return page.locator(".studyRow").count();};
  await open();
  // Default settings do not need exam selection, resource mapping or history.
  assert.equal(await page.locator(".studyControls details[open]").count(),0);
  assert(await page.locator(".studyAction").evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector(".studyControls").getBoundingClientRect().top+1));
  await page.screenshot({path:resolve(out,name+"-setup.png"),fullPage:true});
  const week=await generate();
  assert.equal(await page.locator(".studyTask h4").count(),7);
  await page.screenshot({path:resolve(out,name+"-week.png"),fullPage:true});
  await page.locator(".assistantApply").click();await page.getByRole("heading",{name:"پیش‌نویس آماده است"}).waitFor();
  assert.match(await page.locator(".demoResult").innerText(),/بدون انتشار/);
  const scopes=[];
  for(const scope of ["یک روز","یک پارت"]){
   await open();await page.getByRole("button",{name:scope,exact:true}).click();
   for(const day of [0,6]){
    await page.getByLabel("روز هدف",{exact:true}).selectOption(String(day));
    await page.locator(".studyRequest textarea").fill("از ساعت ۸ تا ۱۲");
    const count=await generate();
    assert.equal(await page.locator(".studyTask h4").count(),1);
    assert.match(await page.locator(".studyTask h4").innerText(),day===0?/شنبه/:/جمعه/);
    if(scope==="یک پارت")assert.equal(count,1);
    scopes.push({scope,day,count});
    await page.getByRole("button",{name:"تغییر تنظیمات",exact:true}).click();
   }
  }
  // Confirmed event is explicit and uses the actual end; no default hard deadline.
  await open();await page.getByRole("button",{name:"یک روز",exact:true}).click();await page.getByLabel("روز هدف",{exact:true}).selectOption("6");
  await page.locator(".studyExam > summary").click();
  await page.getByRole("checkbox",{name:/دانش‌آموز در این آزمون شرکت می‌کند/}).check();
  await page.getByRole("checkbox",{name:/تحلیل آزمون/}).check();
  await page.getByLabel("پایان قطعی آزمون").fill("12:00");
  await generate();
  assert.match(await page.locator(".studyRow").innerText(),/۱۸۰ دقیقه/);
  await page.locator(".assistantApply").click();await page.getByRole("heading",{name:"پیش‌نویس آماده است"}).waitFor();
  assert.equal(errors.length,0);
  results.push({name,week,scopes,examAnalysisMinutes:180,errors});
  await page.close();
 }
 await writeFile(resolve(out,"results.json"),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}
