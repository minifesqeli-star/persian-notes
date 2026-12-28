import test from "node:test";
import assert from "node:assert/strict";
import {observedShiftWindow,localPerformanceSnapshot} from "../deploy/labPerformance.mjs";
const shift=(startTime:number,value:number,hadRecentInput=false)=>({startTime,value,hadRecentInput});
test("bounded shift observation uses largest session not all-time sum; user shifts omitted",()=>{
  assert.equal(observedShiftWindow([shift(0,.1),shift(200,.2),shift(400,.8,true),shift(2000,.15)]),.1+.2);
  assert.equal(observedShiftWindow([shift(0,1),shift(1000,1)]),1);
  assert.equal(observedShiftWindow([0,900,1800,2700,3600,4500,5400].map(t=>shift(t,1))),6);
});
test("unsupported or unavailable values remain null; field and INP never fabricated",()=>{
  const unsupported=localPerformanceSnapshot({supported:[],lcp:[],shifts:[],longtasks:[]});
  assert.equal(unsupported.observedLargestPaintMs,null);
  assert.equal(unsupported.observedLayoutShiftWindow,null);
  const supported=localPerformanceSnapshot({supported:["largest-contentful-paint","layout-shift","longtask"],lcp:[100,200],shifts:[shift(1,.05)],longtasks:[50,60]});
  assert.equal(supported.observedLargestPaintMs,200);
  assert.equal(supported.observedLayoutShiftWindow,.05);
  assert.equal(supported.observedLongTasks,2);
  assert.equal(supported.inp,null);
  assert.equal(supported.fieldP75,null);
});
