import test from "node:test";
import assert from "node:assert/strict";
import {newWeek, serial, times, sessions} from "../plan";
import {availableExams} from "../saie/studyPack";
import {confirmedTarget, resolveDraftCapacity} from "../saie/draftSettings";
import {adaptivePlan} from "../saie/adaptive";
import {validateStrategicBatch, type StrategicPlanningInput} from "../saie/strategicPlanning";
const fixture=():StrategicPlanningInput=>{
 const plan=newWeek();plan.startDate={year:1405,month:10,day:5};
 return {plan,scope:{kind:"day",day:6,part:0},fromDay:0,dailyCapacityMinutes:420,weeklyCapacityHours:0,profile:{grade:12,field:"experimental",level:"average",goal:"konkur"},topics:[]};
};
test("an inferred provider/date does not silently reserve Friday; only explicit event acknowledgement",()=>{
 const b=fixture(),exam=availableExams(12,"experimental","maz",serial(b.plan.startDate))[0];
 const key="12/experimental/"+exam.id;
 for(const acknowledgement of ["","different-event"]){
  const target=confirmedTarget(exam,acknowledgement,key);
  assert.equal(target,undefined);
  const {input,result}=adaptivePlan(b,{text:"از ساعت ۸ تا ۱۲",weak:[],target});
  assert(result.items.length>0);
  assert(result.items.every(t=>t.key.startsWith("6_")));
  assert.deepEqual(validateStrategicBatch(input,result.items),result.plan);
  assert(sessions(result.plan).every(x=>x.categoryId!=="exam_analysis"));
 }
 assert.equal(confirmedTarget(exam,key,key),exam);
});
test("known capacity is a hard ceiling, excessive request still yields a bounded preview",()=>{
 const b=fixture(), c=resolveDraftCapacity(b.plan,b.scope,180,480,"",420);
 assert.deepEqual(c,{valid:true,requested:480,limit:180,ceiling:180,clamped:true});
 assert.equal(resolveDraftCapacity(b.plan,b.scope,180,0,"۳۰۰",420).limit,180);
 assert.equal(resolveDraftCapacity(b.plan,b.scope,180,0,"unknown",420).valid,false);
 assert.equal(resolveDraftCapacity(b.plan,b.scope,180,0,"۰",420).valid,false);
 assert.equal(resolveDraftCapacity(b.plan,b.scope,0,0,"",60).limit,60);
 const {result,input}=adaptivePlan({...b,dailyCapacityMinutes:c.limit},{text:"روزی ۸ ساعت",weak:[]});
 assert(result.items.length);
 assert(sessions(result.plan).reduce((n,t)=>n+t.duration,0)<=180);
 assert.deepEqual(validateStrategicBatch(input,result.items),result.plan);
});
test("confirmed exam only receives full analysis when the actual end and enough time are supplied",()=>{
 const b=fixture(), exam=availableExams(12,"experimental","maz",serial(b.plan.startDate))[0];
 const run=(start?:number,cap=420,text="")=>adaptivePlan({...b,dailyCapacityMinutes:cap},{text,weak:[],target:exam,examAnalysis:true,examAnalysisStart:start});
 assert.equal(run().result.items.length,0);
 assert.equal(run(840,60).result.items.length,0);
 assert.equal(run(840,420,"از ساعت ۸ تا ۱۲").result.items.length,0);
 const {result,input}=run(720);
 assert.equal(result.items.length,1);
 assert.equal(result.evidence[0].effort?.minutes,180);
 assert.equal(sessions(result.plan)[0].categoryId,"exam_analysis");
 assert(times(result.plan,6)[0].start>=720);
 assert.deepEqual(validateStrategicBatch(input,result.items),result.plan);
 assert.equal(run(1320).result.items.length,0);
});
