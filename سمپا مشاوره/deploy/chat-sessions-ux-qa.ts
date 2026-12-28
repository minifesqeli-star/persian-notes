/* Browser fixture only; intercepts all network and keeps synthetic sessions in memory. */
import assert from "node:assert/strict";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),baseline=process.argv[3]?resolve(process.argv[3]):null,out=resolve(process.env.SESSION_QA_OUT||"build/chat-sessions-qa");
await mkdir(out,{recursive:true});
const origin="https://sessions-fixture.invalid";
const mime:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const coach={uid:"fixture-coach",name:"مشاور نمونه",email:"fixture@example.invalid",bio:"نمونه",capacity:12,active:true};
const student={student:"fixture-student",coach:coach.uid,name:"دانش‌آموز نمونه",grade:"دوازدهم تجربی",goal:"هدف نمونه",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"};
const variants=[{label:"after-light",root,dark:false},{label:"after-dark",root,dark:true}];if(baseline)variants.unshift({label:"before-light",root:baseline,dark:false});
const sizes=[["compact",320,720],["phone",390,844],["tablet",820,1180],["desktop",1366,900]] as const;
const serviceEndsAt=Date.now()+86400000;
const browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH,args:["--no-sandbox"]}:{});
const data:unknown[]=[];
try{
 for(const v of variants)for(const [size,width,height] of sizes)for(const role of ["coach","student"]){
  const current=v.label.startsWith("after"),actor=role==="coach"?coach.uid:student.student;
  const context=await browser.newContext({viewport:{width,height},timezoneId:"America/Los_Angeles",serviceWorkers:"block",reducedMotion:"no-preference"});
  let events:any[]=[],seq=0,mode="normal";const mutations:any[]=[],errors:string[]=[],unknown:string[]=[];
  try{
   await context.addInitScript({content:`if(location.origin===${JSON.stringify(origin)}){sessionStorage.setItem("sampa.consult.token","fixture-only");localStorage.setItem("consult.theme",${JSON.stringify(v.dark?"dark":"light")});}`});
   await context.route("**/*",async(route:any)=>{
    const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
    const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
    if(u.pathname.startsWith("/api/")){
     if(method!=="GET") {
      if(u.pathname==="/api/study/"+student.student+"/event"&&current&&role==="coach"){
       const body=route.request().postDataJSON();mutations.push(body);
       if(mode==="reject")return json({error:"ثبت آزمایشی رد شد."},409);
       assert.equal(body.kind,"meeting");assert.equal(body.date,"2027-01-11T12:00:00.000Z");assert.equal(body.body,"جلسه بررسی عملکرد");
       await new Promise(r=>setTimeout(r,300));
       events.push({_id:"synthetic-"+(++seq),kind:"meeting",author:coach.uid,at:new Date().toISOString(),date:body.date,body:body.body});
       if(mode==="stale")mode="reload-fail";
       return json({ok:true});
      }
      // Reading a thread can acknowledge seen state, not create any real event.
      if(u.pathname.endsWith("/seen"))return json({ok:true});
      unknown.push(method+" "+u.pathname);return json({error:"unexpected synthetic mutation"},409);
     }
     if(u.pathname==="/api/auth/me")return json({user:{id:actor,name:role==="coach"?coach.name:student.name,role:"user"}});
     if(u.pathname==="/api/student-access")return json({endsAt:serviceEndsAt});
      if(u.pathname==="/api/desk")return json({serviceEndsAt,coach:role==="coach"?coach:null,cases:[student],economy:false});
     if(u.pathname==="/api/study/"+student.student&&mode==="reload-fail")return json({error:"دریافت آزمایشی رد شد."},503);
     if(u.pathname==="/api/study/"+student.student)return json({current:null,versions:[],draft:null,events,reports:[],templates:[],planStatus:"waiting"});
     if(u.pathname==="/api/live/"+student.student+"/watch")return route.fulfill({status:200,contentType:"text/event-stream",body:""});
     if(u.pathname==="/api/pulse"||u.pathname==="/api/catalog")return json([]);
     if(u.pathname.startsWith("/api/exams/"))return json({results:[]});
     unknown.push(u.pathname);return json([]);
    }
    const file=resolve(v.root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
    if(file===v.root||relative(v.root,file).startsWith(".."+sep))return route.abort();
    const b=await readFile(file).catch(()=>null);return b?route.fulfill({status:200,contentType:mime[extname(file)]||"application/octet-stream",body:b}):route.fulfill({status:404,body:"not found"});
   });
   const page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));
   const open=async()=>{await page.goto("about:blank");await page.goto(origin+"/#/panel",{waitUntil:"load"});await page.locator("main#content").waitFor();await page.getByRole("button",{name:"گفت‌وگو",exact:true}).first().click();await page.locator(".conversation").getByRole("button",{name:"جلسه‌ها",exact:true}).click();if(current)await page.locator(".chatSessions").waitFor();await page.evaluate(()=>document.fonts.ready);};
   const snap=async(stage:string)=>page.screenshot({path:resolve(out,v.label+"-"+size+"-"+role+"-"+stage+".png"),animations:"disabled"});
   const assertGeometry=async()=>{
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    assert.equal(await page.evaluate(()=>scrollY),0);
    if(current)assert.equal(await page.locator(".chatSessions :is(input,select,textarea,button):visible").evaluateAll((els:HTMLElement[])=>els.every(e=>e.getBoundingClientRect().height>=44&&e.scrollWidth<=e.clientWidth+3)),true);
   };
   await open();await snap("empty");await assertGeometry();
   if(current){
    const chat=page.locator(".chatSessions");
    assert.equal(await chat.locator("input[type=datetime-local]").count(),0);
    assert.equal(await chat.getByText("گفت‌وگو را از پایین صفحه ادامه بده.").count(),0);
    assert.equal(await page.locator("#composer").count(),0);
    if(role==="coach"){
      if(width<=1050){await chat.locator(".mobileSessionToggle").click();await chat.locator(".sessionFormCard").waitFor();await snap("registration-open");await assertGeometry();}
      const presets=chat.locator(".sessionPresets button");
      assert.equal(await presets.count(),3);
      await presets.nth(1).click();
      assert.equal(await presets.nth(1).getAttribute("aria-pressed"),"true");
      await chat.getByLabel("سال جلسه").fill("۱۴۰۵");
      await chat.getByLabel("ماه جلسه").selectOption("10");
      await chat.getByLabel("روز جلسه").selectOption("21");
      await chat.locator(".sessionTimes button").first().click();
      assert.equal(await chat.getByLabel("ساعت جلسه").inputValue(),"14");
      assert.equal(await chat.getByLabel("دقیقه جلسه").inputValue(),"0");
      await chat.getByLabel("ساعت جلسه").selectOption("15");
      await chat.getByLabel("دقیقه جلسه").selectOption("30");
      await chat.getByLabel("موضوع یا توضیح جلسه").fill("جلسه بررسی عملکرد");
      mode="reject";
      await chat.getByRole("button",{name:"ثبت جلسه",exact:true}).click();
      await chat.getByRole("alert").waitFor();
      assert.equal(await chat.getByLabel("موضوع یا توضیح جلسه").inputValue(),"جلسه بررسی عملکرد");
      await snap("error");mode=v.dark?"stale":"normal";
      await chat.getByRole("button",{name:"ثبت جلسه",exact:true}).click();
      await chat.getByRole("button",{name:"در حال ثبت…"}).waitFor();
      assert.equal(await chat.getByRole("button",{name:"در حال ثبت…"}).isDisabled(),true);
      if(v.dark){
        await chat.getByText("جلسه ثبت شد؛ فهرست هنوز به‌روز نیست.",{exact:true}).waitFor();
        assert.equal(await chat.getByRole("button",{name:"ثبت جلسه",exact:true}).isDisabled(),true);
        await snap("stale");mode="normal";
        await chat.getByRole("button",{name:"به‌روزرسانی فهرست"}).click();
      }
      await chat.getByText("جلسه ثبت شد.",{exact:true}).filter({visible:true}).first().waitFor();
      await chat.locator(".sessionRow").waitFor({state:"attached"});
      assert.equal(mutations.length,2);
      assert.equal(await chat.getByLabel("موضوع یا توضیح جلسه").inputValue(),"");
      await snap("registered");
      if(width<=1050){await chat.locator(".mobileSessionToggle").waitFor();assert.equal(await chat.locator(".sessionFormCard").isVisible(),false);await snap("registration-list");}
      assert.equal(await chat.locator(".sessionRow").isVisible(),true);
    }else{
      assert.equal(await chat.locator("form").count(),0);
      assert.equal(mutations.length,0);
    }
   }
   // Explicit example dates relative to actual fixture clock.
   const now=Date.now();
   events=[{_id:"next2",kind:"meeting",author:coach.uid,body:"جلسه بعدی دوم",at:new Date(now-30000).toISOString(),date:new Date(now+2*86400000).toISOString()},{_id:"previous",kind:"meeting",author:coach.uid,body:"جلسه گذشته",at:new Date(now-3*86400000).toISOString(),date:new Date(now-86400000).toISOString()},{_id:"next1",kind:"meeting",author:coach.uid,body:"جلسه بعدی اول",at:new Date(now-20000).toISOString(),date:new Date(now+86400000).toISOString()},{_id:"unknown",kind:"meeting",author:coach.uid,body:"جلسه قدیمی بدون تاریخ",at:new Date(now-4*86400000).toISOString()}];
   await open();
   if(current){
    const chat=page.locator(".chatSessions");
    await chat.locator('.sessionRow[data-session-id="next1"]').waitFor();
    assert.deepEqual(await chat.locator(".sessionRow.upcoming").evaluateAll((els:HTMLElement[])=>els.map(e=>e.dataset.sessionId)),["next1","next2"]);
    assert.equal(await chat.locator(".sessionRow.past").count(),1);assert.equal(await chat.locator(".sessionRow.unknown").count(),1);
    assert.match(await chat.locator(".sessionRow.unknown").innerText(),/زمان ثبت نشده/);
    await page.locator(".conversation").getByRole("button",{name:"جست‌وجو",exact:true}).click();
    await page.getByRole("searchbox",{name:"جست‌وجو در جلسه‌ها"}).fill("جلسه بعدی اول");
    await page.waitForFunction(()=>document.querySelectorAll(".chatSessions .sessionRow").length===1);
    assert.equal(await chat.locator(".sessionRow").count(),1);
    await page.locator(".conversation").getByRole("button",{name:"بستن جست‌وجو"}).click();
    await page.locator(".flowNav").getByRole("button",{name:"گفت‌وگو",exact:true}).click();
    await page.locator("#composer").waitFor();
    assert.equal(await chat.isVisible(),false);
    await page.locator(".flowNav").getByRole("button",{name:"جلسه‌ها",exact:true}).click();
    await chat.waitFor();
    const room=page.locator(".conversation");
    const modes=room.locator(".flowNav button");
    await chat.locator(".sessionRow.upcoming .discussSession").first().click();
    await room.locator(".chatReplyChip").waitFor();
    assert.match(await room.locator(".chatReplyChip").innerText(),/جلسه بعدی اول/);
    await room.locator(".chatReplyChip").click();
    await modes.first().click();
    await room.locator("#composer").fill("پیش‌نویس پیام");
    if (role==="coach") {
      await modes.last().click();
      await room.getByRole("button",{name:"هدف هفته",exact:true}).click();
      assert.match(await room.locator("#composer").inputValue(),/هدف هفته/);
      await room.locator(".compose.private #composer").fill("یادداشت محرمانهٔ نمونه");
      const field=await room.locator("#composer").boundingBox(), form=await room.locator(".compose form").boundingBox();
      assert(field && form && field.width>form.width*.9,"Private note fills the composer");
      await snap("private");
    }
    await modes.nth(2).click();
    assert.equal(await room.locator("#composer").inputValue(),"");
    await room.locator("#composer").fill("پیش‌نویس آزمون");
    await modes.first().click();
    assert.equal(await room.locator("#composer").inputValue(),"پیش‌نویس پیام");
    if (role==="coach") {
      await modes.last().click();
      assert.equal(await room.locator("#composer").inputValue(),"یادداشت محرمانهٔ نمونه");
    } else assert.equal(await modes.count(),3);
   }
   if(current) await page.locator(".flowNav").getByRole("button",{name:"جلسه‌ها",exact:true}).click();
   await snap("populated");await assertGeometry();
   assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
   data.push({variant:v.label,role,size,mutations:mutations.length,errors,unknown,passed:true});
  }finally{await context.close();}
 }
}finally{await browser.close();await writeFile(resolve(out,"report.json"),JSON.stringify(data,null,2));}
console.log("Passed",data.length,"fixture scenarios");
