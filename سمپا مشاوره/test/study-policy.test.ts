import {test} from "node:test";
import assert from "node:assert/strict";
import {blank,cell,parseDate,serial,saturday,sessions,today,when} from "../plan";
import {studyDraft,subjectKey,testMinutes,policyError,dayTests,StudyRequest,weekRange} from "../studyPolicy";
import {propose,proposals} from "../suggestions";
import {applyProposal} from "../api/advisor";
const asOf=parseDate("1405/10/05");
const setup=(capacity=600)=>{
  const p=blank();p.weeksCount=1;p.startDate=asOf;p.parts=p.parts.slice(0,8);
  p.days=Object.fromEntries(Array.from({length:7},(_,d)=>[d,{start:"07:00",limit:8,gap:10,capacity}]));
  return p;
};
const req=(subject:string,maxTests:number,studyMinutes=0):StudyRequest=>({subject,topic:"مبحث مشخص",maxTests,studyMinutes});
const run=(p:ReturnType<typeof setup>,rs:StudyRequest[],kind:"part"|"day"|"week"="day",level:"weak"|"medium"|"strong"="strong",extra={})=>studyDraft(p,rs,{kind,day:0,part:0},level,0,{asOf,...extra});
test("canonical owner policy and aliases use minute/test multiples",()=>{
  assert.equal(subjectKey("زیست‌شناسی ۲"),"biology");
  assert.equal(subjectKey("زیست دهم"),"biology");
  assert.equal(subjectKey("ریاضی و آمار"),"math-statistics");
  assert.equal(subjectKey("حسابان"),"calculus");assert.equal(subjectKey("ریاضیات گسسته"),"discrete");
  assert.equal(testMinutes("هندسه",30),undefined);
  assert.deepEqual([testMinutes("زیست",45),testMinutes("فیزیک",30),testMinutes("شیمی",35),testMinutes("ریاضی",30)],[150,120,150,150]);
  assert.deepEqual([testMinutes("زیست",45,false),testMinutes("فیزیک",30,false),testMinutes("شیمی",35,false),testMinutes("ریاضی",30,false)],[120,90,120,120]);
  assert.equal(testMinutes("تاریخ",30),undefined);
});
test("weak 180m with 60m required teaching: 35 tests, 120m and below soft target",()=>{
  const p=setup(180),r=run(p,[req("زیست‌شناسی",45,60)],"day","weak");
  assert.deepEqual(sessions(r.plan).map(t=>[t.part,t.duration,t.tests]),[[0,60,0],[1,120,35]]);
  assert.equal(r.days[0].tests,35);assert.match(r.days[0].reason,/ظرفیت/);
  assert.equal(r.unplaced[0].tests,10);assert.deepEqual(p.cells,{});
});
test("all four canonical batches fit 570m; strong 600m scales within cap and one test part per subject",()=>{
  const p=setup(600),r=run(p,[req("زیست",45),req("فیزیک",30),req("شیمی",35),req("ریاضی",30)]);
  assert.equal(r.days[0].tests,140);assert.equal(r.days[0].minutes,570);
  const larger=run(p,[req("زیست",60),req("فیزیک",40),req("شیمی",45),req("ریاضی",40)]);
  assert.ok(larger.days[0].tests>=140&&larger.days[0].minutes<=600);
  assert.equal(new Set(sessions(larger.plan).map(t=>subjectKey(t.subject))).size,sessions(larger.plan).length);
});
test("part mode only fills selected empty part and week consumes bounded inventory",()=>{
  const p=setup(150),one=run(p,[req("زیست",45)],"part");
  assert.equal(one.added,1);assert.deepEqual(Object.keys(one.plan.cells),["0_0"]);
  const week=run(p,[req("زیست",90),req("شیمی",70)],"week");
  assert.equal(sessions(week.plan).reduce((a,t)=>a+t.tests,0),160);
  assert.ok(week.days.every(d=>d.minutes<=150));assert.equal(week.unplaced.length,0);
  assert.equal(week.days.length,7);assert.equal(when(p.startDate,0).caption.split(" ")[0],"شنبه");
});
test("finals-only and exam day never invent new tests; written prep wins scarce capacity",()=>{
  const p=setup(180),r=run(p,[req("زیست",45),{...req("فارسی",0,120),activity:"written"}],"day","medium",{mode:"hybrid"});
  assert.equal(sessions(r.plan).filter(t=>t.subject==="فارسی")[0].duration,120);
  assert.ok(r.days[0].tests<=15);
  const finals=run(p,[req("زیست",45,90)],"day","medium",{finalsOnly:true});
  assert.equal(finals.days[0].tests,0);assert.equal(finals.unplaced[0].tests,45);
});
test("exam 180 + full analysis 180 against capacity 300 reports deficit 60",()=>{
  const p=setup(300);p.cells["0_0"]=cell.parse({subject:"آزمون",categoryId:"exam_time",duration:180,locked:true});
  const result=run(p,[{subject:"تحلیل آزمون",topic:"آزمون مشخص",maxTests:0,studyMinutes:180,examAnalysis:true}]);
  assert.equal(result.added,0);assert.equal(result.unplaced[0].minutes,180);assert.match(result.unplaced[0].reason,/60/);
  assert.deepEqual(result.plan.cells,p.cells);
  p.days![0].capacity=360;const ok=run(p,[{subject:"تحلیل آزمون",topic:"آزمون مشخص",maxTests:0,studyMinutes:180,examAnalysis:true}]);
  assert.equal(ok.added,1);assert.equal(sessions(ok.plan).find(t=>t.categoryId==="exam_analysis")?.duration,180);
});
test("unknown capacity, zero parts, blocked/past days and unsupported rate never create tasks",()=>{
  const p=setup();delete p.days;
  assert.equal(run(p,[req("زیست",45)]).added,0);
  assert.match(run(p,[req("زیست",45)]).days[0].reason,/ظرفیت/);
  p.parts=[];assert.equal(studyDraft(p,[req("زیست",45)],{kind:"day",day:0},"weak",300,{asOf}).added,0);
  const q=setup();q.blocked=[0];assert.equal(run(q,[req("زیست",45)]).added,0);
  q.blocked=[];assert.equal(studyDraft(q,[req("زیست",45)],{kind:"day",day:0},"weak",300,{asOf:parseDate("1405/10/06")}).added,0);
  assert.throws(()=>run(q,[req("تاریخ",30)]));
  assert.throws(()=>run(q,[req("زیست",13)]));
  assert.throws(()=>run(q,[req("زیست",15,61)]));
});
test("locked, busy, fragmented and existing rest remain unchanged; unrelated historical issue allowed",()=>{
  const p=setup(300);p.cells["0_0"]=cell.parse({subject:"زیست",categoryId:"textbook",duration:60,locked:true});
  p.cells["0_2"]=cell.parse({subject:"زیست",categoryId:"review_test",testCount:"15",duration:60,locked:true});
  p.cells["0_3"]=cell.parse({categoryId:"rest",duration:30,locked:true});
  p.busy.push({day:0,start:"11:00",end:"12:00",kind:"کلاس"});
  const result=run(p,[req("زیست",45),req("فیزیک",10)]);
  for(const [k,v] of Object.entries(p.cells)) assert.deepEqual(result.plan.cells[k],v);
  assert.match(result.days[0].reason,/پراکنده/);assert.equal(dayTests(p,0),0);
  const q=setup(300);q.cells["6_0"]=cell.parse({subject:"شیمی",categoryId:"textbook",duration:360,locked:true});assert.equal(run(q,[req("زیست",10)]).added,1);
});
test("external proposal schema/validator rejects unrealistic numbers, scattered/third parts, unknown cap and protected changes",()=>{
  const p=setup();p.startDate=today();const item={op:"add" as const,key:"0_0",subject:"زیست",topic:"مبحث",tests:45,duration:45};
  assert.throws(()=>propose(p,[item],0),/زمان/);
  assert.throws(()=>proposals.parse([{...item,tests:43}]));
  assert.throws(()=>proposals.parse([{...item,duration:123}]));
  assert.throws(()=>propose(p,[{...item,duration:120,categoryId:"textbook"}],0),/غیرتستی/);
  const good=propose(p,[{...item,duration:120}],0);
  assert.equal(good.cells["0_0"].testCount,"45");
  const noCap=setup();noCap.startDate=today();delete noCap.days;
  assert.throws(()=>propose(noCap,[{...item,duration:120}],0),/ظرفیت/);
  assert.throws(()=>propose(good,[{...item,key:"0_2",tests:0,duration:60}],0));
  good.cells["0_0"].chain="review";
  assert.throws(()=>propose(good,[{op:"duration",key:"0_0",duration:150}],0));
  assert.throws(()=>applyProposal(p,JSON.stringify([{day:0,part:0,subject:"زیست",topic:"مبحث",tests:45,duration:45}])));
  assert.equal(applyProposal(p,JSON.stringify([{day:0,part:0,subject:"زیست",topic:"مبحث",tests:45,duration:120}])).cells["0_0"].duration,120);
});
test("legacy non-Saturday plan uses real Saturday–Friday range without altering stored startDate",()=>{
  const p=setup();p.startDate=parseDate("1405/10/04");
  assert.deepEqual(weekRange(p,0),{first:0,end:1});
  assert.deepEqual(weekRange(p,1),{first:1,end:7});
  const result=studyDraft(p,[req("زیست",45)],{kind:"week",day:1},"medium",0,{asOf});
  assert.equal(serial(result.plan.startDate),serial(p.startDate));assert.ok(result.days.every(d=>d.day>=1&&d.day<=6));
});
test("absolute clock and fixed locked session reject plan that shifts it even when daily cap fits",()=>{
  const p=setup(600);p.cells["0_1"]=cell.parse({subject:"شیمی",categoryId:"textbook",duration:60,locked:true});
  const result=run(p,[req("زیست",45)],"part");
  assert.equal(result.added,0);assert.deepEqual(result.plan.cells,p.cells);
  p.cells["0_1"].fixed="10:00";const ok=run(p,[req("زیست",45)],"part");
  // 07:00–09:30 respects fixed 10:00.
  assert.equal(ok.added,1);
});
test("coach-approved source and deadline are preserved; never schedule past deadline",()=>{
  const p=setup(150);p.blocked=[0];
  const r=run(p,[{...req("زیست",45),source:"جزوه مورد تایید مشاور",deadlineDay:0}],"week");
  assert.equal(r.added,0);assert.match(r.unplaced[0].reason,/مهلت/);
  const ok=run(p,[{...req("زیست",45),source:"جزوه مورد تایید مشاور",deadlineDay:1}],"week");
  assert.equal(sessions(ok.plan)[0].day,1);assert.equal(sessions(ok.plan)[0].source,"جزوه مورد تایید مشاور");
});test("written finals is explicit non-test activity and separate from review/test",()=>{
 const p=setup(180),r=run(p,[{...req("فارسی",0,90),activity:"written"},req("زیست",45)],"day","medium");
 const written=sessions(r.plan).find(t=>t.exercise==="تمرین تشریحی نهایی");assert.equal(written?.tests,0);assert.equal(written?.duration,90);assert.equal(r.days[0].tests,25);
 assert.throws(()=>run(p,[{...req("زیست",15,60),activity:"written"}]));
});test("mixed legacy text goals are not silently ignored and invalid part is explicit",()=>{
  const p=setup();p.goals={0:[{id:"fake",text:"مطالعه قبلی"}]};
  const result=run(p,[req("زیست",45)]);assert.equal(result.added,0);assert.match(result.days[0].reason,/اهداف متنی/);
  assert.throws(()=>studyDraft(p,[req("زیست",45)],{kind:"part",day:0,part:13},"weak",0,{asOf}));
});
test("analysis after registered test is prioritized over optional study",()=>{
 const p=setup(360);p.cells["0_0"]=cell.parse({subject:"آزمون",categoryId:"exam_time",duration:180,locked:true});
 const r=run(p,[req("فارسی",0,180),{subject:"تحلیل آزمون",topic:"آزمون ثبت‌شده",maxTests:0,studyMinutes:180,examAnalysis:true}]);
 const analysis=sessions(r.plan).find(t=>t.categoryId==="exam_analysis");
 assert.equal(analysis?.duration,180);assert.equal(analysis?.part,1);assert.equal(r.unplaced.find(t=>t.subject==="فارسی")?.minutes,180);
});test("urgent deadline wins over longer optional study when only one slot",()=>{
 const p=setup(180);p.parts=p.parts.slice(0,1);p.days![0].limit=1;
 const r=run(p,[req("شیمی",0,120),{...req("فارسی",0,60),activity:"written",deadlineDay:0}],"day","medium");
 assert.equal(sessions(r.plan)[0].subject,"فارسی");
 assert.throws(()=>studyDraft(p,[{...req("فارسی",0,60),activity:"written"}],{kind:"day",day:0},"weak",0,{asOf,mode:"konkur"}));
});
test("bounded multi-day inventory search stays feasible (12 rows; no artificial filling)",{timeout:30000},()=>{
 const p=setup(360);const requested=Array.from({length:12},(_,i)=>({...req(["زیست","شیمی","فیزیک","ریاضی"][i%4],25,30),topic:"مبحث "+i}));
 const r=run(p,requested,"week","strong");
 assert.ok(r.days.every(d=>d.minutes<=360));
 assert.ok(sessions(r.plan).reduce((n,t)=>n+t.tests,0)<=300);
 assert.ok(r.added>0);
});test("duplicate source topic inventory is rejected rather than doubled",()=>{
 const p=setup();
 assert.throws(()=>run(p,[req("زیست",45),req("زیست‌شناسی",45)]),/تکراری/);
});test("capacity-reserving alternatives preserve multiple required study rows",()=>{
 const p=setup(180);
 const r=run(p,[req("زیست",45,30),req("فارسی",0,90)],"day","medium");
 assert.ok(sessions(r.plan).some(t=>t.subject==="فارسی"&&t.duration===90));
 assert.ok(sessions(r.plan).some(t=>t.subject==="زیست"&&t.tests===0&&t.duration===30));
 assert.ok(r.days[0].minutes<=180);
});
test("global template overflow never appears as an applicable suggestion",()=>{
 const p=setup(180);p.parts[7].duration=360;p.eveningStart="22:00";
 const r=run(p,[req("زیست",45)]);assert.equal(r.added,0);assert.ok(r.blocking);
});