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
  assert.deepEqual(plans[1].highlights,["همهٔ امکانات همراه پایه","تحلیل تخصصی خطاهای هر مبحث","پیگیری مستمرتر"]);
  assert.deepEqual(plans[1].features,plans[1].highlights);
  assert.match(html,/پیگیری و بازبینی<\/th><td role="cell">[^<]+<\/td><td role="cell">پیگیری مستمرتر<\/td><td role="cell">پیگیری مستمرتر<\/td>/);
  assert.match(html,/تحلیل آزمون<\/th><td role="cell">[^<]+<\/td><td role="cell">تحلیل تخصصی خطاهای هر مبحث<\/td><td role="cell">تحلیل تخصصی خطاهای هر مبحث<\/td>/);
  assert.doesNotMatch(html,/در توضیحات فعلی طرح ذکر نشده/);
  for (const label of ["آزمون آمادگی","جلسات رفع اشکال"]) {
    assert.ok(html.includes(`${label}</th><td role="cell">ارائه نمی‌شود</td><td role="cell">ارائه نمی‌شود</td>`));
  }
  assert.equal((html.match(/<td role="cell">ارائه نمی‌شود<\/td>/g)||[]).length,4);
  assert.throws(()=>planComparison([]),/three published/);
});
