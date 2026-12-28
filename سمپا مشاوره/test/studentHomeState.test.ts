import test from "node:test";
import assert from "node:assert/strict";
import { newWeek, setGoals, tasksFor, when } from "../plan";
import { studentHomeState } from "../studentHomeState";
const plan = newWeek();
setGoals(plan, 0, "مرور");
const version = {_id:"v", at:"", plan};
test("missing and future or ended plans never invent today's task", () => {
  assert.equal(studentHomeState({current:null,reports:[],planStatus:"writing"}).target, "plan");
  assert.equal(studentHomeState({current:version,reports:[]},when(plan.startDate,-1)).target, "plan");
  assert.equal(studentHomeState({current:version,reports:[]},when(plan.startDate,7)).target, "plan");
});
test("current day action and completion are based on matching version reports", () => {
  const data = {current:version, reports:[]};
  const pending = studentHomeState(data,plan.startDate);
  assert.equal(pending.target,"today");
  assert.equal(pending.action,"فعالیت بعدی امروز");
  const report = {key:tasksFor(plan)[0].key,version:"v",at:"",subject:"",topic:"",note:"",done:true,minutes:20,tests:0};
  assert.equal(studentHomeState({...data,reports:[report]},plan.startDate).action,"مرور فعالیت‌های امروز");
  assert.equal(studentHomeState({...data,reports:[{...report,version:"old"}]},plan.startDate).action,"فعالیت بعدی امروز");
  assert.equal(studentHomeState(data,when(plan.startDate,1)).action,"مشاهدهٔ امروز");
});
