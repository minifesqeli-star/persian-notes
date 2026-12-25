/* Admin UI audit against synthetic local route fixtures only; no live data or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import { resolve,relative,extname,sep } from "node:path";
import { createRequire } from "node:module";
import {describeDistribution} from "../economy/distribution";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.ADMIN_QA_OUT||"build/admin-ux-qa");await mkdir(out,{recursive:true});
const origin="https://admin-fixture.invalid",now=new Date().toISOString(),expiry=new Date(Date.now()+14*86400000).toISOString(),old=new Date(Date.now()-14*86400000).toISOString();
const coaches=[{uid:"fixture-coach-a",name:"مشاور نمونه یک",email:"a@example.invalid",bio:"مشاور رشته تجربی",capacity:8,active:true,publicEligible:true,fields:["تجربی"]},{uid:"fixture-coach-b",name:"مشاور نمونه دو",email:"b@example.invalid",bio:"مشاور ریاضی",capacity:6,active:true,publicEligible:false,fields:["ریاضی"]},{uid:"fixture-coach-c",name:"مشاور نمونه سه",email:"c@example.invalid",bio:"مشاور نمونه",capacity:4,active:false,publicEligible:false,fields:["انسانی"]}];
const studentBase={name:"",student:"",coach:"",grade:"دوازدهم تجربی",goal:"هدف نمونه",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,profileComplete:true,accountPresent:true,registeredAt:old};
const cases=[{...studentBase,student:"fixture-student-a",name:"دانش‌آموز نمونه فعال",coach:coaches[0].uid},{...studentBase,student:"fixture-student-b",name:"نام و نام خانوادگی بسیار بلند نمونه",coach:"",preferred:coaches[0].uid},{...studentBase,student:"fixture-student-c",name:"پرونده ناقص نمونه",profileComplete:false,coach:""},{...studentBase,student:"fixture-student-d",name:"دانش‌آموز دوره قبل",coach:coaches[1].uid,closed:true}];
const registeredAccounts=[{student:"fixture-account-a",name:"کاربر ثبت‌نام‌شده نمونه",blocked:false,registeredAt:now},{student:"fixture-account-b",name:"خریدار بدون پرونده نمونه",blocked:false,registeredAt:now}];
const order=(id:string,student:string,coach:string,paid:boolean,amount:number,payout:number,until?:string)=>({_id:id,student,coach,paid,amount,payout,until,number:id,tier:"base",at:now,receipt:"receipt-fixture"});
const orders=[order("fixture-order-a",cases[0].student,coaches[0].uid,true,1190000,410000,expiry),order("fixture-order-b",cases[1].student,"",true,1190000,410000,expiry),order("fixture-order-c",registeredAccounts[1].student,"",true,1190000,0,expiry),order("fixture-order-d",cases[3].student,coaches[1].uid,true,1190000,410000,old)];
const offers=[{tier:"base",amount:1190000,share:410000,days:30,enabled:true},{tier:"smart",amount:1790000,share:650000,days:30,enabled:true},{tier:"all",amount:2690000,share:990000,days:30,enabled:true}];
const office={health:{count:100,errors:0,slow:1,meanMs:95},costs:[{title:"هزینه نمونه",amount:300000,at:now}],coupons:[],logs:[{actor:"fixture-admin",status:200,path:"/fixture",at:now}],tickets:[{_id:"fixture-ticket",student:cases[0].student,kind:"درخواست نمونه",reason:"نیاز به بررسی نمونه",at:now}],plans:[{_id:coaches[0].uid,count:4}],reviews:[],times:{},monthly:[{_id:"1405-10",income:4760000,share:1230000}],expenses:[{_id:"1405-10",cost:300000}]};
const quote=(v:number)=>({numerator:String(v),denominator:"1"}),ago=(days:number)=>new Date(Date.parse(now)-days*86400000).toISOString();
const share=describeDistribution(new Map([[coaches[0].uid,2500000n],[coaches[1].uid,5000000n],[coaches[2].uid,2500000n]]),"fixture-admin",true);
const economy={uid:"fixture-admin",period:"fixture-period",status:"open",perms:[],flags:{v1:true,contribution:true,payroll:true,redemption:false,conversion:false},people:coaches.map(c=>({_id:c.uid,name:c.name})),periods:[{_id:"fixture-period",title:"دوره نمونه",status:"open"}],statements:[],estimates:[],tasks:[],rates:[],sales:[],notices:[],costs:[],payments:[],disputes:[],books:[],scm:{v:{cash:"0",frozen:"10000000000"},wallet:{active:"0",locked:"0",transactions:[]},prices:[{at:ago(1),price:quote(200)},{at:ago(15),price:quote(160)},{at:ago(28),price:quote(100)}],price:quote(200),distribution:{all:share,period:share},requests:[],total:"10000000000",configured:false},marketRevision:1,marketAsOf:now};
const mime:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const browser=await chromium.launch(),results:unknown[]=[];
try{for(const [size,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]] as const)for(const dark of [false,true])for(const economyEnabled of [false,true]){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});const errors:string[]=[],unknown:string[]=[],writes:string[]=[];let page:any;
 try{
 await ctx.addInitScript({content:`sessionStorage.setItem("sampa.consult.token","fixture-only");localStorage.setItem("consult.theme",${JSON.stringify(dark?"dark":"light")});`});
 await ctx.route("**/*",async (route:any)=>{const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();const json=(v:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(v)});if(u.pathname.startsWith("/api/")){
 if(method!=="GET"){writes.push(method+" "+u.pathname);return json({error:"Read-only fixture"},409);}
 if(u.pathname==="/api/auth/me")return json({user:{id:"fixture-admin",name:"مدیر نمونه",role:"admin"}});
 if(u.pathname==="/api/desk")return json({economy:economyEnabled,cases:[]});
 if(u.pathname==="/api/economy")return json(economy);
 if(u.pathname==="/api/economy/market/watch")return json({revision:1,asOf:now});
 if(u.pathname==="/api/auth/admin-session")return json({verified:true,configured:true,remaining:300});
 if(u.pathname==="/api/admin/overview")return json({coaches,cases,registeredAccounts,publishedPlanCases:1});
 if(u.pathname==="/api/admin/finance")return json({orders,offers});
 if(u.pathname==="/api/admin/insights")return json([4,3,8,4760000,1230000,0,0]);
 if(u.pathname==="/api/admin/office")return json(office);
 if(u.pathname==="/api/admin/library")return json([{_id:"fixture-r",kind:"منبع",title:"منبع نمونه",date:"",body:"نمونه",publicationState:"published"}]);
 if(u.pathname.includes("pulse"))return json([]);
 unknown.push(u.pathname);return json([],200);
 }
 if(method!=="GET")return route.abort();const f=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:mime[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});});
 page=await ctx.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));await page.goto(origin+"/#/panel",{waitUntil:"load"});const admin=page.locator(".adminDesk .admin");await admin.waitFor();await page.evaluate(()=>document.fonts.ready);const tabs=admin.locator(".adminTabs button");assert.equal(await tabs.count(),5);
 const measures=[];
 for(const [index,name] of ["overview","students","coaches","finance","resources"].entries()){
  await tabs.nth(index).click();await page.waitForTimeout(100);
  if(index===3){const hub=admin.locator(".finHub");await hub.waitFor();assert.equal(await hub.getAttribute("data-view"),"admin");if(economyEnabled){await hub.locator(".scmMarket").waitFor();await hub.locator(".scmCoachExpanded .scmEntry").first().waitFor();assert.equal(await hub.locator(".scmCoachExpanded .scmEntry").count(),3);for(const c of coaches)assert.match(await hub.locator(".scmCoachExpanded").innerText(),new RegExp(c.name));assert.equal(await hub.getByRole("img",{name:"نمودار قیمت هر سمپا کوین به تومان"}).count(),1);}}
  if(index===4)await admin.getByText("منابع، بودجه‌بندی و بانک آزمون",{exact:false}).first().waitFor();
  assert.equal(await tabs.nth(index).getAttribute("aria-current"),"page");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  const tr=await tabs.evaluateAll((els:HTMLElement[])=>els.map(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,y:r.y,cursor:getComputedStyle(e).cursor};}));assert.ok(tr.every(x=>x.w>=44&&x.h>=44&&x.cursor==="pointer"&&Math.abs(x.y-tr[0].y)<2));
  if(index===0){assert.equal(await admin.locator(".adminOverviewFoldGroup > details").count(),3);assert.equal(await admin.locator(".adminOverviewMetrics article").count(),4);if(width<=760){const border=await admin.locator(".adminOverviewMetrics").evaluate((e:HTMLElement)=>getComputedStyle(e).borderTopWidth);assert.equal(border,"1px");}}
  const prefix=(economyEnabled?"priced-":"")+(dark?"dark":"light")+"-"+size+"-"+name;
  await page.screenshot({path:resolve(out,prefix+".png"),fullPage:true,animations:"disabled"});
  await page.screenshot({path:resolve(out,prefix+"-viewport.png"),animations:"disabled"});
  measures.push({page:name,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),height:await page.evaluate(()=>document.documentElement.scrollHeight),tabRects:await tabs.evaluateAll((els:HTMLElement[])=>els.map(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,y:r.y,cursor:getComputedStyle(e).cursor};}))});
  if(index===3){const hub=admin.locator(".finHub");await hub.getByRole("button",{name:"تراکنش‌ها",exact:true}).click();assert.equal(await hub.locator(".finOrder").count(),4);await hub.getByRole("searchbox",{name:"جست‌وجو در سوابق مالی"}).fill("دانش‌آموز نمونه فعال");assert.equal(await hub.locator(".finOrder").count(),1);await hub.getByRole("searchbox",{name:"جست‌وجو در سوابق مالی"}).fill("");await page.screenshot({path:resolve(out,prefix+"-transactions.png"),fullPage:true,animations:"disabled"});await hub.locator(".finOrder").first().click();const task=page.locator(".taskPage");await task.waitFor();await task.getByRole("button",{name:"بازگشت",exact:true}).click();}
  if(index===1){
   assert.equal(await admin.locator(".is-account-only").count(),2);assert.equal(await admin.locator(".is-account-only button").count(),0);
   const roster=admin.locator(".adminStudents"),quick=roster.locator(".adminQuickRoster button"),advanced=roster.locator(".adminAdvancedRoster"),toggle=roster.getByRole("button",{name:"فیلترهای دانش‌آموزان"});assert.equal(await quick.count(),4);assert.equal(await advanced.isVisible(),false);
   await quick.nth(1).click();assert.equal(await roster.locator(".adminStudentRecord").count(),1);assert.equal(await roster.locator(".is-account-only").count(),1);
   await quick.nth(2).click();assert.equal(await roster.locator(".adminStudentRecord").count(),1);await quick.nth(3).click();assert.equal(await roster.locator(".adminStudentRecord").count(),1);await quick.first().click();assert.equal(await roster.locator(".adminStudentRecord").count(),6);
   await roster.getByRole("searchbox",{name:"جست‌وجو",exact:true}).fill("خریدار");assert.equal(await roster.locator(".adminStudentRecord").count(),1);assert.equal(await roster.locator(".is-account-only").count(),1);await roster.getByRole("button",{name:"پاک کردن فیلترها"}).click();
   await toggle.click();assert.equal(await advanced.isVisible(),true);await roster.getByRole("combobox",{name:"فیلتر مشاور"}).selectOption(coaches[0].uid);assert.equal(await roster.locator(".adminStudentRecord").count(),1);await roster.getByRole("button",{name:"پاک کردن فیلترها"}).click();await toggle.click();assert.equal(await advanced.isVisible(),false);assert.equal(await roster.locator(".adminStudentRecord").count(),6);

   const record=admin.locator("button.record").first();await record.click();const task=page.locator(".taskPage");await task.waitFor();await page.screenshot({path:resolve(out,prefix+"-case.png"),fullPage:true,animations:"disabled"});await task.getByRole("button",{name:"بازگشت",exact:true}).click();
  }
  if(index===2){const coachList=admin.locator(".adminCoaches"),quick=coachList.locator(".adminCoachFilters button");assert.equal(await quick.count(),4);await quick.nth(1).click();assert.equal(await coachList.locator(".adminCoachRecord").count(),2);await quick.nth(2).click();assert.equal(await coachList.locator(".adminCoachRecord").count(),1);await quick.nth(3).click();assert.equal(await coachList.locator(".adminCoachRecord").count(),1);await quick.first().click();assert.equal(await coachList.locator(".adminCoachRecord").count(),3);await coachList.getByRole("searchbox",{name:"جست‌وجو",exact:true}).fill("a@example.invalid");assert.equal(await coachList.locator(".adminCoachRecord").count(),1);await coachList.getByRole("button",{name:"پاک کردن فیلترها"}).click();const perf=admin.locator(".adminCoachPerformance");await perf.waitFor();await perf.locator(":scope > summary").click();assert.equal(await perf.locator(".adminCoachPerformanceRow").count(),3);await page.screenshot({path:resolve(out,prefix+"-performance.png"),fullPage:true,animations:"disabled"});await perf.locator(":scope > summary").click();await admin.locator("button.record").first().click();const task=page.locator(".taskPage");await task.waitFor();await page.screenshot({path:resolve(out,prefix+"-edit.png"),fullPage:true,animations:"disabled"});await task.getByRole("button",{name:"بازگشت",exact:true}).click();}
 }
 assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);assert.deepEqual(writes,[]);results.push({size,dark,economyEnabled,measures,errors,unknown,writes});console.log("ADMIN UI BASELINE",size,dark);
 }catch(e){if(page)await page.screenshot({path:resolve(out,(dark?"dark":"light")+"-"+size+"-failure.png"),fullPage:true}).catch(()=>{});results.push({size,dark,economyEnabled,error:String(e),errors,unknown,writes});throw e;}finally{await ctx.close();}
}}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));}
