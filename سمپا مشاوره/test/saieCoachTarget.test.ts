import test from "node:test";
import assert from "node:assert/strict";
import {newWeek,sessions,times,cell,scheduleError} from "../plan";
import {resolveDraftCapacity,resolveCoachDraftTarget} from "../saie/draftSettings";
import {adaptivePlan} from "../saie/adaptive";
import {loadSummary} from "../saie/konkurPlan";
import {validateStrategicBatch,type StrategicPlanningInput} from "../saie/strategicPlanning";
import {courseKey,minimumTestMinutes} from "../saie/volumePolicy";

function fixture(parts=3){
 const plan=newWeek();plan.startDate={year:1405,month:10,day:5};
 plan.parts=Array.from({length:parts},(_,i)=>({id:"old-"+i,duration:60}));
 return {plan,scope:{kind:"week",day:0,part:0},fromDay:0,profile:{grade:12,field:"experimental",level:"average",goal:"balanced"},topics:[]} satisfies Omit<StrategicPlanningInput,"dailyCapacityMinutes"|"weeklyCapacityHours">;
}
test("a typed coach target supersedes the duplicated profile target, not a physical day or independent weekly limit",()=>{
 const b=fixture(),old=resolveDraftCapacity(b.plan,b.scope,180,0,"480",420);
 assert.equal(old.limit,180,"original reproduction");
 const low=resolveCoachDraftTarget(b.plan,b.scope,180,21,0,"180",420);
 const high=resolveCoachDraftTarget(b.plan,b.scope,180,21,0,"۴۸۰",420);
 assert.deepEqual([low.limit,low.weeklyHours],[180,21]);assert.deepEqual([high.limit,high.weeklyHours],[480,56]);assert(high.profileOverride&&high.weeklyOverride);
 const textOnly=resolveCoachDraftTarget(b.plan,b.scope,180,21,480,"",420);assert.deepEqual([textOnly.limit,textOnly.weeklyHours],[180,21]);
 const independent=resolveCoachDraftTarget(b.plan,b.scope,180,12,0,"480",420);assert.equal(independent.weeklyHours,12);assert(independent.independentWeekly);
 b.plan.days={0:{start:"08:00",limit:3,gap:15,capacity:180}};
 const physical=resolveCoachDraftTarget(b.plan,{kind:"day",day:0,part:0},180,21,0,"480",420);
 assert.equal(physical.limit,180);assert(physical.clamped);
});
test("180 and 480 create distinct test and study loads on 3–6 part templates, no meaningless short support",()=>{
 for(const parts of [3,4,6]){
  const b=fixture(parts),before=structuredClone(b.plan);
  const plans=[180,480].map(n=>{
   const resolved=resolveCoachDraftTarget(b.plan,b.scope,180,21,0,String(n),420);
   const x=adaptivePlan({...b,dailyCapacityMinutes:resolved.limit,weeklyCapacityHours:resolved.weeklyHours},{text:"",weak:[],expandTemplate:true});
   const summary=loadSummary(x.result.plan,x.input.konkur!);
   assert.deepEqual(validateStrategicBatch(x.input,x.result.items),x.result.plan);
   assert.equal(scheduleError(x.result.plan),"");
   assert.deepEqual(x.result.plan.parts.slice(0,parts),before.parts);
   assert.deepEqual(b.plan,before);
   for(const day of summary.days){
    assert(day.minutes<=n);assert(day.minutes>=n-35,JSON.stringify(summary.days));
    const rows=sessions(x.result.plan).filter(r=>r.day===day.day);
    for(const row of rows){
      assert(row.tests?row.duration>=minimumTestMinutes(row.subject,row.tests):row.duration>=20,JSON.stringify(row));
      assert.equal(row.duration%5,0);
      assert.equal(row.tests%5,0);
      const pair=rows.filter(r=>courseKey(r.subject)===courseKey(row.subject));
      assert(pair.length<=2);if(pair.length===2)assert.equal(pair[1].part-pair[0].part,1);
    }
   }
   return {summary,parts:x.result.plan.parts.length};
  });
  assert(plans[1].summary.days.every(d=>d.tests>=75&&d.tests<=120),JSON.stringify(plans[1]));
  assert(plans[1].summary.average>=plans[0].summary.average+30,JSON.stringify(plans));
  assert(plans[1].parts>plans[0].parts);
 }
});
test("explicit daily limits and actual fixed/locked work stay protected after template expansion",()=>{
 const b=fixture(3);
 b.plan.days={0:{start:"08:00",limit:3,gap:15,capacity:180}};
 b.plan.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"کار قفل‌شده",duration:50,locked:true,categoryId:"textbook",fixed:"08:00"});
 const before=structuredClone(b.plan);
 const x=adaptivePlan({...b,dailyCapacityMinutes:480,weeklyCapacityHours:56},{text:"",weak:[],expandTemplate:true});
 assert.deepEqual(x.result.plan.days,before.days);
 assert.deepEqual(x.result.plan.cells["0_0"],before.cells["0_0"]);assert.deepEqual(times(x.result.plan,0)[0],times(before,0)[0]);
 assert(x.result.capacity[0].after<=180);assert(x.result.capacity.slice(1).every(d=>d.after>360));
 assert.deepEqual(validateStrategicBatch(x.input,x.result.items),x.result.plan);
 assert.equal(scheduleError(x.result.plan),"");
});
