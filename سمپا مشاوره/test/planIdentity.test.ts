import test from "node:test";
import assert from "node:assert/strict";
import { PLAN_NAMES,planNameForLevel,orderMatchingLevel } from "../planIdentity";
import { plans } from "../src/publicContent";
import { tiers } from "../src/adminData";
test("student, coach, admin and public plan labels share the same stable keys",()=>{
  assert.equal(tiers,PLAN_NAMES);
  assert.deepEqual(plans.map(p=>p.name),[PLAN_NAMES.base,PLAN_NAMES.smart,PLAN_NAMES.all]);
  assert.equal(planNameForLevel(2),PLAN_NAMES.smart);
  assert.equal(planNameForLevel(9),"سطح دسترسی نامشخص");
});
test("expiry only describes an active order at the actual entitlement tier",()=>{
  const now=Date.parse("2026-12-25T00:00:00Z");
  const smart={paid:true,tier:"smart",until:"2026-12-26T00:00:00Z"};
  const base={paid:true,tier:"base",until:"2027-01-03T00:00:00Z"};
  assert.equal(orderMatchingLevel([base,smart],2,now),smart);
  assert.equal(orderMatchingLevel([base],2,now),undefined);
  assert.equal(orderMatchingLevel([{...smart,paid:false}],2,now),undefined);
});
