import { test } from "node:test";
import assert from "node:assert/strict";
import { appContract } from "../appContract";
const fixture={managementRole:false,activeCoach:false,hasProfile:false,closed:false,serviceLevel:0,serverAt:"2026-12-25T00:00:00.000Z"};
test("versioned app discovery identifies a new account without claiming active service",()=>{
  const d=appContract(fixture);
  assert.equal(d.contractVersion,1);
  assert.equal(d.accountState,"registered");
  assert.deepEqual(d.surfaceHints,["student"]);
  assert.equal(d.purchaseFirstV2Live,false);
});
test("coach, active service and management factor hints do not expose account data",()=>{
  assert.deepEqual(appContract({...fixture,activeCoach:true}).surfaceHints,["coach"]);
  const d=appContract({...fixture,managementRole:true,hasProfile:true,serviceLevel:2});
  assert.equal(d.accountState,"service-active");
  assert.equal(d.studentServiceTier,2);
  assert.equal(d.managementRequiresServerFactor,true);
  assert.equal("email" in d,false);
  assert.equal("student" in d,false);
  assert.equal(appContract({...fixture,hasProfile:true,serviceLevel:undefined}).accountState,"service-unknown");
});
