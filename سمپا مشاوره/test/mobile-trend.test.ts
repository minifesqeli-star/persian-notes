import test from "node:test";
import assert from "node:assert/strict";
import {metrics} from "../src/studyMetrics";
import {heatLevel,rangeDays,rangeSum,trendAxis,trendDays,trendGroups} from "../src/mobileTrendModel";
const now=Date.parse("2026-03-03T20:31:00Z");
const base={key:"",topic:"",subject:"",version:"",note:"",done:true};
const rows=[{offset:0,minutes:120,tests:25},{offset:0,minutes:65,tests:15},{offset:1,minutes:0,tests:0},{offset:29,minutes:300,tests:5},{offset:30,minutes:50,tests:3},{offset:59,minutes:100,tests:10}].map(r=>({...base,minutes:r.minutes,tests:r.tests,at:new Date(now).toISOString(),recorded:new Date(now-r.offset*86400000).toISOString()}));
test("trend derives actual dated totals and distinguishes zero from absent",()=>{
 const d=trendDays(metrics(rows,now),now);
 assert.deepEqual(d.slice(0,3).map(x=>[x.offset,x.minutes,x.tests]),[[0,185,40],[1,0,0],[2,null,null]]);
 assert.equal(heatLevel(d[0].minutes),"h4");
 assert.equal(heatLevel(d[1].minutes),"zero");
 assert.equal(heatLevel(d[2].minutes),"missing");
 assert.deepEqual(rangeSum(d.slice(0,3)),{reported:2,minutes:185});
 assert.deepEqual(rangeSum(d.slice(2,7)),{reported:0,minutes:null});
});
test("RTL row-major offsets are newest to oldest in current and previous range",()=>{
 const d=trendDays(metrics(rows,now),now);
 for(const p of [7,30,60] as const)assert.deepEqual(rangeDays(d,p,false).map(x=>x.offset),Array.from({length:p},(_,i)=>i));
 assert.deepEqual(rangeDays(d,30,true).map(x=>x.offset),Array.from({length:30},(_,i)=>i+30));
 assert.equal(rangeDays(d,60,true)[0].offset,0);
});
test("period group and scale exclude shortened buckets from weekly bars, retain totals",()=>{
 const d=trendDays(metrics(rows,now),now);
 const g=trendGroups(rangeDays(d,30,false),30);
 assert.deepEqual(g.map(x=>x.length),[7,7,7,7,2]);assert.equal(trendAxis(g,30),300);
 assert.equal(rangeSum(g[4]).minutes,300);assert.equal(rangeSum(rangeDays(d,30,true)).minutes,150);
 assert.deepEqual(trendGroups(rangeDays(d,60,false),60).map(x=>x.length),[7,7,7,7,7,7,7,7,4]);
 assert.equal(trendAxis(trendGroups(rangeDays(d,7,false),7),7),240);
});
