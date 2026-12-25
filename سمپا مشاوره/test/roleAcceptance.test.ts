import test from "node:test";
import assert from "node:assert/strict";
import {roleAcceptance,roleAcceptanceGates} from "../roleAcceptance";
const commit="a".repeat(40);
const evidence=roleAcceptanceGates.map((gate,i)=>({gate,candidateCommit:commit,environment:"staging" as const,verified:true,reviewReference:"review-fixture-"+i}));
test("role readiness requires each independent review for the exact candidate",()=>{
  assert.equal(roleAcceptance(commit,[]).missing.length,roleAcceptanceGates.length);
  assert.deepEqual(roleAcceptance(commit,evidence.slice(1)).missing,[roleAcceptanceGates[0]]);
  assert.equal(roleAcceptance("b".repeat(40),evidence).checklistComplete,false);
  assert.equal(roleAcceptance(commit,[...evidence,evidence[0]]).checklistComplete,false);
});
test("complete synthetic checklist never grants authorization or release approval",()=>{
  assert.deepEqual(roleAcceptance(commit,evidence),{missing:[],checklistComplete:true,releaseApproved:false});
  assert.equal(roleAcceptance(commit,evidence.map(e=>({...e,verified:false}))).checklistComplete,false);
});
