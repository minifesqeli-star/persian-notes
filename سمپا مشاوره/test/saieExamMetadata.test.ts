import test from "node:test";
import assert from "node:assert/strict";
import { parseStructuredExamImport,revalidateStructuredExamDraft,structuredResultFields,importedQuestionAnnotations,selectedImportedMetadata,metadataRowSignature,METADATA_CSV_TEMPLATE,MAX_METADATA_BYTES,ExamMetadataError } from "../api/saie/examMetadata";
import { analyzeSaieExam,summarizeSaieExamRecord } from "../api/saie/exam";
import { EXTERNAL_SCORE_RULE } from "../externalExamInput";
const row=(number:number,overrides:Record<string,unknown>={})=>({number,subject:number<4?"زیست‌شناسی":"شیمی",topic:number<4?"نمونه الف":"نمونه ب",state:"correct",classificationSource:"coach-classified",classificationRef:"REF-01",difficulty:"نامشخص",...overrides});
const rows=[
 row(1,{state:"wrong",difficulty:"متوسط",difficultySource:"report-label",difficultyRef:"DIFF-1",skill:"تحلیل",skillSource:"coach-provided",skillRef:"SKILL-1",timeSeconds:0,timeSource:"timer-log-reported",timeRef:"CLOCK-1",cause:"concept",causeSource:"coach-reviewed",causeRef:"CAUSE-1"}),
 row(2),row(3,{state:"blank",cause:"time",causeSource:"student-reported",causeRef:"CAUSE-2"}),row(4),row(5,{state:"wrong",difficulty:"سخت",difficultySource:"coach-provided",difficultyRef:"DIFF-2"}),row(6)
];
const base={title:"کارنامه نمونه مصنوعی",source:"سایر",examDate:"2026-12-20",scoringRule:EXTERNAL_SCORE_RULE,sourceRef:"SHEET-1",stateBasis:"score-sheet",expectedTotal:6,expectedCounts:{correct:3,wrong:2,blank:1},expectedPercent:38.89,format:"json",raw:JSON.stringify(rows)};
const error=(v:unknown)=>assert.throws(()=>parseStructuredExamImport(v),ExamMetadataError);
test("structured exam JSON preserves actual multiple subjects, exact statuses, refs and claimed provenance",()=>{
 const d=parseStructuredExamImport(base);
 assert.deepEqual(d.score,{correct:3,wrong:2,blank:1,total:6,percent:38.9});
 assert.equal(d.officialVerification,"unverified-coach-import");
 assert.equal(d.rows[0].skill?.label,"تحلیل");assert.equal(d.rows[0].timing?.seconds,0);
 assert.equal(d.rows[0].timing?.source,"timer-log-reported");assert.equal(d.rows[2].cause?.source,"student-reported");
 assert.deepEqual(revalidateStructuredExamDraft(d),d);
 assert.equal("raw" in d,false);
});
test("structured CSV handles UTF-8 BOM, normalized Persian numbers, quoted comma and optional empty columns",()=>{
 const header="number,subject,topic,state,classificationSource,classificationRef,difficulty";
 const value="\ufeff"+header+"\r\n۲,فیزیک,\"بخش الف, بخش ب\",blank,report-label,REF-2,نامشخص\r\n۱,ریاضی,نمونه,correct,coach-classified,REF-1,نامشخص";
 const d=parseStructuredExamImport({...base,format:"csv",raw:value,expectedTotal:"۲",expectedCounts:undefined,expectedPercent:undefined,stateBasis:"provided-key"});
 assert.equal(d.rows[1].topic,"بخش الف, بخش ب");assert.deepEqual(d.rows.map(r=>r.number),[1,2]);assert.equal(d.score.percent,50);
 assert.match(METADATA_CSV_TEMPLATE,/classificationSource/);
});
test("structured exam rejects invalid numbering, totals, percentages, unsupported rule and source",()=>{
 error({...base,raw:JSON.stringify(rows.slice(0,5))});
 error({...base,raw:JSON.stringify([row(1),row(1),...rows.slice(2)])});
 error({...base,raw:JSON.stringify([row(8),...rows.slice(1)])});
 error({...base,expectedCounts:{correct:4,wrong:1,blank:1}});
 error({...base,expectedCounts:{correct:3,wrong:2}});
 error({...base,expectedPercent:50});
 error({...base,scoringRule:"other"});
 error({...base,examDate:"2026-02-31"});
 error({...base,source:"fake-provider"});
});
test("structured exam forbids raw question/option/key, asserted official verification and verified mapping",()=>{
 error({...base,officialVerification:"reviewed"});
 error({...base,verified:true});
 for(const field of ["prompt","question","options","key","answer","mapping","topicId","verified"]){
   error({...base,raw:JSON.stringify([{...rows[0],[field]:"not accepted"},...rows.slice(1)])});
 }
});
test("structured exam rejects unsafe refs, copy-pasted question, partial provenance and falsely recorded time",()=>{
 error({...base,sourceRef:"09912345678"});
 error({...base,sourceRef:"https://example.invalid"});
 error({...base,raw:JSON.stringify([{...rows[0],topic:"سؤال کامل چیست؟"},...rows.slice(1)])});
 error({...base,raw:JSON.stringify([{...rows[0],classificationRef:""},...rows.slice(1)])});
 error({...base,raw:JSON.stringify([{...rows[0],difficultySource:""},...rows.slice(1)])});
 error({...base,raw:JSON.stringify([{...rows[0],timeSource:"recorded"},...rows.slice(1)])});
 error({...base,raw:JSON.stringify([{...rows[0],skillRef:""},...rows.slice(1)])});
 error({...base,raw:JSON.stringify([{...rows[0],state:"correct"},...rows.slice(1)])});
 error({...base,raw:JSON.stringify([{...rows[0],timeRef:"contact@example.invalid"},...rows.slice(1)])});
});
test("structured exam enforces CSV shape, malformed JSON and hard byte/row bounds",()=>{
 error({...base,format:"csv",raw:"number,number,subject,topic,state,classificationSource,classificationRef,difficulty\n1,2,درس,مبحث,correct,coach-classified,REF,نامشخص"});
 error({...base,format:"csv",raw:"number,subject,topic,state,classificationSource,classificationRef,difficulty,prompt\n1,درس,مبحث,correct,coach-classified,REF,نامشخص,متن"});
 error({...base,format:"csv",raw:"number,subject,topic,state,classificationSource,classificationRef,difficulty\n1,درس,\"مبحث,correct,coach-classified,REF,نامشخص"});
 error({...base,raw:"{ }"});
 error({...base,raw:"a".repeat(MAX_METADATA_BYTES+1)});
 error({...base,expectedTotal:201});
});
test("structured exam normalized draft revalidates exact score and never upgrades origin",()=>{
 const d=parseStructuredExamImport(base);
 assert.throws(()=>revalidateStructuredExamDraft({...d,score:{...d.score,percent:90}}),ExamMetadataError);
 assert.throws(()=>revalidateStructuredExamDraft({...d,officialVerification:"reviewed"}),ExamMetadataError);
 assert.throws(()=>revalidateStructuredExamDraft({...d,rows:[null,...d.rows.slice(1)]}),ExamMetadataError);
});
test("structured result and SAIE preserve question-level reported labels; no official or measured upgrades",()=>{
 const d=parseStructuredExamImport(base),result={_id:"fixture-import",at:"2026-12-21T11:00:00Z",...structuredResultFields(d,"fixture-import")};
 const a=analyzeSaieExam({result});
 assert.equal(a.status,"ready");if(a.status!=="ready")throw Error("unexpected");
 assert.equal(a.subjects.length,2);assert.equal(a.topics.length,2);assert.equal(a.score.netPercent,38.9);
 assert.equal(a.source.origin,"coach-structured-score-sheet");assert.equal(a.source.keyStatus,"coach-answer-state-unverified");assert.equal(a.source.reviewedMetadata,null);
 assert.equal(a.questions[0].classification?.source,"coach-classified");assert.equal(a.questions[0].reportedSkill?.label,"تحلیل");
 assert.equal(a.questions[0].difficultyEvidence?.source,"report-label");
 assert.equal(a.questions[0].cause?.certainty,"hypothesis");assert.equal(a.questions[2].cause?.source,"student-reported");
 assert.equal(a.timeSummary.recordedCount,0);assert.equal(a.timeSummary.reportedCount,1);assert.equal(a.timeSummary.recordedSeconds,null);
 assert.equal(a.questions[0].mapping,null);assert.equal(a.mappedQuestionCount,0);assert.equal(a.cohort,null);
 assert.ok(a.limitations.includes("coach-imported-answer-states-not-independently-key-verified"));
 assert.equal(a.actions.some(x=>x.kind==="timed-practice"),false);
 assert.doesNotMatch(JSON.stringify(result),/"raw":|"answers":|"key":|"prompt":/);
 const compact=summarizeSaieExamRecord(result);assert.equal(compact.status,"ready");if(compact.status==="ready")assert.equal(compact.source.reportedMetadataReference,null);
});
test("structured result forged annotation does not confer reviewed curriculum mapping or recorded timing",()=>{
 const d=parseStructuredExamImport(base),result={_id:"fixture-import",at:"2026-12-21T11:00:00Z",...structuredResultFields(d,"fixture-import")};
 const annotations=result.metadataAnnotations.map((a,i)=>i===0?{...a,mapping:{verified:true,topicId:"fake",reference:"fake"},timing:{...a.timing,source:"recorded"}}:a);
 const sanitized=importedQuestionAnnotations({...result,metadataAnnotations:annotations});
 assert.ok(sanitized.every(a=>a.mapping===undefined&&a.timing?.source!=="recorded"));
 const a=analyzeSaieExam({result:{...result,metadataAnnotations:annotations}});
 assert.equal(a.status,"ready");if(a.status==="ready"){assert.equal(a.mappedQuestionCount,0);assert.equal(a.timeSummary.recordedCount,0)}
});

test("selected imported metadata is bounded, source checked and contains no scored rows or internal digest",()=>{
 const d=parseStructuredExamImport(base),result={_id:"fixture-import",at:"2026-12-21T11:00:00Z",metadataImportDigest:"hidden-fixture",...structuredResultFields(d,"fixture-import")};
 const detail=selectedImportedMetadata(result)!;
 assert.equal(detail.resultId,result._id);assert.equal(detail.rowSignature,metadataRowSignature(result.rows));assert.match(detail.rowSignature,/^[a-f0-9]{16}$/);assert.equal(detail.metadataAnnotations.length,6);assert.equal("rows" in detail,false);assert.equal("metadataImportDigest" in detail,false);
 assert.equal(selectedImportedMetadata({...result,metadataSourceRef:"contact@example.invalid"}),null);
 assert.equal(selectedImportedMetadata({...result,metadataAnnotations:result.metadataAnnotations.slice(0,5)}),null);
 assert.equal(selectedImportedMetadata({...result,metadataAnnotations:[result.metadataAnnotations[0],...result.metadataAnnotations.slice(0,5)]}),null);
});

test("selected metadata signature detects stale rows; not-loaded/invalid status never claims absence of cause",()=>{
 const d=parseStructuredExamImport(base),result={_id:"fixture-import",at:"2026-12-21T11:00:00Z",...structuredResultFields(d,"fixture-import")};
 const detail=selectedImportedMetadata(result)!;
 const {metadataAnnotations,metadataSourceRef,...list}=result;
 const pending=analyzeSaieExam({result:list});assert.equal(pending.status,"ready");
 if(pending.status==="ready"){assert.equal(pending.source.importedMetadataStatus,"not-loaded");assert.ok(pending.limitations.includes("coach-imported-metadata-not-loaded"));assert.equal(pending.limitations.includes("no-supported-error-cause"),false)}
 const actual=analyzeSaieExam({result:{...list,...detail}});assert.equal(actual.status,"ready");
 if(actual.status==="ready"){assert.equal(actual.source.importedMetadataStatus,"ready");assert.equal(actual.questions[0].cause?.code,"concept")}
 const changed={...list,...detail,rows:list.rows.map((r,i)=>i===0?{...r,topic:"مبحث اصلاح‌شده"}:r)};
 assert.notEqual(metadataRowSignature(changed.rows),detail.rowSignature);
 const stale=analyzeSaieExam({result:changed});assert.equal(stale.status,"ready");
 if(stale.status==="ready"){assert.equal(stale.source.importedMetadataStatus,"invalid");assert.equal(stale.questions[0].cause,null);assert.ok(stale.limitations.includes("coach-imported-metadata-invalid-or-stale"));assert.equal(stale.limitations.includes("no-supported-error-cause"),false)}
});
