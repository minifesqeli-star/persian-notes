/* Synthetic authenticated UI -> real Express -> disposable Mongo replica.
 * Mock gateway only; intercepted HTTP never leaves loopback. */
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createRequire} from "node:module";
import {randomUUID} from "node:crypto";
import mongoose from "mongoose";
import {MongoMemoryReplSet} from "mongodb-memory-server";
import request from "supertest";
import {createPurchaseFirstRuntime} from "../api/purchaseFirst";
import {assembleV2Contract,ownerPolicyV2Digest,type LegalReleaseEvidence} from "../api/legalReleasePolicy";
import {reviewedCoachProfile} from "../coachPublicProfile";
import {db} from "../api/db";
const {chromium}=createRequire(import.meta.url)("playwright");
const out=resolve("build/payment-expiry-real-browser-qa");await mkdir(out,{recursive:true});
const replica=await MongoMemoryReplSet.create({replSet:{count:1}});await mongoose.connect(replica.getUri());
const {app,init}=await import("../api/app"),{User}=await import("../../server/src/models/User.js"),{level}=await import("../api/billing");await init();const api=request(app);
async function actor(name:string){const {body}=await api.post("/api/auth/register").send({name,email:"expiry-"+randomUUID()+"@example.org",password:randomUUID()}).expect(201);return {id:String(body.user.id),token:body.token as string,auth:"Bearer "+body.token};}
type Actor=Awaited<ReturnType<typeof actor>>;
const post=(a:Actor,path:string,body:object)=>api.post("/api/"+path).set("Authorization",a.auth).send(body);
const get=(a:Actor,path:string)=>api.get("/api/"+path).set("Authorization",a.auth);
const admin=await actor("مدیر آزمایش"),coach=await actor("مشاور آزمایش");await User.updateOne({_id:admin.id},{$set:{role:"admin"}});
await db("coaches").insertOne({uid:coach.id,name:"مشاور آزمایش",active:true,capacity:16,commission:null,publicProfile:reviewedCoachProfile({fields:["تجربی"],education:"نمونه"},true,new Date().toISOString())});
await db("offers").insertMany([{tier:"base",amount:1990000,share:50,days:30,enabled:true},{tier:"smart",amount:2490000,share:50,days:30,enabled:true}]);
let clock=Date.now(),gate=true,track=800,requests=0,checks=0;
const supplier={name:"عرضه‌کننده آزمایش",publicBusinessAddress:"نشانی مصنوعی",publicContact:"contact@example.invalid"},contract=assembleV2Contract(supplier),evidence:LegalReleaseEvidence={policyDigest:ownerPolicyV2Digest,supplier,approvedPublicAddressRef:"fixture-address",legalReview:{ref:"fixture-legal",reviewedDigest:contract.contentDigest,approvedAt:clock-1000},operationalReadiness:{ref:"fixture-operations",policyDigest:ownerPolicyV2Digest,verifiedAt:clock-1000},effectiveAt:clock-1000,expiresAt:clock+86400000};
const records=new Map<string,{trackId:string;amount:number;paid:boolean}>();const provider={async request(id:string,amount:number){requests++;const trackId=String(++track);records.set(id,{trackId,amount,paid:false});return {trackId,url:"https://gateway.zibal.ir/start/"+trackId};},async verify(id:string,trackId:string,amount:number){checks++;const r=records.get(id);assert.ok(r&&r.trackId===trackId&&r.amount===amount);return r.paid?"fixture-expiry-"+trackId:undefined;}};
app.locals.purchaseFirst=createPurchaseFirstRuntime({now:()=>clock,releaseEvidence:()=>evidence,tariffApproval:()=>"fixture-tariff",newOrdersEnabled:()=>gate,humanitiesCoach:()=>undefined,provider:()=>provider,transactionReady:async()=>true});
process.env.CONSULT_ZIBAL_MERCHANT="synthetic-expiry-merchant";
const originalFetch=globalThis.fetch,legacyRecords=new Map<string,{number:string;amount:number;paid:boolean}>();
globalThis.fetch=async (input,options)=>{const u=new URL(String(input));if(u.origin!=="https://gateway.zibal.ir")return originalFetch(input,options);const body=JSON.parse(String(options?.body)),action=u.pathname.split("/").at(-1);assert.equal(body.merchant,"synthetic-expiry-merchant");if(action==="request"){requests++;const id=String(++track);legacyRecords.set(id,{number:body.orderId,amount:body.amount,paid:false});return Response.json({result:100,trackId:Number(id)});}const r=legacyRecords.get(String(body.trackId));assert.ok(r);checks++;return Response.json({result:100,status:r.paid?1:-1,orderId:r.number,amount:r.amount,trackId:body.trackId,refNumber:12345});};
const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.listening?r():server.once("listening",()=>r()));const addr=server.address();assert.ok(addr&&typeof addr!=="string");const origin="http://127.0.0.1:"+addr.port,browser=await chromium.launch(),results:any[]=[];
const profile={grade:"دوازدهم تجربی",goal:"کنکور",dailyMinutes:180,resources:"نمونه",availability:"عصر",level:"متوسط",preferred:"",consent:true};
const orderInput={tier:"base",expectedAmount:1190000,expectedDays:30,acceptTerms:true,termsVersion:"2026-12-21-v2",installments:1,code:""};
async function pageFor(a:Actor,width:number){const c=await browser.newContext({viewport:{width,height:width===390?844:900},serviceWorkers:"block",reducedMotion:"reduce"});await c.addInitScript((x:{origin:string;token:string})=>{if(location.origin===x.origin){sessionStorage.setItem("sampa.consult.token",x.token);localStorage.setItem("consult.theme","light");}},{origin,token:a.token});await c.route("**/*",(r:any)=>new URL(r.request().url()).origin===origin?r.continue():r.abort());const p=await c.newPage();await p.goto(origin+"/#/panel");const nav=width===390?p.locator(".mobile-tabs"):p.locator(".body aside");await nav.waitFor();const finances=nav.getByRole("button",{name:"امور مالی",exact:true});if(width===390&&!(await finances.isVisible()))await nav.getByRole("button",{name:"بیشتر"}).click();await finances.click();return {c,p};}
const shot=async(p:any,name:string)=>{await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:resolve(out,name+".png"),fullPage:true,animations:"disabled"});};
async function expiredUI(p:any,deadline:number,label:string,expected:string){
 const recovery=p.locator(".paymentRecovery");await recovery.waitFor();await p.clock.setFixedTime(new Date(deadline-1));assert.equal(await recovery.isVisible(),true);await shot(p,label+"-before");
 await p.clock.setFixedTime(new Date(deadline));await recovery.waitFor({state:"detached"});await p.getByText(expected,{exact:false}).first().waitFor();await shot(p,label+"-expired-open");
 await p.reload();await p.getByText(expected,{exact:false}).first().waitFor();assert.equal(await recovery.count(),0);await shot(p,label+"-expired-reloaded");
}
try{for(const width of [1366,390]){
 clock=Date.now();gate=true;const student=await actor("دانش‌آموز جدید "+width);await post(student,"purchase-v2/buyer/request",{buyerType:"guardian"}).expect(200);await post(admin,"admin/purchase-v2/buyer-decision",{studentId:student.id,decision:"approved",reviewRef:"fixture-review",confirmed:true,validUntil:clock+86400000}).expect(200);
 const q=(await post(student,"purchase-v2/quote",{tier:"base",field:"experimental"}).expect(200)).body,order=(await post(student,"purchase-v2/checkout",{quoteId:q.quote.id,displayedAmountToman:q.quote.amountToman,termsVersion:q.terms.version,termsDigest:q.terms.contentDigest,confirmed:true}).expect(200)).body.view.order;const before=requests;
 const {c,p}=await pageFor(student,width);try{
 await p.getByRole("button",{name:"دریافت لینک مستقیم"}).click();await p.locator(".paymentRecovery").waitFor();const attempt=await db("purchase_v2_attempts").findOne({orderId:order.id});assert.ok(attempt);const deadline=attempt!.createdAt+300000;clock=deadline;
 await expiredUI(p,deadline,"v2-"+width,"اعتبار لینک پایان یافته");assert.equal(await p.getByRole("button",{name:"ورود به درگاه پرداخت"}).isDisabled(),true);assert.equal(requests,before+1);
 assert.equal((await post(student,"purchase-v2/payment/request",{orderId:order.id}).expect(200)).body.url,undefined);assert.equal(await level(student.id),0);records.get(order.id)!.paid=true;
 await p.getByRole("button",{name:"بررسی وضعیت پرداخت"}).click();await p.getByText("پرداخت تأیید شد",{exact:true}).waitFor();assert.equal(requests,before+1);assert.equal((await get(student,"purchase-v2/state").expect(200)).body.view.journey.state,"profile-pending");
 await post(student,"profile",profile).expect(200);await post(student,"purchase-v2/coach/select",{orderId:order.id,coachId:coach.id,startServiceConfirmed:true}).expect(200);await p.reload();
 const upgrade=p.getByRole("region",{name:"ارتقای فوری"});await upgrade.getByRole("button",{name:"بررسی ارتقا"}).click();await upgrade.getByRole("checkbox").check();await upgrade.getByRole("button",{name:"ثبت ارتقا و دریافت لینک"}).click();await upgrade.locator(".paymentRecovery").waitFor();const row=await db("orders").findOne({student:student.id,kind:"upgrade"});assert.ok(row);const upgradeDeadline=+row!.at+300000;clock=upgradeDeadline;await expiredUI(p,upgradeDeadline,"upgrade-"+width,"اعتبار لینک ارتقا پایان یافته");assert.equal(requests,before+2);records.get(row!.number)!.paid=true;await p.getByRole("button",{name:"استعلام پرداخت ارتقا"}).click();await p.waitForFunction(()=>!document.querySelector(".paymentRecovery"));for(let i=0;i<30&&await level(student.id)!==2;i++)await new Promise(r=>setTimeout(r,100));assert.equal(await level(student.id),2);assert.equal(requests,before+2);results.push({width,mode:"v2+upgrade",openExpiry:true,reloadExpiry:true,lateConfirmed:true,requests:2});
 }finally{await c.close();}
 clock=Date.now();gate=false;const legacy=await actor("دانش‌آموز قدیمی "+width);await post(legacy,"profile",profile).expect(200);await post(admin,"admin/assign",{student:legacy.id,coach:coach.id}).expect(200);const n=requests;
 const issue=(await post(legacy,"billing/order",orderInput).expect(200)).body;const ql=await pageFor(legacy,width);try{
 await ql.p.getByRole("button",{name:"دریافت لینک مستقیم"}).click();await ql.p.locator(".paymentRecovery").waitFor();await ql.p.clock.setFixedTime(new Date(issue.linkExpiresAt-1));assert.equal(await ql.p.locator(".paymentRecovery").isVisible(),true);await shot(ql.p,"legacy-"+width+"-before");await ql.p.clock.setFixedTime(new Date(issue.linkExpiresAt));await ql.p.locator(".paymentRecovery").waitFor({state:"detached"});await ql.p.getByText("مهلت پرداخت پایان یافته",{exact:true}).waitFor();
 const row=await db("orders").findOne({student:legacy.id,checkoutStudent:legacy.id});assert.ok(row);await db("orders").updateOne({_id:row!._id},{$set:{paymentLinkStartedAt:new Date(Date.now()-300000)}});await ql.p.reload();await ql.p.getByText("مهلت پرداخت پایان یافته",{exact:true}).waitFor();assert.equal(await ql.p.locator(".paymentRecovery").count(),0);assert.equal(await ql.p.getByRole("button",{name:"ادامهٔ پرداخت"}).count(),0);await shot(ql.p,"legacy-"+width+"-expired");
 await post(legacy,"billing/resume",{id:issue.orderId,expectedAmount:1190000}).expect(409);await post(legacy,"billing/order",orderInput).expect(409);assert.equal(requests,n+1);legacyRecords.get(row!.trackId)!.paid=true;await ql.p.getByRole("button",{name:"استعلام از بانک"}).click();for(let i=0;i<30&&await level(legacy.id)!==1;i++)await new Promise(r=>setTimeout(r,100));assert.equal(await level(legacy.id),1);assert.equal(requests,n+1);results.push({width,mode:"legacy",openExpiry:true,reloadExpiry:true,lateConfirmed:true,requests:1});
 }finally{await ql.c.close();}console.log("EXPIRY REAL BROWSER PASS",width);
}}finally{globalThis.fetch=originalFetch;await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));await new Promise<void>(r=>server.close(()=>r()));await mongoose.disconnect();await replica.stop();}
