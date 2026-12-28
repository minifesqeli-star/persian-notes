import {qaPanelButton} from "./qa-panel-destination";
/* Fixture-only review of the actual authenticated coach case workspace bundle.
 * No accounts, real reports, messages or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,tasksFor,dayString,saturday} from "../plan";
import type {RecordData,Report,Student,Version} from "../src/types";
import {score,type Result} from "../academic";
import {parseStructuredExamImport,structuredResultFields,selectedImportedMetadata,type StructuredExamDraft} from "../api/saie/examMetadata";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.COACH_CASE_QA_OUT||"build/coach-case-qa");
await mkdir(out,{recursive:true});
const origin="https://exam-metadata-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه با نام خانوادگی بلند",grade:"دوازدهم تجربی",goal:"هدف تحصیلی نمونه",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"};
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.startDate=today();plan.meta.title="برنامهٔ هفتگی نمونه";
plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30},{id:"fixture-c",duration:60}];
plan.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"study",testCount:10});
plan.cells["0_1"]=cell.parse({subject:"شیمی",topic:"تست آموزشی نمونه",categoryId:"study",testCount:15});
plan.cells["0_2"]=cell.parse({subject:"ریاضی",topic:"مرور خطاها و تمرین",categoryId:"study",testCount:12});
const now=new Date().toISOString(),version:Version={_id:"fixture-v",plan,at:now};
const tasks=tasksFor(plan).filter(t=>t.categoryId!=="rest"),reports:Report[]=tasks.slice(0,2).map((t,i)=>({version:version._id,key:t.key,done:i===0,minutes:i===0?45:15,tests:i===0?10:4,subject:t.subject,topic:t.topic,note:"",reason:i?"نیاز به ادامهٔ تمرین":"",at:now}));
const priorPlan=structuredClone(plan);priorPlan.startDate=when(saturday(today()),-7);priorPlan.meta.title="برنامهٔ هفته قبل نمونه";
const priorVersion:Version={_id:"fixture-prior-v",plan:priorPlan,at:new Date(Date.now()-7*86400000).toISOString()};
const priorTasks=tasksFor(priorPlan).filter(t=>t.categoryId!=="rest");
const priorReports:Report[]=priorTasks.slice(0,2).map((t,i)=>({version:priorVersion._id,key:t.key,done:i===0,minutes:i===0?45:15,tests:i===0?10:4,subject:t.subject,topic:t.topic,note:"",reason:"",at:priorVersion.at}));
const questions=Array.from({length:6},(_,i)=>({subject:i<4?"زیست‌شناسی":"شیمی",topic:i<4?"مبحث نمونه":"مرور نمونه",difficulty:"متوسط" as const,answer:1}));
const score1:Result={...score(questions,[1,1,2,0,1,0]),title:"آزمون هفتگی نمونه",_id:"fixture-result",at:now,source:"مدرسه",examDate:"2026-12-21",scoringRule:"four-choice-negative-third-v1",scaled:5800,rank:120};
const score2:Result={...score(questions,[1,2,2,2,0,0]),title:"آزمون قبلی نمونه",_id:"fixture-old-result",at:new Date(Date.now()-86400000*7).toISOString(),source:"سایر",scoringRule:"four-choice-negative-third-v1"};
const active:RecordData={current:version,versions:[version,priorVersion],draft:{rev:1,plan},events:[
  {_id:"fixture-exam",kind:"exam",author:student.student,body:"کارنامه برای بررسی",at:now,seen:now},
  {_id:"fixture-analysis",kind:"analysis",author:student.coach,body:"تحلیل نمونه: پاسخ‌های غلط را مرور کن.",at:now,seen:now},
  {_id:"fixture-msg1",kind:"message",author:student.student,body:"گزارش نمونه و درخواست راهنمایی",at:now,seen:now,pinned:true},
  {_id:"fixture-msg2",kind:"message",author:student.coach,body:"پاسخ نمونهٔ مشاور",at:now,seen:now},
  {_id:"fixture-meeting",kind:"meeting",author:student.coach,body:"جلسهٔ نمونه",at:now,date:new Date(Date.now()+86400000).toISOString(),seen:now},
],reports:[...reports,...priorReports],templates:[],planStatus:"published",expires:new Date(Date.now()+14*86400000).toISOString()};
const empty:RecordData={current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting"};
const browser=await chromium.launch(),results:unknown[]=[];
const check=process.env.COACH_CASE_ASSERT==="1";
try{
 for(const [name,width,height] of [["desktop",1366,900],["phone",390,844]] as const){
  for(const [scenario,data] of [["active",active],["waiting",empty]] as const){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});const errors:string[]=[],unknown:string[]=[];let mutations=0,draftWrites=0,reviewWrites=0,detailReads=0,draft:StructuredExamDraft|undefined,committed=false;const draftId="fixture-import-draft",digest="a".repeat(64),metaPath="/api/exams/"+student.student+"/metadata",expiredId="fixture-expired-draft",expiredAt=new Date(Date.now()-86400000).toISOString(),expiredSummary={title:"پیش‌نویس منقضی ساختگی",source:"سایر",examDate:"2026-12-20",score:{total:1,correct:1,wrong:0,blank:0,percent:100}};
   try{
    await context.addInitScript(()=>sessionStorage.setItem("sampa.consult.token","fixture-only"));
    await context.route("**/*",async (route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
     const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
     if(u.pathname.startsWith("/api/")){
      if(scenario==="active"&&u.pathname===metaPath&&method==="GET")return json({drafts:[{draftId:expiredId,status:"expired",expiresAt:expiredAt,...expiredSummary,createdAt:now,resultId:null},...(draft?[{draftId,status:committed?"committed":"draft",title:draft.title,source:draft.source,examDate:draft.examDate,score:draft.score,createdAt:now,resultId:committed?draftId:null}]:[])]});
      if(scenario==="active"&&u.pathname===metaPath+"/"+expiredId&&method==="GET")return json({draftId:expiredId,status:"expired",draftDigest:digest,summary:expiredSummary,createdAt:now,expiresAt:expiredAt,resultId:null,preview:null});
      if(scenario==="active"&&u.pathname===metaPath&&method==="POST"){
       draftWrites++;draft=parseStructuredExamImport(route.request().postDataJSON());
       return json({draftId,status:"draft",draftDigest:digest,createdAt:now,resultId:null,summary:{title:draft.title,source:draft.source,examDate:draft.examDate,score:draft.score},preview:draft},201);
      }
      if(scenario==="active"&&u.pathname===metaPath+"/"+draftId+"/review"&&method==="POST"&&draft){
       const body=route.request().postDataJSON();assert.deepEqual(body,{confirmed:true,draftDigest:digest});reviewWrites++;committed=true;
       return json({status:"committed",draftId,resultId:draftId,recovered:false});
      }
      if(scenario==="active"&&u.pathname===metaPath+"/result/"+draftId&&method==="GET"&&committed&&draft){detailReads++;return json(selectedImportedMetadata({_id:draftId,...structuredResultFields(draft,draftId)}));}
      if(method!=="GET"){mutations++;return json({error:"Read-only fixture"},409);}
      if(u.pathname==="/api/auth/me")return json({user:{id:student.coach,name:"مشاور نمونه",role:"coach"}});
      if(u.pathname==="/api/desk")return json({coach:{uid:student.coach,name:"مشاور نمونه",bio:"نمونه",capacity:10,active:true,email:"fixture@example.invalid"},economy:false,cases:[student]});
      if(u.pathname===("/api/study/"+student.student))return json(data);
      if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(u.pathname.endsWith(priorVersion._id)?priorVersion:version);
      if(u.pathname===("/api/live/"+student.student+"/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
      if(u.pathname===("/api/advisor/"+student.student+"/availability"))return json({eligible:false,consented:false});
      if(u.pathname===("/api/exams/"+student.student))return json({results:scenario==="active"?[...(committed&&draft?[(()=>{const {metadataAnnotations,metadataSourceRef,metadataDeclaredCounts,metadataDeclaredPercent,...safe}=structuredResultFields(draft!,draftId);return {_id:draftId,at:now,...safe}})()]:[]),score1,score2]:[],files:scenario==="active"?[{_id:"fixture-file",at:now}]:[],level:scenario==="active"?2:1});
      if(u.pathname==="/api/catalog")return json(scenario==="active"?[{_id:"fixture-resource",kind:"منبع",title:"منبع آموزشی نمونه",date:"",body:"محتوای نمونه برای بررسی رابط"}]:[]);
      if(u.pathname.includes("pulse"))return json([{student:student.student,name:student.name,assigned:true,pending:1,remaining:scenario==="active"?5:null,latest:now}]);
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
    const profile=page.locator(".roster .profileLink").first();await profile.waitFor();await profile.click();
    const home=page.locator(".studyHome .reportDesk");await home.waitFor();await page.evaluate(()=>document.fonts.ready);
    const nav=async(desktop:string,mobile:string)=>{
      const scope=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");
      const b=qaPanelButton(page,scope,width<=760?mobile:desktop,width<=760);
      if(width<=760&&!(await b.isVisible()))await scope.getByRole("button",{name:"بیشتر",exact:true}).click();
      await b.waitFor();await b.click();
    };
    await nav("آزمون","آزمون");
    const exam=page.locator(".examsPage");await exam.waitFor();await exam.locator(".examSections").getByRole("button",{name:"منابع"}).click();
    const importer=exam.locator(".examMetadataImport");
    if(scenario==="active"){
      await importer.waitFor();await importer.locator(":scope > summary").click();
      await importer.getByRole("button",{name:/پیش‌نویس منقضی ساختگی/}).click();
      const expired=importer.getByRole("region",{name:"بازبینی فراداده"});await expired.waitFor();assert.equal(await expired.locator(".emi-row").count(),0);assert.equal(await expired.getByRole("button",{name:"بازبینی نهایی و ثبت کارنامه"}).count(),0);assert.equal(await expired.getByRole("button",{name:"حذف پیش‌نویس"}).count(),1);
      await page.screenshot({path:resolve(out,name+"-metadata-expired.png"),fullPage:true,animations:"disabled"});
      await expired.getByRole("button",{name:"بازگشت به ورودی جدید"}).click();await importer.getByRole("heading",{name:"ورود فراداده جدید"}).waitFor();
      await importer.getByLabel("عنوان آزمون",{exact:true}).fill("کارنامه دقیق ساختگی");
      await importer.getByLabel("منبع گزارش").selectOption("سایر");
      await importer.getByLabel("تاریخ میلادی آزمون").fill("2026-12-20");
      await importer.getByLabel("مبنای وضعیت پاسخ").selectOption("score-sheet");
      await importer.getByLabel("تعداد کل سؤال").fill("3");
      await importer.getByLabel("شناسه داخلی مرجع کارنامه").fill("SHEET-1");
      await importer.getByRole("combobox",{name:"قالب فراداده",exact:true}).selectOption("json");
      const rows=[
       {number:1,subject:"زیست‌شناسی",topic:"نمونه الف",state:"wrong",classificationSource:"coach-classified",classificationRef:"REF-1",difficulty:"آسان",difficultySource:"report-label",difficultyRef:"DIFF-1",cause:"concept",causeSource:"coach-reviewed",causeRef:"CAUSE-1"},
       {number:2,subject:"شیمی",topic:"نمونه ب",state:"correct",classificationSource:"report-label",classificationRef:"REF-2",difficulty:"نامشخص"},
       {number:3,subject:"شیمی",topic:"نمونه ب",state:"blank",classificationSource:"report-label",classificationRef:"REF-2",difficulty:"نامشخص"}
      ];
      await importer.getByLabel("یا محتوای CSV / JSON").fill(JSON.stringify(rows));
      await importer.getByRole("checkbox",{name:/قاعده نمره‌دهی/}).check();
      await importer.getByRole("button",{name:"محاسبه و ساخت پیش‌نویس"}).click();
      const review=importer.getByRole("region",{name:"بازبینی فراداده"});
      await review.waitFor();assert.equal(await review.locator(".emi-row").count(),3);
      assert.match(await review.innerText(),/۲۲/);assert.match(await review.innerText(),/کلید یا فرم رسمی مستقلاً تأیید نشده/);
      assert.equal(reviewWrites,0);assert.equal(draftWrites,1);
      const submit=review.getByRole("button",{name:"بازبینی نهایی و ثبت کارنامه"});
      assert.equal(await submit.isDisabled(),true);
      await review.getByRole("checkbox",{name:/تعداد، وضعیت و منشأ ردیف‌ها/}).check();
      await page.screenshot({path:resolve(out,name+"-metadata-review.png"),fullPage:true,animations:"disabled"});
      await submit.click();const prompt=page.getByRole("dialog",{name:"ثبت نهایی کارنامهٔ واردشده"});await prompt.waitFor();await prompt.getByRole("button",{name:"انصراف",exact:true}).click();
      assert.equal(reviewWrites,0);
      await submit.click();await prompt.getByRole("button",{name:"تأیید و ثبت کارنامه",exact:true}).click();
      await importer.getByRole("status").filter({hasText:"کارنامه با منشأ واردشده ثبت شد"}).waitFor();
      assert.equal(reviewWrites,1);assert.equal(detailReads,0);assert.equal(await submit.count(),0);
      await exam.locator(".examSections").getByRole("button",{name:"کارنامه‌ها"}).click();
      await exam.locator(".studentExamResult").filter({hasText:"کارنامه دقیق ساختگی"}).waitFor();
      await page.screenshot({path:resolve(out,name+"-metadata-committed.png"),fullPage:true,animations:"disabled"});
    }else{
      assert.equal(await importer.count(),0);assert.equal(draftWrites,0);assert.equal(reviewWrites,0);
      await exam.locator(".examSections").getByRole("button",{name:"پاسخ‌نامه"}).click();
      await exam.locator(".examSheet").waitFor();
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);assert.equal(mutations,0);
    results.push({name,scenario,draftWrites,reviewWrites,detailReads,errors,unknown,mutations});
   }catch(e){results.push({name,scenario,error:String(e),errors,unknown,mutations});throw e;}
   finally{await context.close();}
  }
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2))}
console.log("Exam metadata browser fixture reviewed",JSON.stringify(results));
