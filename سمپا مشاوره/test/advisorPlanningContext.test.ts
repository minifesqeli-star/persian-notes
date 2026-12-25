import {test} from "node:test";
import assert from "node:assert/strict";
import {newWeek,cell} from "../plan";
import {approvedLessonHistory,planningCapacity,enforcePlanningCapacity,validateExternalRevision,consultAiAvailability,PLANNING_AI_CONTEXT_VERSION} from "../advisorPlanningContext";

test("external planning history sends lesson dates, capacity and no profile or identity fields",()=>{
 const p=newWeek("نام خصوصی","دهم","مشاور خصوصی");
 p.meta.notes="یادداشت حساس";p.parts=[{id:"private-part",duration:30}];
 p.cells["0_0"]=cell.parse({subject:"شیمی",topic:"مبحث نمونه",testCount:10,noteUrl:"",instruction:"دستور خصوصی"});
 const h=approvedLessonHistory([{_id:"private-id",plan:p}]);assert.equal(h.length,1);assert.equal(h[0].lessons.length,1);assert.equal(h[0].lessons[0].duration,30);assert.equal(h[0].lessons[0].tests,10);
 const serialized=JSON.stringify(h);assert(!serialized.includes("خصوصی"));assert(!serialized.includes("private-"));assert(!serialized.includes("instruction"));
 assert.deepEqual(planningCapacity({weekly:21,dailyMinutes:180}),{weeklyHours:21,dailyMinutes:180});
 assert.deepEqual(planningCapacity({weekly:"21",dailyMinutes:-1}),{weeklyHours:null,dailyMinutes:null});
});
test("proposals must respect daily weekly capacity and protected cells",()=>{
 const p=newWeek("","دهم","");p.parts=[{id:"a",duration:30},{id:"b",duration:30}];
 p.cells["0_0"]=cell.parse({subject:"درس",topic:"تمرین",duration:30,locked:true});
 assert.throws(()=>validateExternalRevision(p,[{op:"duration",key:"0_0",duration:20}],planningCapacity({dailyMinutes:60,weekly:3})));
 const candidate=structuredClone(p);candidate.cells["0_1"]=cell.parse({subject:"درس",topic:"تمرین بیشتر",duration:60});
 assert.throws(()=>enforcePlanningCapacity(p,candidate,planningCapacity({dailyMinutes:60})));
 assert.throws(()=>enforcePlanningCapacity(p,candidate,planningCapacity({weekly:1})));
 assert.equal(enforcePlanningCapacity(p,candidate,planningCapacity({weekly:2,dailyMinutes:120})),candidate);
});

test("legacy consent permits existing exam context but not expanded planning context",()=>{
 const legacy=consultAiAvailability(true,true,undefined);
 assert.equal(legacy.examAvailable,true);assert.equal(legacy.available,true);assert.equal(legacy.planningAvailable,false);assert.equal(legacy.planningConsentRequired,true);
 const renewed=consultAiAvailability(true,true,PLANNING_AI_CONTEXT_VERSION);
 assert.equal(renewed.planningAvailable,true);assert.equal(renewed.planningConsentRequired,false);
 for(const state of [consultAiAvailability(false,true,PLANNING_AI_CONTEXT_VERSION),consultAiAvailability(true,false,PLANNING_AI_CONTEXT_VERSION)]){
   assert.equal(state.examAvailable,false);assert.equal(state.planningAvailable,false);
 }
});
