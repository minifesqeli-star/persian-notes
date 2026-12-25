import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeExamEvidence, netPercent } from "../examEvidence";
const rows = ["درست", "غلط", "نزده", "درست", "غلط"].map((status,i) => ({
  subject: "درس نمونه", topic: "مبحث نمونه", status, number: i+1,
}));
const result = { rows, correct: 2, wrong: 2, blank: 1, percent: 26.7 };
test("deterministic topic evidence matches negative-marking score and question references", () => {
  const e = analyzeExamEvidence(result);
  assert.equal(e.status, "ready");
  if (e.status !== "ready") throw new Error("missing evidence");
  assert.equal(netPercent(e.totals), 26.7);
  assert.equal(e.topics[0].suggestion, "review-errors");
  assert.deepEqual(e.topics[0].questionNumbers, [1,2,3,4,5]);
  assert.equal(e.topics[0].sampleSmall, false);
});
test("small samples do not imply mastery or weakness; missing and mismatched results are withheld", () => {
  const small = analyzeExamEvidence({ rows: [rows[1]], correct: 0, wrong: 1, blank: 0, percent: -33.3 });
  assert.equal(small.status, "ready");
  if (small.status === "ready") assert.equal(small.topics[0].suggestion, "more-evidence");
  for (const input of [{...result, percent: 80}, {...result, rows: []}, {...result, rows: [rows[0],rows[0]]}, {...result, rows: [{...rows[0], status:"unknown"}]}])
    assert.equal(analyzeExamEvidence(input).status, "unavailable");
});

test("an explicitly unsupported scoring rule is not treated as standard negative marking",()=>{
 const value=analyzeExamEvidence({rows:[{number:1,subject:"نمونه",topic:"نمونه",status:"درست"}],correct:1,wrong:0,blank:0,percent:100,scoringRule:"unverified-rule"});
 assert.equal(value.status,"unavailable");
 if(value.status==="unavailable")assert.equal(value.reason,"unsupported-rule");
});
