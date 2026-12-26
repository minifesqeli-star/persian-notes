import {test} from "node:test";
import assert from "node:assert/strict";
import {blank,cell,parseDate,sessions,times} from "../plan";
import {knowledgeVersion,sources,validEventScope,EventScope} from "../studyKnowledge";
import {studyDraft,StudyRequest,stripStalePolicyMetadata,policyError} from "../studyPolicy";
const asOf=parseDate("1405/10/05");
const setup=()=>{const p=blank();p.weeksCount=1;p.startDate=asOf;p.parts=p.parts.slice(0,8);p.days=Object.fromEntries(Array.from({length:7},(_,d)=>[d,{start:"07:00",limit:8,gap:10,capacity:360}]));return p;};
const event=(date="1405/10/6",end?:string):EventScope=>({provider:"school",kind:"school",date,source:"برنامه تاییدشده مشاور",enrollmentConfirmed:true,topicScopeConfirmed:true,end,version:knowledgeVersion});
const prep=(e:EventScope):StudyRequest=>({subject:"زیست",topic:"مبحث تاییدشده",maxTests:30,studyMinutes:60,eventScope:e});
const analysis=(e:EventScope):StudyRequest=>({subject:"تحلیل آزمون",topic:"آزمون تاییدشده",maxTests:0,studyMinutes:180,examAnalysis:true,eventScope:e});
test("confirmed special Kanoon event only exact 4/11 Dey dates and official reference link, no implicit enrollment",()=>{
 const e:EventScope={...event("۱۴۰۵/۱۰/۱۱"),provider:"kanoon",kind:"special-school-mcq",source:sources.kanoonSpecial.url};
 assert.ok(validEventScope(e));assert.equal(validEventScope({...e,date:"1405/10/12"}),false);
 assert.equal(validEventScope({...e,source:"منبع جعلی"}),false);assert.equal(validEventScope({...e,enrollmentConfirmed:false} as unknown as EventScope),false);
 assert.throws(()=>studyDraft(setup(),[prep({...e,topicScopeConfirmed:false} as unknown as EventScope)],{kind:"week",day:0},"weak",0,{asOf}));
});
test("confirmed exam bounds prep by day before; explicit earlier deadline respected, past exam not fabricated",()=>{
 const p=setup(),r=studyDraft(p,[prep(event())],{kind:"week",day:0},"weak",0,{asOf});
 assert.ok(r.added>0);assert.ok(sessions(r.plan).every(x=>x.day===0));assert.equal(sessions(r.plan)[0].eventScope?.date,"1405/10/6");
 const past=studyDraft(p,[prep(event("1405/10/04"))],{kind:"week",day:0},"weak",0,{asOf});assert.equal(past.added,0);assert.ok(past.unplaced.length);
 const noTime=studyDraft(p,[prep(event())],{kind:"day",day:1},"weak",0,{asOf});assert.equal(noTime.added,0);
});
test("analysis never precedes confirmed event, unknown end defers to next day, known end permits only after actual end",()=>{
 const p=setup();
 const before=studyDraft(p,[analysis(event())],{kind:"day",day:0},"weak",0,{asOf});assert.equal(before.added,0);
 const unknown=studyDraft(p,[analysis(event())],{kind:"week",day:0},"weak",0,{asOf});const a=sessions(unknown.plan).find(x=>x.categoryId==="exam_analysis")!;assert.equal(a.day,2);assert.equal(a.duration,180);
 const known=studyDraft(p,[analysis(event("1405/10/6","12:00"))],{kind:"week",day:0},"weak",0,{asOf});const b=sessions(known.plan).find(x=>x.categoryId==="exam_analysis")!;assert.equal(b.day,1);assert.ok(times(known.plan,1)[b.part].start>=720);
 const q=setup();q.cells["1_0"]=cell.parse({subject:"آزمون",categoryId:"exam_time",duration:180,locked:true});
 const actual=studyDraft(q,[analysis(event("1405/10/6","08:00"))],{kind:"day",day:1},"weak",0,{asOf});
 const t=sessions(actual.plan).find(x=>x.categoryId==="exam_analysis")!;assert.equal(t.duration,180);assert.ok(times(actual.plan,1)[t.part].start>=times(actual.plan,1)[0].end);assert.deepEqual(actual.plan.cells["1_0"],q.cells["1_0"]);
});
test("confirmed exam day conservative no new tests, missing end never fabricates free windows; manual edit invalidates event confirmation",()=>{
 const p=setup();const r=studyDraft(p,[analysis(event("1405/10/6","10:00")),{subject:"فیزیک",topic:"مبحث دیگر",maxTests:30,studyMinutes:0}],{kind:"day",day:1},"strong",0,{asOf});
 assert.equal(r.days[0].tests,0);assert.ok(sessions(r.plan).some(t=>t.categoryId==="exam_analysis"));
 const next=structuredClone(r.plan),key=Object.keys(next.cells)[0];next.cells[key].topic="آزمون دیگر";stripStalePolicyMetadata(r.plan,next);assert.equal(next.cells[key].eventScope,undefined);
});
test("unknown own exam end cannot borrow unrelated registered slot or another event end",()=>{
 const p=setup();p.cells["1_0"]=cell.parse({subject:"آزمون دیگر",categoryId:"exam_time",duration:180,locked:true});
 const unknown=studyDraft(p,[analysis(event())],{kind:"day",day:1},"weak",0,{asOf});assert.equal(unknown.added,0);
 const multiple=studyDraft(p,[analysis(event("1405/10/6","10:00")),{...analysis({...event(),source:"رویداد دیگر"}),topic:"آزمون دیگر"}],{kind:"day",day:1},"weak",0,{asOf});assert.equal(multiple.added,0);
 const q=setup();q.cells["1_0"]=cell.parse({subject:"آزمون",categoryId:"exam_time",duration:180,eventScope:event(),locked:true});
 const linked=studyDraft(q,[analysis(event())],{kind:"day",day:1},"weak",0,{asOf});assert.equal(linked.added,1);
 assert.ok(times(linked.plan,1)[sessions(linked.plan).find(t=>t.categoryId==="exam_analysis")!.part].start>=times(linked.plan,1)[0].end);
});test("persisted confirmed event constrains later ordinary local requests and direct revised draft",()=>{
 const p=setup();p.cells["0_0"]=cell.parse({subject:"زیست",topic:"آمادگی قبلی",duration:60,categoryId:"textbook",eventScope:event("1405/10/6","10:00")});
 const ordinary=studyDraft(p,[{subject:"فیزیک",topic:"مبحث دیگر",maxTests:30,studyMinutes:0}],{kind:"day",day:1},"strong",0,{asOf});assert.equal(ordinary.added,0);
 const review=studyDraft(p,[{subject:"فیزیک",topic:"مرور",maxTests:0,studyMinutes:60}],{kind:"day",day:1},"strong",0,{asOf});
 const t=sessions(review.plan).find(x=>x.day===1)!;assert.ok(times(review.plan,1)[t.part].start>=600);
 const direct=structuredClone(p);direct.cells["1_0"]=cell.parse({subject:"فیزیک",topic:"مرور",duration:60,categoryId:"review_book"});
 assert.match(policyError(p,direct,0,{asOf}),/بعد از پایان/);
 p.cells["0_0"].eventScope=event();p.cells["1_0"]=cell.parse({subject:"آزمون دیگر",duration:60,categoryId:"exam_time"});
 const unknown=studyDraft(p,[{subject:"فارسی",topic:"مرور",maxTests:0,studyMinutes:60}],{kind:"day",day:1},"weak",0,{asOf});assert.equal(unknown.added,0);
 const reconfirm=studyDraft(p,[analysis(event("1405/10/6","10:00"))],{kind:"day",day:1},"weak",0,{asOf});assert.equal(reconfirm.added,1);
});