import {qaPanelButton} from "./qa-panel-destination";
/* Test actual generated planner UI using synthetic read-only fixture routes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import { resolve,relative,extname,sep } from "node:path";
import { createRequire } from "node:module";
import { newWeek,saturday,today,when,schema,cell } from "../plan";
import type { RecordData,Student,Version } from "../src/types";
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const root=resolve(process.argv[2]||"dist"),before=process.argv[3]?resolve(process.argv[3]):null,out=resolve(process.env.SELECT_QA_OUT||"build/select-popup-qa");await mkdir(out,{recursive:true});
const origin="https://sampa-select-fixture.invalid", types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه",grade:"دوازدهم تجربی",goal:"کنکور",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"};
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.startDate=schema.shape.startDate.parse(when(saturday(today()),7));plan.weeksCount=2;plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:90}];plan.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"edu_test",testCount:10});const version:Version={_id:"fixture-v",plan,at:new Date().toISOString()};
const data:RecordData={current:null,versions:[],draft:{rev:1,plan},events:[],reports:[],templates:[],planStatus:"waiting"};
const legacy=process.env.CHROMIUM_OLD==="1";
const launch=()=>chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage",...(legacy?["--single-process","--no-zygote","--disable-setuid-sandbox","--use-gl=angle","--use-angle=swiftshader","--in-process-gpu"]:[])]});const results:unknown[]=[];
const variants:[string,number,number,string,boolean,string][]=[["desktop-light",1366,900,"light",false,"fallback"],["desktop-dark",1440,900,"dark",false,"fallback"],["tablet",900,1180,"light",false,"fallback"],["phone",390,844,"dark",true,"fallback"],["compact",320,720,"light",false,"fallback"],["desktop-native",1366,900,"light",false,"native"]];
if(before)variants.unshift(["baseline",1366,900,"light",false,"before"]);
for(const [name,width,height,theme,touch,mode] of variants){
 if(mode==="native"&&legacy)continue;
 const browser=await launch(),context=await browser.newContext({viewport:{width,height},colorScheme:theme,serviceWorkers:"block",reducedMotion:name==="compact"?"reduce":"no-preference",hasTouch:touch});
 const errors:string[]=[],writes:string[]=[];let page:any;
 try {
  await context.addInitScript((data:{theme:string})=>{sessionStorage.setItem("sampa.consult.token","fixture-only");localStorage.setItem("consult.theme",data.theme);}, {theme});
  const dir=mode==="before"?before!:root;
  await context.route("**/*",async (route:any)=>{
   const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
   const json=(body:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(body)});
   if(u.pathname.startsWith("/api/")){
    if(method!=="GET"){writes.push(u.pathname);return json({error:"Read-only fixture"},409);}
    if(u.pathname==="/api/auth/me")return json({user:{id:student.coach,name:"مشاور نمونه",role:"coach"}});
    if(u.pathname==="/api/desk")return json({coach:{uid:student.coach,name:"مشاور نمونه",bio:"نمونه",capacity:10,active:true,email:"fixture@example.invalid"},economy:false,cases:[student],avatar:{enabled:true,preference:"boy",path:"/avatars/clay-boy-01.webp"}});
    if(u.pathname==="/api/study/"+student.student)return json(data);
    if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(version);
    if(u.pathname==="/api/live/"+student.student+"/watch")return route.fulfill({status:200,contentType:"text/event-stream",body:""});
    if(u.pathname==="/api/advisor/"+student.student+"/availability")return json({eligible:true,consented:true,available:true,planningAvailable:true,examAvailable:true,planningConsentRequired:false});
    if(u.pathname.startsWith("/api/exams/"))return json({results:[],files:[],level:1});
    return json([]);
   }
   const p=resolve(dir,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
   if(p===dir||relative(dir,p).startsWith(".."+sep))return route.abort();
   const bytes=await readFile(p).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(p)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
  });
  page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));await page.goto(origin+"/#/panel",{waitUntil:"load"});
  const roster=page.locator(".roster .profileLink").first();await roster.waitFor();await roster.click();await page.locator(".studyHome").waitFor();
  const mobile=width<=760, menu=mobile?page.locator(".mobile-tabs"):page.locator(".body aside");const nav=qaPanelButton(page,menu,mobile?"برنامه":"برنامه‌ساز",mobile);
  if(mobile&&!(await nav.isVisible()))await menu.getByRole("button",{name:"بیشتر",exact:true}).click();
  await nav.click();const planner=page.locator(".planStudio");await planner.waitFor();await page.evaluate(()=>document.fonts.ready);
  const part=planner.getByRole("tab",{name:"پارت‌بندی",exact:true}), partText=planner.getByText("پارت‌بندی",{exact:true}).first();
  if(await part.count())await part.click();else if(await partText.isVisible())await partText.click();
  const more=planner.getByRole("button",{name:"عملیات بیشتر",exact:true});const drawerOpened=await more.isVisible();if(drawerOpened){await more.click();await page.locator("dialog.planDrawer[open]").waitFor();}
  const select=page.locator('select[aria-label="روز"]:visible').first();await select.waitFor();await page.waitForTimeout(360);
  if(mode==="fallback"&&!legacy)await page.addStyleTag({content:"select,select::picker(select){appearance:auto!important}"});
  const supports=await select.evaluate((el:HTMLSelectElement)=>({base:CSS.supports("appearance","base-select"),appearance:getComputedStyle(el).appearance,optionCount:el.options.length,groups:el.querySelectorAll("optgroup").length}));
  assert(supports.groups>=2&&supports.optionCount>=12,JSON.stringify(supports));
  const previous=await select.inputValue();
  const shot=async(step:string)=>{await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:resolve(out,name+"-"+step+".png"),animations:"disabled",fullPage:false});};
  await shot("01-closed");
  if(touch)await select.tap();else await select.click();await page.waitForTimeout(220);
  if(mode==="before"){
   await shot("02-native-browser");await page.keyboard.press("Escape");assert.equal(await page.locator(".sampaSelectChoices").count(),0);
   results.push({name,supports,custom:false,nativePopupNotDOM:true});continue;
  }
  if(mode==="native"){
   assert.equal(supports.appearance,"base-select");assert.equal(await page.locator(".sampaSelectChoices").count(),0);
   const styled=await select.evaluate((el:HTMLSelectElement)=>({background:getComputedStyle(el,"::picker(select)").backgroundColor,radius:getComputedStyle(el,"::picker(select)").borderRadius}));
   await shot("02-native-themed");await page.keyboard.press("Escape");results.push({name,supports,styled});continue;
  }
  const popup=page.locator(".sampaSelectChoices");await popup.waitFor();assert.equal(await popup.getAttribute("role"),"listbox");
  const geometry=await popup.evaluate((el:HTMLElement)=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,scroll:el.scrollHeight>el.clientHeight,overflow:document.documentElement.scrollWidth-innerWidth,direction:getComputedStyle(el).direction,bg:getComputedStyle(el).backgroundColor,groups:el.querySelectorAll('[role="group"]').length,selected:el.querySelectorAll('[aria-selected="true"]').length};});
  assert(geometry.left>=-1&&geometry.right<=width+1&&geometry.top>=-1&&geometry.bottom<=height+1&&geometry.overflow<=1&&geometry.direction==="rtl"&&geometry.groups>=2&&geometry.selected===1&&geometry.scroll,JSON.stringify(geometry));
  assert.equal(await select.getAttribute("aria-expanded"),"true");assert.equal(await select.getAttribute("aria-controls"),await popup.getAttribute("id"));
  await shot("02-themed-popup");await page.keyboard.press("Escape");await popup.waitFor({state:"detached"});
  assert.equal(await select.inputValue(),previous);assert.equal(await select.getAttribute("aria-expanded"),null);
  if(drawerOpened)assert.equal(await page.locator("dialog.planDrawer[open]").count(),1,"Escape from picker must not close parent drawer");
  await select.focus();await page.keyboard.press("Space");await popup.waitFor();await page.keyboard.press("End");assert(await select.getAttribute("aria-activedescendant"));
  const selectedLabel=await popup.locator("[data-active=true]").innerText();await page.keyboard.press("Enter");await popup.waitFor({state:"detached"});assert.notEqual(await select.inputValue(),previous);
  const opt=await select.evaluate((el:HTMLSelectElement)=>Array.from(el.options).find(o=>!o.disabled)!.value);
  if(touch)await select.tap();else await select.click();await popup.waitFor();const firstChoice=popup.locator("[data-choice]:not([aria-disabled=true])").first();if(touch)await firstChoice.tap();else await firstChoice.click();await popup.waitFor({state:"detached"});assert.equal(await select.inputValue(),opt);
  await select.selectOption(opt);assert.equal(await select.inputValue(),opt);assert.equal(await popup.count(),0);await shot("03-selected");
  // Exercise native validity, event count, optgroup disabling, tab, reset and
  // a detached anchor in a separate synthetic modal on the same generated app.
  await page.evaluate(()=>{const d=document.createElement("dialog");d.id="select-qa-dialog";d.setAttribute("aria-label","انتخاب آزمایشی");
    d.innerHTML='<form id="select-qa-form"><label>آزمون انتخاب<select name="choice" required><option value="">انتخاب کنید</option><optgroup label="غیرفعال" disabled><option value="disabled-group">نباید انتخاب شود</option></optgroup><optgroup label="فعال"><option value="disabled" disabled>غیرفعال</option><option value="a">الف</option><option value="b">ب</option></optgroup></select></label><button type="button" id="qa-after">بعدی</button><button type="reset">بازنشانی</button></form>';
    document.body.append(d);d.showModal();(window as any).__selectQAChanges=0;d.querySelector("select")!.addEventListener("change",()=>{(window as any).__selectQAChanges++});
  });
  const formSelect=page.locator("#select-qa-form select");assert.equal(await formSelect.evaluate((el:HTMLSelectElement)=>el.validity.valueMissing),true);
  await formSelect.click();await popup.waitFor();const disabled=popup.getByRole("option",{name:"نباید انتخاب شود"});assert.equal(await disabled.getAttribute("aria-disabled"),"true");
  await disabled.click({force:true});assert.equal(await formSelect.inputValue(),"");
  await page.keyboard.press("End");await page.keyboard.press("Enter");await popup.waitFor({state:"detached"});
  assert.equal(await formSelect.inputValue(),"b");assert.equal(await formSelect.evaluate((el:HTMLSelectElement)=>new FormData(el.form!).get("choice")),"b");
  assert.equal(await formSelect.evaluate((el:HTMLSelectElement)=>el.validity.valid),true);assert.equal(await page.evaluate(()=> (window as any).__selectQAChanges),1);
  await formSelect.click();await popup.waitFor();await page.keyboard.press("Tab");await popup.waitFor({state:"detached"});assert.equal(await page.locator("#qa-after").evaluate((el:HTMLElement)=>document.activeElement===el),true);
  await page.locator("#select-qa-form button[type=reset]").click();assert.equal(await formSelect.inputValue(),"");
  await formSelect.click();await popup.waitFor();await page.evaluate(()=>document.querySelector("#select-qa-form select")?.remove());await popup.waitFor({state:"detached"});
  await page.evaluate(()=>document.getElementById("select-qa-dialog")?.remove());
  // The actual planner settings form, no submit. The same popup must remain
  // inside the current dialog and let Escape dismiss only the picker.
  if(!drawerOpened){await planner.getByRole("button",{name:"گزینه‌های برنامه",exact:true}).click();await page.locator("dialog.planDrawer[open]").waitFor();}
  let drawer=page.locator("dialog.planDrawer[open]");await drawer.getByRole("button",{name:"تنظیم برنامه",exact:true}).click();
  const weeks=page.locator('dialog.planDrawer[open] select[name="weeks"]');await weeks.waitFor();await page.waitForTimeout(330);await weeks.click();await popup.waitFor();await shot("04-settings-popup");await page.keyboard.press("Escape");await popup.waitFor({state:"detached"});
  assert.equal(await weeks.inputValue(),"2");assert(await drawer.isVisible());
  await drawer.getByRole("button",{name:"بستن",exact:true}).click();await drawer.waitFor({state:"detached"});
  // Account disclosure owns outside-press handling. A picker opened in the
  // account request must remain inside that DOM disclosure when selected.
  await page.locator(".account").first().click();
  if(await page.locator(".phoneCapsuleNav").isVisible()){
    const settings=page.locator("#settings-content");await settings.waitFor();const kind=settings.getByRole("combobox",{name:"ظاهر آواتار"});await kind.waitFor();await kind.click();await popup.waitFor();
    assert.equal(await kind.getAttribute("aria-controls"),await popup.getAttribute("id"));await page.keyboard.press("Escape");await popup.waitFor({state:"detached"});assert.equal(await kind.inputValue(),"boy");await shot("05-account-selection");
  }else{
    const menuRegion=page.locator(".accountMenu");await menuRegion.waitFor();await menuRegion.getByRole("button",{name:"درخواست اصلاح یا حذف اطلاعات من",exact:true}).click();
    const kind=menuRegion.locator('select[name="kind"]');await kind.waitFor();await kind.click();await popup.waitFor();assert(await popup.evaluate((e:HTMLElement)=>!!e.closest(".accountMenu")));
    await popup.getByRole("option",{name:"حذف اطلاعات",exact:true}).click();await popup.waitFor({state:"detached"});assert(await menuRegion.isVisible());assert.equal(await kind.inputValue(),"حذف اطلاعات");
    await shot("05-account-selection");await page.keyboard.press("Escape");
  }
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  results.push({name,supports,geometry,selectedLabel,nativeForm:true,disabled:true,required:true,tab:true,escapeParentRetained:true,removedAnchor:true,plannerSettings:true,accountDisclosure:true,changeEvents:1,errors,writes});
 }finally{if(page)await page.screenshot({path:resolve(out,name+"-last.png"),animations:"disabled"}).catch(()=>{});await context.close().catch(()=>{});await browser.close().catch(()=>{});}
}
await writeFile(resolve(out,"results.json"),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
