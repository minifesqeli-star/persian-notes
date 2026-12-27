import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {Plan,sessions,blank,parseDate} from "../plan";
import {studyDraft,subjectKey,StudyLevel,StudyRequest,StudyScope,policyError} from "../studyPolicy";
import {planningHistory} from "../studyHistory";
// Exact benchmark case export from verified C; do not generate or tune these inputs.
const fixtures=JSON.parse(readFileSync(new URL("./fixtures/dense-week-balance-exact.json",import.meta.url),"utf8"));
const stable=(v:any):string=>v===undefined?"null":v===null||typeof v!=="object"?JSON.stringify(v):Array.isArray(v)?"["+v.map(stable).join(",")+"]":"{"+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+":"+stable(v[k])).join(",")+"}";
const hash=(v:unknown)=>createHash("sha256").update(stable(v)).digest("hex");
for(const row of fixtures.exactRows){
 test("exact dense weekly witness "+row.id+" reaches target on five eligible days",{timeout:120000},()=>{
  const {plan,requests,capacity,options,history}=row.input;
  const original={id:row.id,seed:row.seed,profile:row.profile,scenario:row.scenario,plan,scope:row.scope,requests,capacity,options,expected:row.expected,history,quality:row.quality};
  assert.equal(hash(original),row.inputHash,"independent preregistered case must not change");
  const hints=planningHistory(requests,history.versions,history.reports,history.asOf,history.now);
  assert.deepEqual(hints.map(x=>x.status),row.hints.map((x:any)=>x.status));
  const before=structuredClone(plan) as Plan;
  const start=performance.now();
  const result=studyDraft(plan as Plan,requests.map((r:StudyRequest,i:number)=>({...r,historyPriority:hints[i]?.status==="unfinished"?2:0})),row.scope as StudyScope,row.profile.level as StudyLevel,capacity,options);
  assert.deepEqual(plan,before);assert.equal(policyError(before,result.plan,capacity,{...options,preserveExisting:true}),"");
  const entries=sessions(result.plan),w=row.quality.targetWitness;
  const days=result.days.filter(d=>d.tests>=w.minimumPerDay).length;
  console.log(row.id,"daily",JSON.stringify(result.days.map(d=>[d.day,d.tests,d.minutes])),"targetDays",days,"ms",Math.round(performance.now()-start));
  assert.ok(days>=w.days.length,"at least five eligible days meet the independently feasible minimum");
  assert.ok(w.days.every((d:number)=>result.days.find(x=>x.day===d)!.tests>=w.minimumPerDay),"all five preregistered witness days meet minimum");
  for(const mandatory of w.mandatoryPrep)assert.equal(entries.filter(t=>t.subject===mandatory.subject&&t.topic===mandatory.topic&&t.day<=mandatory.deadlineDay).reduce((n,t)=>n+t.duration,0),mandatory.minutes);
  for(const day of result.days){assert.ok(day.minutes<=day.capacity);const byCourse=new Map<string,number>();for(const t of entries.filter(t=>t.day===day.day&&t.tests>0)){const k=subjectKey(t.subject);byCourse.set(k,(byCourse.get(k)??0)+1);}assert.ok([...byCourse.values()].every(n=>n===1));}
  for(const r of requests){const actual=entries.filter(t=>t.subject===r.subject&&t.topic===r.topic);assert.ok(actual.reduce((n,t)=>n+t.tests,0)<=r.maxTests);assert.ok(actual.filter(t=>!t.tests).reduce((n,t)=>n+t.duration,0)<=r.studyMinutes);}
 });
}

test("test-only expiry reserves enough course stock in the actual due window, not all seven days",()=>{
 const asOf=parseDate("1405/10/05"),p=blank();p.weeksCount=1;p.startDate=asOf;p.parts=p.parts.slice(0,8);
 p.days=Object.fromEntries(Array.from({length:7},(_,d)=>[d,{start:"07:00",limit:8,gap:10,capacity:400}]));
 const requests:StudyRequest[]=[{subject:"زیست",topic:"بانک دارای مهلت",maxTests:120,studyMinutes:0,deadlineDay:1},{subject:"فیزیک",topic:"بانک بدون مهلت",maxTests:250,studyMinutes:0}];
 const r=studyDraft(p,requests,{kind:"week",day:0},"weak",0,{asOf});
 const entries=sessions(r.plan);const due=entries.filter(x=>x.subject==="زیست"&&x.day<=1);
 assert.equal(due.reduce((n,t)=>n+t.tests,0),120,JSON.stringify(entries.map(x=>[x.day,x.subject,x.tests])));
 assert.ok(due.some(t=>t.day===0&&t.tests>=45));assert.ok(r.days.every(x=>x.tests<=75&&x.minutes<=400));
 assert.equal(policyError(p,r.plan,0,{asOf,preserveExisting:true}),"");
});
