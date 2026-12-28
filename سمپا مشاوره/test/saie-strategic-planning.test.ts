import test from "node:test";
import assert from "node:assert/strict";
import {newWeek,cell,serial,when,times,today,type Plan} from "../plan";
import {scopeSlots,validateScopedPlanBatch,calendarScopeWeeks} from "../plannerScope";
import {loadDay} from "../scheduling";
import {buildStrategicPlan,validateStrategicBatch,strategicTopicsFromPersonalContext,strategicAdaptationFromHistory,STRATEGIC_POLICY,type StrategicTopic,type StrategicPlanningInput,type StrategicProfile} from "../saie/strategicPlanning";
import {score,type Result} from "../academic";
import {SCORE_RULE} from "../examEvidence";
import type {PersonalContext} from "../personalPlanSuggestion";
import type {Report,Version} from "../src/types";

/* Every topic/goal/date in this file is an explicitly synthetic QA fixture.
 * They are NOT claims about the ministry curriculum or an actual exam. */
const source={kind:"verified" as const,ref:"synthetic fixture only",version:"synthetic-v1"};
const mastery=[{topicId:"synthetic-precondition",source:"synthetic reviewed mastery",reviewed:true as const}];
function plan():Plan{
 const p=newWeek("نمونهٔ مصنوعی","پایه مصنوعی","مشاور نمونه");
 p.parts=[{id:"synthetic-a",duration:30},{id:"synthetic-b",duration:30},{id:"synthetic-c",duration:30}];
 p.morningStart="08:00";p.breakMinutes=10;p.blocked=[2];
 p.cells["0_0"]=cell.parse({subject:"ترکیب مصنوعی",topic:"خانه قفل",locked:true,duration:30,categoryId:"textbook"});
 p.cells["1_0"]=cell.parse({subject:"",topic:"استراحت",categoryId:"rest",duration:30});
 return p;
}
function topic(id:string,patch:Partial<StrategicTopic>={}):StrategicTopic{
 return {id,topicId:"synthetic:"+id,subject:"درس مصنوعی",topic:"مبحث مصنوعی "+id,source,action:"review",effort:{minutes:30,tests:0,source:"verified"},required:[],...patch};
}
const profile:StrategicProfile={grade:12,field:"experimental",level:"average",goal:"balanced"};
function input(p=plan(),topics:StrategicTopic[]=[topic("one")]):StrategicPlanningInput{
 return {plan:p,scope:{kind:"week",day:0,part:0},fromDay:0,dailyCapacityMinutes:100,weeklyCapacityHours:8,profile,topics,mastery};
}
function verify(i:StrategicPlanningInput,r=buildStrategicPlan(i)){
 assert.equal(r.mode,"local");
 assert.equal(r.version,STRATEGIC_POLICY.version);
 assert.equal(r.items.length,r.evidence.length);assert.equal(r.items.length,r.indices.length);assert.equal(r.items.length,r.outcomes.length);assert(r.search.attempts<=r.search.limit);
 assert.equal(new Set(r.items.map(t=>t.key)).size,r.items.length);
 for(const [k,v] of Object.entries(i.plan.cells))assert.deepEqual(r.plan.cells[k],v);
 const slots=scopeSlots(i.plan,i.scope,i.fromDay);
 for(const a of r.items){assert.equal(a.op,"add");assert(slots.some(s=>s.key===a.key));}
 for(const d of r.capacity){if(d.cap!==null)assert(d.after<=Math.max(d.before,d.cap));}
 if(i.weeklyCapacityHours>0){
   for(const week of calendarScopeWeeks(i.plan)){const after=week.days.reduce((n,d)=>n+loadDay(r.plan,d),0),before=week.days.reduce((n,d)=>n+loadDay(i.plan,d),0);assert(after<=Math.max(before,i.weeklyCapacityHours*60));}
 }
 if(r.items.length)assert.deepEqual(validateScopedPlanBatch(i.plan,i.scope,i.fromDay,r.items,i.dailyCapacityMinutes,i.weeklyCapacityHours),r.plan);
 assert.deepEqual(buildStrategicPlan(i),r); // deterministic and no network/random
 return r;
}
for(const grade of [10,11,12] as const)for(const field of ["experimental","math","humanities"] as const)for(const level of ["weak","average","strong"] as const)for(const goal of ["konkur","finals"] as const){
 test("SAIE synthetic "+grade+" "+field+" "+level+" "+goal,()=>{
  const p=plan(),start=serial(p.startDate);
  const scope=input(p,[
    topic("konkur",{grade,field,action:"test",effort:{minutes:30,tests:10,source:"verified"},goalTags:["konkur"],deadlineDay:start+5,deadlineSource:"synthetic exam scope"}),
    topic("finals",{grade,field,action:"written",goalTags:["finals"],deadlineDay:start+5,deadlineSource:"synthetic final scope"}),
    topic("review",{grade,field,lastReviewDay:start-4,reviewSource:"synthetic actual study date"}),
    topic("catchup",{grade,field,action:"catchup",required:["synthetic-precondition"]}),
    topic("unknown-effort",{grade,field,effort:undefined}),
    topic("not-mastered",{grade,field,required:["not-yet-mastered"]}),
  ]);scope.profile={grade,field,level,goal};const copy=structuredClone(scope);
  const r=verify(scope);assert.deepEqual(scope,copy);
  assert.equal(r.items.length,4);assert(r.unplaced.some(x=>x.id==="unknown-effort"&&x.code==="missing-effort"));
  assert(r.unplaced.some(x=>x.id==="not-mastered"&&x.code==="prerequisite"));
  const matching=r.priorities.find(x=>x.id===goal)!,opposite=r.priorities.find(x=>x.id===(goal==="konkur"?"finals":"konkur"))!;
  assert(matching.score>opposite.score);assert(matching.reasons.some(x=>x.code==="goal"));
  assert(r.evidence.every(t=>t.grade===grade&&t.field===field&&t.source.version==="synthetic-v1"));
  assert(!r.items.some(i=>i.key.startsWith("2_")));assert(r.items.every(a=>a.op==="add"&&a.duration===30));
 });
}
test("SAIE part/day/week scope, week starts Saturday even with legacy partial plan",()=>{
 const p=plan();p.startDate=when(p.startDate,3);p.weeksCount=2;
 const list=Array.from({length:8},(_,i)=>topic("part-"+i));
 const i=input(p,list);i.scope={kind:"part",day:3,part:1};
 assert.deepEqual(verify(i).items.map(x=>x.key),["3_1"]);
 i.scope={kind:"day",day:3,part:0};assert(verify(i).items.every(x=>x.key.startsWith("3_")));
 i.scope={kind:"week",day:3,part:0};const valid=calendarScopeWeeks(p).find(x=>x.days.includes(3))!.days;
 assert(verify(i).items.every(x=>valid.includes(Number(x.key.split("_")[0]))));
});
test("SAIE no availability, unknown capacity and explicit closed day cannot place",()=>{
 const p=plan(),i=input(p);i.dailyCapacityMinutes=0;i.weeklyCapacityHours=0;
 assert.equal(verify(i).items.length,0);
 i.dailyCapacityMinutes=120;i.availability=Array.from({length:7},(_,day)=>({day,windows:[]}));
 assert.equal(verify(i).items.length,0);
 i.availability=[{day:5,windows:[{start:500,end:400}]}];assert.equal(verify(i).items.length,0);
});
test("SAIE real clock windows preserve rest and existing locked times",()=>{
 const p=plan(),i=input(p,[topic("window-a"),topic("window-b")]);i.scope={kind:"day",day:0,part:0};
 i.availability=[{day:0,windows:[{start:520,end:550}]}];
 const r=verify(i);assert.deepEqual(r.items.map(t=>t.key),["0_1"]);
 assert.deepEqual(times(p,0)[0],times(r.plan,0)[0]);assert.deepEqual(r.plan.cells["0_0"],p.cells["0_0"]);
});
test("SAIE due date and spacing are not guessed; repeated reviews respect known dates",()=>{
 const p=plan(),start=serial(p.startDate),i=input(p,[
  topic("late",{deadlineDay:start-1,deadlineSource:"synthetic"}),
  topic("too-soon",{lastReviewDay:start,reviewSource:"recorded"}),
  topic("unverified-deadline",{deadlineDay:start-1}),
 ]);
 i.scope={kind:"day",day:0,part:0};const r=verify(i);
 assert(r.unplaced.some(x=>x.id==="late"&&x.code==="deadline"));
 assert(r.unplaced.some(x=>x.id==="too-soon"&&x.code==="spacing"));
 assert(r.priorities.find(x=>x.id==="unverified-deadline")!.notes.some(x=>x.includes("مهلت")));
 assert(r.evidence.some(x=>x.id==="unverified-deadline"));
});
test("SAIE prerequisite cycle, wrong field and future grade blocked; graduate supported",()=>{
 const i=input(plan(),[
  topic("a",{required:["synthetic:b"]}),topic("b",{required:["synthetic:a"]}),
  topic("wrong-field",{field:"humanities"}),topic("future-grade",{grade:12}),
  topic("unknown-graph",{required:undefined,topicId:undefined})]);
 i.profile={...profile,grade:10};const r=verify(i);
 assert(r.unplaced.some(x=>x.id==="a"&&x.code==="prerequisite"));
 assert(r.unplaced.some(x=>x.id==="b"&&x.code==="prerequisite"));
 assert(r.unplaced.some(x=>x.id==="wrong-field"&&x.code==="mismatch"));
 assert(r.unplaced.some(x=>x.id==="future-grade"&&x.code==="mismatch"));
 assert(r.priorities.find(x=>x.id==="unknown-graph")!.notes.some(x=>x.includes("شناسه")));
 i.profile={...profile,grade:"graduate"};assert(verify(i).evidence.some(x=>x.id==="future-grade"));
});
test("SAIE prerequisite only explicitly reviewed mastery, not planned activity or self-reported done",()=>{
 const i=input(plan(),[
  topic("base",{action:"learn",topicId:"prereq",mastered:true,masteryRef:"self-report",source:{kind:"reported",ref:"synthetic report"},effort:{minutes:30,tests:0,source:"reported"}}),
  topic("dependent",{required:["prereq"]})
 ]);i.mastery=[];
 assert(verify(i).unplaced.some(x=>x.id==="dependent"&&x.code==="prerequisite"));
 i.mastery=[{topicId:"prereq",reviewed:true,source:"coach recorded mastery"}];
 assert(verify(i).evidence.some(x=>x.id==="dependent"));
});
test("SAIE small/invalid exam sample and unconfirmed deadlines never add score; competition is bounded",()=>{
 const p=plan(),i=input(p,[
  topic("small",{exam:{wrong:4,blank:0,total:4,source:"synthetic",verified:true}}),
  topic("valid",{exam:{wrong:5,blank:2,total:10,source:"synthetic",verified:true}}),
  topic("invalid",{exam:{wrong:6,blank:2,total:7,source:"synthetic",verified:true}}),
  topic("aggregate",{exam:{errors:6,total:10,source:"synthetic combined count",verified:true}})
 ]);
 i.profile={...profile,goal:"konkur",competitiveTarget:true};const r=verify(i);
 assert(!r.priorities.find(x=>x.id==="small")!.reasons.some(x=>x.code==="exam"||x.code==="competition"));
 assert(r.priorities.find(x=>x.id==="valid")!.reasons.some(x=>x.code==="competition"));
 assert(r.priorities.find(x=>x.id==="aggregate")!.reasons.some(x=>x.code==="exam"));
 assert(r.unplaced.some(x=>x.id==="invalid"&&x.code==="invalid"));
 i.profile={...i.profile,goal:"finals"};assert(verify(i).priorities.every(x=>!x.reasons.some(y=>y.code==="competition")));
});
test("SAIE report-derived reserve only matched sample; good performance never auto-increases cap",()=>{
 const i=input(plan(),Array.from({length:12},(_,k)=>topic("adapt-"+k,{effort:{minutes:30,tests:0,source:"verified"}})));
 i.weeklyCapacityHours=3;i.adaptation={sample:6,plannedMinutes:180,actualMinutes:60,completed:2,source:"synthetic matched report pairs"};
 const r=verify(i);assert.equal(r.adaptation.status,"reserve");assert(r.capacity.some(x=>x.reserved>0));
 assert(r.items.length<verify({...i,adaptation:undefined}).items.length);
 const sparse=verify({...i,adaptation:{sample:2,plannedMinutes:60,actualMinutes:0,completed:0,source:"synthetic pairs"}});
 assert.equal(sparse.adaptation.status,"insufficient");assert.equal(sparse.adaptation.reserveRatio,0);
 const good=verify({...i,adaptation:{sample:6,plannedMinutes:180,actualMinutes:180,completed:6,source:"synthetic pairs"}});
 assert.equal(good.adaptation.status,"maintain");assert.equal(good.adaptation.reserveRatio,0);
});
test("SAIE phase/version and policy provenance change score but not capacity",()=>{
 const p=plan(),i=input(p,[topic("learn",{action:"learn"}),topic("written",{action:"written"})]);
 i.phase={id:"finals-prep",source:"synthetic coach review",version:"synthetic-v1",priorityActivityTypes:["written"]};
 const r=verify(i);assert(r.priorities.find(x=>x.id==="written")!.reasons.some(x=>x.code==="phase"));
 const conf={...STRATEGIC_POLICY,version:"synthetic-policy-v2",weights:{...STRATEGIC_POLICY.weights,phase:0}};
 const alternate=buildStrategicPlan({...i,config:conf});assert.equal(alternate.version,"synthetic-policy-v2");assert(!alternate.priorities.some(x=>x.reasons.some(y=>y.code==="phase")));
 const invalid=verify({...i,config:{...conf,reserveRatio:1}});assert(invalid.warnings.some(x=>x.includes("تنظیمات")));
});
test("SAIE no duplicate IDs, no unknown effort/verified provenance, no overwriting user work",()=>{
 const i=input(plan(),[
  topic("dup"),topic("dup"),topic("unversioned",{source:{kind:"verified",ref:"not versioned"}}),
  topic("no-effort",{effort:undefined}),topic("mixed-effort",{effort:{minutes:25,tests:0,source:"coach"}}),
  topic("written-with-tests",{action:"written",effort:{minutes:30,tests:5,source:"verified"}}),
 ]);
 const r=verify(i);assert.equal(r.items.length,1);assert.equal(r.unplaced.length,5);
});
test("SAIE report adapter preserves exact combined errors, quantities, missing effort and no official IDs",()=>{
 const context={candidates:[{id:"recorded-1",subject:"درس نمونه",topic:"مبحث نمونه",kind:"unfinished",task:{subject:"درس نمونه",topic:"مبحث نمونه",minutes:25,tests:4},source:"گزارش نمونه",reason:"ناتمام",date:"",priority:0,examTotal:8,examErrors:3}],missing:[{subject:"نمونه",topic:"بدون زمان",reason:"مشخص نیست",actionable:true}],covered:1,reported:1,unreported:4,unfinished:1,done:0,fromDay:0,plannedMinutes:95,actualMinutes:5,profileWeak:0,examMatches:1,examReview:1} satisfies PersonalContext;
 const tasks=strategicTopicsFromPersonalContext(context);
 assert.equal(tasks.length,2);assert.equal(tasks[0].topicId,undefined);assert.deepEqual(tasks[0].exam,{errors:3,total:8,verified:false,source:"شمارش تجمیعی؛ منبع آزمون باید بازبینی شود."});assert.equal(tasks[1].effort,undefined);
 const scored:Result={...score(Array.from({length:8},()=>({subject:"درس نمونه",topic:"مبحث نمونه",difficulty:"متوسط" as const,answer:1})),[1,1,1,1,1,2,2,0]),title:"آزمون مصنوعی",_id:"synthetic-exam",at:"2026-01-01",scoringRule:SCORE_RULE};
 const checked=strategicTopicsFromPersonalContext(context,[scored]);assert.deepEqual(checked[0].exam,{wrong:2,blank:1,total:8,verified:true,source:"آزمون synthetic-exam · "+SCORE_RULE});
 const r=verify(input(plan(),tasks));assert.equal(r.items.length,1);assert.equal(r.items[0].op,"add");assert(r.unplaced.some(x=>x.code==="missing-effort"));
});
test("SAIE adaptation adapter excludes unreported and invalid records",()=>{
 const now=today(),current=plan(),prior=plan();current.startDate=now;prior.startDate=when(now,-7);prior.cells={};prior.blocked=[];
 prior.cells["0_0"]=cell.parse({subject:"نمونه",topic:"گزارش دارد",duration:50,categoryId:"textbook"});
 prior.cells["1_0"]=cell.parse({subject:"نمونه",topic:"بی‌گزارش",duration:70,categoryId:"textbook"});
 const v:Version={_id:"synthetic-v",plan:prior,at:"2026-01-01"};
 const r:Report={version:v._id,key:"0_0",subject:"نمونه",topic:"گزارش دارد",minutes:20,tests:0,done:false,at:"2026-01-01",note:""};
 const a=strategicAdaptationFromHistory(current,[v],[r],now)!;
 assert.equal(a.sample,1);assert.equal(a.plannedMinutes,50);assert.equal(a.actualMinutes,20);assert.equal(a.completed,0);
});

test("SAIE coach subset and explicit edits revalidate same strategic constraints",()=>{
 const i=input(plan(),[topic("edit-a"),topic("edit-b")]);i.scope={kind:"day",day:0,part:0};i.availability=[{day:0,windows:[{start:520,end:550}]}];
 const r=verify(i);assert.equal(r.items.length,1);const item=r.items[0];assert.equal(item.op,"add");
 if(item.op!=="add")throw Error("fixture");
 assert.deepEqual(validateStrategicBatch(i,r.items),r.plan);
 assert.throws(()=>validateStrategicBatch(i,[{...item,duration:31}]));
 assert.throws(()=>validateStrategicBatch(i,[{...item,subject:"موضوع دیگر"}]));
 assert.throws(()=>validateStrategicBatch(i,[{...item,key:"3_0"}]));
 assert.equal(validateStrategicBatch(i,[{...item,duration:25}]).cells[item.key]?.duration,25);
});

test("SAIE conflicting mastery claims never unlock a dependent topic",()=>{
 const i=input(plan(),[
  topic("mastered",{topicId:"conflict",mastered:true,masteryRef:"synthetic review 1"}),
  topic("not-mastered",{topicId:"conflict",action:"learn",mastered:false,masteryRef:"synthetic review 2"}),
  topic("dependent",{required:["conflict"]})
 ]);
 const r=verify(i);assert(r.warnings.some(x=>x.includes("متعارض")));assert(r.unplaced.some(x=>x.id==="dependent"&&x.code==="prerequisite"));
});
test("SAIE unknown profile cap permits only an explicit valid day override",()=>{
 const p=plan(),i=input(p,[topic("override")]);i.dailyCapacityMinutes=0;i.weeklyCapacityHours=0;p.days={"3":{capacity:60,start:"08:00",limit:3,gap:10}};
 const r=verify(i);assert.equal(r.items.length,1);assert(r.items.every(x=>x.key.startsWith("3_")));
 i.fromDay=8;assert.equal(verify(i).items.length,0);
});
test("SAIE modified policy cannot reuse the default policy version",()=>{
 const i=input();const r=verify({...i,config:{...STRATEGIC_POLICY,weights:{...STRATEGIC_POLICY.weights,goal:0}}});
 assert(r.warnings.some(x=>x.includes("تنظیمات")));
});

test("SAIE busy classroom overlap cannot be proposed even when daily capacity permits",()=>{
 const p=plan();p.busy=[{day:0,start:"08:35",end:"09:15",kind:"کلاس مصنوعی"}];const i=input(p,[topic("busy")]);i.scope={kind:"day",day:0,part:0};
 const r=verify(i);assert.deepEqual(r.items.map(x=>x.key),["0_2"]);
});

test("SAIE output exposes bounded search, deferred work, and measurable activity goals",()=>{
 const list=Array.from({length:250},(_,i)=>topic("bounded-"+i));
 const i=input(plan(),list);
 const r=verify(i);assert.equal(r.remaining,10);assert(r.items.length<=30);assert(r.unplaced.length>0);
 for(const x of r.outcomes){const item=r.items.find(y=>y.key===x.key);assert(item?.op==="add");assert.equal(x.minutes,item.duration);assert.equal(x.tests,item.tests);assert(x.criterion.includes("ثبت مدت واقعی"))}
});
