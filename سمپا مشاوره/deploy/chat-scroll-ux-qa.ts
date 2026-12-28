/* Actual built chat, normal motion, synthetic accounts/messages/files/audio only.
 * All requests intercepted; no production, microphone device or provider access. */
import assert from "node:assert/strict";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),baseline=process.argv[3]?resolve(process.argv[3]):null;
const out=resolve(process.env.CHAT_QA_OUT||"build/chat-scroll-qa");
await mkdir(out,{recursive:true});
const origin="https://chat-layout-fixture.invalid";
const mime:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const coach={uid:"fixture-coach",name:"مشاور نمونه",email:"fixture@example.invalid",bio:"نمونه",capacity:12,active:true};
const student={student:"fixture-student",coach:coach.uid,name:"دانش‌آموز نمونه با نام خانوادگی بلند",grade:"دوازدهم تجربی",goal:"هدف نمونه",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"};
const sizes=[["compact",320,720],["phone",390,844],["tablet",820,1180],["desktop",1366,900]] as const;
const variants=[{label:"after-light",root,dark:false},{label:"after-dark",root,dark:true}];if(baseline)variants.unshift({label:"before-light",root:baseline,dark:false});
const serviceEndsAt=Date.now()+86400000;
const browser=await chromium.launch({args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});
const report:unknown[]=[];const wait=(ms:number)=>new Promise(r=>setTimeout(r,ms));
type Rect={x:number;y:number;w:number;h:number};type Geometry={shell:Rect;thread:Rect;compose:Rect|null;input:Rect|null;head:Rect;top:number;bottom:number;anchor:string;offset:number;docY:number;overflow:number};
async function geometry(p:any):Promise<Geometry>{
 return p.evaluate(`(()=>{
   const rect=(selector)=>{const e=document.querySelector(selector);if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};};
   const el=document.querySelector(".conversation .thread"),b=el.getBoundingClientRect();
   const seen=Array.from(el.querySelectorAll("article.bubbleMsg")).find(e=>e.getBoundingClientRect().bottom>b.top+1);
   return {shell:rect(".conversation"),thread:rect(".conversation .thread"),compose:rect(".conversation .compose"),input:rect(".conversation #composer"),head:rect(".conversation .flowHead"),
     top:el.scrollTop,bottom:el.scrollHeight-el.clientHeight-el.scrollTop,anchor:seen?.dataset.chatId||seen?.textContent?.trim().slice(0,100)||"",offset:seen?seen.getBoundingClientRect().top-b.top:0,
     docY:window.scrollY,overflow:document.documentElement.scrollWidth-innerWidth};
 })()`);
}
function sameRect(a:Rect|null,b:Rect|null,name:string){
 assert.equal(!!a,!!b,name+" visibility");if(!a||!b)return;
 for(const k of ["x","y","w","h"] as const)assert.ok(Math.abs(a[k]-b[k])<=2,name+" "+k+" "+a[k]+" → "+b[k]);
}
function stable(before:Geometry,after:Geometry,stage:string,keepAnchor=true){
 sameRect(before.shell,after.shell,stage+" shell");sameRect(before.thread,after.thread,stage+" thread");sameRect(before.compose,after.compose,stage+" composer");sameRect(before.input,after.input,stage+" input");sameRect(before.head,after.head,stage+" header");
 assert.ok(Math.abs(before.docY-after.docY)<=2,stage+" outer scroll shifted");assert.ok(after.overflow<=1,stage+" overflow "+after.overflow);
 if(keepAnchor){assert.equal(after.anchor,before.anchor,stage+" visible message changed");assert.ok(Math.abs(after.offset-before.offset)<=3,stage+" anchor offset "+before.offset+" → "+after.offset);}
}
const message=(i:number,author:string,body:string,kind="message",at=new Date().toISOString())=>({_id:"fixture-msg-"+i,kind,author,body,at,seen:at,pinned:false});
try{
 for(const v of variants)for(const [size,width,height] of sizes)for(const role of ["student","coach"]){
  if(process.env.CHAT_QA_VIEWPORT && process.env.CHAT_QA_VIEWPORT!==size)continue;
  const current=v.label.startsWith("after"),actor=role==="coach"?coach.uid:student.student,peer=role==="coach"?student.student:coach.uid;
  const context=await browser.newContext({viewport:{width,height},reducedMotion:"no-preference",serviceWorkers:"block",permissions:["microphone"]});
  let events:any[]=Array.from({length:45},(_,i)=>({...message(i,i%2?actor:peer,"پیام نمونه شماره "+i+"؛ متن نمونه برای بررسی موقعیت فهرست پیام‌ها.", "message",new Date(Date.now()-(45-i)*60000).toISOString()),pinned:i%8===0}));
  events.push(message(46,coach.uid,"پیام نمونه جلسه","meeting",new Date(Date.now()-30000).toISOString()));
  if(role==="coach")events.push(message(47,coach.uid,"یادداشت خصوصی نمونه","private",new Date(Date.now()-20000).toISOString()));
  let seq=100,recordReads=0,p:any;const errors:string[]=[],unknown:string[]=[],mutations:string[]=[],checks:any[]=[];
  try{
   await context.addInitScript({content:`sessionStorage.setItem("sampa.consult.token","fixture-only");localStorage.setItem("consult.theme",${JSON.stringify(v.dark?"dark":"light")});`});
   await context.route("**/*",async(route:any)=>{
    const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
    const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
    if(u.pathname.startsWith("/api/")){
     if(method!=="GET"){
       if(!current){unknown.push(method+" "+u.pathname);return json({error:"baseline fixture is read-only"},409);}
       if(u.pathname==="/api/study/"+student.student+"/event"){
         const body=route.request().postDataJSON();assert.equal(body.kind,"message");assert.ok(body.body.trim());mutations.push("message");
         events.push(message(seq++,actor,body.body));return json({ok:true});
       }
       if(u.pathname==="/api/live/"+student.student+"/pin"){
         const body=route.request().postDataJSON();const e=events.find(x=>x._id===body.key);assert.ok(e);e.pinned=!!body.pinned;mutations.push("pin");return json({ok:true});
       }
       if(u.pathname==="/api/live/"+student.student+"/media"){
         const type=route.request().headers()["content-type"];assert.ok(type.startsWith("audio/")||type==="application/pdf");assert.ok(route.request().postDataBuffer()?.length>0);
         const e:any=message(seq++,actor,"پیوست نمونه");e.mime=type;e.media="fixture-media-"+seq;events.push(e);mutations.push(type.startsWith("audio/")?"voice":"file");return json({ok:true});
       }
       unknown.push(method+" "+u.pathname);return json({error:"unexpected synthetic mutation"},409);
     }
     if(u.pathname==="/api/auth/me")return json({user:{id:actor,name:role==="coach"?coach.name:student.name,role:"user"}});
     if(u.pathname==="/api/student-access")return json({endsAt:serviceEndsAt});
     if(u.pathname==="/api/desk")return json({serviceEndsAt,coach:role==="coach"?coach:null,cases:[student],economy:false});
     if(u.pathname==="/api/study/"+student.student){recordReads++;return json({current:null,versions:[],draft:null,events,reports:[],templates:[],planStatus:"waiting"});}
     if(u.pathname==="/api/live/"+student.student+"/watch")return route.fulfill({status:200,contentType:"text/event-stream",body:""});
     if(u.pathname==="/api/pulse"||u.pathname==="/api/catalog")return json([]);
     if(u.pathname.startsWith("/api/exams/"))return json({results:[]});
     unknown.push(u.pathname);return json([],200);
    }
    if(method!=="GET")return route.abort();const file=resolve(v.root,u.pathname==="/"?"index.html":"."+decodeURIComponent(u.pathname));
    if(file===v.root||relative(v.root,file).startsWith(".."+sep))return route.abort();
    const bytes=await readFile(file).catch(()=>null);return bytes?route.fulfill({status:200,contentType:mime[extname(file)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
   });
   p=await context.newPage();p.on("pageerror",(e:Error)=>errors.push(e.message));
   await p.goto(origin+"/#/panel",{waitUntil:"load"});await p.locator("main#content").waitFor();
   const nav=p.getByRole("button",{name:"گفت‌وگو",exact:true});await nav.first().waitFor();await nav.first().click();
   const chat=p.locator(".conversation"),thread=chat.locator(".thread"),input=chat.locator("#composer"),searchToggle=chat.getByRole("button",{name:"جست‌وجو",exact:true});
   await chat.waitFor();await p.evaluate(()=>document.fonts.ready);
   const snap=async(stage:string)=>p.screenshot({path:resolve(out,v.label+"-"+size+"-"+role+"-"+stage+".png"),animations:"allow"});
   const settle=async()=>{await p.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));await wait(180);};
   const old=async()=>{await thread.evaluate((e:HTMLElement)=>{e.scrollTop=Math.max(220,Math.floor((e.scrollHeight-e.clientHeight)*.33));});await settle();};
   const check=async(stage:string,before:Geometry,keepAnchor=true)=>{await settle();const after=await geometry(p);checks.push({stage,before,after});if(current)stable(before,after,stage,keepAnchor);return after;};
   await old();let before=await geometry(p);assert.ok(before.bottom>100);
   await snap("01-away");
   if(current){assert.equal(await p.locator("html").evaluate((e:HTMLElement)=>e.classList.contains("dark")),v.dark);assert.ok(before.overflow<=1);assert.ok(before.compose!.y+before.compose!.h<=height+2);}
   await input.click();await input.fill("پیام نمونه\nخط دوم\nخط سوم");await check("typing",before);await snap("02-typing");
   await input.fill("");
   await old();before=await geometry(p);await searchToggle.click();const search=chat.getByRole("searchbox");await search.waitFor();await check("search-open",before);
   await search.fill("پیام نمونه");await check("search-matching-same-thread",before);await snap("03-search");
   await chat.getByRole("button",{name:"بستن جست‌وجو"}).click();await check("search-close-restore",before);
   await old();
   const visibleReply=await thread.locator("article.bubbleMsg").evaluateAll((els:HTMLElement[])=>{const el=els[0].closest(".thread")!.getBoundingClientRect();return els.findIndex(x=>{const r=x.getBoundingClientRect();return r.top>=el.top+4&&r.bottom<=el.bottom-4&&!!x.querySelector("button");});});
   const reply=thread.locator("article.bubbleMsg").nth(Math.max(visibleReply,0)).getByRole("button",{name:"پاسخ",exact:true});
   await reply.scrollIntoViewIfNeeded();await settle();before=await geometry(p);await reply.click();await check("reply-open",before);await snap("04-reply");
   const chip=chat.getByRole("button",{name:/پاسخ به/});await chip.click();await check("reply-close",before);
   if(role==="coach"){
     await old();before=await geometry(p);const canned=chat.locator(".canned summary");await canned.click();await check("canned-open",before);await snap("05-quick-replies");
     await chat.getByRole("button",{name:"گزارشت رو دیدم، خسته نباشی!"}).click();await check("canned-pick",before);assert.equal(await input.inputValue(),"گزارشت رو دیدم، خسته نباشی!");await input.fill("");
   }
   await old();before=await geometry(p);
   const upload=chat.locator("input[type=file]");
   const file={name:"fixture.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.4\nfixture-only\n")};
   await upload.setInputFiles(file);await chat.locator(".attachmentDraft").waitFor();await check("file-preview",before);await snap("06-file");
   await chat.locator(".attachmentDraft").getByRole("button",{name:"حذف",exact:true}).click();await check("file-cancel",before);
   if(current){
     // Real file and mic code through synthetic provider only. Fake audio device.
     await upload.setInputFiles(file);await chat.locator(".attachmentDraft").getByRole("button",{name:"ارسال پیوست"}).click();
     await p.waitForFunction(()=>!document.querySelector(".attachmentDraft"));await p.waitForFunction(()=>document.querySelector(".newMessages"));
     await check("file-send-away",before);assert.equal(mutations.filter(x=>x==="file").length,1);
     await old();before=await geometry(p);
     const voice=chat.getByRole("button",{name:"ضبط صدا",exact:true});await voice.click();await chat.locator(".voiceRecorder").waitFor();await check("voice-record",before);await snap("07-voice-record");
     await wait(300);await chat.getByRole("button",{name:"توقف موقت"}).click();await chat.getByRole("button",{name:"ادامهٔ ضبط"}).click();await wait(200);
     await chat.getByRole("button",{name:"پایان ضبط و بررسی"}).click();await chat.locator(".voiceReview").waitFor();await check("voice-preview",before);await snap("08-voice-preview");
     await chat.getByRole("button",{name:"ارسال صدا"}).click();await p.waitForFunction(()=>!document.querySelector(".voiceReview"));await p.waitForFunction(()=>document.querySelector(".newMessages"));
     await check("voice-send-away",before);assert.equal(mutations.filter(x=>x==="voice").length,1);
     await old();before=await geometry(p);
     await input.fill("پیام تایپ‌شده آزمایشی");await input.press("Control+Enter");
     await p.waitForFunction(()=>!document.querySelector<HTMLTextAreaElement>("#composer")?.value);
     await p.getByText("پیام تایپ‌شده آزمایشی",{exact:true}).waitFor();
     await p.waitForFunction(()=>document.querySelector(".newMessages"));await check("own-message-away",before);assert.equal(mutations.filter(x=>x==="message").length,1);
     // A peer event is new only after the fixture changes the actual response.
     const prevReads=recordReads;events.push(message(seq++,peer,"پیام تازه نمونه از طرف مقابل"));
     await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
     await p.getByText("پیام تازه نمونه از طرف مقابل",{exact:true}).waitFor();assert.ok(recordReads>prevReads);await check("peer-message-away",before);
     await snap("09-new-message-away");
     await chat.getByRole("button",{name:"پیام‌های جدید ↓"}).click();await settle();assert.ok((await geometry(p)).bottom<=3);assert.equal(await chat.locator(".newMessages").count(),0);
     events.push(message(seq++,peer,"پیام تازه در انتهای گفت‌وگو"));await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
     await p.getByText("پیام تازه در انتهای گفت‌وگو",{exact:true}).waitFor();await settle();assert.ok((await geometry(p)).bottom<=3);assert.equal(await chat.locator(".newMessages").count(),0);
     await old();before=await geometry(p);
     await chat.getByRole("button",{name:"سنجاق‌ها",exact:true}).click();await settle();sameRect(before.shell,(await geometry(p)).shell,"pinned shell");
     await chat.locator(".flowNav").getByRole("button",{name:"گفت‌وگو",exact:true}).click();await check("channel-return-anchor",before);
     if(role==="coach"){
       const pin=thread.locator("article.bubbleMsg").nth(8).getByRole("button",{name:/^(سنجاق|لغو سنجاق)$/});await pin.scrollIntoViewIfNeeded();await settle();before=await geometry(p);await pin.click();await wait(250);await check("pin-update",before);assert.equal(mutations.filter(x=>x==="pin").length,1);
     }
     await old();before=await geometry(p);await input.focus();await check("keyboard-focus-no-layout-shift",before);
     if(width<=390){
       await p.evaluate(()=>{document.documentElement.setAttribute("data-keyboard","");document.documentElement.style.setProperty("--visible-height","400px");});
       await settle();const keyboard=await geometry(p);checks.push({stage:"synthetic-visual-viewport-keyboard",before,after:keyboard});
       assert.ok(keyboard.compose!.y+keyboard.compose!.h<=404,"composer must fit simulated visual viewport");assert.equal(keyboard.anchor,before.anchor);assert.ok(Math.abs(keyboard.offset-before.offset)<=3);
       await snap("10-keyboard-viewport");
       await p.evaluate(()=>{document.documentElement.removeAttribute("data-keyboard");document.documentElement.style.removeProperty("--visible-height");});
       await check("keyboard-close-restore",before);
     }
     assert.deepEqual(mutations.sort(),(role==="coach"?["file","message","pin","voice"]:["file","message","voice"]).sort());
   }else assert.deepEqual(mutations,[]);
   assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
   report.push({variant:v.label,size,role,checks,mutations,recordReads});console.log("CHAT SCROLL PASS",v.label,size,role,checks.length);
  }catch(e){if(p)await p.screenshot({path:resolve(out,v.label+"-"+size+"-"+role+"-failure.png")}).catch(()=>{});report.push({variant:v.label,size,role,error:String(e),checks,mutations,unknown,errors});throw e;}
  finally{await context.close();}
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(report,null,2));}
