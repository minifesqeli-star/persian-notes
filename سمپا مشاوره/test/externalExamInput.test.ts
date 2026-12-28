import test from "node:test";
import assert from "node:assert/strict";
import { previewExternalAnswers,isExamDate } from "../externalExamInput";
import { score } from "../academic";
test("twenty-question negative-third example preserves exact preview and stored rounding",()=>{
  const answers="۱".repeat(12)+"۲".repeat(4)+"۰".repeat(4);
  const p=previewExternalAnswers(answers,"۱".repeat(20));
  assert.deepEqual([p.correct,p.wrong,p.blank,p.percent],[12,4,4,53.33]);
  const s=score([...p.key].map(k=>({subject:"نمونه",topic:"نمونه",answer:+k,difficulty:"نامشخص" as const})),[...p.answers].map(Number));
  assert.equal(s.percent,53.3);
  assert.equal(s.rows[0].difficulty,"نامشخص");
});
test("rejects missing/invalid key and answer strings, including mismatched lengths",()=>{
  assert.throws(()=>previewExternalAnswers("12","1"),/برابر نیست/);
  assert.throws(()=>previewExternalAnswers("15","12"),/۰ تا ۴/);
  assert.throws(()=>previewExternalAnswers("1","0"),/۱ تا ۴/);
  assert.throws(()=>score([],[]),/معتبر/);
});
test("exam date roundtrip rejects invalid calendar dates",()=>{
  assert.equal(isExamDate("2026-02-29"),false);
  assert.equal(isExamDate("2026-12-24"),true);
});
