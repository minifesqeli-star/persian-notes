/* Fixture-only review of the actual authenticated student conversation bundle.
 * No accounts, real reports, messages or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,tasksFor,dayString} from "../plan";
import type {RecordData,Report,Student,Version} from "../src/types";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.STUDENT_CHAT_QA_OUT||"build/student-chat-qa");
await mkdir(out,{recursive:true});
const origin="https://student-chat-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه با نام خانوادگی بلند",grade:"دوازدهم تجربی",goal:"هدف تحصیلی نمونه",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"};
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.startDate=today();plan.meta.title="برنامهٔ هفتگی نمونه";
plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30},{id:"fixture-c",duration:60}];
plan.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"study",testCount:10});
plan.cells["0_1"]=cell.parse({subject:"شیمی",topic:"تست آموزشی نمونه",categoryId:"study",testCount:15});
plan.cells["0_2"]=cell.parse({subject:"ریاضی",topic:"مرور خطاها و تمرین",categoryId:"study",testCount:12});
const now=new Date().toISOString(),version:Version={_id:"fixture-v",plan,at:now};
const tasks=tasksFor(plan).filter(t=>t.categoryId!=="rest"),reports:Report[]=tasks.slice(0,2).map((t,i)=>({version:version._id,key:t.key,done:i===0,minutes:i===0?45:15,tests:i===0?10:4,subject:t.subject,topic:t.topic,note:"",reason:i?"نیاز به ادامهٔ تمرین":"",at:now}));
const active:RecordData={current:version,versions:[version],draft:null,events:[
  {_id:"fixture-msg1",kind:"message",author:student.coach,body:"سلام؛ گزارش مطالعه را دیدم. برای ادامهٔ برنامه آماده‌ای؟",at:new Date(Date.now()-60000*60).toISOString(),seen:now,pinned:true},
  {_id:"fixture-msg2",kind:"message",author:student.student,body:"سلام، بله. فعالیت‌های امروز را شروع کردم.",at:new Date(Date.now()-60000*30).toISOString(),seen:now,reply:"fixture-msg1"},
  {_id:"fixture-msg3",kind:"message",author:student.coach,body:"فایل آموزشی نمونه",media:"fixture-file",mime:"application/pdf",at:new Date(Date.now()-60000*15).toISOString(),seen:now},
  {_id:"fixture-meeting",kind:"meeting",author:student.coach,body:"جلسهٔ بررسی پیشرفت",at:now,date:new Date(Date.now()+86400000).toISOString(),seen:now}
],reports,templates:[],planStatus:"published",expires:new Date(Date.now()+14*86400000).toISOString()};
const empty:RecordData={current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting"};
const browser=await chromium.launch(),results:unknown[]=[];
const check=process.env.STUDENT_CHAT_ASSERT==="1";
try{
 for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]] as const){
  for(const [scenario,data] of [["active",active],["waiting",empty]] as const){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});const errors:string[]=[],unknown:string[]=[];let mutations=0;
   try{
    await context.addInitScript(()=>sessionStorage.setItem("sampa.consult.token","fixture-only"));
    await context.route("**/*",async (route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
     const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
     if(u.pathname.startsWith("/api/")){
      if(method!=="GET"){mutations++;return json({error:"Read-only fixture"},409);}
      if(u.pathname==="/api/auth/me")return json({user:{id:student.student,name:student.name,role:"user"}});
      if(u.pathname==="/api/desk")return json({coach:null,economy:false,cases:[student]});
      if(u.pathname===("/api/study/"+student.student))return json(data);
      if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(version);
      if(u.pathname===("/api/live/"+student.student+"/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
      if(u.pathname===("/api/live/"+student.student+"/media/fixture-file"))return route.fulfill({status:200,contentType:"application/pdf",body:"%PDF-1.4 fixture only"});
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
    const nav=page.getByRole("button",{name:"گفت‌وگو",exact:true});await nav.first().waitFor();await nav.first().click();
    const chat=page.locator(".conversation");await chat.waitFor();await page.evaluate(()=>document.fonts.ready);
    const dom=await chat.boundingBox(),overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
    const buttons=await page.locator("main button:visible").evaluateAll((els:HTMLElement[])=>els.map(el=>{const r=el.getBoundingClientRect();return {text:el.innerText||el.getAttribute("aria-label"),w:r.width,h:r.height,cursor:getComputedStyle(el).cursor};}));
    const tabs=chat.locator(".flowNav button");
    assert.equal(await tabs.count(),4);
    for(const [index,label] of ["chat","meeting","pinned","media"].entries()){
      await tabs.nth(index).click();
      assert.equal(await tabs.nth(index).getAttribute("aria-pressed"),"true");
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-"+label+".png"),fullPage:true,animations:"disabled"});
      if(index===1){
        assert.equal(await chat.locator("#composer").count(),0);
        if(check&&scenario==="active"){
          const meeting=chat.locator(".bubbleMsg.meeting");
          assert.match(await meeting.innerText(),/جلسهٔ ثبت‌شده/);
          assert.match(await meeting.locator(".chatTime").innerText(),/\d|[۰-۹]/);
          assert((await meeting.locator(".chatTime").innerText()).length>8);
        }
      }
      if(index===2&&scenario==="active")assert.equal(await chat.locator(".bubbleMsg").count(),1);
      if(index===3&&scenario==="active"){
        await chat.getByRole("button",{name:"دریافت پیوست"}).click();
        await chat.getByRole("link",{name:"ذخیره فایل"}).waitFor();
      }
    }
    await tabs.first().click();
    if(check){
      const size=await chat.locator("#composer").boundingBox();
      assert(size&&size.width>=170,"Composer must fit the full placeholder");
      const targets=await tabs.evaluateAll((els:HTMLElement[])=>els.map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,cursor:getComputedStyle(e).cursor})));
      assert(targets.every(x=>x.w>=44&&x.h>=44&&x.cursor==="pointer"));
      assert(Math.max(...targets.map(x=>x.w))-Math.min(...targets.map(x=>x.w))<2,"Equal-width tabs");
    }
    await chat.getByRole("button",{name:"جست‌وجو",exact:true}).click();
    const search=chat.getByRole("searchbox");
    await search.fill("بدون نتیجه");
    assert.match(await chat.locator(".thread").innerText(),/پیامی پیدا نشد/);
    await search.fill("");
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-search.png"),fullPage:true,animations:"disabled"});
    await chat.getByRole("button",{name:"بستن جست‌وجو"}).click();
    if(scenario==="active"){
      await chat.getByRole("button",{name:"پاسخ",exact:true}).first().click();
      assert.match(await chat.locator(".composeTop").innerText(),/پاسخ به/);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-reply.png"),fullPage:true,animations:"disabled"});
      await chat.locator(".composeTop button").click();
      assert.equal(await chat.locator(".composeTop button").count(),0);
    }
    const toggle=page.getByRole("button",{name:"پوستهٔ تیره"});
    if(await toggle.count()){
      await toggle.click();
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-dark.png"),fullPage:true,animations:"disabled"});
    }
    assert.equal(mutations,0);assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
    results.push({name,scenario,dom,overflow,buttons,errors,unknown,mutations});
   }catch(e){results.push({name,scenario,error:String(e),errors,unknown,mutations});throw e;}
   finally{await context.close();}
  }
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));}
console.log("Student conversation fixture reviewed",JSON.stringify(results));
