/* Actual generated profile/service UI, synthetic accounts and requests only. */
import assert from "node:assert/strict";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),baseline=process.argv[3]?resolve(process.argv[3]):null;
const out=resolve(process.env.STUDENT_SERVICE_QA_OUT||"build/student-service-qa");await mkdir(out,{recursive:true});
const origin="https://student-service-fixture.invalid";
const mime:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const basic={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه",grade:"دوازدهم تجربی",goal:"هدف نمونه",school:"مدرسه نمونه",average:"۱۸٫۵",level:"متوسط",availability:"عصر",resources:"منابع نمونه",weekly:21,dailyMinutes:180,serviceState:"active"};
const sizes=[["compact",320,720],["phone",390,844],["tablet",820,1180],["desktop",1366,900]] as const;
const variants=[{label:"after-light",root,dark:false},{label:"after-dark",root,dark:true}];if(baseline)variants.unshift({label:"before-light",root:baseline,dark:false});
const browser=await chromium.launch(),report:unknown[]=[];
try{
 for(const v of variants)for(const [size,width,height] of sizes)for(const scenario of v.label.startsWith("before")?["active"]:["active","unassigned","incomplete"]){
   const current=v.label.startsWith("after"),context=await browser.newContext({viewport:{width,height},reducedMotion:"no-preference",serviceWorkers:"block"});
   let cases:any[]=scenario==="incomplete"?[]:[{...basic,coach:scenario==="unassigned"?"":basic.coach}],p:any;
   let rows:any[]=[{_id:"000000000000000000000001",kind:"اصلاح اطلاعات حساب",at:"2026-12-22T12:00:00Z",closed:"2026-12-23T12:00:00Z",result:"نتیجه نمونه برای درخواست."}];
   let writes:any[]=[],errors:string[]=[],unknown:string[]=[],reads=0,failRefresh=false;
   try{
     await context.addInitScript((dark:boolean)=>{sessionStorage.setItem("sampa.consult.token","fixture-only");localStorage.setItem("consult.theme",dark?"dark":"light");},v.dark);
     await context.route("**/*",async(route:any)=>{
      const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
      const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
      if(u.pathname.startsWith("/api/")){
       if(method!=="GET"){
         if(!current){unknown.push(method+" "+u.pathname);return json({error:"Baseline fixture is read-only"},409);}
         const body=route.request().postDataJSON();
         if(u.pathname==="/api/service/rating"){assert.equal(scenario,"active");assert.equal(body.rating,4);writes.push({path:u.pathname,body});return json({ok:true});}
         if(u.pathname==="/api/service/request"){
           assert.ok(body.reason.trim());assert.ok(["تغییر مشاور","انصراف","اصلاح اطلاعات حساب","حذف اطلاعات"].includes(body.kind));
           if(scenario==="incomplete")assert.ok(["اصلاح اطلاعات حساب","حذف اطلاعات"].includes(body.kind));
           if(body.kind==="تغییر مشاور")assert.equal(scenario,"active");
           writes.push({path:u.pathname,body});const ref=String(rows.length+1).padStart(24,"0");
           rows=[{_id:ref,kind:body.kind,at:"2026-12-25T12:00:00Z"},...rows];
           if(body.kind==="اصلاح اطلاعات حساب")failRefresh=true;
           return json({ok:true,reference:ref});
         }
         unknown.push(method+" "+u.pathname);return json({error:"Synthetic mutation blocked"},409);
       }
       if(u.pathname==="/api/auth/me")return json({user:{id:basic.student,name:basic.name,role:"user"}});
       if(u.pathname==="/api/desk")return json({coach:null,economy:false,cases});
       if(u.pathname==="/api/study/"+basic.student)return json({current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting"});
       if(u.pathname==="/api/coaches")return json([{uid:basic.coach,name:"مشاور نمونه",bio:"نمونه"}]);
       if(u.pathname==="/api/bridge/status")return json({enabled:false,linked:false});
       if(u.pathname==="/api/service"){reads++;if(failRefresh){failRefresh=false;return json({error:"خطای نمونه دریافت سوابق"},503);}return json(rows);}
       if(u.pathname==="/api/catalog"||u.pathname.includes("pulse"))return json([]);
       if(u.pathname.startsWith("/api/exams/"))return json({results:[]});
       unknown.push(u.pathname);return json([],200);
      }
      if(method!=="GET")return route.abort();const f=resolve(v.root,u.pathname==="/"?"index.html":"."+decodeURIComponent(u.pathname));
      if(f===v.root||relative(v.root,f).startsWith(".."+sep))return route.abort();
      const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:mime[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
     });
     p=await context.newPage();p.on("pageerror",(e:Error)=>errors.push(e.message));
     await p.goto(origin+"/#/panel",{waitUntil:"load"});
     if(scenario!=="incomplete"){
       await p.locator("main#content").waitFor();
       const nav=p.getByRole("button",{name:"پرونده",exact:true}).or(p.locator("#settings-content [data-route='پرونده']")).filter({visible:true});
       const more=p.locator(".mobile-tabs").getByRole("button",{name:"بیشتر",exact:true});
       if(await more.isVisible()&&!(await nav.first().isVisible()))await more.click();
       await nav.first().waitFor();await nav.first().click();
     }
     const profile=p.locator(".profileForm");await profile.waitFor();await p.evaluate(()=>document.fonts.ready);
     const snap=async(stage:string)=>{await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:resolve(out,v.label+"-"+size+"-"+scenario+"-"+stage+".png"),fullPage:true,animations:"allow"});if(current)assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),stage+" overflow");};
     await snap("01-profile");
     if(!current){
       const old=p.locator("summary").filter({hasText:"رضایت، تغییر مشاور و درخواست‌های من"});await old.click();
       await p.getByText("نتیجه نمونه برای درخواست.",{exact:true}).waitFor();await snap("02-combined");
       assert.deepEqual(writes,[]);
     }else{
       assert.equal(await p.locator("html").evaluate((e:HTMLElement)=>e.classList.contains("dark")),v.dark);
       const switcher=p.locator(".studentServiceNav");
       const open=async(name:string,id:string)=>{const btn=switcher.getByRole("button",{name,exact:true});await btn.click();await p.locator("#student-service-"+id).waitFor();assert.equal(await btn.getAttribute("aria-current"),"page");assert.equal(await p.locator(".profileForm:visible,.studentServicePage:visible").count(),1);const indicators=await switcher.locator("button").evaluateAll(els=>els.map(e=>({active:e.getAttribute("aria-current")==="page",color:getComputedStyle(e).borderBottomColor})));assert.equal(indicators.filter(e=>e.active).length,1);assert(indicators.every(e=>e.active?e.color!=="rgba(0, 0, 0, 0)":e.color==="rgba(0, 0, 0, 0)"),"Only the active view should have a visible underline");};
       const navInfo=await switcher.locator("button").evaluateAll((els:HTMLElement[])=>els.map(e=>[e.textContent,e.getBoundingClientRect().height,getComputedStyle(e).cursor]));
       assert.ok(navInfo.every((r:any[])=>Number(r[1])>=44&&r[2]==="pointer"));
       const input=profile.locator('[name="grade"]');await input.fill("یازدهم ریاضی");
       assert.equal(await input.inputValue(),"یازدهم ریاضی");
       if(scenario!=="incomplete"){
         await open("رضایت","rating");const rating=p.locator("#student-service-rating");await snap("02-rating");
         if(scenario==="active"){
           const score=rating.locator('input[value="4"]');let submit=rating.getByRole("button",{name:"ثبت امتیاز"});assert.ok(await submit.isDisabled());
           await score.focus();await score.press("Space");assert.ok(await score.isChecked());assert.ok(await score.evaluate((e:HTMLElement)=>getComputedStyle(e.nextElementSibling!).outlineStyle!=="none"));
           assert.equal(await submit.evaluate((e:HTMLElement)=>getComputedStyle(e).backgroundImage),"none");
           await submit.click();await rating.getByText("امتیاز ثبت شد.",{exact:true}).waitFor();await snap("03-rating-confirmed");
         }else{assert.equal(await rating.getByRole("button",{name:"ثبت امتیاز"}).count(),0);assert.match(await rating.innerText(),/هنوز مشاوری تعیین نشده/);}
         await open("تغییر مشاور","change");const change=p.locator("#student-service-change");await snap("04-change");
         if(scenario==="active"){
           const desc=change.locator("textarea");assert.ok(await change.getByRole("button",{name:"ثبت درخواست تغییر مشاور"}).isDisabled());
           await desc.fill("دلیل نمونه تغییر مشاور");await open("پرونده","profile");assert.equal(await input.inputValue(),"یازدهم ریاضی");
           await open("تغییر مشاور","change");assert.equal(await desc.inputValue(),"دلیل نمونه تغییر مشاور");
           await change.getByRole("button",{name:"ثبت درخواست تغییر مشاور"}).click();await change.getByText("درخواست ثبت شد",{exact:true}).waitFor();
           await change.getByRole("button",{name:"مشاهده درخواست"}).waitFor();await snap("05-change-confirmed");
           await change.getByRole("button",{name:"مشاهده درخواست"}).click();await p.locator("#student-service-requests").waitFor();
           assert.equal(await change.isVisible(),false);
         }else assert.match(await change.innerText(),/هنوز مشاوری تعیین نشده/);
       }else{assert.equal(await switcher.getByRole("button",{name:"رضایت",exact:true}).count(),0);assert.equal(await switcher.getByRole("button",{name:"تغییر مشاور",exact:true}).count(),0);}
       await open("درخواست‌های من","requests");const requests=p.locator("#student-service-requests");
       await requests.getByText("نتیجه نمونه برای درخواست.",{exact:true}).waitFor();
       await snap("06-requests");
       const select=requests.locator("select"),desc=requests.locator("textarea");
       const opts=await select.locator("option").allTextContents();
       assert.ok(opts.includes("اصلاح اطلاعات حساب")&&opts.includes("حذف اطلاعات"));assert.ok(!opts.includes("تغییر مشاور"));assert.equal(opts.includes("انصراف"),scenario!=="incomplete");
       const info=await desc.evaluate((e:HTMLTextAreaElement)=>({direction:getComputedStyle(e).direction,align:getComputedStyle(e).textAlign,placeholderAlign:getComputedStyle(e,"::placeholder").textAlign,cursor:getComputedStyle(e).cursor,bounds:e.getBoundingClientRect().height,placeholder:e.placeholder}));
       assert.equal(info.direction,"rtl");assert.equal(info.align,"right");assert.equal(info.placeholderAlign,"right");assert.equal(info.cursor,"text");assert.ok(info.bounds>=44);assert.ok(info.placeholder);
       await select.selectOption("اصلاح اطلاعات حساب");await desc.fill("توضیح نمونه اصلاح اطلاعات");
       const submit=requests.getByRole("button",{name:"ثبت درخواست",exact:true});await submit.click();
       await requests.locator(".serviceReceipt").getByText("درخواست ثبت شد",{exact:true}).waitFor();
       await requests.getByRole("alert").waitFor(); // create accepted, refresh fails; retry only GET
       assert.match(await requests.locator(".serviceReceipt").innerText(),/شماره پیگیری/);await snap("07-receipt-refresh-failure");
       const before=writes.length;await requests.getByRole("button",{name:"تلاش مجدد",exact:true}).click();await requests.locator(".serviceHistoryList li").filter({hasText:"در انتظار بررسی"}).first().waitFor();
       assert.equal(writes.length,before);assert.ok(await requests.getByRole("link",{name:"ارتباط مستقل با پشتیبانی"}).count());
       await snap("08-requests-updated");
       await open("پرونده","profile");assert.equal(await input.inputValue(),"یازدهم ریاضی");assert.equal(await p.locator(".studentServicePage:visible").count(),0);
       assert.equal(writes.length,scenario==="active"?3:1);
       report.push({variant:v.label,size,scenario,navInfo,info,writes,reads});
     }
     assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);console.log("STUDENT SERVICE PASS",v.label,size,scenario,writes.length);
   }catch(e){if(p)await p.screenshot({path:resolve(out,v.label+"-"+size+"-"+scenario+"-failure.png"),fullPage:true}).catch(()=>{});report.push({variant:v.label,size,scenario,error:String(e),unknown,errors,writes});throw e;}
   finally{await context.close();}
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(report,null,2));}
