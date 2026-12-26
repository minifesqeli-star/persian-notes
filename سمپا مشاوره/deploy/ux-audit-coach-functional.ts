/** Audit-only reproducible source behavior. No product modifications. */
import assert from "node:assert/strict";
import {newWeek} from "../plan";
import {score,type Result} from "../academic";
import type {PersonalContext} from "../personalPlanSuggestion";
import {buildStrategicPlan,strategicTopicsFromPersonalContext,type StrategicPlanningInput} from "../saie/strategicPlanning";
import {SCORE_RULE} from "../examEvidence";
import {writeFile,mkdir} from "node:fs/promises";
import {resolve} from "node:path";
const out=resolve(process.argv[2]||"build/ux-audit-coach");await mkdir(out,{recursive:true});
const p=newWeek("نمونهٔ مصنوعی","دوازدهم تجربی","مشاور نمونه");p.parts=[{id:"fixture",duration:30}];
const evidence:PersonalContext={candidates:[
 {id:"fixture-a",subject:"درس الف",topic:"مبحث الف",kind:"review",task:{subject:"درس الف",topic:"مبحث الف",minutes:30,tests:0},source:"گزارش مصنوعی معتبر",reason:"مرور",date:"",priority:4},
 {id:"fixture-b",subject:"درس ب",topic:"مبحث ب",kind:"review",task:{subject:"درس ب",topic:"مبحث ب",minutes:30,tests:0},source:"گزارش مصنوعی معتبر",reason:"مرور",date:"",priority:4,examErrors:5,examTotal:5}
],missing:[],covered:2,reported:2,unreported:0,unfinished:0,done:2,fromDay:0,plannedMinutes:60,actualMinutes:60,profileWeak:0,examMatches:1,examReview:1};
const exam:Result={...score(Array.from({length:5},()=>({subject:"درس ب",topic:"مبحث ب",difficulty:"متوسط" as const,answer:1})),[2,2,2,2,2]),title:"آزمون مصنوعی",_id:"fixture-exam",at:"2026-12-26T00:00:00Z",scoringRule:SCORE_RULE};
// Mirrors the exact current call in SaieStrategy.tsx versus a hypothetical
// review-only adapter that receives the identical authorized scoped exam.
const base:StrategicPlanningInput={plan:p,scope:{kind:"part",day:0,part:0},fromDay:0,dailyCapacityMinutes:30,weeklyCapacityHours:1,profile:{grade:12,field:"experimental",level:"average",goal:"konkur"},topics:[]};
const present=buildStrategicPlan({...base,topics:strategicTopicsFromPersonalContext(evidence)});
const hypothetical=buildStrategicPlan({...base,topics:strategicTopicsFromPersonalContext(evidence,[exam])});
assert.equal(present.items.length,1);assert.equal(hypothetical.items.length,1);
assert.equal(present.evidence[0].id,"fixture-a");assert.equal(hypothetical.evidence[0].id,"fixture-b");
assert(!present.priorities.find(x=>x.id==="fixture-b")!.reasons.some(x=>x.code==="exam"));
assert(hypothetical.priorities.find(x=>x.id==="fixture-b")!.reasons.some(x=>x.code==="exam"));
const finding={id:"COACH-FUNCTIONAL-P1-EXAM-PRIORITY",status:"Pending Owner Approval",sourceCommit:"4959c3abb434e8afeb11b29d634e48378cfc8537",synthetic:true,sourcePath:"src/SaieStrategy.tsx",functionCall:"strategicTopicsFromPersonalContext(evidence)",scope:"pure reproduction of current adapter call, not full UI performance",before:{selected:present.evidence[0].id,topic:present.evidence[0].topic,priority:present.priorities},hypothetical:{selected:hypothetical.evidence[0].id,topic:hypothetical.evidence[0].topic,priority:hypothetical.priorities},reason:"No verified exam argument => aggregate remains intentionally unverified. Supplying the exact already authorized Result[] yields a verified five-question sample and prioritizes the matched topic; no capacity changes.",recommended:"Pass scoped selected case Result[] only when service entitlement permits; retain engine's exact rule/id/subject/topic/denominator checks and show provenance. Do not fetch or send extra student data; retain local fallback."};
await writeFile(resolve(out,"functional-exam-priority.json"),JSON.stringify(finding,null,2));console.log("SAIE FUNCTIONAL FINDING",JSON.stringify({before:present.evidence[0].id,after:hypothetical.evidence[0].id,scoreBefore:present.priorities.find(x=>x.id==="fixture-b")!.score,scoreAfter:hypothetical.priorities.find(x=>x.id==="fixture-b")!.score}));
