import {test} from "node:test";
import assert from "node:assert/strict";
import {createSaieHybrid,SaieCircuitBreaker,SaieProviderError,projectSaieRank,validateSaieRank,canEnhanceSaie,type SaieGate,type SaieRankCandidate,type SaieTransport} from "../api/saie/hybrid";
import {PLANNING_AI_CONTEXT_VERSION} from "../advisorPlanningContext";
import {SCORE_RULE} from "../examEvidence";
import {buildExamReviewWorkspace,localExamDraft} from "../examAnalysisWorkspace";
import type {Result} from "../academic";

const now=Date.parse("2026-12-26T01:00:00Z");
const validGate=():SaieGate=>({
 policy:{version:"fixture-approved-v1",provider:"openai",environment:"test",providerTermsReview:"fixture-reviewed",
 supportedRegionReview:"fixture-reviewed",legalReview:"fixture-reviewed",privacyReview:"fixture-reviewed",adultEligibilityProcessReview:"fixture-reviewed",ownerApproval:"fixture-reviewed",expiresAt:new Date(now+86400000).toISOString()},
 subjectEvidence:{policyVersion:"fixture-approved-v1",adultVerified:true,regionEligible:true,reviewRef:"fixture-approved",expiresAt:new Date(now+86400000)},
 role:"coach",accessConfirmed:true,featureAllowed:true,consent:true,planningConsentVersion:PLANNING_AI_CONTEXT_VERSION,
});
const candidates:SaieRankCandidate[]=[
 {id:"private-fixture-reference-alpha",action:"learn",score:70,tieGroup:"do-not-send-this-local-group",minutes:30,tests:10,examErrors:2,examTotal:8},
 {id:"private-fixture-reference-beta",action:"test",score:70,tieGroup:"do-not-send-this-local-group",minutes:30,tests:20},
 {id:"private-fixture-reference-gamma",action:"review",score:30,minutes:20,prerequisite:true},
];
const order=candidates.map(c=>c.id);
function runtime(opts:{transport?:SaieTransport;gate?:()=>Promise<SaieGate>;reserve?:()=>Promise<boolean>;breaker?:SaieCircuitBreaker;clock?:()=>number;timeoutMs?:number;maxAttempts?:1|2}={}){
 let authorizations=0,reservations=0,external=0,used=0;
 const service=createSaieHybrid({
  transport:opts.transport?async req=>{external++;return opts.transport!(req);}:undefined,
  authorize:async()=>{authorizations++;return opts.gate?opts.gate():validGate();},
  reserve:async(req)=>{reservations++;assert.ok(req.reservedTokens>=req.maxOutputTokens);assert.ok(req.reservedTokens<5000);return opts.reserve?opts.reserve():true;},
  recordUsage:async(_,u)=>{used++;assert.equal(typeof u.estimated,"boolean");},
  breaker:opts.breaker??new SaieCircuitBreaker(),now:opts.clock??(()=>now),timeoutMs:opts.timeoutMs,maxAttempts:opts.maxAttempts,
 });
 return {service,counts:()=>({authorizations,reservations,external,used})};
}
const validReply=async()=>({content:'{"order":["C2","C1","C3"]}',finishReason:"stop",usage:{totalTokens:20,estimated:false}});
test("local is the default and missing provider keeps every local proposal",async()=>{
 const a=runtime({transport:validReply});
 assert.deepEqual(await a.service.rank({candidates,requestExternal:false}),{mode:"local",status:"review-required",value:order,fallback:"local-default",attempts:0,usage:null});
 assert.deepEqual(a.counts(),{authorizations:0,reservations:0,external:0,used:0});
 const b=runtime();const result=await b.service.rank({candidates,requestExternal:true});assert.equal(result.fallback,"missing-provider");assert.deepEqual(result.value,order);assert.equal(b.counts().external,0);
});
test("actual affirmative review, adult and region eligibility, case access, feature and exact consent required",async()=>{
 const base=validGate();
 const cases:SaieGate[]=[
  {...base,role:"other"},{...base,accessConfirmed:false},{...base,featureAllowed:false},{...base,consent:false},{...base,policy:null},
  {...base,planningConsentVersion:"old"},
  {...base,subjectEvidence:{...(base.subjectEvidence as object),adultVerified:false}},
  {...base,subjectEvidence:{...(base.subjectEvidence as object),regionEligible:false}},
  {...base,subjectEvidence:{...(base.subjectEvidence as object),expiresAt:new Date(now)}},
  {...base,policy:{...base.policy!,expiresAt:new Date(now).toISOString()}},
 ];
 for(const gate of cases){
  assert.equal(canEnhanceSaie(gate,"plan-rank",now),false);
  const x=runtime({transport:validReply,gate:async()=>gate});const r=await x.service.rank({candidates,requestExternal:true});assert.equal(r.fallback,"not-approved");assert.equal(x.counts().reservations,0);assert.equal(x.counts().external,0);
 }
});
test("approved rank sends no private references, scores, labels or tie groups, reorders only equal eligible bands",async()=>{
 const x=runtime({transport:async req=>{
  const encoded=JSON.stringify(req.messages);
  for(const value of ["private-fixture","do-not-send","score","tieGroup"])assert.ok(!encoded.includes(value));
  assert.equal(req.operation,"plan-rank");assert.ok(req.maxTokens<=200);
  const body=JSON.parse(req.messages[1].content);assert.deepEqual(body.candidates.map((c:any)=>c.key),["C1","C2","C3"]);
  return validReply();
 }});
 const r=await x.service.rank({candidates,requestExternal:true});assert.equal(r.mode,"ai-enhanced");assert.deepEqual(r.value,[order[1],order[0],order[2]]);assert.equal(r.attempts,1);assert.equal(r.usage?.totalTokens,20);
 assert.deepEqual(x.counts(),{authorizations:3,reservations:1,external:1,used:1});
 const out=projectSaieRank(candidates);assert.throws(()=>validateSaieRank(out,{order:["C3","C1","C2"]}));assert.throws(()=>validateSaieRank(out,{order:["C1","C1","C3"]}));
 const withoutGroup=candidates.map(c=>({...c,tieGroup:undefined}));const y=runtime({transport:validReply});assert.equal((await y.service.rank({candidates:withoutGroup,requestExternal:true})).fallback,"no-evidence");assert.equal(y.counts().external,0);
});
test("invalid shape, invented IDs, over-limit or wrong bands fall back with no speculative retry",async()=>{
 for(const content of ['{"order":["C3","C2","C1"]}','{"order":["C2","C1","C9"]}','{"order":["C2","C1","C3"],"diagnosis":"x"}',"x".repeat(5000),"not json"]){
  const x=runtime({transport:async()=>({content})});const r=await x.service.rank({candidates,requestExternal:true});assert.equal(r.fallback,"malformed");assert.deepEqual(r.value,order);assert.equal(x.counts().external,1);
 }
 const polluted=[{...candidates[0],name:"private fixture"} as SaieRankCandidate,candidates[1]];
 const x=runtime({transport:validReply});assert.equal((await x.service.rank({candidates:polluted,requestExternal:true})).fallback,"invalid-input");assert.equal(x.counts().external,0);
});
test("network may retry once; every attempt reserves budget, quota/auth never retry, breaker cooldown",async()=>{
 let calls=0,clock=now;const breaker=new SaieCircuitBreaker();
 const x=runtime({transport:async()=>{if(++calls===1)throw new SaieProviderError("network");return validReply();},clock:()=>clock,breaker});
 const r=await x.service.rank({candidates,requestExternal:true});assert.equal(r.mode,"ai-enhanced");assert.equal(r.attempts,2);assert.equal(x.counts().reservations,2);
 const quota=runtime({transport:async()=>{throw new SaieProviderError("quota");},clock:()=>clock,breaker});
 assert.equal((await quota.service.rank({candidates,requestExternal:true})).fallback,"quota");assert.equal(quota.counts().external,1);assert.equal((await quota.service.rank({candidates,requestExternal:true})).fallback,"circuit-open");assert.equal(quota.counts().external,1);
 clock+=300001;const recovered=runtime({transport:validReply,clock:()=>clock,breaker});assert.equal((await recovered.service.rank({candidates,requestExternal:true})).mode,"ai-enhanced");
 const auth=runtime({transport:async()=>{throw new SaieProviderError("authentication");}});assert.equal((await auth.service.rank({candidates,requestExternal:true})).fallback,"authentication");assert.equal(auth.counts().external,1);
});
test("budget denial and revocation during fetch never expose external output",async()=>{
 const noBudget=runtime({transport:validReply,reserve:async()=>false});assert.equal((await noBudget.service.rank({candidates,requestExternal:true})).fallback,"no-budget");assert.equal(noBudget.counts().external,0);
 let n=0;const x=runtime({transport:validReply,gate:async()=>({...validGate(),consent:++n<3})});
 const r=await x.service.rank({candidates,requestExternal:true});assert.equal(r.fallback,"not-approved");assert.deepEqual(r.value,order);assert.equal(x.counts().external,1);
});
test("timeout aborts the bounded synthetic transport and keeps local result",async()=>{
 let aborted=false;
 const x=runtime({timeoutMs:5000,maxAttempts:1,transport:async req=>new Promise((_,reject)=>req.signal.addEventListener("abort",()=>{aborted=true;reject(new SaieProviderError("timeout"));},{once:true}))});
 const r=await x.service.rank({candidates,requestExternal:true});assert.equal(r.fallback,"timeout");assert.deepEqual(r.value,order);assert.equal(x.counts().external,1);assert.equal(aborted,true);
});
const rows:Result["rows"]=[
  ...["درست","غلط","نزده","درست","غلط"].map((status,i)=>({number:i+1,subject:"موضوع خصوصی نمونه",topic:"الف",difficulty:"نامشخص" as const,status:status as Result["rows"][number]["status"]})),
  {number:6,subject:"موضوع خصوصی نمونه",topic:"ب",difficulty:"نامشخص",status:"نزده"},
] as Result["rows"];
const exam:Result={_id:"private-result-fixture",title:"private-exam-name",at:"2026-12-24T00:00:00Z",source:"مدرسه",scoringRule:SCORE_RULE,rows,correct:2,wrong:2,blank:2,percent:22.2};
test("exam model receives counts/allowed action references only and cannot invent cause or actions",async()=>{
 const w=buildExamReviewWorkspace(exam);if(w.status!=="ready")throw Error("fixture");
 const x=runtime({transport:async req=>{
  const input=req.messages[1].content;assert.ok(!input.includes(exam.title));assert.ok(!input.includes(exam._id));assert.ok(!input.includes("موضوع خصوصی نمونه"));
  return {content:JSON.stringify({items:localExamDraft(w).items}),finishReason:"stop"};
 }});
 assert.equal((await x.service.reviewExam({workspace:w,requestExternal:true})).mode,"ai-enhanced");
 const bad=runtime({transport:async()=>({content:'{"items":[{"evidenceId":"T99","action":"review-solution"}]}'})});
 const r=await bad.service.reviewExam({workspace:w,requestExternal:true});assert.equal(r.fallback,"malformed");assert.deepEqual(r.value,localExamDraft(w));
 const legacy=buildExamReviewWorkspace({...exam,scoringRule:undefined});if(legacy.status!=="ready")throw Error("fixture");
 const y=runtime({transport:validReply});assert.equal((await y.service.reviewExam({workspace:legacy,requestExternal:true})).fallback,"no-evidence");assert.equal(y.counts().external,0);
});
