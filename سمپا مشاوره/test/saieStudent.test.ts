import test from "node:test";
import assert from "node:assert/strict";
import { blank, cell, serial, today, when, type Plan } from "../plan";
import { score } from "../academic";
import { buildSaieStudentProfile,parseSaieGrade,type SaieReport,type SaieVersion } from "../api/saie/student";
const asOf=new Date("2026-12-27T12:00:00Z");
const before=(days:number)=>new Date(asOf.getTime()-days*86400000).toISOString();
const from=serial(today(asOf))-7;
function fixturePlan():Plan{
 const p=blank("PRIVATE_FIXTURE_STUDENT","دوازدهم تجربی","PRIVATE_FIXTURE_COACH");
 p.meta.notes="PRIVATE_FIXTURE_NOTE";
 p.startDate=when(today(asOf),-7);p.weeksCount=1;
 p.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30}];
 p.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"نمونه الف",categoryId:"review_book",testCount:10});
 p.cells["0_1"]=cell.parse({subject:"شیمی",topic:"نمونه ب",categoryId:"edu_test",testCount:15});
 p.cells["2_0"]=cell.parse({subject:"ریاضی",topic:"نمونه ج",categoryId:"textbook",testCount:0});
 return p;
}
const plan=fixturePlan(),version:SaieVersion={_id:"fixture-v",plan,at:before(8)};
const report=(key:string,subject:string,topic:string,override:Partial<SaieReport>={}):SaieReport=>({version:version._id,key,subject,topic,done:true,minutes:45,tests:10,correct:8,wrong:2,mastery:4,focus:5,note:"PRIVATE_FIXTURE_REPORT",reason:"PRIVATE_FIXTURE_REASON",at:before(3),...override});
const reports=[report("0_0","زیست‌شناسی","نمونه الف"),report("0_1","شیمی","نمونه ب",{done:false,minutes:15,tests:4,correct:null,wrong:null,mastery:0})];
const profile={grade:"دوازدهم تجربی",goal:"PRIVATE_FIXTURE_GOAL",level:"PRIVATE_FIXTURE_LEVEL",dailyMinutes:180,weekly:21,school:"PRIVATE_FIXTURE_SCHOOL",resources:"PRIVATE_FIXTURE_RESOURCE",subjects:[{subject:"زیست‌شناسی",rating:"متوسط" as const,strong:"PRIVATE_FIXTURE_STRONG",weak:"PRIVATE_FIXTURE_WEAK"}]};
test("SAIE profile nine grade/field combinations and explicit graduates",()=>{
 for(const [g,n] of [["دهم",10],["یازدهم",11],["دوازدهم",12],["فارغ‌التحصیل","graduate"]] as const){
  for(const [f,v] of [["تجربی","experimental"],["ریاضی","math"],["انسانی","humanities"]] as const){
    const r=parseSaieGrade(g+" "+f);assert.equal(r.grade,n);assert.equal(r.field,v);
  }
 }
 assert.equal(parseSaieGrade("پایه نامشخص").grade,null);
 assert.equal(parseSaieGrade("ریاضی و تجربی").field,null);
 assert.equal(parseSaieGrade("دوازدهم رياضي").field,"math");
});
test("SAIE profile uses recorded capacity only, reports conflicts rather than inventing time",()=>{
 const a=buildSaieStudentProfile({profile,versions:[],reports:[],asOf});
 assert.equal(a.capacity.weeklyUpperBoundMinutes,1260);assert.equal(a.capacity.actualCalendarVerified,false);
 const unknown=buildSaieStudentProfile({profile:{dailyMinutes:0,weekly:0},versions:[],reports:[],asOf});
 assert.equal(unknown.capacity.dailyMinutes,null);assert.equal(unknown.capacity.weeklyUpperBoundMinutes,null);
 assert.ok(unknown.limitations.includes("capacity-not-recorded"));
 const conflict=buildSaieStudentProfile({profile:{dailyMinutes:60,weekly:20},versions:[],reports:[],asOf});
 assert.equal(conflict.capacity.conflicting,true);assert.equal(conflict.capacity.weeklyUpperBoundMinutes,420);
});
test("SAIE partial history: known plan coverage, explicit unfinished, unreported distinct",()=>{
 const a=buildSaieStudentProfile({profile,versions:[version],reports,asOf});
 const t=a.history.totals;
 assert.deepEqual([a.history.window.fromSerial,a.history.window.toSerial,t.windowDays,t.coveredDays,t.plannedTasks,t.reportedTasks,t.done,t.explicitUnfinished,t.unreported],[from,from+6,7,7,3,2,1,1,1]);
 assert.equal(t.plannedMinutes,120);assert.equal(t.reportedMinutes,60);
 assert.equal(t.reportCoveragePct,66.7);assert.equal(t.completionAmongReportedPct,50);assert.equal(t.allPlannedCompletionPct,null);
 assert.equal(t.minutesComparable,false);assert.equal(t.reportedMinusPlannedMinutes,null);
 assert.equal(t.selfReportedTests,14);assert.equal(t.practiceAttempts,10);assert.equal(t.practiceAccuracyPct,80);
 assert.equal(t.practiceAnswerReportCount,1);
 assert.equal(a.topics.find(x=>x.subject==="زیست‌شناسی")?.lastReviewDay,from);
 assert.equal(a.topics.find(x=>x.subject==="زیست‌شناسی")?.latestSelfRatedMastery?.source,"student-reported");
 assert.equal(a.topics.find(x=>x.subject==="شیمی")?.latestSelfRatedMastery,null);
 assert.equal(a.academic.goalRecorded,true);assert.equal(a.academic.goal,null);
 assert.equal(a.subjects[0].weakNotePresent,true);
 assert.doesNotMatch(JSON.stringify(a),/PRIVATE_FIXTURE/);
 assert.equal(a.examSummary.status,"not-supplied");
});
test("SAIE observed zero is a report; complete coverage allows descriptive comparison",()=>{
 const a=buildSaieStudentProfile({profile,versions:[version],reports:[...reports,report("2_0","ریاضی","نمونه ج",{done:false,minutes:0,tests:0,correct:0,wrong:0,mastery:0})],asOf});
 const t=a.history.totals;
 assert.equal(t.unreported,0);assert.equal(t.explicitUnfinished,2);assert.equal(t.reportedMinutes,60);assert.equal(t.allPlannedCompletionPct,33.3);
 assert.equal(t.minutesComparable,true);assert.equal(t.reportedMinusPlannedMinutes,-60);
 const row=a.history.tasks.find(x=>x.subject==="ریاضی")!;assert.equal(row.reportState,"recorded");assert.equal(row.report?.minutes,0);
});
test("SAIE conflicting, invalid and future reports cannot be counted; no subject/topic guesses",()=>{
 const a=buildSaieStudentProfile({profile,versions:[version],reports:[
  reports[0],{...reports[0],minutes:100},
  {...reports[1],subject:"موضوع دیگر"},
  report("2_0","ریاضی","نمونه ج",{at:new Date(asOf.getTime()+1000)})
 ],asOf});
 assert.equal(a.history.totals.reportedTasks,0);assert.equal(a.history.totals.reportedMinutes,null);
 assert.equal(a.history.totals.conflictingReports,1);assert.equal(a.history.totals.invalidReports,1);assert.equal(a.history.totals.missingReports,1);
 assert.equal(a.history.integrity.reportDuplicate,1);assert.equal(a.history.integrity.futureReportsIgnored,1);
});
test("SAIE no retrospective plan on days before actual publishing",()=>{
 const a=buildSaieStudentProfile({profile,versions:[{...version,at:before(2)}],reports,asOf});
 assert.equal(a.history.totals.coveredDays,2);assert.equal(a.history.totals.plannedMinutes,null);assert.equal(a.history.totals.reportCoveragePct,null);
 assert.equal(a.history.totals.reportedTasks,0);assert.equal(a.history.totals.minutesComparable,false);
});
test("SAIE inherited report only if exact same scheduled cell and source publication",()=>{
 const original=fixturePlan();const changed=fixturePlan();
 const v1={_id:"fixture-v1",plan:original,at:before(8)};
 const v2:SaieVersion={_id:"fixture-v2",plan:changed,at:before(6),inherited:{"2_0":"fixture-v1"}};
 const inherited=report("2_0","ریاضی","نمونه ج",{version:v1._id,at:before(6.5)});
 const a=buildSaieStudentProfile({profile,versions:[v1,v2],reports:[inherited],asOf});
 assert.equal(a.history.tasks.find(t=>t.subject==="ریاضی")?.reportState,"inherited");
 const altered=structuredClone(changed);altered.cells["2_0"].topic="مبحث دیگر";
 const b=buildSaieStudentProfile({profile,versions:[v1,{...v2,plan:altered}],reports:[inherited],asOf});
 assert.equal(b.history.tasks.find(t=>t.subject==="ریاضی")?.reportState,"invalid");
 assert.equal(b.history.totals.reportedTasks,0);
});
test("SAIE missing subject/topic never invents syllabus but keeps plan time",()=>{
 const p=fixturePlan();p.cells["4_0"]=cell.parse({subject:"",topic:"",categoryId:"textbook"});
 const a=buildSaieStudentProfile({profile,versions:[{...version,plan:p}],reports,asOf});
 assert.equal(a.history.totals.plannedMinutes,165);assert.equal(a.history.totals.unknownLabelTasks,1);
 assert.equal(a.topics.length,3);
});
test("SAIE explicit window, bounded fallback, future exam exclusion and structured intent",()=>{
 const e={_id:"fixture-exam",at:before(1),title:"نمونه",...score([{subject:"ریاضی",topic:"نمونه",difficulty:"آسان",answer:1}],[1])};
 const a=buildSaieStudentProfile({profile,versions:[version],reports,asOf,window:{fromSerial:from,toSerial:from+2},exams:[e,{...e,_id:"future",at:new Date(asOf.getTime()+1000)}],goalSelection:{kind:"finals",reference:"reviewed-goal",source:"coach-reviewed"}});
 assert.equal(a.history.totals.windowDays,3);assert.equal(a.history.window.source,"explicit-window");
 assert.equal(a.academic.goal?.kind,"finals");assert.equal(a.examSummary.records.length,1);
 const b=buildSaieStudentProfile({profile,versions:[version],reports,asOf,window:{fromSerial:from-100,toSerial:from+20}});
 assert.equal(b.history.window.invalidRequest,true);assert.equal(b.history.totals.windowDays,7);
});

test("SAIE daily goals stay distinct from study minutes; no private goal text leaves profile",()=>{
 const p=fixturePlan(),goalId="11111111-1111-4111-8111-111111111111";
 p.goals={"0":[{id:goalId,text:"PRIVATE_FIXTURE_DAILY_GOAL"}]};
 const a=buildSaieStudentProfile({profile,versions:[{...version,plan:p}],reports:[...reports,report("0_g"+goalId,"هدف روزانه","PRIVATE_FIXTURE_DAILY_GOAL",{done:true,minutes:12,tests:0})],asOf});
 assert.equal(a.history.dailyGoals.plannedCount,1);assert.equal(a.history.dailyGoals.done,1);assert.equal(a.history.dailyGoals.allGoalsCompletionPct,100);
 assert.equal(a.history.totals.plannedTasks,3);assert.equal(a.history.totals.reportedMinutes,60);
 assert.equal(a.history.periods.length,1);
 assert.doesNotMatch(JSON.stringify(a),/PRIVATE_FIXTURE_DAILY_GOAL/);
});
test("SAIE structured academic target accepts only relevant metric and valid range",()=>{
 const p=buildSaieStudentProfile({profile,versions:[],reports:[],asOf,goalSelection:{kind:"finals",source:"student-reported",reference:"structured-fixture",rankTarget:4,finalScoreTarget:18}});
 assert.equal(p.academic.goal?.rankTarget,null);assert.equal(p.academic.goal?.finalScoreTarget,18);
 const q=buildSaieStudentProfile({profile,versions:[],reports:[],asOf,goalSelection:{kind:"both",source:"coach-reviewed",reference:"structured-fixture",rankTarget:-1,finalScoreTarget:22}});
 assert.equal(q.academic.goal?.rankTarget,null);assert.equal(q.academic.goal?.finalScoreTarget,null);
});

test("SAIE cache ignores non-overlapping versions and rejects duplicate version identity",()=>{
 const old=fixturePlan();old.startDate=when(today(asOf),-40);
 const a=buildSaieStudentProfile({profile,versions:[version,{_id:"old-version",plan:old,at:before(41)}],reports,asOf});
 assert.equal(a.history.integrity.versionsOutsideWindow,1);assert.equal(a.history.totals.coveredDays,7);
 const b=buildSaieStudentProfile({profile,versions:[version,{_id:version._id,plan:old,at:before(41)}],reports,asOf});
 assert.equal(b.history.integrity.versionDuplicate,1);assert.equal(b.history.totals.coveredDays,0);
});
