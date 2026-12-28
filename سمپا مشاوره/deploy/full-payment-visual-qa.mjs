// Actual generated site and Finance component, using a local-only synthetic session.
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve("build/full-payment-qa");
await mkdir(out,{recursive:true});
const origin="https://fullpay-fixture.invalid";
const types={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز آزمایشی",grade:"دوازدهم ریاضی",goal:"هدف ساختگی",level:"",availability:"",resources:"",preferred:""};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
const evidence=[];
try{
 for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]]){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});
   let quotes=0,orders=0;
   try{
    await context.addInitScript(()=>{sessionStorage.setItem("sampa.consult.token","synthetic-only");sessionStorage.setItem("sampa.selectedOffer","smart");});
    await context.route("**/*",async route=>{
     const url=new URL(route.request().url()),method=route.request().method();
     if(url.origin!==origin)return route.abort();
     const serve=(body,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(body)});
     if(url.pathname==="/api/auth/me")return serve({user:{id:"fixture-student",name:"دانش‌آموز آزمایشی",role:"user"}});
     if(url.pathname==="/api/desk")return serve({coach:null,economy:false,cases:[student]});
     if(url.pathname==="/api/billing")return serve({offers:[{tier:"base",amount:1990000,firstMonth:1190000,days:30,enabled:true},{tier:"smart",amount:2490000,firstMonth:1790000,days:30,enabled:true},{tier:"all",amount:3490000,firstMonth:2690000,days:30,enabled:true}],orders:[],level:0,on:true,provider:"zibal",eligibility:"ready"});
     if(url.pathname==="/api/billing/quote"){
       assert.equal(method,"POST");const body=route.request().postDataJSON();quotes++;
       assert.equal(body.tier,"smart");assert.equal(body.installments,1,"Only a single payment is supported");
       const discount=body.code==="fixture"?10:0;
       return serve({tier:"smart",installments:1,list:2490000,firstMonth:true,base:1790000,days:30,discount,amount:discount?1611000:1790000});
     }
     if(url.pathname==="/api/billing/order"){orders++;return serve({error:"Fixture does not permit payment"},409);}
     if(url.pathname.startsWith("/api/"))return serve([],200);
     if(method!=="GET")return route.abort();
     const p=resolve(root,url.pathname==="/"? "index.html": "."+decodeURIComponent(url.pathname));
     if(relative(root,p).startsWith(".."+sep)||p===root)return route.abort();
     const bytes=await readFile(p).catch(()=>null);
     if(!bytes)return route.fulfill({status:404,body:"not found"});
     return route.fulfill({status:200,contentType:types[extname(p)]||"application/octet-stream",body:bytes});
    });
    const page=await context.newPage();
    await page.goto(origin+"/#/panel",{waitUntil:"load"});
    const pay=page.getByRole("button",{name:"پرداخت",exact:true});
    await pay.waitFor({state:"visible"});
    await page.getByText("مبلغ قابل پرداخت",{exact:false}).first().waitFor({state:"visible"});
    assert(!(await page.locator("body").innerText()).includes("پرداخت مرحله‌ای"));
    assert(!(await page.locator("body").innerText()).includes("دورهٔ پرداخت"));
    const cart=page.getByRole("region",{name:"سبد خرید"});
    assert.doesNotMatch(await cart.innerText(),/هزینهٔ کامل دوره|مبلغ نهایی در زمان ثبت سفارش|پرداخت کامل|زیبال/);
    assert.equal((await cart.innerText()).match(/۳۰ روز/g)?.length,1);
    const direct=cart.getByRole("button",{name:"دریافت لینک مستقیم"});
    assert.equal(await direct.isDisabled(),true);
    assert.equal(await pay.isDisabled(),true);
    const consent=page.getByRole("checkbox",{name:/شرایط استفاده و انصراف/});
    await consent.check();
    assert.equal(await pay.isDisabled(),false);
    assert.equal(await direct.isDisabled(),false);
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    await page.screenshot({path:resolve(out,name+"-full-payment.png"),fullPage:true,animations:"disabled"});
    await cart.screenshot({path:resolve(out,name+"-cart.png"),animations:"disabled"});
    await page.getByRole("textbox",{name:/کد تخفیف/}).fill("fixture");
    await page.getByText(/۱٬۶۱۱٬۰۰۰/).first().waitFor({state:"visible"});
    assert.equal(await consent.isChecked(),false,"Changed quote must require a fresh acknowledgement");
    assert.equal(await pay.isDisabled(),true);
    assert.equal(orders,0);
    evidence.push({name,quotes,orders,fullPaymentOnly:true,consentResets:true,overflow:false});
   } finally {await context.close();}
 }
} finally {await browser.close();}
await writeFile(resolve(out,"evidence.json"),JSON.stringify(evidence,null,2));
console.log("Full single payment view verified:",JSON.stringify(evidence));
