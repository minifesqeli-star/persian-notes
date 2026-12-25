import test from "node:test";
import assert from "node:assert/strict";
import { emptyRosterFilters, matchesRosterFilters } from "../adminRosterFilters";
import { lifecycleLabels } from "../studentLifecycle";
const now=Date.parse("2026-12-25T10:00:00Z");
const row={status:"subscribed-awaiting-counselor" as const,billing:"active-paid",grade:"دوازدهم تجربی",registeredAt:"2026-12-23T10:00:00Z",nearRenewal:false};
test("status, coach, grade, billing and date combine rather than replace",()=>{
  const filters={status:lifecycleLabels["subscribed-awaiting-counselor"], coach:"unassigned", grade:row.grade,billing:"active-paid",registered:"7"};
  assert.equal(matchesRosterFilters(row,filters,now),true);
  assert.equal(matchesRosterFilters({...row,coach:"other"},filters,now),false);
  assert.equal(matchesRosterFilters({...row,billing:"active-grant"},filters,now),false);
  assert.equal(matchesRosterFilters({...row,grade:"ریاضی"},filters,now),false);
  assert.equal(matchesRosterFilters({...row,registeredAt:"2026-11-01T10:00:00Z"},filters,now),false);
});
test("unknown dates are not treated as recent and can be filtered distinctly",()=>{
  assert.equal(matchesRosterFilters({...row,registeredAt:undefined},{...emptyRosterFilters,registered:"7"},now),false);
  assert.equal(matchesRosterFilters({...row,registeredAt:undefined},{...emptyRosterFilters,registered:"unknown"},now),true);
  assert.equal(matchesRosterFilters(row,{...emptyRosterFilters,status:"نزدیک تمدید"},now),false);
});
