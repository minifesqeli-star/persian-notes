/* Real authenticated browsers, Express and disposable replica Mongo.
 * Synthetic accounts/data and independent mock provider; no live payment,
 * no external model, no real microphone or external push. */
import assert from "node:assert/strict";
import {mkdir,writeFile,readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createRequire} from "node:module";
import {randomUUID} from "node:crypto";
import mongoose from "mongoose";
import {MongoMemoryReplSet} from "mongodb-memory-server";
import request from "supertest";
import {PDFDocument} from "pdf-lib";
import {newWeek,today,cell,serial} from "../plan";
import {db} from "../api/db";
import {createPurchaseFirstRuntime} from "../api/purchaseFirst";
import {assembleV2Contract,ownerPolicyV2Digest,type LegalReleaseEvidence} from "../api/legalReleasePolicy";
import {reviewedCoachProfile} from "../coachPublicProfile";
const {chromium}=createRequire(import.meta.url)("playwright");
const out=resolve("build/coach-student-real-browser-qa");await mkdir(out,{recursive:true});
process.env.CONSULT_REQUIRE_BASE_SUBSCRIPTION="true";
process.env.CONSULT_EXTERNAL_AI_ENABLED="false";process.env.CONSULT_SAIE_EXTERNAL_ENABLED="false";
for(const k of ["CONSULT_PUSH_PRIVATE","CONSULT_ZIBAL_MERCHANT","ZIBAL_MERCHANT","OPENAI_API_KEY"])delete process.env[k];
const DAY=86400000;
const replica=await MongoMemoryReplSet.create({replSet:{count:1}});await mongoose.connect(replica.getUri());
const {app,init}=await import("../api/app"),{User}=await import("../../server/src/models/User.js"),{level}=await import("../api/billing"),{reminders}=await import("../api/live");
await init();const api=request(app);
type Actor={id:string;name:string;token:string;auth:string};
async function actor(name:string):Promise<Actor>{const {body}=await api.post("/api/auth/register").send({name,email:"pair-"+randomUUID()+"@example.org",password:randomUUID()}).expect(201);return {id:String(body.user.id),name,token:body.token,auth:"Bearer "+body.token};}
const get=(a:Actor,path:string)=>api.get("/api/"+path).set("Authorization",a.auth);
const post=(a:Actor,path:string,body:object)=>api.post("/api/"+path).set("Authorization",a.auth).send(body);
const admin=await actor("مدیر آزمایش");await User.updateOne({_id:admin.id},{$set:{role:"admin"}});
await db("offers").insertMany([{tier:"base",amount:1990000,share:50,days:30,enabled:true},{tier:"smart",amount:2490000,share:50,days:30,enabled:true},{tier:"all",amount:3490000,share:50,days:30,enabled:true}]);
let clock=Date.now(),gate=true,track=800,requests=0,checks=0;
const supplier={name:"عرضه‌کننده آزمایش",publicBusinessAddress:"نشانی مصنوعی آزمایش",publicContact:"contact@example.invalid"},contract=assembleV2Contract(supplier);
const evidence:LegalReleaseEvidence={policyDigest:ownerPolicyV2Digest,supplier,approvedPublicAddressRef:"fixture-address",legalReview:{ref:"fixture-review",reviewedDigest:contract.contentDigest,approvedAt:clock-1000},operationalReadiness:{ref:"fixture-operations",policyDigest:ownerPolicyV2Digest,verifiedAt:clock-1000},effectiveAt:clock-1000,expiresAt:clock+365*DAY};
const payments=new Map<string,{trackId:string;amount:number;paid:boolean}>();
const provider={async request(id:string,amount:number){requests++;const trackId=String(++track);payments.set(id,{trackId,amount,paid:false});return {trackId,url:"https://gateway.zibal.ir/start/"+trackId};},async verify(id:string,trackId:string,amount:number){checks++;const p=payments.get(id);assert.ok(p&&p.trackId===trackId&&p.amount===amount);return p.paid?"fixture-pair-verified-"+trackId:undefined;}};
app.locals.purchaseFirst=createPurchaseFirstRuntime({now:()=>clock,releaseEvidence:()=>evidence,tariffApproval:()=>"fixture-tariff",newOrdersEnabled:()=>gate,humanitiesCoach:()=>undefined,provider:()=>provider,transactionReady:async()=>true});
const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.listening?r():server.once("listening",()=>r()));const addr=server.address();assert.ok(addr&&typeof addr!=="string");const origin="http://127.0.0.1:"+addr.port;
const mic=resolve(out,"fixture-mic.wav"),rate=48000,samples=rate*10,wav=Buffer.alloc(44+samples*2);
wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(samples*2,40);
for(let i=0;i<samples;i++){const t=i/rate,phase=2*Math.PI*(170*t+10*t*t),amp=.2+.8*Math.pow(Math.sin(Math.PI*3.1*t),2),voice=.65*Math.sin(phase)+.28*Math.sin(phase*2)+.17*Math.sin(phase*3)+.09*Math.sin(phase*5);wav.writeInt16LE(Math.round(13000*amp*voice),44+i*2);}
await writeFile(mic,wav);
const browser=await chromium.launch({args:["--autoplay-policy=no-user-gesture-required","--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream","--use-file-for-fake-audio-capture="+mic]});
const results:any[]=[];
const profile={grade:"دوازدهم تجربی",goal:"کنکور",dailyMinutes:180,resources:"منبع نمونه",availability:"عصر",level:"متوسط",preferred:"",consent:true};
async function approved(student:Actor){await post(student,"purchase-v2/buyer/request",{buyerType:"guardian"}).expect(200);await post(admin,"admin/purchase-v2/buyer-decision",{studentId:student.id,decision:"approved",reviewRef:"fixture-review-pair",confirmed:true,validUntil:clock+90*DAY}).expect(200);}
async function v2Pay(student:Actor,coach:Actor,tier:string,renew=false){
 const q=(await post(student,"purchase-v2/quote",{tier,field:"experimental"}).expect(200)).body;
 if(renew)assert.equal(q.quote.introductory,false);
 const started=(await post(student,"purchase-v2/checkout",{quoteId:q.quote.id,displayedAmountToman:q.quote.amountToman,termsVersion:q.terms.version,termsDigest:q.terms.contentDigest,confirmed:true}).expect(200)).body;
 const orderId=started.view.order.id;
 await post(student,"purchase-v2/payment/request",{orderId}).expect(200);payments.get(orderId)!.paid=true;
 await post(student,"purchase-v2/payment/check",{orderId}).expect(200);
 await post(student,"profile",profile).expect(200);
 const listing=(await get(student,"purchase-v2/coaches").expect(200)).body.coaches;
 if(renew)assert.deepEqual(listing.map((x:any)=>x.uid),[coach.id]);else assert.ok(listing.some((x:any)=>x.uid===coach.id));
 const final=(await post(student,"purchase-v2/coach/select",{orderId,coachId:coach.id,startServiceConfirmed:true}).expect(200)).body;
 assert.equal(final.view.journey.state,"active");
 return {orderId,end:final.view.order.endsAt};
}
async function newCoach(name:string){
 const c=await actor(name);
 await db("coaches").insertOne({uid:c.id,name,active:true,capacity:8,commission:null,publicProfile:reviewedCoachProfile({fields:["تجربی"],education:"تحصیلات نمونه"},true,new Date().toISOString())});
 return c;
}
async function waitFor<T>(f:()=>Promise<T|undefined|null|false>,label:string){
 for(let i=0;i<100;i++){const v=await f();if(v)return v;await new Promise(r=>setTimeout(r,100))}
 throw Error("Timed out: "+label);
}
async function context(a:Actor,width:number,height:number,dark=false){
 const c=await browser.newContext({viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce",acceptDownloads:true});
 await c.grantPermissions(["microphone"],{origin});
 await c.addInitScript((x:{origin:string;token:string;dark:boolean})=>{if(location.origin===x.origin){sessionStorage.setItem("sampa.consult.token",x.token);localStorage.setItem("consult.theme",x.dark?"dark":"light");}},{origin,token:a.token,dark});
 await c.route("**/*",async(r:any)=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 return c;
}
async function nav(page:any,width:number,desktop:string,mobile=desktop){
 const menu=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");
 const button=menu.getByRole("button",{name:width<=760?mobile:desktop,exact:true});
 if(width<=760&&!(await button.isVisible()))await menu.getByRole("button",{name:"بیشتر",exact:true}).click();
 await button.click();
}
async function shot(page:any,label:string){await page.evaluate(()=>document.fonts.ready);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:resolve(out,label+".png"),fullPage:true,animations:"disabled"});}
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRNgAAAAASUVORK5CYII=","base64");
try{
 for(const [mode,device,width,height] of [["v2","desktop",1366,900],["v2","phone",390,844],["legacy","desktop",1366,900],["legacy","phone",390,844]] as const){
  clock=Date.now();gate=mode==="v2";
  const label=mode+"-"+device,coach=await newCoach("مشاور "+label),student=await actor("دانش‌آموز "+label),other=await actor("دانش‌آموز بیگانه "+label),otherCoach=await newCoach("مشاور بیگانه "+label),scope={student:student.id,coach:coach.id};
  if(gate){await approved(student);await v2Pay(student,coach,"base");}
  else{
   await post(student,"profile",profile).expect(200);
   await post(admin,"admin/assign",{student:student.id,coach:coach.id}).expect(200);
   await db("orders").insertOne({...scope,number:randomUUID(),ref:"fixture-legacy-"+randomUUID(),tier:"base",paid:true,amount:1190000,days:30,payout:0,at:new Date(),until:new Date(clock+DAY*30)});
  }
  await db("cases").insertOne({student:other.id,coach:otherCoach.id,name:other.name,grade:"دوازدهم تجربی",goal:"نمونه",consent:true,slot:0});
  assert.equal(await level(student.id),1);assert.equal((await db("cases").findOne({student:student.id}))?.coach,coach.id);
  const cdesk=(await get(coach,"desk").expect(200)).body,sdesk=(await get(student,"desk").expect(200)).body;
  assert.equal(cdesk.coach.uid,coach.id);assert.deepEqual(cdesk.cases.map((x:any)=>x.student),[student.id]);assert.equal(sdesk.coach,null);assert.deepEqual(sdesk.cases.map((x:any)=>x.student),[student.id]);
  assert.equal((await get(otherCoach,"desk").expect(200)).body.cases.some((x:any)=>x.student===student.id),false);
  const base="study/"+student.id,live="live/"+student.id;
  const plan=newWeek(student.name,profile.grade,coach.name),day=serial(today())-serial(plan.startDate),task=day+"_0",topic="تمرین اختصاصی "+label;
  plan.meta.title="برنامه اختصاصی "+label;plan.parts=[{id:"fixture-a",duration:60}];plan.cells[task]=cell.parse({subject:"زیست‌شناسی",topic,categoryId:"edu_test",testCount:"15"});
  await post(coach,base+"/plan",{plan,rev:0,mode:"draft"}).expect(200);
  assert.equal((await get(student,base).expect(200)).body.current,null);assert.equal((await get(student,base).expect(200)).body.draft,null);
  for(const stranger of [other,otherCoach]){
   await get(stranger,base).expect(403);await post(stranger,base+"/event",{kind:"message",body:"forbidden"}).expect(403);
   await post(stranger,base+"/plan",{plan,rev:1,mode:"publish"}).expect(403);
   await get(stranger,live+"/watch").expect(403);
  }
  await post(student,base+"/plan",{plan,rev:1,mode:"publish"}).expect(403);
  const cc=await context(coach,width,height),sc=await context(student,width,height,device==="phone");
  let cp:any,sp:any;const errors:string[]=[],failures:string[]=[];
  try{
   cp=await cc.newPage();sp=await sc.newPage();
   for(const p of [cp,sp]){p.on("pageerror",(e:Error)=>errors.push(e.message));p.on("response",(r:any)=>{if(r.url().startsWith(origin+"/api/")&&r.status()>=500)failures.push(r.url()+":"+r.status());});await p.goto(origin+"/#/panel");}
   await sp.locator(".reportDesk--student").waitFor();
   const roster=cp.locator(".roster .profileLink").filter({hasText:student.name});
   await roster.waitFor();await roster.click();await cp.locator(".studyHome .reportDesk").waitFor();
   await nav(cp,width,"برنامه‌ساز","برنامه");const planner=cp.locator(".planStudio");await planner.waitFor();
   await planner.getByRole("button",{name:"انتشار برنامه",exact:true}).click();
   await cp.getByRole("button",{name:"تأیید انتشار",exact:true}).click();
   const published=await waitFor(()=>db("versions").findOne(scope),"published plan");assert.deepEqual(published!.plan.cells[task],plan.cells[task]);assert.ok(published!.rev>=2);await shot(cp,label+"-coach-published");
   assert.equal(await sp.evaluate(()=>document.hidden),false);await sp.locator(".reportDesk--student").waitFor();
   await sp.getByText(topic,{exact:true}).first().waitFor();
   const current=await get(student,base).expect(200);assert.equal(current.body.current._id,String(published!._id));
   await sp.getByRole("button",{name:"ثبت گزارش",exact:true}).click();
   const form=sp.locator("dialog.planDrawer:modal");await form.locator('[name="minutes"]').fill("45");await form.locator('[name="tests"]').fill("15");await form.locator('[name="correct"]').fill("10");await form.locator('[name="wrong"]').fill("3");await form.locator('[name="note"]').fill("گزارش نمونه "+label);
   await form.getByRole("button",{name:"ثبت گزارش",exact:true}).click();
   const report=await waitFor(()=>db("reports").findOne({...scope,version:String(published!._id),key:task}),"student report");assert.equal(report!.minutes,45);assert.equal(report!.tests,15);assert.equal(report!.correct,10);assert.equal(report!.wrong,3);assert.equal(report!.done,true);await shot(sp,label+"-student-report");
   const coachReport=(await get(coach,base).expect(200)).body.reports.find((r:any)=>r._id===String(report!._id));assert.equal(coachReport.note,"گزارش نمونه "+label);
   await nav(cp,width,"پروندهٔ دانش‌آموز","خانه");await cp.getByRole("tab",{name:"مسیر روز"}).click();
   await cp.locator(".trackStep").filter({hasText:topic}).waitFor();await cp.locator(".trackStep").filter({hasText:topic}).click();
   await cp.locator(".trackDetail").getByText("گزارش نمونه "+label,{exact:false}).waitFor();
   await shot(cp,label+"-coach-reports");
   await nav(sp,width,"برنامه");await sp.locator(".planDelivery").getByRole("heading",{name:plan.meta.title,exact:true}).waitFor();
   const downloadPromise=sp.waitForEvent("download");await sp.locator(".planDelivery").getByRole("button",{name:"دانلود PDF",exact:true}).click();
   const download=await downloadPromise;const pdfFile=resolve(out,label+"-published.pdf");await download.saveAs(pdfFile);
   const pdf=await PDFDocument.load(await readFile(pdfFile));assert.equal(pdf.getTitle(),plan.meta.title+" | سمپا مشاوره");assert.ok(pdf.getPageCount()>=1);

   // Both roles connect to the actual live stream and exchange messages.
   await nav(cp,width,"گفت‌وگو");await nav(sp,width,"گفت‌وگو");
   await cp.locator("#composer").waitFor();await sp.locator("#composer").waitFor();
   const coachText="پیام واقعی مشاور "+label,studentText="پاسخ واقعی دانش‌آموز "+label;
   async function send(page:any,body:string){await page.locator("#composer").fill(body);await page.locator(".compose form > button.primary").click();}
   await send(cp,coachText);await sp.bringToFront();await sp.getByRole("log",{name:"پیام‌ها"}).getByText(coachText,{exact:true}).waitFor();
   const coachEvent=await db("events").findOne({...scope,body:coachText});assert.equal(coachEvent?.author,coach.id);
   await sp.getByRole("button",{name:"پاسخ",exact:true}).first().click();await send(sp,studentText);await cp.bringToFront();await cp.getByRole("log",{name:"پیام‌ها"}).getByText(studentText,{exact:true}).waitFor();
   const studentEvent=await db("events").findOne({...scope,body:studentText});assert.equal(studentEvent?.author,student.id);assert.equal(studentEvent?.reply,String(coachEvent!._id));
   await shot(cp,label+"-coach-chat");await shot(sp,label+"-student-chat");
   // Shared exam discussions appear alongside the peer conversation; draft analyses do not.
   const examText="نتیجهٔ مشترک آزمون "+label,analysisText="تحلیل مشترک آزمون "+label;
   await post(student,base+"/event",{kind:"exam",body:examText}).expect(200);
   await post(coach,base+"/event",{kind:"analysis",body:analysisText}).expect(200);
   await db("events").insertOne({...scope,author:coach.id,kind:"analysisDraft",body:"پیش‌نویس خصوصی "+label,at:new Date()});
   for(const p of [cp,sp]){await p.getByRole("log",{name:"پیام‌ها"}).getByText(examText,{exact:true}).waitFor();await p.getByRole("log",{name:"پیام‌ها"}).getByText(analysisText,{exact:true}).waitFor();assert.equal(await p.getByText("پیش‌نویس خصوصی "+label,{exact:true}).count(),0);}
   await cp.locator(`[data-chat-id="${String(coachEvent!._id)}"]`).getByRole("button",{name:"سنجاق",exact:true}).click();
   await sp.locator(".flowNav").getByRole("button",{name:"سنجاق‌ها",exact:true}).click();await sp.getByText(coachText,{exact:true}).first().waitFor();await sp.locator(".flowNav").getByRole("button",{name:"گفت‌وگو",exact:true}).click();
   await sc.setOffline(true);const reconnectText="پیام پس از اتصال مجدد "+label;await post(coach,base+"/event",{kind:"message",body:reconnectText}).expect(200);await sc.setOffline(false);await sp.getByRole("log",{name:"پیام‌ها"}).getByText(reconnectText,{exact:true}).waitFor();
   // Actual coach private notes never appear for the learner or another coach.
   const secret="یادداشت خصوصی فقط مشاور "+label;await cp.locator(".flowNav button").filter({hasText:"خصوصی"}).click();await send(cp,secret);
   assert.ok(await waitFor(()=>db("events").findOne({...scope,body:secret,kind:"private"}),"private note"));
   assert.equal((await get(student,base).expect(200)).body.events.some((e:any)=>e.body===secret),false);
   await cp.locator(".flowNav").getByRole("button",{name:"گفت‌وگو",exact:true}).click();
   // File selected, explicitly confirmed, received and downloaded by the peer.
   await sp.locator(".mediaTools input[type=file]").setInputFiles({name:"fixture.png",mimeType:"image/png",buffer:png});
   await sp.getByRole("button",{name:"ارسال پیوست"}).click();const image=await waitFor(()=>db("media").findOne({...scope,mime:"image/png",author:student.id}),"uploaded image");
   await cp.bringToFront();await cp.getByRole("button",{name:"دریافت پیوست"}).first().click();await cp.getByRole("link",{name:"ذخیره فایل"}).waitFor();
   const fetched=await get(coach,live+"/media/"+image!._id).expect(200);assert.deepEqual(Buffer.from(fetched.body),png);
   await get(other,live+"/media/"+image!._id).expect(403);await get(otherCoach,live+"/media/"+image!._id).expect(403);
   // Real MediaRecorder with synthetic input; upload and decode at recipient.
   await cp.getByRole("button",{name:"ضبط صدا",exact:true}).click();await cp.locator(".voiceRecorder").waitFor();await cp.waitForTimeout(3200);
   await cp.getByRole("button",{name:"پایان ضبط و بررسی"}).click();await cp.locator(".voiceReview audio").waitFor();
   await cp.getByRole("button",{name:"ارسال صدا"}).click();
   const voice=await waitFor(()=>db("media").findOne({...scope,author:coach.id,mime:{$regex:"^audio/"}}),"uploaded voice");
   await sp.bringToFront();const voiceRow=sp.getByRole("log",{name:"پیام‌ها"}).locator(".bubbleMsg").filter({hasText:"پیام صوتی"});
   const receive=voiceRow.getByRole("button",{name:"دریافت پیوست"});await receive.click();const audio=voiceRow.locator("audio");await audio.waitFor();
   await audio.evaluate(async(e:HTMLAudioElement)=>{await e.play()});await sp.waitForFunction(()=>{const a=document.querySelector<HTMLAudioElement>(".bubbleMsg audio");return !!a&&a.currentTime>0.1;});
   const duration=await sp.evaluate(async(path:string)=>{const r=await fetch(path,{headers:{Authorization:"Bearer "+sessionStorage.getItem("sampa.consult.token")}});if(!r.ok)throw Error("Voice retrieval "+r.status);const bytes=await r.arrayBuffer(),byteCount=bytes.byteLength;const c=new AudioContext();const a=await c.decodeAudioData(bytes);const wave=a.getChannelData(0);let peak=0;for(const x of wave)peak=Math.max(peak,Math.abs(x));await c.close();return {duration:a.duration,peak,bytes:byteCount};},"/api/"+live+"/media/"+voice!._id);console.log("VOICE DECODE",label,duration);assert.ok(duration.duration>1&&duration.bytes>512,JSON.stringify(duration));
   await get(other,live+"/media/"+voice!._id).expect(403);await shot(sp,label+"-student-audio");
   // Coach schedules an actual session using Persian controls; student only reads.
   await cp.locator(".flowNav").getByRole("button",{name:"جلسه‌ها",exact:true}).click();const sessions=cp.locator(".chatSessions");await sessions.waitFor();
   if(width<=760)await sessions.locator(".mobileSessionToggle").click();
   const future=today(new Date(Date.now()+DAY));
   await sessions.getByLabel("سال جلسه").fill(String(future.year));await sessions.getByLabel("ماه جلسه").selectOption(String(future.month));await sessions.getByLabel("روز جلسه").selectOption(String(future.day));await sessions.getByLabel("ساعت جلسه").selectOption("15");await sessions.getByLabel("دقیقه جلسه").selectOption("30");
   const meeting="جلسه نمونه "+label;await sessions.getByLabel("موضوع یا توضیح جلسه").fill(meeting);await sessions.locator("form").getByRole("button",{name:"ثبت جلسه",exact:true}).click();await sessions.getByText(meeting,{exact:true}).waitFor();
   await sp.locator(".flowNav").getByRole("button",{name:"جلسه‌ها",exact:true}).click();await sp.locator(".chatSessions").getByText(meeting,{exact:true}).waitFor();assert.equal(await sp.locator(".chatSessions form").count(),0);
   await post(student,base+"/event",{kind:"meeting",body:"forbidden",date:new Date().toISOString()}).expect(403);
   await shot(sp,label+"-student-session");
   // Verified immediate upgrade preserves the exact case and every existing scoped record.
   const receipt=await db("orders").findOne({...scope,kind:{$ne:"upgrade"},paid:true});assert.ok(receipt);
   const q=(await post(student,"billing/upgrade/quote",{cycleId:String(receipt!._id),tier:"smart"}).expect(200)).body;
   const pending=(await post(student,"billing/upgrade/start",{quoteId:q.id,amount:q.amount,termsDigest:q.termsDigest,termsVersion:q.termsVersion,confirmed:true}).expect(200)).body;
   assert.equal(await level(student.id),1);payments.get(pending.id)!.paid=true;await post(student,"billing/upgrade/check",{id:pending.id}).expect(200);assert.equal(await level(student.id),2);
   assert.deepEqual(await db("orders").findOne({_id:receipt!._id}),receipt);assert.equal((await db("cases").findOne({student:student.id}))?.coach,coach.id);
   const afterUpgrade=(await get(student,base).expect(200)).body;assert.equal(afterUpgrade.current._id,String(published!._id));assert.equal(afterUpgrade.reports.length,1);assert.ok(afterUpgrade.events.some((e:any)=>e.body===coachText));
   if(mode==="v2"){
    clock=+receipt!.until+1;await v2Pay(student,coach,"smart",true);
    assert.equal((await db("cases").findOne({student:student.id}))?.coach,coach.id);const after=(await get(student,base).expect(200)).body;assert.equal(after.current._id,String(published!._id));assert.equal(after.reports.length,1);assert.ok(after.events.some((e:any)=>e.body===studentText));assert.equal(await level(student.id,clock),2);
    if(device==="desktop"){
     await nav(sp,width,"برنامه");await sp.bringToFront();await sp.locator(".planDelivery").getByRole("heading",{name:plan.meta.title,exact:true}).waitFor();
     const next=structuredClone(plan);next.meta.title="برنامهٔ بازبینی‌شده "+label;
     const draft=await db("drafts").findOne(scope);assert.ok(draft);
     await post(coach,base+"/plan",{plan:next,rev:draft!.rev,mode:"publish"}).expect(200);
     await sp.locator(".planDelivery").getByRole("heading",{name:next.meta.title,exact:true}).waitFor();await shot(sp,label+"-open-planner-refresh");
    }
    clock=Date.now();
   }else{
    // Archived case may retain an old coach reference in historic rows. Both
    // parties can read their old history, but no new plan, message, report or media.
    const archivedMeeting=await db("events").insertOne({...scope,kind:"meeting",author:coach.id,body:"یادآوری آرشیوی",date:new Date(Date.now()+5*60000).toISOString(),at:new Date(Date.now()-DAY)});
    await db("cases").updateOne({student:student.id},{$set:{closed:true}});await reminders();
    assert.equal((await db("events").findOne({_id:archivedMeeting.insertedId}))?.reminded,undefined);
    const counts=await Promise.all(["events","media","versions","reports","results"].map(t=>db(t).countDocuments(scope)));
    await get(student,base).expect(200);await get(coach,base).expect(200);await get(student,live+"/media/"+image!._id).expect(200);
    await post(coach,base+"/plan",{plan,rev:2,mode:"publish"}).expect(409);
    await post(student,base+"/report",{version:String(published!._id),key:task,minutes:1,tests:0,note:"",done:false}).expect(409);
    await post(coach,base+"/event",{kind:"message",body:"archived-forbidden"}).expect(409);await post(student,base+"/event",{kind:"message",body:"archived-forbidden"}).expect(409);
    await api.post("/api/"+live+"/media").set("Authorization",student.auth).type("image/png").send(png).expect(409);
    await post(coach,live+"/pin",{key:String(coachEvent!._id),pinned:true}).expect(409);
    await post(coach,"groups",{students:[student.id],kind:"message",value:"archived-forbidden"}).expect(403);
    await post(student,"exams/"+student.id+"/external",{}).expect(409);
    assert.deepEqual(await Promise.all(["events","media","versions","reports","results"].map(t=>db(t).countDocuments(scope))),counts);
    // Reassignment preserves original rows but changes the scope atomically.
    await db("cases").updateOne({student:student.id},{$set:{closed:false}});
    // Other coach owns their own fixture; correct capacity remains available.
    await post(admin,"admin/assign",{student:student.id,coach:otherCoach.id,expected:coach.id}).expect(200);
    await get(coach,base).expect(403);await post(coach,base+"/event",{kind:"message",body:"old-coach-forbidden"}).expect(403);await get(coach,live+"/watch").expect(403);await get(coach,live+"/media/"+image!._id).expect(403);
    const newScope=(await get(otherCoach,base).expect(200)).body;assert.equal(newScope.current,null);assert.equal(newScope.events.length,0);assert.equal(newScope.reports.length,0);
    await get(otherCoach,base+"/history/"+published!._id).expect(404);await get(otherCoach,live+"/media/"+image!._id).expect(404);
    await post(otherCoach,base+"/event",{kind:"message",body:"new-counselor-"+label}).expect(200);
    const studentNew=(await get(student,base).expect(200)).body;assert.equal(studentNew.events.length,1);assert.equal(studentNew.events[0].author,otherCoach.id);
    assert.ok(await db("events").findOne({...scope,body:secret,kind:"private"}));assert.ok(await db("versions").findOne({_id:published!._id,...scope}));
   }
   assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
   results.push({label,width,assignment:true,publication:true,report:true,publishedPdf:true,openPlannerRefresh:mode==="v2"&&device==="desktop",chatBothDirections:true,reconnect:true,privateIsolation:true,attachmentBytes:png.length,voice:duration,session:true,upgradePreserved:true,renewalPreserved:mode==="v2",archiveAndReassign:mode==="legacy",provider:"synthetic-only"});
   console.log("PAIR REAL BROWSER PASS",label);
  }catch(e){if(cp)await cp.screenshot({path:resolve(out,label+"-coach-failure.png"),fullPage:true}).catch(()=>{});if(sp)await sp.screenshot({path:resolve(out,label+"-student-failure.png"),fullPage:true}).catch(()=>{});throw e;}
  finally{await cc.close();await sc.close();}
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));await new Promise<void>(r=>server.close(()=>r()));await mongoose.disconnect();await replica.stop();}
