/* Fixture-only review of the actual authenticated student finance page bundle.
 * No accounts, real reports, messages or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,tasksFor,dayString} from "../plan";
import type {RecordData,Report,Student,Version} from "../src/types";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.STUDENT_FINANCE_QA_OUT||"build/student-finance-qa");
await mkdir(out,{recursive:true});
const origin="https://student-finance-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه با نام خانوادگی بلند",grade:"دوازدهم تجربی",goal:"هدف تحصیلی نمونه",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"};
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.startDate=today();plan.meta.title="برنامهٔ هفتگی نمونه";
plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30},{id:"fixture-c",duration:60}];
plan.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"study",testCount:10});
plan.cells["0_1"]=cell.parse({subject:"شیمی",topic:"تست آموزشی نمونه",categoryId:"study",testCount:15});
plan.cells["0_2"]=cell.parse({subject:"ریاضی",topic:"مرور خطاها و تمرین",categoryId:"study",testCount:12});
const now=new Date().toISOString(),version:Version={_id:"fixture-v",plan,at:now};
const tasks=tasksFor(plan).filter(t=>t.categoryId!=="rest"),reports:Report[]=tasks.slice(0,2).map((t,i)=>({version:version._id,key:t.key,done:i===0,minutes:i===0?45:15,tests:i===0?10:4,subject:t.subject,topic:t.topic,note:"",reason:i?"نیاز به ادامهٔ تمرین":"",at:now}));
const active:RecordData={current:version,versions:[version],draft:null,events:[{_id:"fixture-msg",kind:"message",author:"fixture-coach",body:"پیام آموزشی نمونه برای بررسی رابط",at:now}],reports,templates:[],planStatus:"published",expires:new Date(Date.now()+14*86400000).toISOString()};
const empty:RecordData={current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting"};
const offers=[{tier:"base",amount:1190000,share:0,days:30,enabled:true},{tier:"smart",amount:1790000,share:0,days:30,enabled:true},{tier:"all",amount:2690000,share:0,days:30,enabled:true}];
const orders=[{_id:"fixture-order-1",student:student.student,coach:student.coach,number:"fixture-001",tier:"smart",amount:1790000,payout:0,at:now,paid:true,until:new Date(Date.now()+14*86400000).toISOString(),receipt:"fixture-receipt"},{_id:"fixture-order-2",student:student.student,coach:student.coach,number:"fixture-002",tier:"base",amount:1190000,payout:0,at:new Date(Date.now()-86400000).toISOString(),paid:false}];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined}),results:unknown[]=[];
const check=process.env.STUDENT_FINANCE_ASSERT==="1";
try{
 for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]] as const){
  for(const [scenario,data] of [["active",active],["waiting",empty],["eligible",empty]] as const){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});const errors:string[]=[],unknown:string[]=[];let mutations=0,quotes=0;
   try{
    await context.addInitScript(()=>sessionStorage.setItem("sampa.consult.token","fixture-only"));
    await context.route("**/*",async (route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
     const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
     if(u.pathname.startsWith("/api/")){
      if(u.pathname==="/api/billing/quote"&&method==="POST"){
        quotes++;const v=route.request().postDataJSON();const offer=offers.find(o=>o.tier===v.tier);
        if(!offer)return json({error:"Fixture offer not found"},400);
        return json({tier:offer.tier,amount:v.code==="FIXTURE10"?Math.round(offer.amount*.9):offer.amount,installments:1,days:30,discount:v.code==="FIXTURE10"?10:0});
      }
      if(method!=="GET"){mutations++;return json({error:"Read-only fixture; no payment order"},409);}
      if(u.pathname==="/api/billing")return json({offers,orders:scenario==="active"?orders:[],level:scenario==="active"?2:0,on:scenario!=="waiting",eligibility:"ready",provider:scenario==="waiting"?null:"signed",pending:null});
      if(u.pathname==="/api/auth/me")return json({user:{id:student.student,name:student.name,role:"user"}});
      if(u.pathname==="/api/desk")return json({coach:null,economy:false,cases:[student],serviceEndsAt:scenario==="active"?Date.parse(orders[0].until!):null});
      if(u.pathname==="/api/student-access")return json({endsAt:scenario==="active"?Date.parse(orders[0].until!):null});
      if(u.pathname===("/api/study/"+student.student))return json(data);
      if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(version);
      if(u.pathname==="/api/live/"+student.student+"/watch")return route.fulfill({status:200,contentType:"text/event-stream",body:""});
      if(u.pathname==="/api/catalog")return json([]);
      if(u.pathname.includes("pulse"))return json([]);
      if(u.pathname.startsWith("/api/exams/"))return json({results:[]});
      unknown.push(u.pathname);return json([],200);
     }
     if(method!=="GET")return route.abort();
     const f=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
     if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();
     const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
    });
    const page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));
    await page.goto(origin+"/#/panel",{waitUntil:"load"});
    const nav=page.getByRole("button",{name:"امور مالی",exact:true}).or(page.locator("#settings-content [data-route='امور مالی']")).filter({visible:true});
    const more=page.locator(".mobile-tabs").getByRole("button",{name:"بیشتر",exact:true});
    if(scenario==="active"){
      if(width<=1119){await more.waitFor();await more.click();}
      await nav.first().waitFor();await nav.first().click();
    }
    const finance=page.locator(".moneyPage");await finance.waitFor();await page.evaluate(()=>document.fonts.ready);
    const dom=await finance.boundingBox(),overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
    if(process.env.STUDENT_FINANCE_NAV_ONLY==="1"){
      const locked=scenario!=="active";
      assert.equal(await page.locator(".subscriptionLocked").count(),locked?1:0);
      assert.equal(await page.locator(".desk > .mobile-tabs").count(),locked?0:1);
      assert.equal(await page.locator(".desk > .body > aside").count(),locked?0:1);
      if(locked){
        assert.equal(await finance.locator(".balance > div > p, .balance .subscriptionTime").count(),0);
        const bounds=await page.locator(".desk").evaluate((el:HTMLElement)=>{
          const body=el.querySelector(".body")!,main=body.querySelector("main")!;
          return {padding:parseFloat(getComputedStyle(el).paddingBottom),body:body.getBoundingClientRect().width,main:main.getBoundingClientRect().width};
        });
        assert.ok(bounds.padding<=20,JSON.stringify(bounds));
        assert.ok(Math.abs(bounds.main-bounds.body)<=1,JSON.stringify(bounds));
      }else{
        assert.equal(await page.locator(width<=1119?".mobile-tabs:visible":".body aside:visible").count(),1);
      }
      assert.equal(overflow,false);
      assert.deepEqual(errors,[]);
      assert.equal(mutations,0);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-navigation.png"),fullPage:true,animations:"disabled"});
      results.push({name,scenario,navHidden:locked,overflow,errors});
      continue;
    }
    const buttons=await page.locator("main button:visible").evaluateAll((els:HTMLElement[])=>els.map(el=>{const r=el.getBoundingClientRect();return {text:el.innerText,w:r.width,h:r.height,cursor:getComputedStyle(el).cursor};}));
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-finance.png"),fullPage:true,animations:"disabled"});
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-finance-viewport.png"),animations:"disabled"});
    if(check){
      assert.equal(overflow,false);
      assert.equal(await finance.locator(".payOffers button").count(),scenario==="active"?0:3);
      assert.equal(await finance.locator(".payHistory").count(),1);
      assert.equal(await finance.locator(".receipt").count(),scenario==="active"?2:0);
      if(scenario==="active")assert.equal(await finance.locator(".receipt").getByRole("button",{name:"صورتحساب PDF"}).count(),1);
    }
    if(scenario==="active"){ assert.equal(await finance.locator(".payCart").count(),0); assert.match(await finance.innerText(),/اشتراک فعال است/); assert.equal(mutations,0); assert.deepEqual(errors,[]); assert.deepEqual(unknown,[]); results.push({name,scenario,dom,overflow,buttons,errors,unknown,mutations,quotes}); continue; }
    const plans=finance.getByRole("region",{name:"انتخاب طرح"});
    await plans.getByRole("button",{name:/افزودن به سبد|انتخاب طرح/}).first().click();
    const cart=finance.getByRole("region",{name:"سبد خرید"});
    await cart.getByText(/مبلغ قابل پرداخت/).waitFor();
    const pay=cart.getByRole("button",{name:"پرداخت",exact:true});
    assert.equal(await pay.isDisabled(),true);
    const coupon=cart.getByRole("textbox");await coupon.fill("FIXTURE10");
    await cart.getByText(/تخفیف ۱۰٪/).waitFor();
    await cart.getByRole("checkbox").check();
    assert.equal(await pay.isDisabled(),scenario!=="eligible");
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-checkout.png"),fullPage:true,animations:"disabled"});
    if(check){
      assert.equal(await coupon.getAttribute("placeholder"),"کد تخفیف");
      assert.equal(await coupon.evaluate((e:HTMLElement)=>getComputedStyle(e).textAlign),"right");
      assert.equal(await pay.evaluate((e:HTMLElement)=>getComputedStyle(e).backgroundImage),"none");
      await coupon.fill("");
      assert.equal(await pay.isDisabled(),true);
      assert.equal(await cart.getByRole("checkbox").isChecked(),false);
      await cart.getByText(/مبلغ قابل پرداخت/).waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    }
    await cart.getByRole("button",{name:"حذف طرح"}).click();
    assert.equal(await cart.count(),0);
    const toggle=page.getByRole("button",{name:"پوستهٔ تیره"});
    if(await toggle.count()){await toggle.click();await page.screenshot({path:resolve(out,scenario+"-"+name+"-dark.png"),fullPage:true,animations:"disabled"});}
    assert.equal(mutations,0);assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
    results.push({name,scenario,dom,overflow,buttons,errors,unknown,mutations,quotes});
   }catch(e){results.push({name,scenario,error:String(e),errors,unknown,mutations});throw e;}
   finally{await context.close();}
  }
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));}
console.log("Student finance fixture reviewed",JSON.stringify(results));
