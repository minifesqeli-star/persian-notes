import { test } from "node:test";
import assert from "node:assert/strict";
import { blank, cell, times } from "../plan";
import { localPlanSuggestion, validateLocalPlanSuggestion } from "../localPlanSuggestion";
import { loadDay } from "../scheduling";
const task = { subject: "درس نمونه", topic: "مرور مبحث نمونه", minutes: 45, tests: 0 };
test("local suggestion respects blocked days, existing locked work and explicit capacity", () => {
  const p = blank(); p.weeksCount = 1;
  p.blocked = [0,1,2,3,4,5];
  p.cells["6_0"] = cell.parse({ subject: "مبحث ثابت", duration: 60, locked: true });
  const before = structuredClone(p);
  const suggestion = localPlanSuggestion(p, task, 110);
  assert.ok(suggestion && suggestion.op === "add");
  assert.equal(suggestion.key.split("_")[0], "6");
  const next = validateLocalPlanSuggestion(p, suggestion, 110);
  assert.deepEqual(p, before);
  assert.deepEqual(next.cells["6_0"], p.cells["6_0"]);
  assert.deepEqual(times(next, 6)[0], times(p,6)[0]);
  assert.equal(loadDay(next, 6), 105);
});
test("unknown capacity or insufficient available time never generates a forced proposal", () => {
  const p = blank(); p.weeksCount = 1;
  assert.throws(() => localPlanSuggestion(p, task, 0));
  assert.equal(localPlanSuggestion(p, task, 20), null);
  p.blocked = [0,1,2,3,4,5];
  p.busy = [{ day: 6, start: "00:00", end: "23:59", title: "busy" } as typeof p.busy[number]];
  assert.equal(localPlanSuggestion(p, task, 120), null);
});
test("a stale local suggestion is revalidated before application", () => {
  const p = blank(); p.weeksCount = 1;
  const suggestion = localPlanSuggestion(p, task, 90);
  assert.ok(suggestion);
  p.cells[suggestion.key] = cell.parse({ subject: "پارت جدید", duration: 45 });
  assert.throws(() => validateLocalPlanSuggestion(p, suggestion, 90));
});

import { localPlanBatch, validateLocalPlanBatch } from "../localPlanSuggestion";
test("batch preserves original, accounts for prior proposals and reports unplaced task",()=>{
  const p = blank(); p.weeksCount = 1; p.blocked=[0,1,2,3,4,5];
  p.cells["6_0"]=cell.parse({subject:"ثابت",duration:30,locked:true});
  const before=structuredClone(p);
  const draft=localPlanBatch(p,[task,{...task,subject:"دوم"},{...task,subject:"سوم"}],130);
  assert.equal(draft.items.length,2);
  assert.equal(draft.unplaced.length,1);
  assert.equal(draft.unplaced[0].index,2);
  const result=validateLocalPlanBatch(p,draft.items,130);
  assert.equal(loadDay(result,6),120);
  assert.deepEqual(p,before);
  assert.deepEqual(result.cells["6_0"],p.cells["6_0"]);
  assert.equal(new Set(draft.items.map(i=>i.key)).size,2);
});
test("batch subset is validated again and stale work is rejected",()=>{
  const p=blank();p.weeksCount=1;
  const d=localPlanBatch(p,[task,task],90);
  assert.equal(d.items.length,2);
  assert.ok(validateLocalPlanBatch(p,[d.items[1]],90));
  p.cells[d.items[1].key]=cell.parse({subject:"new",duration:20});
  assert.throws(()=>validateLocalPlanBatch(p,d.items,90));
  assert.throws(()=>localPlanBatch(p,Array(6).fill(task),90));
});
