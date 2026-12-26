/** Synthetic bounded-workload benchmark. No live data, DB, network or SLA claim. */
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { score } from "../academic";
import { cell, blank, today, when, serial } from "../plan";
import { analyzeSaieExam, type SaieExamRecord } from "../api/saie/exam";
import { buildSaieStudentProfile,type SaieVersion,type SaieReport } from "../api/saie/student";
const asOf=new Date("2026-12-27T12:00:00Z");
const before=(days:number)=>new Date(asOf.getTime()-days*86400000).toISOString();
const current=serial(today(asOf));
const versions:SaieVersion[]=[],reports:SaieReport[]=[];
for(let w=0;w<100;w++){
 const p=blank("synthetic-student","دوازدهم تجربی","synthetic-coach");
 p.weeksCount=1;p.startDate=when(today(asOf),-7*(w+1));
 p.parts=Array.from({length:10},(_,i)=>({id:"part-"+i,duration:30}));
 const v={_id:"version-"+w,plan:p,at:before(7*(w+1)+1)};
 versions.push(v);
 for(let d=0;d<7;d++)for(let part=0;part<10;part++){
  const key=d+"_"+part,subject=["ریاضی","زیست‌شناسی","فیزیک","شیمی"][part%4],topic="مبحث مصنوعی "+(part+10*d);
  p.cells[key]=cell.parse({subject,topic,categoryId:part%3===0?"review_test":"edu_test",testCount:10});
  if(reports.length<1000)reports.push({version:v._id,key,subject,topic,done:true,minutes:25,tests:10,correct:8,wrong:2,mastery:3,note:"",at:before(w*7+1)});
 }
}
const exams:SaieExamRecord[]=Array.from({length:30},(_,j)=>{
 const items=Array.from({length:200},(_,i)=>({subject:["ریاضی","زیست‌شناسی","فیزیک","شیمی"][i%4],topic:"مبحث مصنوعی "+i,answer:1,difficulty:"نامشخص" as const}));
 return {_id:"exam-"+j,at:before(j+1),examDate:before(j+1).slice(0,10),title:"آزمون مصنوعی",source:"سایر",scoringRule:"four-choice-negative-third-v1",...score(items,items.map((_,i)=>i%5===0?0:i%3===0?2:1))};
});
const request={profile:{grade:"دوازدهم تجربی",dailyMinutes:300,weekly:35},versions,reports,exams,asOf,window:{fromSerial:current-31,toSerial:current-1}};
function run(){
 const p=buildSaieStudentProfile(request);
 const exam=analyzeSaieExam({result:exams[0],history:exams.slice(1)});
 assert.equal(p.history.totals.coveredDays,31);assert.equal(p.history.totals.plannedTasks,310);
 assert.equal(p.history.totals.reportedTasks,310);assert.equal(p.examSummary.records.length,30);
 assert.equal(exam.status,"ready");if(exam.status!=="ready")throw Error("synthetic exam unavailable");
 assert.equal(exam.questions.length,200);assert.equal(exam.history.comparisons.length,0);
 assert.ok(p.examSummary.records.every(r=>r.status==="ready"&&r.topics.length<=50&&r.topicSummaryTruncated));
 return {p,exam};
}
// Warmup outside measurements. One CI runner observation, not production load testing.
run();run();
const samples:number[]=[];
let profileBytes=0,selectedExamBytes=0;
for(let i=0;i<5;i++){
 const started=performance.now(),{p,exam}=run();
 const duration=performance.now()-started;samples.push(Math.round(duration*100)/100);
 profileBytes=Buffer.byteLength(JSON.stringify(p),"utf8");selectedExamBytes=Buffer.byteLength(JSON.stringify(exam),"utf8");
}
const sorted=[...samples].sort((a,b)=>a-b);
console.log(JSON.stringify({synthetic:true,warning:"Single runner observational benchmark; not a production SLA or real-student data.",node:process.version,platform:process.platform,arch:process.arch,versions:versions.length,reports:reports.length,windowDays:31,exams:exams.length,questionsPerExam:200,samplesMs:samples,medianMs:sorted[2],maxMs:sorted[4],profileJsonBytes:profileBytes,selectedExamJsonBytes:selectedExamBytes,checks:"bounded historical summaries, complete synthetic plan/report coverage, no cross-provider score comparison, no external calls"},null,2));
