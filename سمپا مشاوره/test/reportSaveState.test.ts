import { test } from "node:test";
import assert from "node:assert/strict";
import { saveReportAndRefresh } from "../src/reportSaveState";

test("confirmed report success refreshes once after resetting timer", async () => {
  const calls: string[] = [];
  assert.equal(await saveReportAndRefresh(
    async () => { calls.push("write"); },
    () => { calls.push("reset"); },
    async () => { calls.push("refresh"); },
  ), "fresh");
  assert.deepEqual(calls, ["write", "reset", "refresh"]);
});

test("failed refresh does not imply rejected report or repeat the write", async () => {
  let writes = 0;
  let resets = 0;
  assert.equal(await saveReportAndRefresh(
    async () => { writes++; },
    () => { resets++; },
    async () => { throw Error("offline"); },
  ), "stale");
  assert.equal(writes, 1);
  assert.equal(resets, 1);
});

test("failed write leaves the timer and draft intact", async () => {
  let changes = 0;
  await assert.rejects(saveReportAndRefresh(
    async () => { throw Error("not saved"); },
    () => { changes++; },
    async () => { changes++; },
  ), /not saved/);
  assert.equal(changes, 0);
});
