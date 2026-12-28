import {test} from "node:test";
import assert from "node:assert/strict";
import {summarizePlanningHistory} from "../planningHistoryEvidence";
test("reported zero minutes and missing reports have distinct evidence and totals",()=>{
 const r=summarizePlanningHistory([{done:false,minutes:0},{done:true,minutes:40},undefined,{done:false,minutes:-1}],7);
 assert.deepEqual(r,{total:4,recordedMinutes:40,reported:2,done:1,unfinished:1,unreported:2,coveredDays:7,comparable:false});
});
test("prior-week comparison is enabled only with complete valid reports and full plan coverage",()=>{
 assert.equal(summarizePlanningHistory([{done:true,minutes:0}],7).comparable,true);
 assert.equal(summarizePlanningHistory([{done:true,minutes:0}],6).comparable,false);
 assert.equal(summarizePlanningHistory([],7).comparable,false);
});
