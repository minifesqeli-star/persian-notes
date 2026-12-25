import test from "node:test";
import assert from "node:assert/strict";
import { serviceDeliveryEvidence } from "../serviceDeliveryEvidence";
import { newWeek } from "../plan";
const now = Date.parse("2026-12-25T10:00:00Z");
const event = (kind:string,author:string,at:string,date?:string)=>({_id:"synthetic",body:"",kind,author,at,date});
test("meeting schedule is not completed service; only published dated records qualify",()=>{
  const past="2026-12-24T10:00:00Z", future="2026-12-26T10:00:00Z";
  const evidence=serviceDeliveryEvidence({current:{_id:"v",at:past,plan:newWeek()},events:[
    event("meeting","coach",past,past),
    event("meeting","coach",past,future),
    event("analysis","coach",past),
    event("analysisDraft","coach","2026-12-25T09:00:00Z"),
    event("analysis","student","2026-12-25T09:30:00Z"),
  ]},"coach",now);
  assert.deepEqual(evidence,{publishedAt:past,planStatus:"published",upcomingMeetingAt:future,previousScheduledMeetingAt:past,latestAnalysisAt:past});
  assert.equal("completedCalls" in evidence,false);
});
test("empty or invalid data never manufactures a delivery or deadline",()=>{
  const evidence=serviceDeliveryEvidence({current:null,planStatus:"writing",events:[event("meeting","coach","bad","bad"),event("analysis","coach","bad")]},"coach",now);
  assert.deepEqual(evidence,{publishedAt:null,planStatus:"writing",upcomingMeetingAt:null,previousScheduledMeetingAt:null,latestAnalysisAt:null});
});
