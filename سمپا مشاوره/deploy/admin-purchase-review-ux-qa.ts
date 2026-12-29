/* Admin UI audit against synthetic local route fixtures only; no live data or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import { resolve,relative,extname,sep } from "node:path";
import { createRequire } from "node:module";
import {describeDistribution} from "../economy/distribution";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.ADMIN_QA_OUT||"build/admin-ux-qa");await mkdir(out,{recursive:true});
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
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined}),results:unknown[]=[];
try{for(const [size,width,height] of [["desktop",1366,900],["phone",390,844]] as const)for(const dark of [false])for(const economyEnabled of [false]){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});const errors:string[]=[],unknown:string[]=[],writes:any[]=[];let page:any,failDecision=true;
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
 if(method==="POST"&&u.pathname==="/api/admin/purchase-v2/buyer-decision"){
 const body=route.request().postDataJSON();writes.push(body);
 assert.equal(body.studentId,"fixture-account-a");assert.equal(body.decision,"approved");assert.equal(body.reviewRef,"REF-12");assert.equal(body.confirmed,true);assert.ok(body.validUntil>Date.now());
 if(failDecision){failDecision=false;return json({error:"بررسی مستقل هنوز تکمیل نشده است."},409);}
 requests=requests.map(r=>r.studentId===body.studentId?{...r,status:"approved",validUntil:body.validUntil}:r);
 return json({ok:true});
 }
 if(method!=="GET"){writes.push(method+" "+u.pathname);return json({error:"Read-only fixture"},409);}
 if(u.pathname==="/api/admin/purchase-v2/release-diagnostics")return json({available:false,blockers:[{code:"NEW_ORDERS_DISABLED",label:"پرچم انتشار سفارش‌های جدید فعال نیست"},{code:"LEGAL_RELEASE_EVIDENCE_REQUIRED",label:"مدرک انتشار حقوقی ثبت نشده"}]});
 if(u.pathname==="/api/admin/purchase-v2/review")return json({requests,orders:reviewOrders});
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
 page=await ctx.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));await page.goto(origin+"/#/panel",{waitUntil:"load"});const admin=page.locator(".adminDesk .admin");await admin.waitFor();await page.evaluate(()=>document.fonts.ready);const tabs=admin.locator(".adminTabs button");assert.equal(await tabs.count(),5);
 await tabs.nth(1).click();
 const panel=admin.getByRole("region",{name:"بررسی مستقل خرید V2"});await panel.waitFor();
 assert.equal(await panel.locator("form").count(),0);assert.equal(writes.length,0);
 await panel.getByRole("button",{name:"باز کردن",exact:true}).click();await panel.getByText("انتشار بسته است",{exact:true}).waitFor();await panel.getByText("مدرک انتشار حقوقی ثبت نشده",{exact:true}).waitFor();await page.evaluate(()=>{(document.activeElement as HTMLElement)?.blur()});await panel.getByRole("region",{name:"وضعیت انتشار خرید جدید"}).screenshot({path:resolve(out,size+"-release-diagnostics.png"),animations:"disabled"});
 await panel.getByRole("heading",{name:"اختیار قانونی خریدار"}).waitFor();
 assert.equal(await panel.getByRole("button",{name:"بررسی مستقل خریدار",exact:true}).count(),2);
 assert.match(await panel.innerText(),/پذیرش شرایط توسط دانش‌آموز کافی نیست/);
 const order=panel.getByRole("region",{name:"وضعیت سفارش‌های مسیر جدید"});
 await order.getByRole("button",{name:/بازپرداخت در انتظار/}).click();assert.match(await order.innerText(),/در انتظار بررسی بازپرداخت/);assert.equal(await order.locator(".apr-item").count(),1);
 await order.getByRole("button",{name:/پرونده ناقص/}).click();assert.match(await order.innerText(),/پرداخت معتبر؛ پرونده ناقص/);assert.equal(await order.locator(".apr-item").count(),1);
 await order.getByRole("button",{name:/منتظر مشاور/}).click();assert.match(await order.innerText(),/پرداخت معتبر؛ منتظر مشاور/);
 await order.getByRole("button",{name:/خدمت فعال/}).click();assert.match(await order.innerText(),/شروع/);
 await panel.getByRole("combobox",{name:"فیلتر بررسی خریدار"}).selectOption("expired");assert.match(await panel.innerText(),/بررسی منقضی نمونه/);assert.equal(await panel.getByRole("button",{name:"بررسی مستقل خریدار",exact:true}).count(),0);
 await panel.getByRole("combobox",{name:"فیلتر بررسی خریدار"}).selectOption("pending");
 const buyer=panel.locator(".apr-item").filter({hasText:"خریدار نمونه در انتظار"});await buyer.getByRole("button",{name:"بررسی مستقل خریدار"}).click();
 const decision=buyer.getByRole("combobox",{name:"تصمیم بررسی مستقل"}),ref=buyer.getByRole("textbox",{name:"شناسه داخلی شاهد بررسی"}),submit=buyer.getByRole("button",{name:"بازبینی و ثبت تصمیم"});
 assert.equal(await decision.inputValue(),"");assert.equal(await submit.isDisabled(),true);
 await decision.selectOption("approved");await ref.fill("1234567890");await buyer.getByRole("combobox",{name:"مدت اعتبار نتیجه"}).selectOption("30");
 await submit.click();assert.equal(writes.length,0);await panel.getByRole("alert").waitFor();
 await ref.fill("REF-12");await page.screenshot({path:resolve(out,size+"-review.png"),fullPage:true,animations:"disabled"});
 await submit.click();const prompt=page.getByRole("dialog",{name:"ثبت تصمیم مستقل خریدار"});await prompt.waitFor();await prompt.getByRole("button",{name:"انصراف",exact:true}).click();assert.equal(writes.length,0);
 await submit.click();await prompt.getByRole("button",{name:"ثبت تصمیم",exact:true}).click();await panel.getByRole("alert").waitFor();assert.match(await panel.getByRole("alert").innerText(),/بررسی مستقل هنوز تکمیل نشده/);assert.equal(writes.length,1);
 await submit.click();await prompt.getByRole("button",{name:"ثبت تصمیم",exact:true}).click();await panel.getByRole("status").filter({hasText:"تصمیم ثبت شد"}).waitFor();
 await panel.getByRole("combobox",{name:"فیلتر بررسی خریدار"}).selectOption("approved");await panel.locator(".chip").filter({hasText:"تأیید معتبر"}).waitFor();assert.equal(await panel.getByRole("button",{name:"بررسی مستقل خریدار",exact:true}).count(),0);
 assert.equal(writes.length,2);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 await page.screenshot({path:resolve(out,size+"-confirmed.png"),fullPage:true,animations:"disabled"});
 assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);results.push({size,errors,unknown,writes:writes.length});
 }catch(e){results.push({size,error:String(e),errors,unknown,writes});throw e}finally{await ctx.close()}
}}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2))}
console.log("Purchase review fixture",JSON.stringify(results));
