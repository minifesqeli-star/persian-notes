import test from "node:test";import assert from "node:assert/strict";
import {isSaieContextView} from "../saieIntegrationView";
import {saieProfileSelection,saieTehranDay} from "../saieIntegrationProfile";
test("SAIE does not guess free-text profile fields",()=>{
 assert.deepEqual(saieProfileSelection({grade:"دوازدهم تجربی",level:"متوسط",goal:"کنکور و امتحانات نهایی"}),{grade:12,field:"experimental",level:"average",goal:"balanced"});
 assert.deepEqual(saieProfileSelection({grade:"۱۰ ریاضی",level:"قوی",goal:"امتحانات نهایی"}),{grade:10,field:"math",level:"strong",goal:"finals"});
 assert.deepEqual(saieProfileSelection({grade:"فارغ‌التحصیل انسانی",level:"ضعیف",goal:"کنکور"}),{grade:"graduate",field:"humanities",level:"weak",goal:"konkur"});
 assert.deepEqual(saieProfileSelection({grade:"دهم و یازدهم",level:"",goal:"پزشکی"}),{grade:null,field:null,level:"unknown",goal:null});
 assert.equal(saieProfileSelection({goal:"کنکور یا نهایی"}).goal,null);
});
test("SAIE uses actual Tehran date and academic year without fixed calendar year",()=>{
 assert.deepEqual(saieTehranDay(new Date("2026-09-23T12:00:00Z")),{academicYear:"1405-1406",asOf:"2026-09-23"});
 assert.deepEqual(saieTehranDay(new Date("2026-09-21T22:00:00Z")),{academicYear:"1404-1405",asOf:"2026-09-22"});
 assert.deepEqual(saieTehranDay(new Date("2026-03-21T00:00:00Z")),{academicYear:"1404-1405",asOf:"2026-03-21"});
});
test("Malformed optional server context never blocks local strategy",()=>{assert.equal(isSaieContextView({version:"saie-context-v1",mode:"local"}),false);assert.equal(isSaieContextView({version:"saie-context-v1",mode:"local",calendar:{academicYear:"1405-1406",asOf:"2026-12-26"},limitations:[],serviceLevel:1,selection:{grade:12,field:"experimental"},profile:{version:"v",academic:{},examSummary:{},limitations:[],capacity:{weeklyUpperBoundMinutes:null},history:{totals:{reportCoveragePct:null,completionAmongReportedPct:null}},subjects:[]},latestExam:null,knowledge:null}),true);});