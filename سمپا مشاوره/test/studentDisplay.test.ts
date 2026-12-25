import test from "node:test";
import assert from "node:assert/strict";
import { studentDisplay, studentDisplayReference } from "../studentDisplay";
test("same names and grades have stable distinct visual record references", () => {
  const a=studentDisplay({student:"synthetic-record-a",name:"نمونه",grade:"یازدهم ریاضی",serviceState:"active"});
  const b=studentDisplay({student:"synthetic-record-b",name:"نمونه",grade:"یازدهم ریاضی",serviceState:"limited"});
  assert.notEqual(a.reference,b.reference);
  assert.equal(a.reference,studentDisplayReference("synthetic-record-a"));
  assert.match(a.reference,/^[a-z0-9]{5}-[a-z0-9]{3}$/);
  assert.doesNotMatch(a.label,/synthetic-record/);
  assert.match(a.label,/دوره فعال/);
  assert.match(b.label,/بدون دوره فعال/);
});
test("missing grade and legacy status remain explicitly unknown",()=>{
  const item=studentDisplay({student:"fixture-1",name:"نمونه"});
  assert.match(item.label,/پایه\/رشته ثبت نشده/);
  assert.match(item.label,/وضعیت دوره نامشخص/);
});
