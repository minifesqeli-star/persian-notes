import test from "node:test";
import assert from "node:assert/strict";
import { planComparison } from "../seo/planComparison.mjs";
import { plans } from "../src/publicContent";
test("plan comparison derives known features from published descriptions and links current prices",()=>{
  const html=planComparison(plans);
  for(const plan of plans) assert.ok(html.includes(plan.name));
  for (const feature of [plans[0].features[2],plans[1].features[2],plans[2].features[1],plans[2].features[2]]) assert.ok(html.includes(feature));
  assert.match(html,/href="\/#plans"/);
  assert.match(html,/scope="row"/);
  assert.equal((html.match(/بدون آزمون آمادگی/g)||[]).length,1);
  assert.match(html,/تحلیل تخصصی خطا و پیشنهاد تمرین اصلاحی<\/td>/);
  assert.match(html,/در توضیحات فعلی طرح ذکر نشده/);
  assert.throws(()=>planComparison([]),/three published/);
});
