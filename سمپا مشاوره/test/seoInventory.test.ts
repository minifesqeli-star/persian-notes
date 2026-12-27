import test from "node:test";
import assert from "node:assert/strict";
import { buildSeoInventory } from "../seo/inventory.mjs";
const origin = "https://sampastudy.ir";
test("intent inventory distinguishes review drafts and local build evidence",()=>{
  const result = buildSeoInventory([{slug:"",title:"سمپا"},{slug:"spaced-practice",title:"مرور",indexable:false}],origin);
  assert.equal(result[0].url,origin+"/");
  assert.equal(result[0].state,"local_build_only");
  assert.equal(result[1].state,"review_pending");
  assert.equal(result[1].indexable,false);
  assert.ok(result.every(p=>p.intent));
});
test("new public pages require explicit intent and unique canonical URLs",()=>{
  assert.throws(()=>buildSeoInventory([{slug:"new",title:"new"}],origin),/Missing documented/);
  assert.throws(()=>buildSeoInventory([{slug:"",title:"x"},{slug:"",title:"y"}],origin),/Duplicate inventory/);
});

test("query ownership and intent are explicit without invented traffic estimates", async()=>{
  const {keywordMap}=await import("../seo/inventory.mjs");
  const terms=Object.values(keywordMap);
  assert.equal(new Set(terms.map(x=>x[0])).size,terms.length);
  for(const [slug,expected] of [
    ["","مشاوره کنکور آنلاین"],["plans","هزینه مشاوره کنکور"],
    ["exam-percentage","محاسبه درصد کنکور با نمره منفی"],["study-plan","برنامه ریزی هفتگی کنکور"],
    ["daily-test-count","روزی چند تست برای کنکور بزنیم"],["finals-konkur-plan","برنامه ریزی همزمان کنکور و امتحانات نهایی"],
    ["study-report","گزارش کار روزانه کنکور"],
  ]){
    const row=buildSeoInventory([{slug,title:"Fixture"}],origin)[0];
    assert.equal(row.primaryKeyword,expected);assert.ok(row.relatedKeywords.length);
    assert.ok(!("searchVolume" in row));assert.equal(row.state,"local_build_only");
  }
});
test("three original guides have distinct titles, substantive sections, and accessible tables", async()=>{
 const {planningGuides,weeklyTable}=await import("../seo/planningGuides.mjs");
 assert.equal(planningGuides.length,3);
 assert.equal(weeklyTable.match(/scope="row"/g)?.length,7);
 const rows=buildSeoInventory(planningGuides,origin);
 assert.equal(new Set(rows.map(r=>r.primaryKeyword)).size,3);
 for(const guide of planningGuides){
  assert.ok(guide.sections.length>=5);assert.match(guide.body,/<table><caption>/);assert.match(guide.body,/scope="col"/);assert.match(guide.body,/scope="row"/);
  assert.ok(guide.sections.flat().join(" ").length>1000);
  assert.ok(guide.sections.some(([,text])=>text.includes('href="/')));
  assert.doesNotMatch(guide.description,/تضمین رتبه|رتبه برتر تضمینی|درصد تضمینی/);
 }
 assert.match(planningGuides[0].sections.flat().join(" "),/۹۵ تست و ۱۲۰ دقیقه/);
});
