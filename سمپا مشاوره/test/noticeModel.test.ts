import test from "node:test";
import assert from "node:assert/strict";
import { buildNotices } from "../noticeModel";
const base={name:"نمونه",student:"fixture-student",assigned:true,pending:0,remaining:null};
test("duplicate pulse rows produce distinct stable in-panel notices by event kind",()=>{
  const row={...base,published:"2026-12-24T11:00:00Z",event:{kind:"message",at:"2026-12-24T12:00:00Z"},meeting:"2026-12-25T09:00:00Z"};
  const notices=buildNotices([row,row],false);
  assert.equal(notices.length,3);
  assert.equal(new Set(notices.map(n=>n.key)).size,3);
  assert.deepEqual(notices.map(n=>n.kind),["meeting-upcoming","message","published"]);
  assert.ok(notices.every(n=>!n.label.includes(base.name)));
});
test("coach reports and scores stay separate; invalid or private event timestamps are not invented",()=>{
  const notices=buildNotices([{...base,latest:"bad",event:{kind:"private",at:"2026-12-24T12:00:00Z"},score:{at:"2026-12-24T12:00:00Z",percent:50}}],true);
  assert.equal(notices.length,1); assert.equal(notices[0].kind,"score");
  assert.match(notices[0].label,/نمونه/);
});
