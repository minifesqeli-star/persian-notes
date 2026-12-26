import test from "node:test";
import assert from "node:assert/strict";
import {newWeek,cell,serial,times,type Plan} from "../plan";
import {loadDay} from "../scheduling";
import {validateScopedPlanBatch,scopeSlots,calendarScopeWeeks} from "../plannerScope";
import {buildStrategicPlan,validateStrategicBatch,type StrategicTopic,type StrategicProfile,type StrategicPlanningInput,type StrategicPlanningResult} from "../saie/strategicPlanning";

// Independent educational acceptance fixtures: intentionally scarce real windows.
// All content, source refs, dates and reviewed signals are synthetic, not official curriculum.
const source={kind:"verified" as const,ref:"synthetic independent acceptance",version:"synthetic-review-v1"};
function plan():Plan{
 const p=newWeek("پرونده مصنوعی","پایه مصنوعی","مشاور مصنوعی");
 p.startDate={year:1405,month:10,day:5};
 p.parts=[{id:"synthetic-a",duration:30},{id:"synthetic-b",duration:30},{id:"synthetic-c",duration:30}];
 p.morningStart="08:00";p.breakMinutes=10;p.blocked=[2];
 p.cells["0_0"]=cell.parse({subject:"تعهد ثابت",topic:"پارت قفل",locked:true,duration:30,categoryId:"textbook"});
 p.cells["1_0"]=cell.parse({subject:"",topic:"استراحت",duration:30,categoryId:"rest"});
 return p;
}
function topic(id:string, profile:StrategicProfile, patch:Partial<StrategicTopic>={}):StrategicTopic{
 return {id,topicId:"synthetic:"+id,grade:profile.grade==="graduate"?12:profile.grade,field:profile.field,subject:"درس مصنوعی",topic:"مبحث "+id,action:"review",required:[],source,effort:{minutes:30,tests:0,source:"verified"},...patch};
}
function windows(p:Plan, open:readonly number[]):NonNullable<StrategicPlanningInput["availability"]>{
 return Array.from({length:7},(_,day)=>{
  const slot=times(p,day)[1];
  return {day,windows:open.includes(day)?[{start:slot.start,end:slot.end}]:[]};
 });
}
function input(profile:StrategicProfile, topics:StrategicTopic[], open:readonly number[]=[0,1]):StrategicPlanningInput{
 const p=plan();
 return {plan:p,scope:{kind:"week",day:0,part:0},fromDay:0,dailyCapacityMinutes:60,weeklyCapacityHours:2,profile,topics,availability:windows(p,open)};
}
function verify(i:StrategicPlanningInput):StrategicPlanningResult{
 const copy=structuredClone(i);
 const r=buildStrategicPlan(i);
 assert.deepEqual(i,copy); assert.deepEqual(r,buildStrategicPlan(i));
 assert.equal(r.mode,"local");
 assert.equal(r.items.length,r.evidence.length);assert.equal(r.items.length,r.outcomes.length);
 assert.equal(new Set(r.items.map(x=>x.key)).size,r.items.length);
 for(const [k,v] of Object.entries(i.plan.cells)){
   assert.deepEqual(r.plan.cells[k],v,"Existing cell must remain byte-equivalent");
   const [d,kp]=k.split("_").map(Number);
   assert.deepEqual(times(i.plan,d)[kp],times(r.plan,d)[kp],"Existing cell time must not shift");
 }
 const slots=scopeSlots(i.plan,i.scope,i.fromDay);
 for(const a of r.items){
   assert.equal(a.op,"add"); if(a.op!=="add")throw Error("non-add");
   assert(slots.some(x=>x.key===a.key));
   const [d,p]=a.key.split("_").map(Number), clock=times(r.plan,d)[p];
   const dayWindows=i.availability?.find(x=>x.day===d)?.windows;
   if(dayWindows!==undefined)assert(dayWindows.some(w=>clock.start>=w.start&&clock.end<=w.end),"Clock window violation");
   assert(!i.plan.blocked.includes(d),"Blocked day must remain blocked");
 }
 for(const d of r.capacity)if(d.cap!==null)assert(d.after<=Math.max(d.before,d.cap-d.reserved),"Daily budget overrun");
 for(const week of calendarScopeWeeks(i.plan)){
   const after=week.days.reduce((n,d)=>n+loadDay(r.plan,d),0);
   const before=week.days.reduce((n,d)=>n+loadDay(i.plan,d),0);
   assert(after<=Math.max(before,i.weeklyCapacityHours*60),"Weekly budget overrun");
 }
 if(r.items.length){
   assert.deepEqual(validateScopedPlanBatch(i.plan,i.scope,i.fromDay,r.items,i.dailyCapacityMinutes,i.weeklyCapacityHours),r.plan);
   assert.deepEqual(validateStrategicBatch(i,r.items),r.plan);
 }
 for(const [n,ev] of r.evidence.entries()){
   const item=r.items[n];assert(item.op==="add");assert.equal(item.duration,ev.effort?.minutes);assert.equal(item.tests,ev.effort?.tests);
   assert.equal(r.outcomes[n].id,ev.id);assert(r.outcomes[n].criterion.length>0);
 }
 return r;
}
function ids(r:StrategicPlanningResult){return r.evidence.map(t=>t.id)}
for(const grade of [10,11,12] as const)for(const field of ["experimental","math","humanities"] as const)
for(const level of ["weak","average","strong"] as const)for(const goal of ["konkur","finals"] as const){
 test(`SAIE discriminative ${grade} ${field} ${level} ${goal}: two scarce slots for four eligible activities`,()=>{
  const profile:StrategicProfile={grade,field,level,goal};
  const day=serial(plan().startDate);
  // Both goal candidates have the same reviewed day-0 deadline and compete for one slot.
  // The second pair has equal effort and no other priority signals; the level preference
  // only breaks the learn/review choice. Average has no added level prior: stable given order.
  const i=input(profile,[
    topic("konkur",profile,{action:"test",goalTags:["konkur"],deadlineDay:day,deadlineSource:"synthetic reviewed deadline",effort:{minutes:30,tests:10,source:"verified"}}),
    topic("finals",profile,{action:"written",goalTags:["finals"],deadlineDay:day,deadlineSource:"synthetic reviewed deadline"}),
    topic("learn",profile,{action:"learn"}),
    topic("review",profile,{action:"review"})
  ]);
  const r=verify(i);const second=level==="strong"?"review":"learn";
  assert.deepEqual(ids(r),[goal,second],"Goal and level must change the actually placed task, not only score order");
  assert.deepEqual(r.items.map(x=>x.key),["0_1","1_1"]);
  const other=goal==="konkur"?"finals":"konkur", deferred=second==="learn"?"review":"learn";
  assert(r.unplaced.some(x=>x.id===other&&(x.code==="capacity"||x.code==="deadline")));
  assert(r.unplaced.some(x=>x.id===deferred&&x.code==="capacity"));
  assert.equal(r.items.reduce((m,x)=>m+(x.op==="add"?x.duration:0),0),60);
  assert.equal(r.items.reduce((n,x)=>n+(x.op==="add"?x.tests:0),0),goal==="konkur"?10:0);
  assert(r.priorities.find(x=>x.id===goal)?.reasons.some(x=>x.code==="goal"));
  if(level!=="average")assert(r.priorities.find(x=>x.id===second)?.reasons.some(x=>x.code==="level"));
  else assert(!r.priorities.find(x=>x.id===second)?.reasons.some(x=>x.code==="level"));
 });
}
const p:StrategicProfile={grade:12,field:"experimental",level:"average",goal:"balanced"};
test("SAIE discriminative deadline changes actual selection, and missing provenance does not boost",()=>{
 const day=serial(plan().startDate);
 const mk=(a:number,b:number,aSource?:string)=>input(p,[
   topic("A",p,{deadlineDay:day+a,deadlineSource:aSource}),
   topic("B",p,{deadlineDay:day+b,deadlineSource:"synthetic reviewed deadline"})
 ],[0]);
 const first=verify(mk(1,7,"synthetic reviewed deadline"));assert.deepEqual(ids(first),["A"]);
 const second=verify(mk(7,1,"synthetic reviewed deadline"));assert.deepEqual(ids(second),["B"]);
 const unknown=verify(mk(1,7));assert.deepEqual(ids(unknown),["B"]);
 assert(!unknown.priorities.find(x=>x.id==="A")?.reasons.some(x=>x.code==="deadline"));
});
test("SAIE discriminative mastery changes selection; high-priority dependent cannot bypass prerequisite",()=>{
 const i=input({...p,goal:"konkur"},[
   topic("advanced",p,{action:"test",goalTags:["konkur"],required:["synthetic-prerequisite"],effort:{minutes:30,tests:10,source:"verified"}}),
   topic("foundation",p,{topicId:"synthetic-prerequisite",action:"learn"})
 ],[0]);
 const missing=verify(i);assert.deepEqual(ids(missing),["foundation"]);assert(missing.unplaced.some(x=>x.id==="advanced"&&x.code==="prerequisite"));
 const reviewed=verify({...i,mastery:[{topicId:"synthetic-prerequisite",source:"synthetic explicit review",reviewed:true}]});
 assert.deepEqual(ids(reviewed),["advanced"]);
});
test("SAIE discriminative capacity and known windows change actual choice; contradictory/unknown capacity closed",()=>{
 const topics=[topic("first",p,{importance:1,importanceRef:"synthetic reviewed relative priority"}),topic("second",p),topic("third",p)];
 const i=input(p,topics);
 assert.deepEqual(ids(verify(i)),["first","second"]);
 const scarce=verify({...i,availability:windows(i.plan,[1])});
 assert.deepEqual(ids(scarce),["first"]);assert(scarce.unplaced.some(x=>x.id==="second"&&x.code==="capacity"));
 const unknown=verify({...i,dailyCapacityMinutes:0,weeklyCapacityHours:0});assert.deepEqual(ids(unknown),[]);
 const closed=verify({...i,availability:windows(i.plan,[])});assert.deepEqual(ids(closed),[]);
});
test("SAIE discriminative hard gates keep unsafe high scores out: wrong field, future grade, expired deadline, unverified effort",()=>{
 const profile:StrategicProfile={grade:10,field:"math",level:"weak",goal:"konkur"};
 const day=serial(plan().startDate);
 const urgent={action:"test" as const,goalTags:["konkur"] as ("konkur"|"finals")[],importance:1,importanceRef:"synthetic reviewer",effort:{minutes:30,tests:10,source:"verified" as const}};
 const i=input(profile,[
  topic("wrong-field",profile,{...urgent,field:"humanities"}),
  topic("future-grade",profile,{...urgent,grade:11}),
  topic("expired",profile,{...urgent,deadlineDay:day-1,deadlineSource:"synthetic reviewed deadline"}),
  topic("unsupported-effort",profile,{...urgent,effort:undefined}),
  topic("no-prereq",profile,{...urgent,required:["missing"]}),
  topic("safe",profile,{action:"learn"})
 ],[0]);
 const r=verify(i);assert.deepEqual(ids(r),["safe"]);
 for(const [id,code] of [["wrong-field","mismatch"],["future-grade","mismatch"],["expired","deadline"],["unsupported-effort","missing-effort"],["no-prereq","prerequisite"]]){
  assert(r.unplaced.some(x=>x.id===id&&x.code===code),id+" must be rejected with reason "+code);
 }
});
test("SAIE discriminative exam quality changes actual choice; no fabricated competition inference",()=>{
 const profile:StrategicProfile={...p,goal:"konkur",competitiveTarget:true};
 const base={wrong:6,blank:2,total:10,source:"synthetic reviewed exam rows",verified:true};
 const scenarios=input(profile,[
   topic("reviewed",profile,{action:"test",effort:{minutes:30,tests:10,source:"verified"},exam:base}),
   topic("ordinary",profile,{action:"test",effort:{minutes:30,tests:10,source:"verified"},importance:1,importanceRef:"synthetic coach priority"}),
 ],[0]);
 assert.deepEqual(ids(verify(scenarios)),["reviewed"]);
 const unknown=verify({...scenarios,topics:[{...scenarios.topics[0],exam:{...base,verified:false}},scenarios.topics[1]]});
 assert.deepEqual(ids(unknown),["ordinary"]);
 assert(!unknown.priorities.find(x=>x.id==="reviewed")?.reasons.some(x=>x.code==="exam"||x.code==="competition"));
 const small=verify({...scenarios,topics:[{...scenarios.topics[0],exam:{wrong:3,blank:1,total:4,source:base.source,verified:true}},scenarios.topics[1]]});
 assert.deepEqual(ids(small),["ordinary"]);
});
test("SAIE discriminative confirmed recovery phase may change choice; unreviewed unknown phase never invents boost",()=>{
 const i=input(p,[topic("learn",p,{action:"learn"}),topic("review",p,{action:"review"})],[0]);
 assert.deepEqual(ids(verify(i)),["learn"]);
 const reviewed=verify({...i,phase:{id:"recovery-adjustment",source:"synthetic approved phase review",version:"1",priorityActivityTypes:["review"]}});
 assert.deepEqual(ids(reviewed),["review"]);
 assert(reviewed.priorities.find(x=>x.id==="review")?.reasons.some(x=>x.code==="phase"));
});
