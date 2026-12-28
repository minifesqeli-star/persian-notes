import { test } from "node:test";
import assert from "node:assert/strict";
import { assertSyntheticPurchaseScope } from "../api/purchaseSyntheticRepository";
test("synthetic adapter refuses non-test mode and non-fixture database/collection",()=>{
  assert.doesNotThrow(()=>assertSyntheticPurchaseScope("test","sampa_consult_synthetic","purchase_v2_fixtures","fixture-fixture"));
  for (const [mode,db,collection,id] of [
    ["production","sampa_consult_synthetic","purchase_v2_fixtures","fixture-demo"],
    ["test","live","purchase_v2_fixtures","fixture-demo"],
    ["test","sampa_consult_synthetic","orders","fixture-demo"],
    ["test","sampa_consult_synthetic","purchase_v2_fixtures","live"],
  ]) assert.throws(()=>assertSyntheticPurchaseScope(mode,db,collection,id));
});
