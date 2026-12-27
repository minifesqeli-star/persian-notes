import test from "node:test";
import assert from "node:assert/strict";
import {repeatPositivePurchases} from "../serviceMilestoneSnapshot";
const now=Date.parse("2026-12-25T00:00:00Z");
const base={student:"fixture",paid:true,amount:100,at:"2026-12-24T00:00:00Z"};
test("repeat purchases exclude duplicate IDs, grants, pending, future and unknown roster",()=>{
  const first={...base,_id:"a"};
  assert.equal(repeatPositivePurchases(["fixture"],[first,first,
    {...base,_id:"b",amount:0},{...base,_id:"c",paid:false},
    {...base,_id:"d",at:"2027-01-01T00:00:00Z"},
    {...base,_id:"e",student:"outside"}],now),0);
  assert.equal(repeatPositivePurchases(["fixture"],[first,{...base,_id:"f"}],now),1);
});

test("supplemental upgrade is not a renewed subscription",()=>{
 assert.equal(repeatPositivePurchases(["fixture"],[{...base,_id:"a"},{...base,_id:"b",kind:"upgrade"}],now),0);
});
