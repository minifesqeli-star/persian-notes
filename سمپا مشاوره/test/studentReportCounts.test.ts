import test from "node:test";
import assert from "node:assert/strict";
import {knownCount,countInput,reportBlank,reportCountsText,subjectResponseAccuracy} from "../src/studentReportCounts";
const number=(n:number)=>String(n);
test("UX-100 recorded zero is not omitted",()=>{
 assert.equal(countInput("0"),0);assert.equal(countInput(""),undefined);assert.equal(countInput(" "),undefined);
 for(const invalid of ["-1","1.5","Infinity","n/a"])assert.equal(countInput(invalid),undefined);
 assert.equal(knownCount(null),false);assert.equal(knownCount(undefined),false);
 assert.equal(reportBlank({tests:10,correct:3,wrong:undefined}),undefined);
 assert.equal(reportBlank({tests:10,correct:3,wrong:null}),undefined);
 assert.equal(reportBlank({tests:10,correct:3,wrong:0}),7);
 assert.equal(reportBlank({tests:10,correct:0,wrong:0}),10);
 assert.equal(reportBlank({tests:0,correct:0,wrong:0}),0);
 assert.equal(reportBlank({tests:10,correct:9,wrong:3}),undefined);
});
test("UX-113 partial counts do not fabricate false zeros or negative blanks",()=>{
 assert.equal(reportCountsText({tests:10,correct:3},number),"درست 3؛ غلط و نزده ثبت نشده‌اند.");
 assert.equal(reportCountsText({tests:10,wrong:0},number),"غلط 0؛ درست و نزده ثبت نشده‌اند.");
 assert.equal(reportCountsText({tests:10,correct:3,wrong:0},number),"درست 3، غلط 0، نزده 7");
 assert.equal(reportCountsText({tests:10},number),"درست، غلط و نزده ثبت نشده‌اند.");
 assert.equal(reportCountsText({tests:0},number),"");
 assert.match(reportCountsText({tests:10,correct:8,wrong:4},number),/قابل محاسبه نیست/);
});
test("UX-112 accuracy is unknown for partial or inconsistent evidence, valid for explicit zeros",()=>{
 assert.deepEqual(subjectResponseAccuracy([{tests:10,correct:3}]),{incomplete:true,percent:undefined});
 assert.deepEqual(subjectResponseAccuracy([{tests:10,correct:3,wrong:0}]),{incomplete:false,percent:100});
 assert.deepEqual(subjectResponseAccuracy([{tests:10,correct:0,wrong:3}]),{incomplete:false,percent:0});
 assert.deepEqual(subjectResponseAccuracy([{tests:10,correct:3,wrong:2},{tests:10,correct:1,wrong:4}]),{incomplete:false,percent:40});
 assert.deepEqual(subjectResponseAccuracy([{tests:10,correct:3,wrong:2},{tests:10,correct:1}]),{incomplete:true,percent:undefined});
 assert.deepEqual(subjectResponseAccuracy([{tests:10,correct:3,wrong:2},{tests:0}]),{incomplete:false,percent:60});
 assert.deepEqual(subjectResponseAccuracy([{tests:5,correct:3,wrong:3}]),{incomplete:true,percent:undefined});
 assert.deepEqual(subjectResponseAccuracy([{tests:10,correct:0,wrong:0}]),{incomplete:false,percent:undefined});
 assert.deepEqual(subjectResponseAccuracy([]),{incomplete:false,percent:undefined});
});

test("mobile report numbers accept explicit zero and Persian/Arabic digits but reject unsafe input", async () => {
 const {reportNumber}=await import("../src/studentReportCounts");
 for(const v of ["0","۰","٠"])assert.equal(reportNumber(v,1440),0);
 for(const v of ["۴۵","٤٥","45"])assert.equal(reportNumber(v,1440),45);
 for(const v of ["","-5","1.5","1e2","۱۴۴۱","∞","2 5"])assert.equal(reportNumber(v,1440),undefined);
 assert.equal(reportNumber("9999",9999),9999);
});
