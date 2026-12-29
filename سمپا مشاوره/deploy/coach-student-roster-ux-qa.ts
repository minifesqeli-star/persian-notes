/* Actual authenticated coach roster; entirely synthetic fixtures, all network blocked. */
import assert from "node:assert/strict";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),baseline=process.argv[3]?resolve(process.argv[3]):null;
const out=resolve(process.env.COACH_STUDENT_ROSTER_QA_OUT||"build/coach-student-roster-qa");
await mkdir(out,{recursive:true});
const origin="https://coach-roster-fixture.invalid";
const mime:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const coach={uid:"fixture-coach",name:"مشاور نمونه",email:"fixture@example.invalid",bio:"نمونه",capacity:12,active:true};
const rows=[
 ["fixture-a","آرمان نمونه","دوازدهم تجربی","پزشکی نمونه","active"],
 ["fixture-b","بهراد نمونه با نام خانوادگی بلند","یازدهم ریاضی","مهندسی نمونه","active"],
 ["fixture-c","تینا نمونه","دهم انسانی","هدف نمونه","active"],
 ["fixture-d","دانا نمونه","دوازدهم تجربی","هدف نمونه","active"],
 ["fixture-e","آرمان نمونه","یازدهم ریاضی","هدف نمونه","limited"],
 ["fixture-f","فردین نمونه","دوازدهم ریاضی","هدف نمونه","archived"],
 ["fixture-g","گندم نمونه","دهم تجربی","هدف نمونه","review"],
 ["fixture-h","هلیا نمونه","یازدهم تجربی","هدف نمونه",undefined],
].map(([student,name,grade,goal,serviceState])=>({student,name,grade,goal,serviceState,coach:coach.uid,level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180}));
const today=new Date().toISOString(),ago=new Date(Date.now()-3*86400000).toISOString();
const pulse=[
 {student:"fixture-a",name:rows[0].name,assigned:true,pending:2,remaining:1,latest:ago,unanswered:true,tag:"پیگیری ویژه"},
 {student:"fixture-b",name:rows[1].name,assigned:true,pending:0,remaining:null},
 {student:"fixture-c",name:rows[2].name,assigned:true,pending:1,remaining:7,meeting:today,latest:today},
];
const empty={current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting"};
const variants=[{label:"after-light",root,dark:false},{label:"after-dark",root,dark:true}];
if(baseline)variants.unshift({label:"before-light",root:baseline,dark:false});
const sizes=[["compact",320,720],["phone",390,844],["wide-phone",430,844],["tablet",820,1180],["desktop",1366,900]] as const;
const browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),report:unknown[]=[];
const wait=(ms:number)=>new Promise(r=>setTimeout(r,ms));
try{
 for(const v of variants)for(const [size,width,height] of sizes)for(const scenario of ["mixed","limited","empty"]){
  const current=v.label.startsWith("after");
  const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});
  const cases=scenario==="empty"?[]:rows;
  const errors:string[]=[],unknown:string[]=[],writes:string[]=[];let deskReads=0;let p:any;
  try{
    await context.addInitScript({content:`sessionStorage.setItem("sampa.consult.token","fixture-only");localStorage.setItem("consult.theme",${JSON.stringify(v.dark?"dark":"light")});Object.defineProperty(navigator,"clipboard",{value:{writeText:function(){return Promise.reject(new Error("Fixture clipboard unavailable"));}},configurable:true});`});
    await context.route("**/*",async(route:any)=>{
      const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
      const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
      if(u.pathname.startsWith("/api/")){
        if(method!=="GET"){writes.push(method+" "+u.pathname);return json({error:"Mutation blocked in fixture"},409);}
        if(u.pathname==="/api/auth/me")return json({user:{id:coach.uid,name:coach.name,role:"user"}});
        if(u.pathname==="/api/desk"){deskReads++;if(deskReads>1)await wait(350);return json({coach:{...coach,limited:scenario==="limited"},economy:false,cases});}
        if(u.pathname==="/api/pulse")return json(scenario==="empty"?[]:pulse);
        if(u.pathname.startsWith("/api/study/"))return json(empty);
        if(u.pathname==="/api/catalog")return json([]);
        if(u.pathname.startsWith("/api/exams/"))return json({results:[]});
        unknown.push(u.pathname);return json([],200);
      }
      if(method!=="GET")return route.abort();
      const file=resolve(v.root,u.pathname==="/"?"index.html":"."+decodeURIComponent(u.pathname));
      if(file===v.root||relative(v.root,file).startsWith(".."+sep))return route.abort();
      const bytes=await readFile(file).catch(()=>null);return bytes?route.fulfill({status:200,contentType:mime[extname(file)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
    });
    p=await context.newPage();p.on("pageerror",(e:Error)=>errors.push(e.message));
    await p.goto(origin+"/#/panel",{waitUntil:"load"});
    const roster=p.locator(".roster");
    await p.locator("main#content").waitFor();
    if(!(await roster.isVisible())){const nav=p.getByRole("button",{name:"دانش‌آموزان",exact:true});await nav.first().waitFor();await nav.first().click();}
    await roster.waitFor();await p.evaluate(()=>document.fonts.ready);
    const tabs=roster.locator(".rosterFilters button"),search=roster.getByRole("searchbox"),items=roster.locator(".pupil");
    const filter=roster.getByRole("button",{name:"فیلتر و مرتب‌سازی"});
    const group=roster.getByRole("button",{name:"عملیات گروهی"});
    const excel=roster.getByRole("button",{name:"خروجی اکسل"});
    const refresh=roster.getByRole("button",{name:"به‌روزرسانی",exact:true});
    const more=roster.getByRole("button",{name:"عملیات بیشتر فهرست"});
    const ensureActions=async()=>{if(current&&await more.count()&&width<=760&&await more.getAttribute("aria-expanded")!=="true")await more.click();};
    const closeActions=async()=>{if(current&&await more.count()&&width<=760&&await more.getAttribute("aria-expanded")==="true")await more.click();};
    const snap=async(stage:string)=>{
      await p.evaluate(()=>window.scrollTo(0,0));
      await p.screenshot({path:resolve(out,v.label+"-"+size+"-"+scenario+"-"+stage+".png"),fullPage:true,animations:"disabled"});
      if(current)assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),stage+" overflow "+width);
    };
    assert.equal(await tabs.count(),5);
    if(scenario!=="empty"){await p.waitForFunction(()=>document.querySelectorAll(".pupil").length===5&&document.querySelectorAll(".rosterFilters button")[1]?.textContent?.includes("۲"));}
    if(current){
      assert.doesNotMatch(await roster.innerText(),/نسخه قبلی|در انتظار اطلاعات/);
      assert.equal(await roster.locator(".rosterNotice").count(),0);
      if(scenario!=="empty"){
        assert.equal(await roster.locator(".pupilServiceUnknown").count(),1);
        if(width<=760){assert.equal(await roster.locator(".pupilTime:visible").count(),0);assert.equal(await roster.locator(".pupilStatus:visible").count(),0);assert.equal(await roster.locator(".pupilMobileDetail:visible").count(),5);assert.equal(await roster.locator(".pupilReference:visible").count(),1);assert.equal(await roster.locator(".pupilFlags:visible").count(),2);}
        assert.match(await roster.locator(".pupil").filter({hasText:"هلیا نمونه"}).innerText(),/دوره نامشخص/);
        if(width>760)assert.match(await roster.locator(".pupil").filter({hasText:"هلیا نمونه"}).innerText(),/برنامه نامشخص/);
        assert.match(await roster.locator(".pupil").filter({hasText:"آرمان نمونه"}).innerText(),width<=760?/روز مانده/:/روز تا پایان برنامه/);
        assert.match(await roster.locator(".pupil").filter({hasText:"بهراد نمونه"}).innerText(),/بدون برنامه/);
      }
    }
    await snap("01-initial");
    const tabGeometry=await tabs.evaluateAll((els:HTMLElement[])=>els.map(e=>{const r=e.getBoundingClientRect();return {text:e.innerText,x:r.x,y:r.y,w:r.width,h:r.height,cursor:getComputedStyle(e).cursor,background:getComputedStyle(e).backgroundImage};}));
    if(current){
      assert.equal(await p.locator("html").evaluate((e:HTMLElement)=>e.classList.contains("dark")),v.dark);
      assert.ok(tabGeometry.every((r:any)=>r.w>=44&&r.h>=44&&r.cursor==="pointer"));
      assert.ok(tabGeometry.every((r:any)=>Math.abs(r.y-tabGeometry[0].y)<2),"All 5 categories share one row");
      assert.equal(tabGeometry[0].background,"none");
      const geometry=await search.evaluate((e:HTMLInputElement)=>{
        const c=getComputedStyle(e),p=getComputedStyle(e,"::placeholder"),r=e.getBoundingClientRect(),icon=e.parentElement!.querySelector("svg")!.getBoundingClientRect();
        const canvas=document.createElement("canvas").getContext("2d")!;canvas.font=[p.fontWeight,p.fontSize,p.fontFamily].join(" ");
        return {align:c.textAlign,dir:c.direction,placeholderAlign:p.textAlign,placeholderColor:p.color,cursor:c.cursor,fit:canvas.measureText(e.placeholder).width<=r.width-parseFloat(c.paddingRight)-parseFloat(c.paddingLeft)-2,clearance:icon.left-(r.right-parseFloat(c.paddingRight)-parseFloat(c.borderRightWidth))};
      });
      assert.equal(geometry.align,"right");assert.equal(geometry.placeholderAlign,"right");assert.equal(geometry.dir,"rtl");assert.equal(geometry.cursor,"text");assert.notEqual(geometry.placeholderColor,"rgba(0, 0, 0, 0)");assert.ok(geometry.fit,JSON.stringify(geometry));assert.ok(geometry.clearance>=4,JSON.stringify(geometry));
      if(width<=767){assert.equal(await roster.locator(".rosterHero").count(),0);assert.equal(await group.isVisible(),true);assert.equal(await excel.isVisible(),true);assert.equal(await refresh.isVisible(),true);assert.equal(await roster.locator(".rosterPrimaryActions button").count(),3);}
      for(const btn of [filter,group,excel,refresh]){const r=await btn.boundingBox();assert.ok(r.width>=44&&r.height>=44);}
      assert.equal(await group.isDisabled(),scenario!=="mixed");
      assert.equal(await excel.isDisabled(),scenario==="empty");
      if(scenario!=="mixed")assert.equal(await group.evaluate((e:HTMLElement)=>getComputedStyle(e).cursor),"not-allowed");
      await closeActions();
      await tabs.first().focus();await tabs.first().press("ArrowLeft");assert.equal(await tabs.nth(1).getAttribute("aria-pressed"),"true");assert.equal(await tabs.nth(1).evaluate((e:HTMLElement)=>document.activeElement===e),true);
      await tabs.nth(1).press("Home");assert.equal(await tabs.first().getAttribute("aria-pressed"),"true");assert.notEqual(await tabs.first().evaluate((e:HTMLElement)=>getComputedStyle(e).outlineStyle),"none");
    }
    if(scenario==="empty"){
      assert.equal(await items.count(),0);assert.match(await roster.locator(".emptyResults").innerText(),/پس از تخصیص مدیر/);
      await search.fill("نام نمونه");await snap("02-empty-search");await roster.getByRole("button",{name:"پاک کردن فیلترها"}).click();assert.equal(await search.inputValue(),"");
    }else{
      assert.equal(await items.count(),5);
      await tabs.nth(1).click();assert.equal(await items.count(),2);await snap("02-needs");
      await tabs.nth(2).click();assert.equal(await items.count(),2);if(current&&width<=760)assert.match(await roster.locator(".pupilMobileDetail").first().innerText(),/فعالیت باز/);
      await tabs.nth(3).click();assert.equal(await items.count(),1);if(current&&width<=760)assert.equal(await roster.locator(".pupilMobileDetail time").count(),1);await snap("03-meeting");
      await tabs.nth(4).click();assert.equal(await items.count(),3);assert.equal(await roster.locator(".pupilPlan").count(),0);await snap("04-history");
      if(current){
        assert.equal(await roster.locator(".pupilArchive").count(),3);
        assert.equal(await roster.locator(".pupilArchive button").count(),0);
        const history=(await roster.locator(".pupilArchive").allTextContents()).join(" ");assert.match(history,/بدون دوره فعال/);assert.match(history,/بایگانی/);assert.match(history,/نیازمند بررسی مدیریت/);
      }
      await tabs.first().click();await search.fill("پیگیری ویژه");assert.equal(await items.count(),1);await snap("05-search");
      if(current){await search.press("Escape");assert.equal(await search.inputValue(),"");assert.equal(await search.evaluate((e:HTMLElement)=>document.activeElement===e),true);}
      else await search.fill("");
      await filter.click();const drawer=p.locator("dialog.planDrawer");
      if(!current){
        try { await drawer.waitFor({timeout:800}); }
        catch { console.warn("BASELINE FILTER FIRST-CLICK MISSED",size,scenario);await snap("06-baseline-filter-missed");await search.blur();await filter.focus();await filter.press("Enter"); }
      }
      await drawer.waitFor();
      await snap("06-filter-dialog");
      await drawer.locator("label").filter({hasText:"پیام بی‌پاسخ"}).click();
      await drawer.locator(".rosterContinue .primary").click();await drawer.waitFor({state:"detached"});
      assert.equal(await items.count(),1);assert.match(await items.first().innerText(),/آرمان نمونه/);await snap("07-filtered");
      await roster.getByRole("button",{name:"حذف فیلتر پیام بی‌پاسخ"}).click();assert.equal(await items.count(),5);
      await filter.click();await drawer.waitFor();await drawer.locator("label").filter({hasText:"نام دانش‌آموز"}).click();
      await drawer.locator(".rosterContinue .primary").click();await drawer.waitFor({state:"detached"});
      const sorted=await roster.locator(".pupilName strong").allTextContents();const collator=new Intl.Collator("fa");assert.deepEqual(sorted,[...sorted].sort(collator.compare));
      await roster.getByRole("button",{name:"حذف مرتب‌سازی"}).click();
      if(current){
        assert.equal(await roster.locator(".pupilPlan").count(),5);
        if(scenario==="mixed"){await ensureActions();await group.click();await drawer.waitFor();await p.keyboard.press("Escape");await drawer.waitFor({state:"detached"});}
        await ensureActions();await excel.click();await drawer.waitFor();await p.keyboard.press("Escape");await drawer.waitFor({state:"detached"});
      }
    }
    if(current){
      await roster.getByRole("button",{name:width<=767?"دعوت":"دعوت دانش‌آموز",exact:true}).click();const invite=roster.locator(".inviteAddress input");await invite.waitFor();assert.equal(await invite.getAttribute("readonly"),"");assert.equal(await invite.inputValue(),origin+"/?coach="+coach.uid);await snap("08-invite");
      await ensureActions();const previous=deskReads;await refresh.click();await p.waitForFunction(()=>document.querySelector(".refreshRoster")?.hasAttribute("disabled"));assert.equal(await refresh.evaluate((e:HTMLElement)=>getComputedStyle(e).cursor),"not-allowed");
      await p.waitForFunction(()=>!document.querySelector(".refreshRoster")?.hasAttribute("disabled"));assert.ok(deskReads>previous);
    }
    assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
    report.push({variant:v.label,size,scenario,tabGeometry,deskReads,writes,unknown,errors});
    console.log("COACH ROSTER PASS",v.label,size,scenario);
  }catch(e){
    if(p)await p.screenshot({path:resolve(out,v.label+"-"+size+"-"+scenario+"-failure.png"),fullPage:true}).catch(()=>{});
    report.push({variant:v.label,size,scenario,error:String(e),writes,unknown,errors});throw e;
  }finally{await context.close();}
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(report,null,2));}
