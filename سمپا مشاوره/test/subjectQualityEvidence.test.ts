import {test} from "node:test";
import assert from "node:assert/strict";
import {score,type Result} from "../academic";
import {subjectQualityEvidence,subjectReportCoverage} from "../subjectQualityEvidence";
const q=(subject:string)=>({subject,topic:"مبحث نمونه",answer:1,difficulty:"متوسط" as const});
const result=(id:string,subject:string,answers:number[],rule="four-choice-negative-third-v1"):Result=>({_id:id,title:id,at:"2026-12-25T00:00:00Z",...score(answers.map(()=>q(subject)),answers),scoringRule:rule});
test("subject quality evidence reports distinct exams, missing subject and invalid rules without pooling",()=>{
 const rows=subjectQualityEvidence([result("one","نمونه",[1,0]),result("two","نمونه",[1,1]),result("three","دیگر",[1]),result("four","نمونه",[1],"unknown")],"نمونه");
 assert.deepEqual(rows.map(x=>[x.kind,x.kind==="observed"?x.percent:null]),[["observed",50],["observed",100],["not-in-exam",null],["unavailable",null]]);
});
test("subject quality report coverage retains recorded zero and does not count invalid or unreported",()=>{
 assert.deepEqual(subjectReportCoverage([{done:false,minutes:0},{done:true,minutes:45},undefined,{done:true,minutes:-1}]),{total:4,reported:2,minutes:45,complete:false});
 assert.deepEqual(subjectReportCoverage([{done:false,minutes:0}]),{total:1,reported:1,minutes:0,complete:true});
});
