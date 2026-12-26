/* Actual built frontend, entirely synthetic V2 lifecycle. No real gateway / account / network writes. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {newWeek,today} from "../plan";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.PURCHASE_FIRST_QA_OUT||"build/purchase-first-qa");
await mkdir(out,{recursive:true});
const origin="https://purchase-first-fixture.invalid",types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".woff":"font/woff",".woff2":"font/woff2"};
const offer=[{tier:"base",amount:1190000,share:0,days:30,enabled:true},{tier:"smart",amount:1790000,share:0,days:30,enabled:true}];
const terms="شرایط آزمایشی سفارش: مبلغ کامل، شروع ۳۰ روز از تخصیص معتبر مشاور، بدون تمدید خودکار.";
const termsDigest=createHash("sha256").update(terms).digest("hex"),termsVersion="fixture-version";
const studentId="fixture-student",coachId="111111111111111111111111";
const browser=await chromium.launch(),results:unknown[]=[],coverage:any[]=[];
async function metrics(page, name,width,theme){return page.evaluate("("+"({name,width,theme})=>{\n const round=n=>Math.round(n*10)/10,rect=el=>{let r=el.getBoundingClientRect();return{x:round(r.x),y:round(r.y),w:round(r.width),h:round(r.height),right:round(r.right),bottom:round(r.bottom)}};\n const visible=e=>{let r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>0&&r.height>0&&c.visibility!=='hidden'&&c.display!=='none'&&Number(c.opacity)>0&&!(e.closest('[inert],[aria-hidden=true]'))};\n const text=e=>(e.innerText||e.getAttribute('aria-label')||e.getAttribute('placeholder')||e.getAttribute('title')||'').trim().slice(0,120);\n const desc=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className.trim()?'.'+e.className.trim().split(/\\s+/).join('.'):'');\n const rgb=x=>{let m=x.match(/rgba?\\(([^)]+)\\)/);if(!m)return null;return m[1].split(/[ ,/]+/).map(Number)};\n const blend=(top,bottom)=>top.slice(0,3).map((v,i)=>v*(top[3]??1)+bottom[i]*(1-(top[3]??1)));\n const lum=x=>x.map(n=>{n/=255;return n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4)}).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);\n const bg=e=>{let parts=[],unknown=false;for(let p=e;p;p=p.parentElement){const c=getComputedStyle(p);if(c.backgroundImage!=='none')unknown=true;const b=rgb(c.backgroundColor);if(b){parts.push(b);if((b[3]??1)===1)break;}}let fill=[255,255,255];for(const b of parts.reverse())fill=blend(b,fill);return{fill,unknown}};\n const contrast=(e,c)=>{let fg=rgb(c),b=bg(e);if(!fg||b.unknown)return null;let f=lum(blend(fg,b.fill)),l=lum(b.fill);return round((Math.max(f,l)+.05)/(Math.min(f,l)+.05))};\n const elements=[...document.querySelectorAll('a[href],button,input,select,textarea,summary,label,h1,h2,h3,h4,p,small,span')].filter(visible);\n const controls=elements.filter(e=>e.matches('a[href],button,input,select,textarea,summary')).map(e=>{let c=getComputedStyle(e),p=getComputedStyle(e,'::placeholder');return{selector:desc(e),text:text(e),rect:rect(e),font:c.fontSize,weight:c.fontWeight,line:c.lineHeight,dir:c.direction,align:c.textAlign,cursor:c.cursor,padding:c.padding,radius:c.borderRadius,contrast:contrast(e,c.color),placeholder:e.getAttribute('placeholder'),placeholderContrast:e.hasAttribute('placeholder')?contrast(e,p.color):null,placeholderColor:p.color,color:c.color,background:c.backgroundColor,disabled:e.disabled??false,tabIndex:e.tabIndex}});\n const leaf=elements.filter(e=>e.matches('h1,h2,h3,h4,p,small,label,span')&&e.children.length===0&&text(e));\n const typography=leaf.map(e=>{let c=getComputedStyle(e),r=rect(e);return{selector:desc(e),text:text(e),rect:r,font:c.fontSize,weight:c.fontWeight,line:c.lineHeight,color:c.color,background:c.backgroundColor,ratio:contrast(e,c.color),overflow:round(e.scrollWidth-e.clientWidth)}});\n const overflowElements=[...document.querySelectorAll('main *,section *,header *,footer *,dialog *,.av-shell *')].filter(e=>visible(e)&&getComputedStyle(e).position!=='fixed').map(e=>({selector:desc(e),text:text(e),rect:rect(e)})).filter(({rect:r})=>r.x<-1||r.right>innerWidth+1).slice(0,30);\n const counts={};for(const e of elements){const c=getComputedStyle(e);for(const [k,v] of Object.entries({font:c.fontSize,line:c.lineHeight,radius:c.borderRadius,gap:c.gap,padding:c.padding,transition:c.transitionDuration,shadow:c.boxShadow,color:c.color})){counts[k]??={};counts[k][v]=(counts[k][v]||0)+1;}}\n return {name,width,height:innerHeight,theme,dir:document.documentElement.dir,scrollWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,controls,typography:typography.filter(t=>t.ratio!==null&&t.ratio<4.5||t.overflow>1||parseFloat(t.font)<12).slice(0,80),overflowElements,counts};\n }"+")("+JSON.stringify({name,width,theme})+")")}

try{
 for(const [name,width,height] of [320,360,375,390,414,430,768,820,1024,1280,1366,1440,1920,2560].map(w=>[String(w),w,w<480?844:w<900?1180:w<1600?900:1080] as const)){
  for(const [scenario,theme] of ([390,1366].includes(width)?[["full","light"],["full","dark"],["refund","light"]]:[["full","light"]]) as const){
   let state="registered",paymentRequestState="none",buyerApproved=scenario==="full",buyerRequested=false,paid=false,profile:any=null,field="experimental",tier="base",startsAt:number|undefined,endsAt:number|undefined,gate=true,quota=true;
   let calls:string[]=[],errors:string[]=[],unknown:string[]=[];
   const summary=()=>({mode:"v2",newOrdersEnabled:gate,buyerApproved,buyerStatus:buyerApproved?"approved":buyerRequested?"pending":"not-requested",view:{result:"ready",newPurchaseAllowed:["registered","failed","cancelled","refunded","expired"].includes(state),order:state==="registered"?null:{id:"fixture-order",tier,state,field,amountToman:1190000,paymentRequestState,startsAt,endsAt},journey:{state},message:""}});
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});
   try{
    await context.addInitScript(()=>sessionStorage.setItem("sampa.consult.token","fixture-only"));
    await context.route("**/*",async(route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();
     if(u.origin!==origin){if(u.origin==="https://trustseal.enamad.ir"&&method==="GET"&&route.request().resourceType()==="image")return route.abort();unknown.push("EXTERNAL "+u.origin);return route.abort();}
     const json=(v:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(v)});
     if(u.pathname.startsWith("/api/")){
      const path=u.pathname.slice(5);
      if(method==="POST"){
       calls.push(path);const payload=route.request().postDataJSON();
       if(path==="purchase-v2/buyer/request"){assert.equal(payload.buyerType,"guardian");buyerRequested=true;return json(summary());}
       if(path==="purchase-v2/quote"){assert.equal(state,"registered");assert.ok(buyerApproved);assert.equal(payload.tier,"base");assert.ok(quota);field=payload.field;tier=payload.tier;return json({quote:{id:"fixture-quote",tier,field,amountToman:1190000,listAmountToman:1190000,discountToman:0,periodDays:30,expiresAt:Date.now()+120000,termsVersion,termsDigest,introductory:false},terms:{version:termsVersion,content:terms,contentDigest:termsDigest}});}
       if(path==="purchase-v2/checkout"){assert.equal(payload.quoteId,"fixture-quote");assert.equal(payload.displayedAmountToman,1190000);assert.equal(payload.termsVersion,termsVersion);assert.equal(payload.termsDigest,termsDigest);assert.equal(payload.confirmed,true);state="awaiting-payment";return json(summary());}
       if(path==="purchase-v2/payment/request"){assert.equal(payload.orderId,"fixture-order");assert.equal(state,"awaiting-payment");paymentRequestState="tracked";return json({state:summary()});}
       if(path==="purchase-v2/payment/check"){assert.equal(state,"awaiting-payment");if(paid){state="profile-pending";paymentRequestState="verified";}return json(summary());}
       if(path==="profile"){assert.equal(state,"profile-pending");assert.equal(payload.preferred,"");assert.equal(payload.grade,"دوازدهم تجربی");assert.equal(payload.consent,true);profile={...payload,student:studentId,coach:"",name:"دانش‌آموز نمونه",serviceState:"waiting"};return json({ok:true});}
       if(path==="purchase-v2/profile/complete"){assert.ok(profile);assert.equal(state,"profile-pending");state="advisor-pending";return json(summary());}
       if(path==="purchase-v2/coach/select"){assert.equal(state,"advisor-pending");assert.equal(payload.coachId,coachId);assert.equal(payload.startServiceConfirmed,true);assert.ok(quota);state="active";startsAt=Date.now();endsAt=startsAt+30*86400000;profile={...profile,coach:coachId,serviceState:"active"};return json(summary());}
       if(path==="purchase-v2/refund/request"){assert.equal(state,"profile-pending");state="refund-pending";return json(summary());}
       unknown.push("MUTATION "+path);return json({error:"Fixture only"},409);
      }
      if(path==="auth/me")return json({user:{id:studentId,name:"دانش‌آموز نمونه",role:"user"}});
      if(path==="desk")return json({coach:null,economy:false,cases:profile?[profile]:[],purchaseV2:summary()});
      if(path==="billing")return json({offers:offer,orders:state==="active"?[{_id:"fixture-mirror",v2OrderId:"fixture-order",tier:"base",amount:1190000,at:new Date().toISOString(),until:new Date(endsAt!).toISOString(),paid:true}]:[],level:state==="active"?1:0,on:true});
      if(path==="purchase-v2/coaches"){assert.equal(state,"advisor-pending");return json({coaches:quota?[{uid:coachId,name:"مشاور نمونه",bio:""}]:[]});}
      if(path==="purchase-v2/public")return json({available:gate});
      if(path==="offers")return json(offer);
      if(path==="coaches")return json([]);
      if(path==="study/"+studentId)return json({current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting",expires:endsAt?new Date(endsAt).toISOString():undefined});
      if(path.includes("pulse")||path==="catalog"||path.startsWith("exams/"))return json([]);
      if(path.startsWith("live/"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
      if(path.startsWith("student-service")||path.startsWith("support/"))return json([]);
      unknown.push(path);return json([]);
     }
     if(method!=="GET")return route.abort();
     const file=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
     if(file===root||relative(root,file).startsWith(".."+sep))return route.abort();
     const bytes=await readFile(file).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(file)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
    });
    const page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));
    await page.goto(origin+"/#/panel",{waitUntil:"load"});
    if(theme==="dark")await page.getByRole("button",{name:"پوستهٔ تیره"}).click();
    const main=page.locator("main#content");
    const nav=async(label:string)=>{const container=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");const b=container.getByRole("button",{name:label,exact:true});if(width<=760&&!(await b.isVisible()))await container.getByRole("button",{name:"بیشتر",exact:true}).click();await b.click();};
    const shot=async(step:string)=>{await page.evaluate(()=>document.fonts.ready);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);coverage.push(await metrics(page,step,width,theme));if([320,390,820,1366,2560].includes(width))await page.screenshot({path:resolve(out,scenario+"-"+theme+"-"+name+"-"+step+".jpg"),type:"jpeg",quality:80,animations:"disabled",fullPage:false});};
    await main.getByText("پروندهٔ تحصیلی قفل است",{exact:true}).waitFor();assert.equal(await main.locator('input[name="goal"]').count(),0);await shot("locked");
    await main.getByRole("button",{name:"خرید اشتراک",exact:true}).click();
    await main.getByLabel("رشتهٔ تحصیلی").selectOption("experimental");
    await main.getByRole("button",{name:"انتخاب طرح"}).first().click();
    if(!buyerApproved){await main.getByLabel("نوع خریدار").selectOption("guardian");await main.getByRole("button",{name:"درخواست بررسی خریدار"}).click();await main.getByRole("button",{name:"درخواست بررسی ثبت شد"}).waitFor();assert.equal(buyerRequested,true);assert.equal(await main.getByRole("button",{name:"بررسی مبلغ و شرایط خرید"}).isDisabled(),true);buyerApproved=true;await main.getByRole("button",{name:"بررسی وضعیت تأیید"}).click();}
    await main.getByRole("button",{name:"بررسی مبلغ و شرایط خرید"}).click();await main.getByText("شرایط دقیق سفارش").waitFor();await shot("quote");
    assert.equal(await main.getByRole("button",{name:"ثبت سفارش و ادامه پرداخت"}).isDisabled(),true);
    await main.getByRole("checkbox").check();
    await main.getByRole("button",{name:"ثبت سفارش و ادامه پرداخت"}).click();
    await main.getByText("در انتظار تأیید پرداخت",{exact:true}).waitFor();assert.equal(startsAt,undefined);await shot("pending");
    await main.getByRole("button",{name:"ورود به درگاه پرداخت"}).click();await main.getByRole("button",{name:"بررسی وضعیت پرداخت"}).click();
    await main.getByText("در انتظار تأیید پرداخت",{exact:true}).waitFor();assert.equal(state,"awaiting-payment");
    await nav("پرونده");await main.getByText("پروندهٔ تحصیلی قفل است",{exact:true}).waitFor();assert.equal(await main.locator('input[name="goal"]').count(),0);
    await main.getByRole("button",{name:"بررسی وضعیت پرداخت"}).click();paid=true;await main.getByRole("button",{name:"بررسی وضعیت پرداخت"}).click();
    await main.getByRole("button",{name:"تکمیل پرونده"}).waitFor();assert.equal(startsAt,undefined);await shot("paid");
    if(scenario==="refund"){
     await main.locator(".purchaseRefund summary").click();await main.getByRole("checkbox").check();await main.getByRole("button",{name:"ثبت درخواست استرداد"}).click();await main.getByText("استرداد در حال بررسی",{exact:true}).waitFor();await shot("refund");assert.equal(startsAt,undefined);assert.equal(calls.includes("purchase-v2/coach/select"),false);
    }else{
     gate=false;await main.getByRole("button",{name:"تکمیل پرونده"}).click();
     await main.getByLabel("پایه و رشته").selectOption("دوازدهم تجربی");await main.getByLabel("هدف و سال کنکور").fill("هدف نمونه ۱۴۰۶");await shot("profile");
     for(let i=0;i<3;i++)await main.getByRole("button",{name:"ادامه",exact:true}).click();
     assert.equal(await main.locator('select[name="preferred"]').count(),0);await main.locator('input[name="consent"]').check();
     quota=false;await main.getByRole("button",{name:"ثبت پرونده و ادامه"}).click();await main.getByText("فعلاً مشاور دارای ظرفیت نیست.").waitFor();assert.equal(startsAt,undefined);await shot("no-coach");
     quota=true;await main.getByRole("button",{name:"بررسی دوبارهٔ ظرفیت"}).click();await main.getByRole("button",{name:"انتخاب",exact:true}).click();await shot("coach");
     const submit=main.getByRole("button",{name:"تأیید انتخاب و آغاز دوره"});assert.equal(await submit.isDisabled(),true);await main.getByRole("checkbox").check();await submit.click();
     await page.locator("main#content[aria-label=خانه]").waitFor();await nav("امور مالی");await main.getByText("طرح فعال",{exact:true}).waitFor();await main.getByRole("button",{name:"صورتحساب PDF"}).waitFor();assert.equal(await main.getByRole("button",{name:"صورتحساب PDF"}).count(),1);assert.equal(await main.locator(".financeHistory .financeReceipt").count(),0);await shot("active");assert.equal(endsAt!-startsAt!,30*86400000);assert.equal(state,"active");assert.equal(calls.filter(x=>x==="purchase-v2/checkout").length,1);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);results.push({name,width,scenario,theme,calls,state,errors,unknown});
   }catch(e){results.push({name,width,scenario,theme,calls,state,errors,unknown,error:String(e)});console.log("AUDIT ERROR",name,scenario,theme,String(e));}
   finally{await context.close();}
  }
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));await writeFile(resolve(out,"coverage.json"),JSON.stringify({base:"4959c3abb434e8afeb11b29d634e48378cfc8537",scope:"Synthetic browser responses, no real account/payment; actual built UI",coverage},null,2));}
console.log("Purchase first fixture",JSON.stringify(results));
