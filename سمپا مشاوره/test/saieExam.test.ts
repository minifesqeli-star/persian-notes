import test from "node:test";
import assert from "node:assert/strict";
import { score } from "../academic";
import { SCORE_RULE } from "../examEvidence";
import { analyzeSaieExam, summarizeSaieExamRecord, wilsonObservedCorrect, type SaieExamRecord, type VerifiedExamMetadata, type QuestionAnnotation } from "../api/saie/exam";

const makeResult=(id:string,answers:number[],options:Partial<SaieExamRecord>={}):SaieExamRecord=>{
 const items=answers.map((_,i)=>({subject:i<10?"زیست‌شناسی":"شیمی",topic:i<10?"نمونه الف":"نمونه ب",answer:1,difficulty:i%2?"متوسط" as const:"نامشخص" as const}));
 return {_id:id,at:"2026-12-24T11:00:00Z",title:"کارنامه مصنوعی",source:"ماز",examDate:"2026-12-24",scoringRule:SCORE_RULE,...score(items,answers),...options};
};
const full=makeResult("fixture-current",[...Array(12).fill(1),...Array(4).fill(2),...Array(4).fill(0)]);
const metadata=(r:SaieExamRecord,overrides:Partial<VerifiedExamMetadata>={}):VerifiedExamMetadata=>({resultId:r._id,verification:"reviewed",reference:"review-fixture",providerId:"provider-fixture",providerVersion:"2026-v1",formId:"form-a",formVersion:"1",scopeId:"scope-a",gradeField:"12-experimental",scoringRule:SCORE_RULE,keyVersion:"key-v1",keyVerificationReference:"checked-key-fixture",...overrides});
const ready=(x:ReturnType<typeof analyzeSaieExam>)=>{assert.equal(x.status,"ready");if(x.status!=="ready")throw Error("fixture unavailable");return x};

test("SAIE exam exact counts, attempts, scoring and descriptive Wilson bounds",()=>{
 const a=ready(analyzeSaieExam({result:full}));
 assert.deepEqual([a.score.total,a.score.correct,a.score.wrong,a.score.blank,a.score.netPercent,a.score.attemptRatePct,a.score.attemptedAccuracyPct,a.score.correctPct,a.score.penaltyPct],[20,12,4,4,53.3,80,75,60,6.7]);
 assert.equal(a.score.sample,"larger");
 const ci=a.score.observedCorrectInterval!;
 assert.equal(ci.method,"wilson-binomial-descriptive");assert.ok(Math.abs(ci.low-38.7)<.2&&Math.abs(ci.high-78.1)<.2);
 assert.equal(a.questions.length,20);assert.equal(a.subjects.length,2);
 assert.equal(a.source.reportedProvider,"ماز");assert.equal(a.source.origin,"submitted-key");assert.equal(a.source.reviewedMetadata,null);
 assert.equal(a.cohort,null);assert.equal(a.timeSummary.recordedSeconds,null);
 assert.ok(a.limitations.includes("no-mastery-inference"));
 assert.deepEqual(a.actions.map(x=>x.priority),["first","next","maintain"]);
 assert.equal(new Set(a.actions.flatMap(x=>x.questionNumbers)).size,18); // 10 maintenance + 8 unresolved; two already-correct items in mixed topic are not remediation.
});

test("SAIE exam prevents missing, duplicate, inconsistent and unsupported scores",()=>{
 const rows=full.rows as any[];
 for(const [result,reason] of [
  [{...full,rows:undefined},"missing-rows"],
  [{...full,scoringRule:"unverified-rule"},"unsupported-rule"],
  [{...full,percent:99},"inconsistent-score"],
  [{...full,rows:[{...rows[0],number:2},...rows.slice(1)]},"invalid-rows"],
  [{...full,rows:rows.map((r,i)=>({...r,number:i+2}))},"incomplete-question-sequence"]
 ] as const){
  const a=analyzeSaieExam({result:result as SaieExamRecord});assert.equal(a.status,"unavailable");if(a.status==="unavailable")assert.equal(a.reason,reason);
 }
 assert.equal(wilsonObservedCorrect(1,0),null);assert.equal(wilsonObservedCorrect(2,1),null);
});

test("SAIE exam zero attempts don't become 0% accuracy or risk diagnosis",()=>{
 const a=ready(analyzeSaieExam({result:makeResult("blank",Array(6).fill(0))}));
 assert.equal(a.score.attemptedAccuracyPct,null);assert.equal(a.score.attemptRatePct,0);assert.equal(a.score.netPercent,0);
 assert.equal(a.actions[0].kind,"retry-blanks");
 assert.equal(a.questions.every(q=>q.cause===null),true);
 assert.equal(a.difficulty.reduce((n,d)=>n+d.total,0),6);
});

test("SAIE sparse topic actions collect evidence, no mastery",()=>{
 const a=ready(analyzeSaieExam({result:makeResult("small",[1,2,0])}));
 assert.equal(a.topics[0].sample,"sparse");assert.equal(a.actions[0].kind,"diagnose");
 assert.equal(a.actions[0].volume.count,2);assert.equal(a.actions[0].needsCoachReview,true);
});

test("SAIE cohort metrics require reviewed current exact reference, goal scope match",()=>{
 const m=metadata(full,{cohort:{reference:"cohort-fixture",cohortId:"cohort-a",participation:500,meanNetPercent:45}});
 const goal={metric:"net-percent" as const,percent:70,reference:"coach-target",formId:m.formId,formVersion:m.formVersion,providerId:m.providerId,providerVersion:m.providerVersion,scopeId:m.scopeId};
 const a=ready(analyzeSaieExam({result:full,metadata:m,goal}));
 assert.equal(a.cohort?.netPercentDelta,8.3);assert.equal(a.goalGap?.netPercentDelta,16.7);
 assert.equal(ready(analyzeSaieExam({result:full,metadata:{...m,resultId:"other"},goal})).cohort,null);
 assert.equal(ready(analyzeSaieExam({result:full,metadata:{...m,cohort:{...m.cohort!,participation:1}},goal:{...goal,scopeId:"different"}})).goalGap,null);
 assert.equal(ready(analyzeSaieExam({result:full,metadata:{...m,cohort:{...m.cohort!,meanNetPercent:101}}})).cohort,null);
});

test("SAIE historical scores compare only reviewed exact form/coverage/date/rule or identical local paper",()=>{
 const previous=makeResult("fixture-previous",Array(20).fill(1),{examDate:"2026-12-10",at:"2026-12-10T11:00:00Z",source:"ماز"});
 const old=makeResult("fixture-older",Array(20).fill(2),{examDate:"2026-11-29",at:"2026-11-29T11:00:00Z"});
 const different=makeResult("fixture-different",Array(20).fill(1),{examDate:"2026-12-09"});
 const undated=makeResult("fixture-undated",Array(20).fill(1),{examDate:undefined});
 const a=ready(analyzeSaieExam({result:full,history:[previous,old,different,undated],metadata:metadata(full),historicalMetadata:{
  [previous._id]:metadata(previous),[old._id]:metadata(old),[different._id]:metadata(different,{providerVersion:"old-v0"}),[undated._id]:metadata(undated)
 }}));
 assert.equal(a.history.comparisons.length,2);
 assert.equal(a.history.comparisons[0].basis,"verified-same-form");
 assert.equal(a.history.comparisons[0].delta,-46.7);
 assert.equal(a.history.rejected.differentFormOrScope,1);assert.equal(a.history.rejected.unknownDate,1);
 assert.ok(a.history.previousSampleSd!==null);
 assert.equal(a.history.comparisons[0].subjectDeltas.length,2);
 assert.equal(ready(analyzeSaieExam({result:full,history:[previous]})).history.comparisons.length,0);
 const cross={...previous,source:"قلم‌چی"};
 assert.equal(ready(analyzeSaieExam({result:full,history:[cross],metadata:metadata(full),historicalMetadata:{[cross._id]:metadata(cross)}})).history.comparisons.length,0);
 const local=ready(analyzeSaieExam({result:{...full,paper:"fixture-paper",scoringRule:undefined},history:[{...previous,paper:"fixture-paper",scoringRule:undefined}]}));
 assert.equal(local.history.comparisons[0].basis,"same-local-paper");
});

test("SAIE historical title or same provider label never substitutes for form/version identity",()=>{
 const previous=makeResult("fixture-old",Array(20).fill(1),{examDate:"2026-12-15"});
 const diffRows=(previous.rows as any[]).map((r,i)=>i===0?{...r,topic:"متفاوت"}:r);
 const a=ready(analyzeSaieExam({result:full,metadata:metadata(full),history:[{...previous,rows:diffRows}],historicalMetadata:{[previous._id]:metadata(previous)}}));
 assert.equal(a.history.comparisons.length,0);
});

test("SAIE verified mapping must cover every question; cause remains a sourced hypothesis",()=>{
 const result=makeResult("cause-fixture",[2,0,2,2,2,1,1,1,1,1]);
 const annotation=(n:number):QuestionAnnotation=>({resultId:result._id,number:n,mapping:{topicId:"curriculum-fixture-1",reference:"mapping-reviewed",verified:true,prerequisiteTopicIds:["prerequisite-fixture"]}});
 const annotations=Array.from({length:10},(_,i)=>annotation(i+1));
 annotations[0].cause={source:"coach-reviewed",code:"concept",reference:"coach-observation"};
 annotations[1].cause={source:"student-reported",code:"time",reference:"student-report"};
 annotations[2].cause={source:"coach-reviewed",code:"time",reference:"coach-timing-review"};
 annotations[2].timing={source:"recorded",seconds:92,reference:"clock-a"};
 annotations[3].cause={source:"coach-reviewed",code:"time",reference:"coach-timing-review2"}; // no time -> grouped diagnostic only
 const a=ready(analyzeSaieExam({result,annotations}));
 assert.equal(a.topics[0].topicId,"curriculum-fixture-1");assert.equal(a.mappedQuestionCount,10);assert.equal(a.verifiedTopicGroups[0].total,10);assert.equal(a.questions[0].cause?.certainty,"hypothesis");
 assert.equal(a.actions.find(x=>x.kind==="relearn")?.prerequisiteTopicIds?.[0],"prerequisite-fixture");
 assert.equal(a.actions.filter(x=>x.kind==="diagnose").length,2);
 assert.equal(a.actions.some(x=>x.kind==="timed-practice"),false);
 assert.equal(a.timeSummary.recordedCount,1);assert.equal(a.timeSummary.recordedSeconds,92);
 assert.ok(a.limitations.includes("partial-recorded-timing"));
 assert.equal(a.questions[4].cause,null);
 const ambiguous=ready(analyzeSaieExam({result,annotations:[...annotations,{...annotations[0],mapping:{...annotations[0].mapping!,topicId:"other"}}]}));
 assert.equal(ambiguous.topics[0].topicId,undefined);assert.equal(ambiguous.questions[0].cause,null);
 assert.ok(ambiguous.limitations.includes("conflicting-question-annotations-ignored"));
});

test("SAIE reviewed time action requires actual recorded timing, wrong and blank disjoint",()=>{
 const result=makeResult("timed-fixture",[2,1,1,1,1,1]);
 const a=ready(analyzeSaieExam({result,annotations:[{resultId:result._id,number:1,cause:{code:"time",source:"coach-reviewed",reference:"checked"},timing:{seconds:60,source:"recorded",reference:"clock"}}]}));
 assert.equal(a.actions[0].kind,"timed-practice");assert.deepEqual(a.actions[0].questionNumbers,[1]);
 assert.equal(a.actions.length,1);
 assert.doesNotMatch(JSON.stringify(a),/"answers":|"key":|"prompt":/);
});

test("SAIE time budget only compares with full recorded timing; sample labels do not imply timing skill",()=>{
 const result=makeResult("timing-budget",[1,0,2,1,1]);
 const annotations=Array.from({length:5},(_,i):QuestionAnnotation=>({resultId:result._id,number:i+1,timing:{seconds:60,source:"recorded",reference:"clock-"+i}}));
 const timeBudget={resultId:result._id,seconds:250,reference:"budget-fixture",source:"coach-set" as const};
 const a=ready(analyzeSaieExam({result,annotations,timeBudget}));
 assert.equal(a.timeSummary.recordedCoveragePct,100);assert.equal(a.timeSummary.recordedAttemptCount,4);assert.equal(a.timeSummary.meanRecordedAttemptSeconds,60);
 assert.equal(a.timeSummary.budget?.observedMinusBudgetSeconds,50);
 const b=ready(analyzeSaieExam({result,annotations:annotations.slice(0,4),timeBudget}));
 assert.equal(b.timeSummary.budget?.observedMinusBudgetSeconds,null);
 assert.equal(ready(analyzeSaieExam({result,timeBudget:{...timeBudget,resultId:"wrong"}})).timeSummary.budget,null);
});

test("SAIE lightweight historical summaries preserve exact score and bounded topic counts",()=>{
 const rows=Array.from({length:200},(_,i)=>({subject:"ریاضی",topic:"مبحث نمونه "+i,answer:1,difficulty:"نامشخص" as const}));
 const result:SaieExamRecord={_id:"many-topics",at:"2026-12-24T11:00:00Z",scoringRule:SCORE_RULE,...score(rows,rows.map((_,i)=>i%3===0?0:1))};
 const a=ready(analyzeSaieExam({result})),b=summarizeSaieExamRecord(result);
 assert.equal(b.status,"ready");if(b.status!=="ready")throw Error("unexpected");
 assert.deepEqual(b.score,a.score);assert.equal(a.questions.length,200);assert.equal(b.topicCount,200);assert.equal(b.topics.length,50);assert.equal(b.topicSummaryTruncated,true);
 assert.equal(JSON.stringify(b).includes("questionNumbers"),false);assert.equal(JSON.stringify(b).includes("questions"),false);
 const invalid=summarizeSaieExamRecord({...result,percent:99});assert.equal(invalid.status,"unavailable");
});
