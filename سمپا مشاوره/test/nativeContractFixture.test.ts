import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { appContract } from "../appContract";
test("native offline fixture matches existing versioned server contract",()=>{
  const serverAt="2026-12-25T00:00:00.000Z";
  const expected=appContract({managementRole:false,activeCoach:false,hasProfile:false,closed:false,serverAt});
  const fixture=JSON.parse(readFileSync("native_app/assets/contract-fixture.json","utf8"));
  assert.deepEqual(fixture,expected);
});
