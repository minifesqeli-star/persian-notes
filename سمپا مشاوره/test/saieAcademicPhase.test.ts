import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveAcademicPhase, type PhaseInput, type ReviewedCalendar, type AcademicPhaseId, type PhaseScope, type ReviewedProgress } from "../saie/academicPhase.js";
import { validateEvidenceBundle } from "../data/saie/evidence-schema.js";
const bundle=JSON.parse(readFileSync(new URL("../data/saie/academic-phases-v1.json",import.meta.url),"utf8"));
const verifiedSourceIds=validateEvidenceBundle(JSON.parse(readFileSync(new URL("../data/saie/evidence-v1.json",import.meta.url),"utf8")));
const policy={version:"1.0.0",approvalRef:"synthetic-review-only",status:"approved" as const,bundle,verifiedSourceIds};
const all:PhaseScope={statuses:["school","graduate"],grades:["10","11","12","graduate"],fields:["science","math","humanities"]};
function calendar(id:string,phaseId:AcademicPhaseId,scope:PhaseScope=all, deadline?:string):ReviewedCalendar {
 return {calendarId:id,year:"synthetic-year",version:"1",status:"approved",approvedEvidenceRef:"synthetic-review-"+id,validFrom:"2030-01-01",validThrough:"2030-12-31",
 events:[{eventId:id+"-event",phaseId,start:"2030-01-05",end:"2030-02-05",deadline,scope,sourceRef:"synthetic-event-"+id}]};
}
function base(calendars:ReviewedCalendar[]):PhaseInput {
 return {academicYear:"synthetic-year",planningDate:"2030-01-10",studentStatus:"school",grade:"11",field:"science",policy,calendars};
}
function progress(level:"weak"|"medium"|"strong",flags:ReviewedProgress["flags"]=[]):ReviewedProgress {
 return {reviewedByCoach:true,reviewRef:"synthetic-progress",reviewedOn:"2030-01-09",validThrough:"2030-01-20",level,flags};
}
test("phase resolver distinguishes school/graduate and reviewed weak/strong without fabricating activities",()=>{
 const schoolScope:PhaseScope={statuses:["school"],grades:["11"],fields:["science"]};
 const graduateScope:PhaseScope={statuses:["graduate"],grades:["graduate"],fields:["math"]};
 const calendars=[calendar("school","autumn-progress",schoolScope),calendar("graduate","konkur-synthesis",graduateScope)];
 const weak=resolveAcademicPhase({...base(calendars),progress:progress("weak")});
 const strong=resolveAcademicPhase({...base(calendars),studentStatus:"graduate",grade:"graduate",field:"math",progress:progress("strong")});
 assert.equal(weak.status,"resolved"); assert.equal(strong.status,"resolved");
 if(weak.status!=="resolved"||strong.status!=="resolved")return assert.fail("unresolved");
 assert.equal(weak.phaseId,"autumn-progress"); assert.equal(weak.priorityActivityTypes[0],"catchup");
 assert.equal(strong.phaseId,"konkur-synthesis"); assert.equal(strong.priorityActivityTypes[0],"test");
 assert.equal(strong.plannerPhase.id,strong.phaseId); assert.equal(strong.plannerPhase.version,"1.0.0");
 const phase=bundle.phases.find((x:{id:string})=>x.id===strong.phaseId);
 assert.deepEqual([...strong.priorityActivityTypes].sort(),[...phase.priorityActivityTypes].sort());
 assert.equal(strong.coachReviewRequired,true); assert.ok(strong.evidenceRefs.includes("synthetic-event-graduate"));
});
test("confirmed exam period outranks recovery and normal calendar; recovery otherwise precedes cadence",()=>{
 const ordinary=calendar("school","autumn-progress"), exam=calendar("exam","exam-period");
 const reviewed=progress("medium",["recoveryNeeded"]);
 const result=resolveAcademicPhase({...base([ordinary,exam]),progress:reviewed});
 assert.equal(result.status,"resolved");
 if(result.status!=="resolved")return assert.fail("unresolved");
 assert.equal(result.phaseId,"exam-period"); assert.ok(result.rationaleFa.some(s=>s.includes("هم‌پوشانی")));
 const recovery=resolveAcademicPhase({...base([ordinary]),progress:reviewed});
 assert.equal(recovery.status,"resolved"); if(recovery.status==="resolved")assert.equal(recovery.phaseId,"recovery-adjustment");
});
test("competing equal-priority windows resolved only by explicit earlier deadline; ties or missing are conflicts",()=>{
 const a=calendar("finals","finals-prep",all,"2030-01-17"), b=calendar("konkur","final-weeks",all,"2030-01-20");
 const r=resolveAcademicPhase(base([a,b])); assert.equal(r.status,"resolved");
 if(r.status==="resolved") assert.equal(r.phaseId,"finals-prep");
 assert.equal(resolveAcademicPhase(base([a,calendar("same","final-weeks",all,"2030-01-17")])).status,"conflict");
 assert.equal(resolveAcademicPhase(base([a,calendar("missing","final-weeks")])).status,"conflict");
 assert.equal(resolveAcademicPhase(base([calendar("summer","summer-preview"),calendar("school","school-start")])).status,"conflict");
});
test("unknown or conflicting dates, years, versions and approval never produce phase",()=>{
 const c=calendar("school","school-start");
 for(const input of [
  {...base([c]),planningDate:"2030-02-30"},
  {...base([c]),academicYear:"unmatched-year"},
  {...base([c]),policy:undefined},
  {...base([c]),policy:{...policy,version:"0.0.0"}},
  {...base([c]),planningDate:"2030-05-10"},
  {...base([c]),calendars:[]},
  {...base([c]),calendars:[{...c,events:[{...c.events[0],end:"invalid"}]}]}
 ]){
  const r=resolveAcademicPhase(input); assert.equal(r.status,"unknown"); assert.deepEqual(r.priorityActivityTypes,[]); assert.equal("plannerPhase" in r,false);
 }
 const conflict=resolveAcademicPhase(base([c,{...c,version:"2"}]));
 assert.equal(conflict.status,"conflict"); assert.equal("plannerPhase" in conflict,false);
 const contentConflict=resolveAcademicPhase(base([c,{...c,events:[]}]));
 assert.equal(contentConflict.status,"conflict");
});
test("expired progress ignored; backlog and completion flags cannot invent seasonal phase",()=>{
 const c=calendar("spring","second-term-progress");
 const result=resolveAcademicPhase({...base([c]),progress:{...progress("strong",["recoveryNeeded"]),validThrough:"2030-01-09"}});
 assert.equal(result.status,"resolved"); if(result.status==="resolved"){assert.equal(result.phaseId,"second-term-progress");assert.equal(result.priorityActivityTypes[0],"learn");}
 const result2=resolveAcademicPhase({...base([c]),progress:progress("weak",["backlogPriority","syllabusCompletionTarget"])});
 assert.equal(result2.status,"resolved"); if(result2.status==="resolved")assert.equal(result2.phaseId,"second-term-progress");
 const winter=resolveAcademicPhase({...base([calendar("winter","winter-catchup")]),progress:progress("weak",["backlogPriority"])});
 assert.equal(winter.status,"resolved"); if(winter.status==="resolved")assert.equal(winter.phaseId,"winter-catchup");
});
