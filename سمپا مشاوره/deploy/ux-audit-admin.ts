/* Admin UI audit against synthetic local route fixtures only; no live data or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import { resolve,relative,extname,sep } from "node:path";
import { createRequire } from "node:module";
import {describeDistribution} from "../economy/distribution";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.ADMIN_QA_OUT||"build/ux-audit-admin");await mkdir(out,{recursive:true});
const origin="https://admin-purchase-review-fixture.invalid",now=new Date().toISOString(),expiry=new Date(Date.now()+14*86400000).toISOString(),old=new Date(Date.now()-14*86400000).toISOString();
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

const widths=[320,360,375,390,414,430,768,820,1024,1280,1366,1440,1920,2560];
const viewport=(w:number)=>({width:w,height:w<768?844:w<=1024?1024:900});
const sampled=(w:number,dark:boolean)=>[320,390,820,1366].includes(w)&&(!dark||[390,1366].includes(w));
const inspect=async(page:any,scope:string)=>page.evaluate(`(function(){const root=document.querySelector(${JSON.stringify(scope)});if(!root)throw new Error("scope not found "+${JSON.stringify(scope)});const round=n=>Math.round(n*10)/10;const get=e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {tag:e.tagName,cls:typeof e.className==="string"?e.className:"",text:(e.innerText||e.getAttribute("aria-label")||e.getAttribute("placeholder")||"").replace(/\\s+/g," ").trim().slice(0,150),name:e.getAttribute("aria-label"),x:round(r.x),y:round(r.y),w:round(r.width),h:round(r.height),font:s.fontSize,line:s.lineHeight,weight:s.fontWeight,fg:s.color,bg:s.backgroundColor,pad:s.padding,gap:s.gap,radius:s.borderRadius,scroll:e.scrollWidth,client:e.clientWidth,transition:s.transitionDuration,outline:s.outlineStyle};};const data=[...root.querySelectorAll("button,a,input,select,textarea,summary,small,label,h1,h2,h3,h4,[role=img],[role=status],.record,.chip,.scmEntry,.saieAdminReviewHead,dt,dd,pre,.scmYAxis,.scmAxis")].filter(e=>{let r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none"&&(!e.closest("details:not([open])")||e.matches("summary")||e.closest("summary"));}).map(get);return {viewport:{width:innerWidth,height:innerHeight},root:get(root),docWidth:document.documentElement.scrollWidth,docHeight:document.documentElement.scrollHeight,visibleCount:data.length,targets:data.filter(x=>["BUTTON","A","INPUT","SELECT","TEXTAREA","SUMMARY"].includes(x.tag)&&(x.w<44||x.h<44)),small:data.filter(x=>parseFloat(x.font)<12),overflow:data.filter(x=>x.scroll>x.client+2&&x.client>0),elements:data.slice(0,170)};})()`);
async function capture(page:any,scope:string,state:string,w:number,dark:boolean,results:any[]){await page.waitForTimeout(70);await page.evaluate(()=>window.scrollTo(0,0));let m=await inspect(page,scope);results.push({state,width:w,dark,...m});if(sampled(w,dark)){let file=resolve(out,state+"-"+w+(dark?"-dark":"")+"-before.png");await page.screenshot({path:file,fullPage:true,animations:"disabled"});}}

const browser=await chromium.launch(),results:any[]=[],checks:any[]=[];
try{for(const width of widths)for(const dark of [false,true]){
 const {height}=viewport(width),size=String(width),economyEnabled=true;const ctx=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});const errors:string[]=[],unknown:string[]=[],writes:any[]=[];let page:any;
  let requests=[
 {studentId:"fixture-account-a",name:"خریدار نمونه در انتظار",buyerType:"guardian",status:"pending",requestedAt:Date.now()-10000},
 {studentId:"fixture-account-b",name:"خریدار نمونه دوم",buyerType:"self-adult",status:"pending",requestedAt:Date.now()-10000},
 {studentId:"fixture-expired",name:"بررسی منقضی نمونه",buyerType:"guardian",status:"approved",requestedAt:Date.now()-200000,validUntil:Date.now()-1000},
 {studentId:"fixture-denied",name:"رد شده نمونه",buyerType:"guardian",status:"declined",requestedAt:Date.now()-10000}
 ];
 const reviewOrders=["profile-pending","advisor-pending","active","refund-pending","refunded","awaiting-payment"].map((state,i)=>({studentId:"fixture-v2-"+i,name:"خریدار مسیر جدید "+i,orderId:"fixture-v2-order-"+i,tier:"base",field:"تجربی",state,amountToman:1190000,createdAt:Date.now()-10000,...(state==="active"?{startsAt:Date.now()-1000,endsAt:Date.now()+30*86400000}:{})}));
 try{
 await ctx.addInitScript({content:`sessionStorage.setItem("sampa.consult.token","fixture-only");localStorage.setItem("consult.theme",${JSON.stringify(dark?"dark":"light")});`});
 await ctx.route("**/*",async (route:any)=>{const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();const json=(v:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(v)});if(u.pathname.startsWith("/api/")){

 if(method!=="GET"){writes.push(method+" "+u.pathname);return json({error:"Read-only fixture"},409);}
 if(u.pathname==="/api/admin/purchase-v2/review")return json({requests,orders:reviewOrders});
 if(u.pathname==="/api/admin/saie/ledger")return json({revision:3,activeId:null,storedActiveId:null,versions:[{id:"fixture-draft",version:"1405.0.1",digest:"a".repeat(64),status:"draft"},{id:"fixture-approved",version:"1405.0.0",digest:"b".repeat(64),status:"approved"}]});
 if(u.pathname==="/api/admin/saie/versions/fixture-draft")return json({version:{id:"fixture-draft",version:"1405.0.1",payload:{topics:["نمونه"]},digest:"a".repeat(64),status:"draft"}});
 if(u.pathname==="/api/admin/saie/versions/fixture-approved")return json({version:{id:"fixture-approved",version:"1405.0.0",payload:{topics:["نمونه"]},digest:"b".repeat(64),status:"approved"}});
 if(u.pathname==="/api/admin/saie/bundled")return json({digest:"c".repeat(64),data:{topics:["نمونه"]}});
 if(u.pathname==="/api/auth/me")return json({user:{id:"fixture-admin",name:"مدیر نمونه",role:"admin"}});
 if(u.pathname==="/api/desk")return json({economy:economyEnabled,cases:[]});
 if(u.pathname==="/api/economy")return json(economy);
 if(u.pathname==="/api/economy/market/watch")return json({revision:1,asOf:now});
 if(u.pathname==="/api/auth/admin-session")return json({verified:true,configured:true,remaining:300});
 if(u.pathname==="/api/admin/overview")return json({coaches,cases,registeredAccounts,publishedPlanCases:1});
 if(u.pathname==="/api/admin/finance")return json({orders,offers});
 if(u.pathname==="/api/admin/insights")return json([4,3,8,4760000,1230000,0,0]);
 if(u.pathname==="/api/admin/office")return json(office);
 if(u.pathname==="/api/admin/library")return json([{_id:"fixture-r",kind:"منبع",title:"منبع منتشرشده نمونه",date:"",body:"نمونه",publicationState:"published"},{_id:"fixture-draft",kind:"آزمون",title:"آزمون پیش‌نویس نمونه",date:"",body:"نمونه",publicationState:"draft"},{_id:"fixture-archived",kind:"بودجه‌بندی",title:"محتوای بایگانی نمونه",date:"",body:"نمونه",hidden:true,publicationState:"published"}]);
 if(u.pathname==="/api/admin/library/draft/fixture-draft")return json({_id:"fixture-draft",kind:"آزمون",title:"آزمون پیش‌نویس نمونه",date:"",body:"محتوای آزمایشی",publicationState:"draft",items:[{prompt:"نمونه پرسش تألیفی",options:["الف","ب","ج","د"],answer:1,subject:"نمونه",topic:"نمونه",difficulty:"متوسط",explanation:"توضیح نمونه"}]});
 if(u.pathname.includes("pulse"))return json([]);
 unknown.push(u.pathname);return json([],200);
 }
 if(method!=="GET")return route.abort();const f=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:mime[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});});
 page=await ctx.newPage();page.setDefaultTimeout(3500);page.on("pageerror",(e:Error)=>errors.push(e.message));await page.goto(origin+"/#/panel",{waitUntil:"load"});const admin=page.locator(".adminDesk .admin");await admin.waitFor();await page.evaluate(()=>document.fonts.ready);const tabs=admin.locator(".adminTabs button");assert.equal(await tabs.count(),5);

 const state=async(name:string,fn:()=>Promise<void>)=>{try{await fn();await capture(page,await page.locator(".taskPage").count()?".taskPage":".adminDesk .admin",name,width,dark,results);}catch(e){checks.push({width,dark,state:name,error:String(e)});console.log("STATE_ERROR",width,dark,name,String(e));}};
 for(const [index,name] of ["admin-overview","admin-students","admin-coaches","admin-finance","admin-resources"].entries()){
  await tabs.nth(index).click();await page.waitForTimeout(100);
  await state(name,async()=>{if(index===3)await page.locator(".scmMarket").waitFor();if(index===4)await page.locator(".adminLibraryEntry").first().waitFor()});
  if(index===0)await state("admin-requests",async()=>{await admin.locator("details").filter({hasText:"درخواست‌های باز"}).locator("summary").first().click()});
  if(index===1){await state("admin-purchase-review",async()=>{const p=admin.getByRole("region",{name:"بررسی مستقل خرید V2"});await p.getByRole("button",{name:"باز کردن",exact:true}).click();await p.getByRole("heading",{name:"اختیار قانونی خریدار"}).waitFor();await p.getByRole("button",{name:"بررسی مستقل خریدار",exact:true}).first().click();});
    await state("admin-student-filter",async()=>{await admin.getByRole("button",{name:"فیلترهای دانش‌آموزان"}).click();});
    await state("admin-student-case",async()=>{await admin.locator("button.record").first().click();await page.locator(".taskPage").waitFor();});try{await page.locator(".taskPage").getByRole("button",{name:"بازگشت",exact:true}).click({timeout:1000});}catch{}
  }
  if(index===2){await state("admin-coach-performance",async()=>{await admin.locator(".adminCoachPerformance > summary").click()});await state("admin-coach-edit",async()=>{await admin.locator("button.record").first().click();await page.locator(".taskPage").waitFor()});try{await page.locator(".taskPage").getByRole("button",{name:"بازگشت",exact:true}).click({timeout:1000});}catch{}}
  if(index===3){await state("admin-ledger",async()=>{await admin.getByRole("button",{name:"تراکنش‌ها",exact:true}).click();await admin.locator(".finOrder").first().waitFor()});await state("admin-finance-monthly",async()=>{const h=admin.locator(".finHub");await h.getByRole("button",{name:"ابزارها",exact:true}).click();await page.getByRole("dialog").waitFor();await page.getByRole("dialog").getByRole("button",{name:"فروش و هزینه‌ها",exact:true}).first().click({timeout:1200});await admin.locator(".finOffice").waitFor({timeout:1200});})}
  if(index===4){await state("admin-resource-form",async()=>{await admin.getByRole("button",{name:"افزودن پیش‌نویس",exact:true}).click()});await state("admin-saie-review",async()=>{await admin.locator(".saieAdmin > summary").click();await admin.locator(".saieAdminVersions button").first().click();await admin.locator(".saieAdminReview input").first().waitFor()});await state("admin-saie-detail",async()=>{await admin.locator(".saieAdminReview details > summary").click();await admin.locator(".saieAdminReview pre").waitFor()});}
 }
 checks.push({width,dark,errors,unknown,writes});console.log("ADMIN",width,dark,JSON.stringify(results.filter(x=>x.width===width&&x.dark===dark).map(x=>({state:x.state,target:x.targets.slice(0,5),overflow:x.overflow.slice(0,3),small:x.small.slice(0,3)}))));
 }catch(e){checks.push({width,dark,error:String(e),errors,unknown,writes});console.log("CONTEXT_ERROR",width,dark,String(e));}finally{await ctx.close();}
}}finally{await browser.close();await writeFile(resolve(out,"coverage-admin.json"),JSON.stringify({results,checks},null,2))}
