import test from "node:test";
import assert from "node:assert/strict";
import { newWeek, schema } from "../plan";
import { overview } from "../coaching";
test("daily start and slot settings do not invent study capacity",()=>{
  const plan=newWeek();
  plan.days={"0":{start:"08:00",limit:1,gap:10}};
  const parsed=schema.parse(plan);
  assert.equal(parsed.days?.[0]?.capacity,undefined);
  assert.equal(overview(parsed,0,0).days[0].capacity,0);
  assert.equal(overview(parsed,0,180).days[0].capacity,180);
});
test("explicit valid override wins and invalid positive range stays rejected",()=>{
  const p=newWeek();
  p.days={"0":{start:"08:00",limit:1,gap:10,capacity:95}};
  assert.equal(overview(schema.parse(p),0,180).days[0].capacity,95);
  p.days[0].capacity=0;
  assert.equal(schema.safeParse(p).success,false);
});
