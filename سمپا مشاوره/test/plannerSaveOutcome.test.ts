import test from "node:test";
import assert from "node:assert/strict";
import { finishPlannerSave } from "../plannerSaveOutcome";
test("failed or uncertain write leaves revision untouched and does not refresh",async()=>{
  let remembered=0, refreshed=0;
  const r=await finishPlannerSave(async()=>{throw Error("conflict")},()=>{remembered++},async()=>{refreshed++});
  assert.equal(r.kind,"failed");
  assert.equal(remembered,0); assert.equal(refreshed,0);
});
test("confirmed write with failed refresh remains confirmed but stale",async()=>{
  let writes=0,revision=0;
  const r=await finishPlannerSave(async()=>{writes++; return 7},n=>{revision=n},async()=>{throw Error("offline")});
  assert.equal(r.kind,"stale"); assert.equal(writes,1); assert.equal(revision,7);
});
test("confirmed write refreshes only once",async()=>{
  let refreshed=0;
  assert.deepEqual(await finishPlannerSave(async()=>5,()=>{},async()=>{refreshed++}),{kind:"confirmed"});
  assert.equal(refreshed,1);
});
