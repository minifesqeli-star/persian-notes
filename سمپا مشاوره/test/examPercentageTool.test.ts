import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateExamPercent } from "../public/percent-calculator.mjs";
import { netPercent } from "../examEvidence";
test("calculator accepts Persian/Arabic digits, preserves negative marks and matches study engine",()=>{
  assert.deepEqual(calculateExamPercent("۱۲","٣","۵"),{correct:12,wrong:3,blank:5,total:20,percent:55});
  assert.equal(calculateExamPercent(0,1,0).percent,-33.3);
  assert.equal(calculateExamPercent(2,2,1).percent,netPercent({correct:2,wrong:2,blank:1,total:5}));
});
test("calculator rejects empty, negative, decimal and zero-total values",()=>{
  for (const v of ["","-1","1.5","xx","10001"]) assert.throws(()=>calculateExamPercent(v,1,0));
  assert.throws(()=>calculateExamPercent(0,0,0));
});
