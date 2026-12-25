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
