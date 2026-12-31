import {qaPanelButton} from "./qa-panel-destination";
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
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined}),results:unknown[]=[];
try{
 for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]] as const){
  for(const [scenario,theme] of [["full","light"],["full","dark"],["refund","light"],["attested","light"],["attested","dark"],["retry","light"],["retry","dark"]] as const){
   if(process.env.PURCHASE_FIRST_QA_CASE&&process.env.PURCHASE_FIRST_QA_CASE!==scenario+"-"+theme+"-"+name)continue;
   let draftState:any=null,draftStep=0;
   const self=scenario==="attested"||scenario==="retry";let orderId="fixture-order",round=0;
   let linkExpiresAt:number|undefined,state="registered",paymentRequestState="none",buyerApproved=scenario==="full",buyerRequested=self,paid=false,profile:any=null,field="experimental",tier="base",startsAt:number|undefined,endsAt:number|undefined,gate=true,quota=true;
   let calls:string[]=[],errors:string[]=[],unknown:string[]=[];
   const summary=()=>({mode:"v2",newOrdersEnabled:gate,buyerApproved,buyerAuthorityMode:self?"self-declaration":"independent-review",buyerAuthorityAttested:self&&state!=="registered",buyerStatus:buyerApproved?"approved":buyerRequested?"pending":"not-requested",view:{result:"ready",newPurchaseAllowed:["registered","payment-expired","failed","cancelled","refunded","expired"].includes(state),order:state==="registered"?null:{id:orderId,tier,state,field,grade:"دوازدهم",amountToman:1190000,paymentRequestState,linkExpiresAt,startsAt,endsAt},journey:{state},message:""}});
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
       if(path==="purchase-v2/buyer/request"){assert.deepEqual(payload,{});buyerRequested=true;return json(summary());}
       if(path==="purchase-v2/eligibility"){return json({field:payload.field,available:quota});}
       if(path==="purchase-v2/quote"){assert.equal(payload.grade,"دوازدهم");assert.ok(["registered","payment-expired"].includes(state));assert.equal(payload.tier,"base");assert.ok(quota);field=payload.field;tier=payload.tier;return json({checkoutReady:buyerApproved||self,quote:{id:buyerApproved||self?"fixture-bound-quote"+(round?round:""):"fixture-preview-quote",tier,field,grade:"دوازدهم",amountToman:1190000,listAmountToman:1190000,discountToman:0,periodDays:30,expiresAt:Date.now()+120000,termsVersion,termsDigest,introductory:false},terms:{version:termsVersion,content:terms,contentDigest:termsDigest}});}
       if(path==="purchase-v2/checkout"){assert.equal(payload.quoteId,"fixture-bound-quote"+(round?round:""));assert.equal(payload.displayedAmountToman,1190000);assert.equal(payload.termsVersion,termsVersion);assert.equal(payload.termsDigest,termsDigest);assert.equal(payload.confirmed,true);if(self)assert.equal(payload.buyerAuthorityConfirmed,true);if(round)orderId="fixture-retry-order";state="awaiting-payment";paymentRequestState="none";return json(summary());}
       if(path==="purchase-v2/payment/request"){assert.equal(payload.orderId,orderId);assert.equal(state,"awaiting-payment");paymentRequestState="tracked";linkExpiresAt=Date.now()+(scenario==="retry"&&round===0?2500:300000);return json({state:summary(),linkExpiresAt});}
       if(path==="purchase-v2/payment/check"){assert.equal(state,"awaiting-payment");if(paid){state="profile-pending";paymentRequestState="verified";}else if(scenario==="retry"&&round===0&&linkExpiresAt!==undefined&&Date.now()>=linkExpiresAt){state="payment-expired";round=1;}return json(summary());}
       if(path==="purchase-v2/profile/draft"){assert.equal(state,"profile-pending");assert.equal(payload.orderId,orderId);draftState=payload.draft;draftStep=payload.step;return json({ok:true});}
       if(path==="purchase-v2/profile/intake"){assert.equal(state,"profile-pending");assert.equal(payload.orderId,orderId);assert.equal(payload.consent,true);assert.equal(payload.draft.firstName,"علی");assert.equal(payload.draft.lastName,"نمونه");assert.deepEqual(payload.draft.challenges,["مرور"]);assert.deepEqual(payload.draft.capacity,[0,120,240,180,240,300,360]);assert.deepEqual(payload.draft.blocks,[{title:"مدرسه",days:[0],start:"07:30",end:"14:05"}]);assert.deepEqual(payload.draft.exam,["ماز","قلم‌چی"]);profile={grade:"دوازدهم تجربی",goal:payload.draft.goal,student:studentId,coach:"",name:"علی نمونه",intake:payload.draft,serviceState:"waiting"};state="advisor-pending";return json(summary());}
       if(path==="purchase-v2/coach/select"){assert.equal(state,"advisor-pending");assert.equal(payload.coachId,coachId);assert.equal(payload.startServiceConfirmed,true);assert.ok(quota);state="active";startsAt=Date.now();endsAt=startsAt+30*86400000;profile={...profile,coach:coachId,serviceState:"active"};return json(summary());}
       if(path==="purchase-v2/refund/request"){assert.equal(state,"profile-pending");state="refund-pending";return json(summary());}
       unknown.push("MUTATION "+path);return json({error:"Fixture only"},409);
      }
      if(path==="auth/me")return json({user:{id:studentId,name:"دانش‌آموز نمونه",role:"user"}});
      if(path==="desk")return json({coach:null,economy:false,cases:profile?[profile]:[],purchaseV2:summary(),serviceEndsAt:endsAt??null});
      if(path==="student-access")return json({endsAt:endsAt??null});
      if(path==="billing")return json({offers:offer,orders:state==="active"?[{_id:"fixture-mirror",v2OrderId:orderId,tier:"base",amount:1190000,at:new Date().toISOString(),until:new Date(endsAt!).toISOString(),paid:true}]:[],level:state==="active"?1:0,on:true});
      if(path==="purchase-v2/profile/draft"){assert.equal(state,"profile-pending");return json({draft:draftState,step:draftStep});}
      if(path==="purchase-v2/coaches"){assert.equal(state,"advisor-pending");return json({coaches:quota?[{uid:coachId,name:"سینا پیرزاد",bio:"",serviceFields:["ریاضی","تجربی"]}]:[]});}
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
    const nav=async(label:string)=>{const container=width<=1119?page.locator(".mobile-tabs"):page.locator(".body aside");const b=qaPanelButton(page,container,label,width<=1119);if(width<=1119&&!(await b.isVisible()))await container.getByRole("button",{name:"بیشتر",exact:true}).click();await b.click();};
    const shot=async(step:string)=>{await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0);(document.activeElement as HTMLElement)?.blur();});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:resolve(out,scenario+"-"+theme+"-"+name+"-"+step+".png"),animations:"disabled",fullPage:true});};
    await main.getByText("اطلاعات تحصیلی",{exact:true}).waitFor();await shot("locked");
    await main.getByRole("button",{name:"دوازدهم",exact:true}).click();
    await main.getByRole("button",{name:"علوم تجربی",exact:true}).click();
    assert.equal(await main.getByLabel("نوع خریدار").count(),0);assert.equal(await main.getByRole("button",{name:"انتخاب طرح",exact:true}).isEnabled(),true);
    await main.getByRole("button",{name:"انتخاب طرح",exact:true}).click();await main.getByText("طرح مشاوره",{exact:true}).waitFor();await shot("plans");
    await main.getByRole("button",{name:/همراه پایه/}).click();await main.getByRole("button",{name:"ادامه خرید",exact:true}).click();
    await main.getByText("مرور سفارش",{exact:true}).waitFor();await shot("quote");
    if(self){
     const pay=main.getByRole("button",{name:"پرداخت با زیبال",exact:true});
     assert.equal(await pay.isDisabled(),true);
     assert.equal(await main.getByRole("button",{name:"در انتظار تأیید خرید",exact:true}).count(),0);
     await main.getByLabel("شرایط خرید را خوانده‌ام و می‌پذیرم.").check();
     assert.equal(await pay.isDisabled(),true);
     await main.getByLabel(/اختیار قانونی خرید را دارم/).check();
     assert.equal(await pay.isEnabled(),true);
     assert.equal(calls.includes("purchase-v2/buyer/request"),false);
     await shot("attested");
    }else if(!buyerApproved){assert.equal(await main.getByRole("button",{name:"پرداخت با زیبال",exact:true}).count(),0);await main.getByRole("checkbox").check();await main.getByRole("button",{name:"ثبت درخواست خرید",exact:true}).click();await main.getByRole("button",{name:"در انتظار تأیید خرید",exact:true}).waitFor();assert.equal(buyerRequested,true);assert.equal(calls.includes("purchase-v2/checkout"),false);await shot("neutral-review");buyerApproved=true;await main.getByRole("button",{name:"به‌روزرسانی",exact:true}).click();await main.getByRole("button",{name:"پرداخت با زیبال",exact:true}).waitFor({timeout:30000});}
    else{assert.equal(await main.getByRole("button",{name:"پرداخت با زیبال",exact:true}).isDisabled(),true);await main.getByRole("checkbox").check();}
    await main.getByRole("button",{name:"پرداخت با زیبال",exact:true}).click();
    await main.getByText("در انتظار تأیید پرداخت",{exact:true}).waitFor();assert.equal(startsAt,undefined);await shot("pending");
    if(scenario==="retry"){
      const retry=main.getByRole("region",{name:"شروع دوباره خرید"});
      await retry.waitFor({timeout:15000});
      assert.equal(state,"payment-expired");assert.equal(await main.getByText("اگر از حساب مبلغی کم شده، دوباره پرداخت نکن.").count(),0);
      assert.equal(calls.filter(x=>x==="purchase-v2/checkout").length,1);await shot("expired-retry-options");
      if(width===320){
        await retry.getByRole("button",{name:"تغییر طرح"}).click();
        await main.getByText("طرح مشاوره",{exact:true}).waitFor();
        await main.getByRole("button",{name:/همراه پایه/}).click();
        await main.getByRole("button",{name:"ادامه خرید",exact:true}).click();
      }else await retry.getByRole("button",{name:"ادامه خرید"}).click();
      await main.getByText("مرور سفارش",{exact:true}).waitFor();
      const pay=main.getByRole("button",{name:"پرداخت با زیبال",exact:true});
      assert.equal(await pay.isDisabled(),true);
      await main.getByLabel("شرایط خرید را خوانده‌ام و می‌پذیرم.").check();
      await main.getByLabel(/اختیار قانونی خرید را دارم/).check();
      await pay.click();await main.getByText("در انتظار تأیید پرداخت",{exact:true}).waitFor();
      assert.equal(orderId,"fixture-retry-order");await shot("new-payment");
    }
    await main.getByRole("button",{name:"بررسی دوباره"}).click();await main.getByText("در انتظار تأیید پرداخت",{exact:true}).waitFor();assert.equal(state,"awaiting-payment");
    assert.equal(await page.getByRole("button",{name:"پرونده",exact:true}).count(),0);
    assert.equal(await main.locator('input[name="goal"]').count(),0);
    paid=true;await main.getByRole("button",{name:"بررسی دوباره"}).click();
    await main.getByRole("button",{name:"تکمیل پرونده"}).waitFor();assert.equal(startsAt,undefined);await shot("paid");
    // Wider retry fixture is focused on the exact checkout transition; the
    // compact fixture continues through profile, counselor and entitlement.
    if(scenario==="retry"&&width>320){
      assert.equal(calls.filter(x=>x==="purchase-v2/checkout").length,2);
      assert.equal(calls.filter(x=>x==="purchase-v2/payment/request").length,2);
      assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
      results.push({name,width,scenario,theme,calls,state,errors,unknown});continue;
    }
    if(scenario==="refund"){
     await (width<=480?main.getByRole("button",{name:"انصراف پیش از شروع دوره",exact:true}):main.locator(".purchaseRefund summary")).click();await main.getByRole("checkbox").check();await main.getByRole("button",{name:"ثبت درخواست استرداد"}).click();await main.getByText("استرداد در حال بررسی",{exact:true}).waitFor();await shot("refund");assert.equal(startsAt,undefined);assert.equal(calls.includes("purchase-v2/coach/select"),false);
    }else{
     gate=false;await main.getByRole("button",{name:"تکمیل پرونده"}).click();
     await main.getByRole("heading",{name:"خودت رو معرفی کن"}).waitFor();
     await main.locator('input[autocomplete=given-name]').fill("علی");await main.locator('input[autocomplete=family-name]').fill("نمونه");
     await main.getByRole("button",{name:"کنکور و نهایی",exact:true}).click();await shot("profile");
     await main.getByRole("button",{name:"ادامه",exact:true}).click();
     await main.getByRole("heading",{name:"سطح درسی تو"}).waitFor();
     for(const subject of ["زیست‌شناسی","شیمی","فیزیک","ریاضی","زمین‌شناسی"])await main.getByRole("group",{name:subject,exact:true}).getByRole("button",{name:"متوسط",exact:true}).click();
     await shot("subject-levels");await main.getByRole("button",{name:"ادامه",exact:true}).click();await main.getByRole("heading",{name:"عادت‌های مطالعه"}).waitFor();
     const challenges=main.locator(".intakeChallengeField");
     await challenges.getByRole("checkbox",{name:/تمرکز/}).check();
     await challenges.getByRole("checkbox",{name:"موردی ندارم"}).check();
     assert.equal(await challenges.getByRole("checkbox",{name:/تمرکز/}).isChecked(),false);
     await challenges.getByRole("checkbox",{name:/مرور/}).check();assert.equal(await challenges.getByRole("checkbox",{name:"موردی ندارم"}).isChecked(),false);
     await shot("challenges");
     await main.getByRole("button",{name:"ادامه",exact:true}).click();
     await main.getByRole("heading",{name:"زمان آزاد هر روز"}).waitFor();
     // A real page reload resumes the separately stored order-scoped draft.
     if(name==="phone"){await page.reload();await main.getByRole("heading",{name:"ادامه تکمیل پرونده"}).waitFor();await shot("resume");await main.getByRole("button",{name:"ادامه از مرحله ۴"}).click();await main.getByRole("heading",{name:"زمان آزاد هر روز"}).waitFor();await main.getByRole("button",{name:"مرحله قبل"}).click();await main.getByRole("heading",{name:"عادت‌های مطالعه"}).waitFor();assert.equal(await challenges.getByRole("checkbox",{name:/مرور/}).isChecked(),true);await main.getByRole("button",{name:"ادامه",exact:true}).click();await main.getByRole("heading",{name:"زمان آزاد هر روز"}).waitFor();}
     for(const [i,n] of [0,120,240,180,240,300,360].entries())await main.locator("#capacity-"+i).fill(String(n));
     await shot("capacity-filled");await main.getByRole("button",{name:"ادامه",exact:true}).click();await main.getByRole("heading",{name:"محدودیت‌های ثابت"}).waitFor();await shot("capacity");
     await main.getByRole("button",{name:"دارم",exact:true}).click();
     const block=main.locator(".intakeBlock").first(), titleInput=block.getByLabel("نام محدودیت"),trash=block.getByRole("button",{name:/حذف محدودیت/});
     await titleInput.fill("مدرسه");const [ib,tb]=await Promise.all([titleInput.boundingBox(),trash.boundingBox()]);
     assert.ok(ib&&tb);assert.ok(Math.abs((ib.y+ib.height/2)-(tb.y+tb.height/2))<1);assert.ok(tb.width>=44&&tb.height>=44);
     await block.getByRole("button",{name:"شنبه",exact:true}).click();
     const from=block.getByRole("button",{name:/^از، انتخاب ساعت/}),to=block.getByRole("button",{name:/^تا، انتخاب ساعت/});
     assert.equal(await block.locator("input[type=time]").count(),0);
     await from.click();const picker=page.getByRole("dialog",{name:"ساعت شروع"});
     await picker.waitFor();const hour=picker.getByRole("textbox",{name:"ساعت",exact:true}),minute=picker.getByRole("textbox",{name:"دقیقه",exact:true}),confirmTime=picker.getByRole("button",{name:"تأیید",exact:true});
     assert.equal(await confirmTime.isDisabled(),true);await hour.fill("۲۴");await minute.fill("۳۰");assert.equal(await confirmTime.isDisabled(),true);await hour.fill("۰۷");assert.equal(await confirmTime.isDisabled(),false);
     await shot("time-picker");await confirmTime.click();await picker.waitFor({state:"hidden"});assert.match(await from.innerText(),/۰۷:۳۰/);
     await from.click();await picker.waitFor();await hour.fill("۰۹");await page.keyboard.press("Escape");await picker.waitFor({state:"hidden"});assert.match(await from.innerText(),/۰۷:۳۰/);assert.equal(await from.evaluate(el=>document.activeElement===el),true);
     await to.click();const endPicker=page.getByRole("dialog",{name:"ساعت پایان"});await endPicker.waitFor();await endPicker.getByRole("textbox",{name:"ساعت",exact:true}).fill("۱۴");await endPicker.getByRole("textbox",{name:"دقیقه",exact:true}).fill("۵");
     await endPicker.getByRole("button",{name:"تأیید",exact:true}).click();await endPicker.waitFor({state:"hidden"});assert.match(await to.innerText(),/۱۴:۰۵/);
     await to.click();await endPicker.waitFor();await page.evaluate(()=>history.back());await endPicker.waitFor({state:"hidden"});assert.match(await to.innerText(),/۱۴:۰۵/);
     await to.click();await endPicker.waitFor();await endPicker.getByRole("button",{name:"پاک کردن"}).click();await endPicker.waitFor({state:"hidden"});assert.match(await to.innerText(),/—:—/);
     await to.click();await endPicker.waitFor();await endPicker.getByRole("textbox",{name:"ساعت",exact:true}).fill("۱۴");await endPicker.getByRole("textbox",{name:"دقیقه",exact:true}).fill("۰۵");await endPicker.getByRole("button",{name:"تأیید",exact:true}).click();await endPicker.waitFor({state:"hidden"});await shot("time-aligned");
     await main.getByRole("button",{name:"ادامه",exact:true}).click();
     await main.getByRole("heading",{name:"آزمون و ارتباط"}).waitFor();const exams=main.getByRole("group",{name:"آزمون",exact:true}),maaz=exams.getByRole("button",{name:"ماز",exact:true}),ghalam=exams.getByRole("button",{name:"قلم‌چی",exact:true}),none=exams.getByRole("button",{name:"شرکت نمی‌کنم",exact:true});
     await maaz.click();await ghalam.click();assert.equal(await maaz.getAttribute("aria-pressed"),"true");assert.equal(await ghalam.getAttribute("aria-pressed"),"true");await none.click();assert.equal(await maaz.getAttribute("aria-pressed"),"false");assert.equal(await ghalam.getAttribute("aria-pressed"),"false");await maaz.click();assert.equal(await none.getAttribute("aria-pressed"),"false");await maaz.click();assert.equal(await maaz.getAttribute("aria-pressed"),"false");await maaz.click();await ghalam.click();await main.getByRole("checkbox").check();await shot("exam-contact");
     quota=false;await main.getByRole("button",{name:"ثبت پرونده و انتخاب مشاور"}).click();await main.getByText("فعلاً مشاور دارای ظرفیت نیست.").waitFor();await main.getByText("در انتظار تخصیص مشاور",{exact:true}).waitFor();assert.equal(startsAt,undefined);await shot("no-coach");
     quota=true;await main.getByRole("button",{name:"بررسی دوبارهٔ ظرفیت"}).click();await main.getByRole("button",{name:"انتخاب",exact:true}).click();assert.match(await main.locator(".purchaseCoachFields").innerText(),/ریاضی‌فیزیک، تجربی/);await shot("coach");
     const submit=main.getByRole("button",{name:"انتخاب مشاور",exact:true});assert.equal(await submit.isDisabled(),true);await main.getByRole("checkbox").check();await submit.click();await main.getByRole("button",{name:"ورود به پنل",exact:true}).waitFor();await shot("confirmed-completion");const sync=page.waitForResponse((response:any)=>response.url().endsWith("/api/desk"));await page.evaluate(()=>window.dispatchEvent(new Event("focus")));await sync;await main.getByRole("button",{name:"ورود به پنل",exact:true}).click();
     await page.locator("main#content[aria-label=خانه]").waitFor();await nav("امور مالی");await (width<=480?main.locator(".accountFinanceSummary").getByText("فعال",{exact:true}):main.getByText("طرح فعال",{exact:true})).waitFor();await main.getByRole("button",{name:"صورتحساب PDF"}).waitFor();assert.equal(await main.getByRole("button",{name:"صورتحساب PDF"}).count(),1);assert.equal(await main.locator(".financeHistory .financeReceipt").count(),0);await shot("active");assert.equal(endsAt!-startsAt!,30*86400000);assert.equal(state,"active");assert.equal(calls.filter(x=>x==="purchase-v2/checkout").length,scenario==="retry"?2:1);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);results.push({name,width,scenario,theme,calls,state,errors,unknown});
   }catch(e){results.push({name,width,scenario,theme,calls,state,errors,unknown,error:String(e)});throw e;}
   finally{await context.close();}
  }
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));}
console.log("Purchase first fixture",JSON.stringify(results));
