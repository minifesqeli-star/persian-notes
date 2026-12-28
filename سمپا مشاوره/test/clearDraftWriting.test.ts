import { test } from "node:test";
import assert from "node:assert/strict";
import { clearDraftWriting, hasDraftWriting, lockedChange } from "../editing";
import { cell, newWeek, publishable, schema, saturday, today, when } from "../plan";
import { insertGoals } from "../goalEditing";

test("clear draft writing spans the chosen period, preserves config and locks and roundtrips the chosen date", () => {
  const p = newWeek("دانش‌آموز", "دوازدهم", "مشاور");
  p.startDate = schema.shape.startDate.parse(when(saturday(today()), -1));
  p.weeksCount = 2;
  p.parts = [{id:"a",duration:30},{id:"b",duration:45}];
  p.meta.title = "عنوان اختصاصی";
  p.meta.notes = "یادداشت برنامه";
  p.days = {1:{start:"09:00",gap:10,capacity:90,limit:2}};
  p.busy = [{day:2,start:"11:00",end:"12:00",kind:"مدرسه"}];
  p.blocked = [3];
  p.cells["0_0"] = cell.parse({subject:"زیست",topic:"مرور",categoryId:"textbook"});
  p.cells["0_1"] = cell.parse({subject:"شیمی",topic:"قفل شده",categoryId:"edu_test",locked:true});
  p.cells["3_0"] = cell.parse({subject:"فیزیک",topic:"روز تعطیل"});
  p.cells["13_0"] = cell.parse({subject:"ریاضی",topic:"هفتهٔ دوم"});
  insertGoals(p,1,["هدف روز","هدف دوم"]);
  insertGoals(p,12,["هدف هفتهٔ بعد"]);
  const before = structuredClone(p), next = structuredClone(p);
  assert.equal(hasDraftWriting(p),true);
  clearDraftWriting(next);
  assert.equal(lockedChange(before,next),false);
  assert.deepEqual(next,{...before,retainStartDate:true,cells:{"0_1":before.cells["0_1"]},goals:{},meta:{...before.meta,notes:""}});
  assert.deepEqual(p,before);
  assert.deepEqual(schema.parse(next),next);
  assert.equal(hasDraftWriting(next),false);
  clearDraftWriting(next);
  assert.deepEqual(schema.parse(next),next);
});

test("empty plan and locked-only writing are no-ops; an emptied legacy period is pinned for reload", () => {
  const p=newWeek();
  const original=structuredClone(p);
  clearDraftWriting(p);
  assert.deepEqual(p,original);
  p.startDate=schema.shape.startDate.parse(when(saturday(today()),-1));
  p.meta.notes="یادداشت";
  clearDraftWriting(p);
  assert.equal(p.retainStartDate,true);
  assert.equal(publishable(p),"حداقل یک هدف یا پارت بنویس.");
  assert.deepEqual(schema.parse(p).startDate,p.startDate);
});

test("out-of-period legacy writing is not deleted by the current-period action", () => {
  const p=newWeek();
  p.parts=[{id:"a",duration:30}];
  p.cells["0_0"]=cell.parse({subject:"زیست"});
  p.cells["7_0"]=cell.parse({subject:"شیمی"});
  p.goals={7:[{id:crypto.randomUUID(),text:"هدف خارج از بازه"}]};
  const outside=structuredClone({cell:p.cells["7_0"],goals:p.goals[7]});
  clearDraftWriting(p);
  assert.deepEqual(p.cells,{"7_0":outside.cell});
  assert.deepEqual(p.goals,{7:outside.goals});
  assert.equal(hasDraftWriting(p),false);
});
