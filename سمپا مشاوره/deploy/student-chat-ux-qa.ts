/* Fixture-only review of the actual authenticated student conversation bundle.
 * No accounts, real reports, messages or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,tasksFor,dayString} from "../plan";
import type {RecordData,Report,Student,Version} from "../src/types";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.STUDENT_CHAT_QA_OUT||"build/student-chat-qa");
await mkdir(out,{recursive:true});
const origin="https://student-chat-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه با نام خانوادگی بلند",grade:"دوازدهم تجربی",goal:"هدف تحصیلی نمونه",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"};
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.startDate=today();plan.meta.title="برنامهٔ هفتگی نمونه";
plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30},{id:"fixture-c",duration:60}];
plan.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"study",testCount:10});
plan.cells["0_1"]=cell.parse({subject:"شیمی",topic:"تست آموزشی نمونه",categoryId:"study",testCount:15});
plan.cells["0_2"]=cell.parse({subject:"ریاضی",topic:"مرور خطاها و تمرین",categoryId:"study",testCount:12});
const now=new Date().toISOString(),version:Version={_id:"fixture-v",plan,at:now};
const tasks=tasksFor(plan).filter(t=>t.categoryId!=="rest"),reports:Report[]=tasks.slice(0,2).map((t,i)=>({version:version._id,key:t.key,done:i===0,minutes:i===0?45:15,tests:i===0?10:4,subject:t.subject,topic:t.topic,note:i?"":"مرور نکات گزارش",reason:i?"نیاز به ادامهٔ تمرین":"",at:now}));
const active:RecordData={current:version,versions:[version],draft:null,events:[
  {_id:"private-sample",kind:"private",body:"فقط برای مشاور",author:student.coach,at:now,seen:now},
  {_id:"analysis-draft",kind:"analysisDraft",body:"متن ارسال نشده",author:student.coach,at:now,seen:now},
  {_id:"fixture-msg1",kind:"message",author:student.coach,body:"سلام؛ گزارش مطالعه را دیدم. برای ادامهٔ برنامه آماده‌ای؟",at:new Date(Date.now()-60000*60).toISOString(),seen:now,pinned:true},
  {_id:"fixture-msg2",kind:"message",author:student.student,body:"سلام، بله. فعالیت‌های امروز را شروع کردم.",at:new Date(Date.now()-60000*30).toISOString(),seen:now,reply:"fixture-msg1"},
  {_id:"fixture-msg3",kind:"message",author:student.coach,body:"فایل آموزشی نمونه",media:"fixture-file",mime:"application/pdf",at:new Date(Date.now()-60000*15).toISOString(),seen:now},
  {_id:"fixture-meeting",kind:"meeting",author:student.coach,body:"جلسهٔ بررسی پیشرفت",at:now,date:new Date(Date.now()+86400000).toISOString(),seen:now}
],reports,templates:[],planStatus:"published",expires:new Date(Date.now()+14*86400000).toISOString()};
const empty:RecordData={current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting"};
const check=process.env.STUDENT_CHAT_ASSERT==="1";
const audioFixture=resolve(out,"fixture-mic.wav");
// Non-musical, deterministic 48 kHz reference input; never use a real microphone in QA.
const rate=48000, samples=rate*10, wav=Buffer.alloc(44+samples*2);
wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(samples*2,40);
for(let i=0;i<samples;i++){const t=i/rate;const gain=.24*(.65+.35*Math.sin(2*Math.PI*4*t));const wave=Math.sin(2*Math.PI*230*t)+.45*Math.sin(2*Math.PI*530*t)+.22*Math.sin(2*Math.PI*1170*t);wav.writeInt16LE(Math.round(32767*gain*wave),44+i*2);}
await writeFile(audioFixture,wav);
const serviceEndsAt=Date.now()+86400000;
const browser=await chromium.launch({args:["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream","--use-file-for-fake-audio-capture="+audioFixture]}),results:unknown[]=[];
try{
 for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]] as const){
  for(const [scenario,data] of [["active",active],["waiting",empty]] as const){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});const errors:string[]=[],unknown:string[]=[];let mutations=0;
   try{
    await context.grantPermissions(["microphone"],{origin});
    await context.addInitScript(()=>{
      sessionStorage.setItem("sampa.consult.token","fixture-only");
      const Native=window.MediaRecorder;
      const evidence:any={};
      (window as any).__voiceFixture=evidence;
      const input=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia=async constraints=>{evidence.constraints=constraints;const stream=await input(constraints);evidence.settings=stream.getAudioTracks()[0]?.getSettings();return stream;};
      window.MediaRecorder=class extends Native{
        constructor(stream:MediaStream,opts?:MediaRecorderOptions){super(stream,opts);evidence.options=opts;evidence.bitRate=this.audioBitsPerSecond;evidence.mimeType=this.mimeType;}
      };
    });
    await context.route("**/*",async (route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
     const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
     if(u.pathname.startsWith("/api/")){
      if(method!=="GET"){mutations++;return json({error:"Read-only fixture"},409);}
      if(u.pathname==="/api/auth/me")return json({user:{id:student.student,name:student.name,role:"user"}});
      if(u.pathname==="/api/student-access")return json({endsAt:serviceEndsAt});
      if(u.pathname==="/api/desk")return json({serviceEndsAt,coach:null,economy:false,cases:[student]});
      if(u.pathname===("/api/study/"+student.student))return json(data);
      if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(version);
      if(u.pathname===("/api/live/"+student.student+"/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
      if(u.pathname===("/api/live/"+student.student+"/media/fixture-file"))return route.fulfill({status:200,contentType:"application/pdf",body:"%PDF-1.4 fixture only"});
      if(u.pathname==="/api/catalog")return json([]);
      if(u.pathname.includes("pulse"))return json([]);
      if(u.pathname.startsWith("/api/exams/"))return json({results:[]});
      unknown.push(u.pathname);return json([],200);
     }
     if(method!=="GET")return route.abort();
     const f=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
     if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();
     const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
    });
    const page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));
    await page.goto(origin+"/#/panel",{waitUntil:"load"});
    const nav=page.getByRole("button",{name:"گفت‌وگو",exact:true});await nav.first().waitFor();await nav.first().click();
    const chat=page.locator(".conversation");await chat.waitFor();await page.evaluate(()=>document.fonts.ready);
    const dom=await chat.boundingBox(),overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
    const buttons=await page.locator("main button:visible").evaluateAll((els:HTMLElement[])=>els.map(el=>{const r=el.getBoundingClientRect();return {text:el.innerText||el.getAttribute("aria-label"),w:r.width,h:r.height,cursor:getComputedStyle(el).cursor};}));
    assert.equal(await chat.locator(".bubbleMsg.private,.bubbleMsg.analysisDraft").count(),0);
    if (scenario==="active") {
      const pin=chat.locator(".pinnedPreview button").first();
      assert.match(await pin.innerText(),/گزارش مطالعه/);
      await pin.click();
      await page.waitForFunction(()=>document.activeElement?.getAttribute("data-chat-id")==="fixture-msg1");
      const report=chat.locator('[data-chat-id^="report:"]');
      assert.match(await report.innerText(),/مرور نکات گزارش/);
      assert.equal(await report.getByRole("button",{name:"پاسخ",exact:true}).count(),0);
    }
    const tabs=chat.locator(".flowNav button");
    assert.equal(await tabs.count(),3);
    const triggers=[tabs.first(),tabs.nth(1),
      chat.getByRole("button",{name:"سنجاق‌ها",exact:true}),
      chat.getByRole("button",{name:"فایل‌ها",exact:true})];
    for(const [index,label] of ["chat","meeting","pinned","media"].entries()){
      if(index===2) await tabs.first().click();
      await triggers[index].click();
      assert.equal(await triggers[index].getAttribute("aria-pressed"),"true");
      if(process.env.STUDENT_POLISH_ASSERT==="1"){
        assert.equal(await chat.locator('.flowNav button[aria-pressed=true]').count(),1);
        const selected=tabs.nth(index===1?1:0);const base=await selected.evaluate((e:HTMLElement)=>{let s=getComputedStyle(e);return {background:s.backgroundColor,color:s.color,border:s.borderBottomColor,transform:s.transform};});
        assert.equal(base.background,"rgba(0, 0, 0, 0)");assert.equal(base.color,base.border);await selected.hover();const hovered=await selected.evaluate((e:HTMLElement)=>{let s=getComputedStyle(e);return {background:s.backgroundColor,color:s.color,border:s.borderBottomColor,transform:s.transform};});assert.deepEqual(hovered,base,"Selected filter must remain readable/identical on hover");
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
      if(index===1)await chat.locator(".chatSessions").waitFor();
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-"+label+".png"),fullPage:true,animations:"disabled"});
      if(index===1){
        assert.equal(await chat.locator("#composer").count(),0);
        if(check&&scenario==="active"){
          const meeting=chat.locator(".sessionRow");
          assert.match(await meeting.innerText(),/جلسهٔ ثبت‌شده/);
          assert.match(await meeting.locator(".sessionWhen").innerText(),/\d|[۰-۹]/);
          assert((await meeting.locator(".sessionWhen").innerText()).length>8);
        }
      }
      if(index===2&&scenario==="active"){
        assert.equal(await chat.locator(".bubbleMsg").count(),1);
        await chat.getByRole("button",{name:"رفتن به پیام",exact:true}).click();
        await page.waitForFunction(()=>document.activeElement?.getAttribute("data-chat-id")==="fixture-msg1");
        assert.equal(await chat.locator(".chatFilter").count(),0);
      }
      if(index===3&&scenario==="active"){
        await chat.getByRole("button",{name:"دریافت پیوست"}).click();
        await chat.getByRole("link",{name:"ذخیره فایل"}).waitFor();
      }
    }
    await tabs.first().click();
    if(check){
      const geometry=await chat.locator(".compose form").evaluate((form:HTMLElement)=>{
        const input=form.querySelector("textarea")!, media=form.querySelector(".mediaTools")!, send=form.querySelector("button.primary")!;
        const r=input.getBoundingClientRect(),m=media.getBoundingClientRect(),b=send.getBoundingClientRect(),st=getComputedStyle(input);
        const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d")!;const placeholderStyle=getComputedStyle(input,"::placeholder");ctx.font=[placeholderStyle.fontWeight,placeholderStyle.fontSize,placeholderStyle.fontFamily].join(" ");
        const available=r.width-parseFloat(st.paddingLeft)-parseFloat(st.paddingRight);
        return {input:r.toJSON(),media:m.toJSON(),send:b.toJSON(),available,required:ctx.measureText(input.placeholder).width,placeholder:input.placeholder};
      });
      assert(geometry.available>=geometry.required-1,"Full placeholder must fit "+JSON.stringify(geometry));
      assert(Math.abs(geometry.input.y+geometry.input.height/2-geometry.media.y-geometry.media.height/2)<3&&Math.abs(geometry.input.y+geometry.input.height/2-geometry.send.y-geometry.send.height/2)<3,"Composer tools must share one line: "+JSON.stringify(geometry));
      assert(geometry.placeholder.includes("پیامت رو بنویس"));
      if(process.env.STUDENT_POLISH_ASSERT==="1"){
        const field=chat.locator("#composer");const before=await field.boundingBox();await field.fill(Array.from({length:24},(_,i)=>"پیام چندخطی "+i).join("\n"));await field.press("Control+End");const m=await field.evaluate((e:HTMLTextAreaElement)=>({scrollbar:getComputedStyle(e).scrollbarWidth,overflow:getComputedStyle(e).overflowY,scrollHeight:e.scrollHeight,clientHeight:e.clientHeight,scrollTop:e.scrollTop}));assert.equal(m.scrollbar,"none");assert.equal(m.overflow,"auto");assert.ok(m.scrollHeight>m.clientHeight&&m.scrollTop>0,"Long messages stay scrollable without visible arrows "+JSON.stringify(m));assert.deepEqual(await field.boundingBox(),before,"Composer frame moved");await field.fill("");
      }
      const targets=await tabs.evaluateAll((els:HTMLElement[])=>els.map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,cursor:getComputedStyle(e).cursor})));
      assert(targets.every(x=>x.w>=44&&x.h>=44&&x.cursor==="pointer"));
      assert(Math.max(...targets.map(x=>x.w))-Math.min(...targets.map(x=>x.w))<2,"Equal-width tabs");
    }
    await chat.getByRole("button",{name:"جست‌وجو",exact:true}).click();
    const search=chat.getByRole("searchbox");
    await search.fill("بدون نتیجه");
    assert.match(await chat.locator(".thread").innerText(),/پیامی پیدا نشد/);
    await search.fill("");
    await page.screenshot({path:resolve(out,scenario+"-"+name+"-search.png"),fullPage:true,animations:"disabled"});
    await chat.getByRole("button",{name:"بستن جست‌وجو"}).click();
    if(scenario==="active"){
      await chat.getByRole("button",{name:"پاسخ",exact:true}).first().click();
      assert.match(await chat.locator(".composeTop").innerText(),/پاسخ به/);
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-reply.png"),fullPage:true,animations:"disabled"});
      await chat.locator(".composeTop button").click();
      assert.equal(await chat.locator(".composeTop button").count(),0);
    }
    let recording:unknown=null;
    if(check&&scenario==="active"&&name==="phone"){
      await chat.getByRole("button",{name:"ضبط صدا",exact:true}).click();
      const recorder=chat.locator(".voiceRecorder");await recorder.waitFor();
      await page.waitForTimeout(1500);
      await recorder.getByRole("button",{name:"توقف موقت"}).click();
      await recorder.getByRole("button",{name:"ادامهٔ ضبط"}).click();
      await page.waitForTimeout(2200);
      await recorder.getByRole("button",{name:"پایان ضبط و بررسی"}).click();
      const preview=chat.locator(".voiceReview audio");
      await preview.waitFor();
      recording=await preview.evaluate(async(e:HTMLAudioElement)=>{
        const blob=await fetch(e.src).then(r=>r.blob());
        const bytes=new Uint8Array(await blob.arrayBuffer());
        const ctx=new AudioContext({sampleRate:48000});
        const decoded=await ctx.decodeAudioData(bytes.buffer.slice(0));
        const values=decoded.getChannelData(0);let sum=0,peak=0;for(const x of values){sum+=x*x;peak=Math.max(peak,Math.abs(x));}
        await ctx.close();
        let data="";for(let i=0;i<bytes.length;i+=0x8000)data+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
        return {blobType:blob.type,bytes:bytes.length,duration:decoded.duration,channelCount:decoded.numberOfChannels,sampleRate:decoded.sampleRate,rms:Math.sqrt(sum/values.length),peak,base64:btoa(data),capture:(window as any).__voiceFixture};
      });
      const q=recording as any;
      assert(q.bytes>1000&&q.duration>2.5&&q.duration<6,"Recorded clip decodes at expected duration");
      assert(q.rms>0.0001&&q.peak>0,"Synthetic recorded clip has nonzero audio");
      assert.equal(q.capture.options.audioBitsPerSecond,160000);
      assert.equal(q.capture.constraints.audio.sampleRate.ideal,48000);
      assert(q.capture.bitRate>0);
      await writeFile(resolve(out,"recorded-fixture.webm"),Buffer.from(q.base64,"base64"));
      delete q.base64;
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-voice-preview.png"),fullPage:true,animations:"disabled"});
      await chat.locator(".voiceReview").getByRole("button",{name:"حذف ضبط"}).click();
      await chat.locator(".voiceReview").waitFor({state:"detached"});
    }
    const toggle=page.getByRole("button",{name:"پوستهٔ تیره"});
    if(await toggle.count()){
      await toggle.click();
      await page.screenshot({path:resolve(out,scenario+"-"+name+"-dark.png"),fullPage:true,animations:"disabled"});
    }
    assert.equal(mutations,0);assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
    results.push({name,scenario,dom,overflow,buttons,recording,errors,unknown,mutations});
   }catch(e){results.push({name,scenario,error:String(e),errors,unknown,mutations});throw e;}
   finally{await context.close();}
  }
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));}
console.log("Student conversation fixture reviewed",JSON.stringify(results));
