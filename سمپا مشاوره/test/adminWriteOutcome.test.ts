import test from "node:test";
import assert from "node:assert/strict";
import { finishAdminWrite } from "../adminWriteOutcome";

test("confirmed admin write and unavailable refresh do not repeat mutation", async () => {
  let writes = 0, closed = 0, refreshes = 0;
  assert.equal(await finishAdminWrite(async () => { writes++; }, () => { closed++; }, async () => { refreshes++; return false; }), "stale");
  assert.deepEqual([writes, closed, refreshes], [1,1,1]);
});
test("uncertain write preserves form and does not refresh or retry", async () => {
  let closed = 0, refreshes = 0, writes = 0;
  await assert.rejects(finishAdminWrite(async () => { writes++; throw Error("offline"); }, () => { closed++; }, async () => { refreshes++; return true; }), /پیش از تکرار/);
  assert.deepEqual([writes,closed,refreshes],[1,0,0]);
});
test("successful refresh confirms write; thrown refresh is stale", async () => {
  assert.equal(await finishAdminWrite(async () => {}, () => {}, async () => true), "confirmed");
  assert.equal(await finishAdminWrite(async () => {}, () => {}, async () => { throw Error("offline"); }), "stale");
});
