import { test } from "node:test";
import assert from "node:assert/strict";
import type { Result } from "../academic";
import { SCORE_RULE } from "../examEvidence";
import { buildExamReviewWorkspace, examModelContext, validateExamModelDraft, localExamDraft } from "../examAnalysisWorkspace";

const rows:Result["rows"]=[
  ...["درست","غلط","نزده","درست","غلط"].map((status,i)=>({number:i+1,subject:"شیمی نمونه",topic:"الف",difficulty:"نامشخص" as const,status:status as Result["rows"][number]["status"]})),
  {number:6,subject:"شیمی نمونه",topic:"ب",difficulty:"نامشخص",status:"نزده"},
] as Result["rows"];
const result:Result={_id:"fixture",title:"کارنامه نمونه",at:"2026-12-24T00:00:00Z",source:"مدرسه",scoringRule:SCORE_RULE,rows,correct:2,wrong:2,blank:2,percent:22.2};
function ready(r:Result=result,history:Result[]=[]){
  const w=buildExamReviewWorkspace(r,history);assert.equal(w.status,"ready");if(w.status!=="ready")throw Error("fixture unavailable");return w;
}
test("selected exam review computes deterministic percentage, attempted accuracy and exact wrong/blank references",()=>{
  const w=ready();assert.equal(w.netPercent,22.2);assert.equal(w.attemptPercent,66.7);assert.equal(w.attemptedAccuracy,50);
  assert.deepEqual(w.topics.find(t=>t.topic==="الف")?.wrongNumbers,[2,5]);assert.deepEqual(w.topics.find(t=>t.topic==="الف")?.blankNumbers,[3]);
  assert.equal(w.topics.find(t=>t.topic==="ب")?.sampleSmall,true);
});
test("local workflow blocks missing, inconsistent, unknown and unsupported evidence; legacy stays local",()=>{
 for(const r of [{...result,rows:[]},{...result,percent:80},{...result,rows:[{...rows[0],status:"unknown"}] as Result["rows"]},{...result,scoringRule:"another"}])assert.equal(buildExamReviewWorkspace(r).status,"unavailable");
 const w=ready({...result,scoringRule:undefined});assert.equal(w.sourceRule,"legacy-local");assert.throws(()=>examModelContext(w));assert.equal(localExamDraft(w).items.length,2);
});
test("model sees only opaque IDs and counts; small samples only support collecting evidence",()=>{
 const w=ready(),ctx=examModelContext(w),text=JSON.stringify(ctx);
 assert(!text.includes(result.title));assert(!text.includes("شیمی نمونه"));assert(!text.includes("fixture"));
 const a=w.topics.find(t=>t.topic==="الف")!,b=w.topics.find(t=>t.topic==="ب")!;
 assert.deepEqual(validateExamModelDraft(JSON.stringify({items:[{evidenceId:a.evidenceId,action:"review-both"},{evidenceId:b.evidenceId,action:"collect-evidence"}]}),w).items.length,2);
 for(const items of [
  [{evidenceId:"fabricated",action:"review-both"}],
  [{evidenceId:b.evidenceId,action:"review-solution"}],
  [{evidenceId:a.evidenceId,action:"review-both",claim:"نامعلوم"}],
  [{evidenceId:a.evidenceId,action:"review-both"},{evidenceId:a.evidenceId,action:"review-solution"}],
 ])assert.throws(()=>validateExamModelDraft({items},w));
 assert.throws(()=>validateExamModelDraft({items:[{evidenceId:a.evidenceId,action:"review-both"}],mastery:99},w));
});
test("comparisons are only with a prior same-paper identical question coverage and compatible rule",()=>{
 const older={...result,_id:"old",at:"2026-12-20T00:00:00Z"};
 assert.equal(ready(result,[older]).comparison,null);assert.equal(ready({...result,paper:"paper"},[{...older,paper:"different"}]).comparison,null);
 assert.equal(ready({...result,paper:"paper"},[{...older,paper:"paper"}]).comparison?.id,"old");
 assert.equal(ready({...result,paper:"paper"},[{...older,paper:"paper",rows:older.rows.map((r,i)=>i===0?{...r,topic:"ناهمسان"}:r)}]).comparison,null);
 assert.notEqual(ready().signature,ready({...result,_id:"other"}).signature);
});
