import {test} from "node:test";
import assert from "node:assert/strict";
import {blank,cell,parseDate,sessions,schema} from "../plan";
import {bookMemberships,knowledgeVersion,policyVersion,profileContext,validScope,SourceScope} from "../studyKnowledge";
import {planningHistory} from "../studyHistory";
import {StudyRequest,studyDraft,testMinutes,stripStalePolicyMetadata} from "../studyPolicy";
const asOf=parseDate("1405/10/05"),past=parseDate("1405/10/04"),now=Date.parse("2026-12-26T12:00:00Z");
const base=()=>{const p=blank();p.weeksCount=1;p.startDate=past;p.parts=p.parts.slice(0,4);p.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مبحث سابقه",source:"کتاب مشاور",duration:60,categoryId:"edu_test",testCount:"15"});return p;};
const req:StudyRequest={subject:"زیست",topic:"مبحث سابقه",source:"کتاب مشاور",maxTests:15,studyMinutes:0};
const version={_id:"v1",at:"2026-12-24T18:00:00Z",plan:base()};
const report={version:"v1",key:"0_0",at:"2026-12-25T10:00:00Z",subject:"زیست",topic:"مبحث سابقه",done:false,minutes:20,tests:5,correct:3,wrong:1};
test("active owner-approved provisional registry 50 memberships / 46 unique books, exact year scope edition, profile unknown",()=>{
 assert.equal(bookMemberships.length,50);assert.equal(new Set(bookMemberships.map(b=>b.bookCode)).size,46);
 const book=bookMemberships.find(b=>b.bookCode===110216)!;assert.equal(book.field,"experimental");assert.equal(book.grade,10);assert.equal(book.edition,1403);assert.equal(book.title,"زیست‌شناسی۱");
 const scope={...book,confirmed:true,version:knowledgeVersion,status:"owner-approved-provisional"} as SourceScope;
 assert.ok(validScope(scope));assert.equal(validScope({...scope,edition:1404}),false);assert.equal(validScope({...scope,field:"math"}),false);
 assert.equal(validScope({...scope,confirmed:false} as unknown as SourceScope),false);
 assert.deepEqual(profileContext({grade:"دوازدهم تجربی",level:"average",goal:"balanced"}),{grade:12,field:"experimental",level:"medium",goal:"hybrid"});
 assert.equal(profileContext({grade:"یازدهم ریاضی"}).grade,11);assert.equal(profileContext({level:"",goal:"پزشکی"}).level,null);
 assert.equal(profileContext({grade:"دهم/یازدهم",field:"ریاضی و تجربی"}).grade,null);assert.equal(profileContext({grade:"دهم/یازدهم",field:"ریاضی و تجربی"}).field,null);
 assert.equal(profileContext({grade:"دوازدهم فارغ‌التحصیل تجربی",field:"ریاضی"}).grade,null);assert.equal(profileContext({grade:"دوازدهم فارغ‌التحصیل تجربی",field:"ریاضی"}).field,null);
});
test("history recognizes explicit incomplete and zero, but never substitutes an absent report",()=>{
 const a=planningHistory([req],[version],[report],asOf,now)[0];assert.equal(a.status,"unfinished");assert.equal(a.remainingMinutes,40);assert.equal(a.remainingTests,10);
 const zero=planningHistory([req],[version],[{...report,minutes:0,tests:0,correct:0,wrong:0}],asOf,now)[0];assert.equal(zero.status,"unfinished");assert.equal(zero.priorMinutes,0);assert.equal(zero.remainingMinutes,60);
 assert.equal(planningHistory([req],[version],[],asOf,now)[0].status,"unknown");
 assert.equal(planningHistory([{...req,source:"منبع دیگر"}],[version],[report],asOf,now)[0].status,"no-match");
 assert.equal(planningHistory([{...req,source:""}],[version],[report],asOf,now)[0].status,"unknown");
 assert.equal(planningHistory([req],[version],[{...report,done:true}],asOf,now)[0].status,"completed");
});
test("effective historical versions and exact inherited report only; conflicting invalid and changed data unknown",()=>{
 const newer={...version,_id:"v2",at:"2026-12-24T22:00:00Z",inherited:{"0_0":"v1"}};
 assert.equal(planningHistory([req],[version,newer],[report],asOf,now)[0].status,"unfinished");
 assert.equal(planningHistory([req],[version,newer],[report,{...report,version:"v2",done:true}],asOf,now)[0].status,"unknown");
 const changed={...newer,plan:structuredClone(newer.plan)};changed.plan.cells["0_0"].duration=90;
 assert.equal(planningHistory([req],[version,changed],[report],asOf,now)[0].status,"unknown");
 assert.equal(planningHistory([req],[{...version,at:"2026-12-26T02:00:00Z"}],[report],asOf,now)[0].status,"no-match");
 assert.equal(planningHistory([req],[version],[{...report,subject:"فیزیک"}],asOf,now)[0].status,"unknown");
 assert.equal(planningHistory([req],[version],[{...report,tests:2,correct:3,wrong:1}],asOf,now)[0].status,"unknown");
 const v={...version,plan:structuredClone(version.plan)};v.plan.cells["0_1"]=cell.parse({...v.plan.cells["0_0"],duration:90});
 assert.equal(planningHistory([req],[v],[report,{...report,key:"0_1",minutes:35,tests:7}],asOf,now)[0].status,"unknown");
 assert.equal(planningHistory([req],[version],[{...report,subject:null} as unknown as typeof report],asOf,now)[0].status,"unknown");
});
test("historical incomplete hint wins scarce otherwise equal slots but never raises study capacity or invents inventory",()=>{
 const p=blank();p.weeksCount=1;p.startDate=asOf;p.parts=p.parts.slice(0,1);p.days={0:{start:"08:00",limit:1,capacity:90,gap:10}};
 const hint=planningHistory([req],[version],[report],asOf,now)[0];
 const r=studyDraft(p,[{subject:"فیزیک",topic:"مبحث دیگر",maxTests:20,studyMinutes:0},{...req,historyPriority:hint.status==="unfinished"?2:0}],{kind:"part",day:0,part:0},"weak",0,{asOf});
 assert.equal(sessions(r.plan)[0].subject,"زیست");assert.ok(r.days[0].minutes<=90);assert.equal(sessions(r.plan)[0].tests,15);
 p.days![0].capacity=180;const study=studyDraft(p,[{subject:"فارسی",topic:"مبحث دیگر",maxTests:0,studyMinutes:120},{...req,maxTests:0,studyMinutes:60,historyPriority:2}],{kind:"part",day:0,part:0},"weak",0,{asOf});assert.equal(sessions(study.plan)[0].subject,"زیست");
});
test("coach-confirmed custom unsupported-course rate, scoped 1406 book reference, bounded test cap; no fake known default",()=>{
 const p=blank();p.weeksCount=1;p.startDate=asOf;p.parts=p.parts.slice(0,4);p.days={0:{start:"08:00",limit:4,capacity:180,gap:10}};
 const b=bookMemberships.find(x=>x.bookCode===110213)!;const scope={...b,confirmed:true,version:knowledgeVersion,status:"owner-approved-provisional"} as SourceScope;
 const coachRate={minutesPer5:30,source:"زمان مشاهده‌شده نمونه مشاور",confirmed:true as const,version:policyVersion};
 assert.equal(testMinutes("هندسه",10),undefined);assert.equal(testMinutes("هندسه",10,true,coachRate),60);
 const q=studyDraft(p,[{subject:"هندسه",topic:"مبحث تاییدشده",maxTests:20,studyMinutes:0,scopeSource:scope,coachRate}],{kind:"day",day:0},"medium",0,{asOf,testCap:10});
 assert.deepEqual(q.days[0].target,[10,10]);assert.equal(q.days[0].tests,10);assert.equal(q.days[0].minutes,60);assert.deepEqual(sessions(q.plan)[0].scopeSource,scope);
 assert.equal(sessions(q.plan)[0].coachRate?.source,coachRate.source);
 assert.throws(()=>studyDraft(p,[{subject:"زیست",topic:"مبحث",maxTests:15,studyMinutes:0,scopeSource:scope}],{kind:"day",day:0},"medium",0,{asOf}));
 assert.throws(()=>studyDraft(p,[{subject:"هندسه",topic:"مبحث",maxTests:15,studyMinutes:0,scopeSource:{...scope,edition:1405},coachRate}],{kind:"day",day:0},"medium",0,{asOf}));
 assert.throws(()=>studyDraft(p,[{subject:"هندسه",topic:"مبحث",maxTests:15,studyMinutes:0}],{kind:"day",day:0},"medium",0,{asOf}));
});
test("old knowledge versions stay readable; manual identity edits and copies cannot carry stale approvals",()=>{
 const p=blank();const book=bookMemberships.find(x=>x.bookCode===110213)!;
 p.cells["0_0"]=cell.parse({subject:"هندسه",topic:"مبحث",categoryId:"edu_test",testCount:"10",duration:60,scopeSource:{...book,confirmed:true,version:"historic-knowledge-v0",status:"owner-approved-provisional"},coachRate:{minutesPer5:30,source:"مشاهده قبلی",confirmed:true,version:"historic-rate-v0"}});
 assert.equal(schema.parse(p).cells["0_0"].scopeSource?.version,"historic-knowledge-v0");
 const next=structuredClone(p);next.cells["0_1"]={...next.cells["0_0"]};next.cells["0_0"].subject="زیست";
 stripStalePolicyMetadata(p,next);assert.equal(next.cells["0_0"].scopeSource,undefined);assert.equal(next.cells["0_1"].coachRate,undefined);
 const untouched=structuredClone(p);untouched.cells["0_0"].locked=true;stripStalePolicyMetadata(p,untouched);assert.equal(untouched.cells["0_0"].coachRate?.version,"historic-rate-v0");
});
test("structured history is not matched with an unscoped request even with same label",()=>{
 const v={...version,plan:structuredClone(version.plan)};const book=bookMemberships.find(x=>x.bookCode===110216)!;
 v.plan.cells["0_0"].scopeSource={...book,confirmed:true,version:knowledgeVersion,status:"owner-approved-provisional"};
 assert.equal(planningHistory([req],[v],[report],asOf,now)[0].status,"no-match");
});
