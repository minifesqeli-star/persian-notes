import test from "node:test";
import assert from "node:assert/strict";
import { legacyPurchaseBucket, summarizeLegacyPurchases } from "../legacyPurchasePreflight";
const now=Date.parse("2026-12-25T00:00:00Z");
const paid={tier:"base",paid:true,amount:100,until:"2027-01-01T00:00:00Z"};
test("legacy entitlement and grants remain distinct without converting any order",()=>{
  assert.equal(legacyPurchaseBucket(paid,now),"legacy-paid-active");
  assert.equal(legacyPurchaseBucket({...paid,amount:0},now),"legacy-grant-active");
  assert.equal(legacyPurchaseBucket({...paid,until:new Date(now)},now),"legacy-paid-expired");
  assert.equal(legacyPurchaseBucket({...paid,amount:0,until:new Date(now)},now),"legacy-grant-expired");
  assert.equal(legacyPurchaseBucket({...paid,paid:false},now),"legacy-unconfirmed");
});
test("unknown/mixed schemas and dates are not interpreted as consent, payment or expiry",()=>{
  for(const order of [{...paid,until:"bad"},{...paid,paid:"true"},{...paid,schemaVersion:9},{...paid,amount:-1}])
    assert.equal(legacyPurchaseBucket(order,now),"review-required");
  assert.equal(legacyPurchaseBucket({...paid,schemaVersion:2},now),"v2-separate-storage");
});
test("report only aggregates; input remains untouched and no conversion or release authorization",()=>{
  const rows=[{...paid, student:"synthetic-private-id"},{...paid,paid:false}];
  const before=structuredClone(rows);
  const report=summarizeLegacyPurchases(rows,now);
  assert.equal(report.total,2);
  assert.equal(report.count["legacy-paid-active"],1);
  assert.equal(report.count["legacy-unconfirmed"],1);
  assert.equal(report.automaticConversions,0);
  assert.equal(report.releaseApproved,false);
  assert.ok(!JSON.stringify(report).includes("synthetic-private-id"));
  assert.deepEqual(rows,before);
});
