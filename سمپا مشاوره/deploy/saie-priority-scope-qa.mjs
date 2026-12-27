import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';
const out=resolve('build/saie-priority-scope-qa');await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const num=s=>Number(s.replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).match(/\d+\s*تست/)?.[0].match(/\d+/)?.[0]);
const results=[];
try{for(const [device,w,h] of [['desktop',1366,900],['mobile',390,844]]){
const page=await browser.newPage({viewport:{width:w,height:h},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
const open=async()=>{await page.goto(pathToFileURL(resolve('build/saie-draft.html')).href);await page.locator('.saieGenerate:enabled').waitFor();await page.getByLabel('سقف روزانه راهبرد').fill('480');};
const check=async(label,range,only=false)=>{await page.locator('.saieGenerate').click();await page.locator('.assistantApply').waitFor({timeout:8000});const summary=await page.locator('.studySummary').innerText();assert.equal(await page.locator('[role=alert]:visible').count(),0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:resolve(out,device+'-'+label+'.png'),fullPage:true});await page.locator('.assistantApply').click();await page.getByRole('heading',{name:'پیش‌نویس آماده است'}).waitFor();const headings=await page.locator('.demoResult article h3').allTextContents();const tests=headings.map(num),subjects=[...new Set(await page.locator('.demoResult article p b').allTextContents())];assert.equal(tests.length,7);assert.ok(tests.every(t=>t>=range[0]&&t<=range[1]),JSON.stringify(tests));if(only){assert.deepEqual(subjects,['شیمی']);assert.match(summary,/تست باقی‌مانده/);}else assert.ok(subjects.length>=3,JSON.stringify(subjects));results.push({device,label,tests,subjects,summary});};
await open();await page.locator('.studyProfile > summary').click();await page.getByLabel('رشته راهبرد').selectOption('math');await page.locator('.studyRequest textarea').fill('دانش آموز متوسط رشته ریاضی پایه دوازدهم، برنامه کنکور ۸ ساعت');await check('field',[75,120]);
await open();await page.locator('.studyRequest textarea').fill('روی شیمی بیشتر کار کن');await check('priority',[75,120]);
for(const restricted of [false,true]){await open();await page.locator('.studyBooks > summary').click();await page.getByLabel('جست‌وجوی کتاب یا مبحث').fill('شیمی');await page.locator('.studyShelf details > summary').first().click();await page.locator('.studyShelf details input[type=checkbox]').first().check();const checkScope=page.getByRole('checkbox',{name:'فقط مباحث انتخابی'});assert.equal(await checkScope.isChecked(),false);if(restricted)await checkScope.check();await check(restricted?'restricted':'optional',restricted?[35,35]:[75,120],restricted);}
assert.deepEqual(errors,[]);await page.close();}}
finally{await browser.close()}
await writeFile(resolve(out,'results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
