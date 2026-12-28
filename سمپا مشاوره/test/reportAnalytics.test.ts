import test from "node:test";
import assert from "node:assert/strict";
import {resolveReportAnalytics} from "../src/reportAnalytics";
import type {Report} from "../src/types";
const a="2026-12-01T10:00:00Z",b="2026-12-20T10:00:00Z";
const row=(version:string,minutes:number,tests:number,at=a,key="0_0"):Report=>({version,key,minutes,tests,done:true,at,recorded:at,subject:"زیست",topic:"نمونه",note:""});
const v1=row("a",20,5),v2=row("b",30,8,b),v3=row("c",0,0,b);
const lineage=[{_id:"a",at:a},{_id:"b",at:b,inherited:{"0_0":"a"}},{_id:"c",at:b,inherited:{"0_0":"b"}}];
test("weekly analytics picks the inherited edit at the original date, not both rows",()=>{
 const raw=[v1,v2],before=structuredClone(raw);const r=resolveReportAnalytics(raw,lineage);
 assert.equal(r.length,1);assert.equal(r[0].report.minutes,30);assert.equal(r[0].report.tests,8);assert.equal(r[0].recordedAt,a);assert.equal(r[0].provenance,"inherited");assert.deepEqual(raw,before)
});
test("transitive correction zero is observed data; independent same task key survives",()=>{
 const r=resolveReportAnalytics([v1,v2,v3,row("d",10,2,b)],lineage);assert.equal(r.length,2);
 const current=r.find(x=>x.originVersion==="a")!;assert.equal(current.report.minutes,0);assert.equal(current.recordedAt,a);
 assert.equal(r.reduce((n,x)=>n+x.report.minutes,0),10)
});
test("origin metadata restores an old recorded day; missing origin and cycle are unknown",()=>{
 assert.equal(resolveReportAnalytics([v2],lineage,[v1])[0].recordedAt,a);assert.equal(resolveReportAnalytics([v2],lineage)[0].recordedAt,null);
 const invalid=resolveReportAnalytics([v1,v2],[{_id:"a",inherited:{"0_0":"b"}},{_id:"b",inherited:{"0_0":"a"}}]);assert(invalid.every(r=>r.provenance==="invalid"&&r.recordedAt===null))
});
