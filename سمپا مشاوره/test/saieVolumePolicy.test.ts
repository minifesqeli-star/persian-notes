import test from "node:test";
import assert from "node:assert/strict";
import {newWeek, sessions, cell} from "../plan";
import {library} from "../saie/library";
import {adaptivePlan} from "../saie/adaptive";
import {konkurRequest} from "../saie/konkurPlan";
import {studyVolumeBands, referenceRate, durationFor, questionRate, courseKey, minimumTestMinutes} from "../saie/volumePolicy";
import {validateStrategicBatch, type StrategicPlanningInput} from "../saie/strategicPlanning";
const input=(level: "weak"|"average"|"strong", cap:number,kind:"week"|"day"|"part"="week"):StrategicPlanningInput=>{
 const plan=newWeek();plan.startDate={year:1405,month:10,day:5};
 return {plan,scope:{kind,day:0,part:0},fromDay:0,profile:{grade:12,field:"experimental",level,goal:"konkur"},dailyCapacityMinutes:cap,weeklyCapacityHours:0,topics:[]};
};
test("configured bands, all four batch rates, and exact 150/120/150/150 duration",()=>{
 assert.deepEqual(studyVolumeBands,{weak:[40,75],average:[75,120],strong:[120,200]});
 for(const [subject,count,duration] of [["زیست‌شناسی ۳",45,150],["فیزیک ۳",30,120],["شیمی ۳",35,150],["ریاضی ۳",30,150]] as const){
  assert.ok(referenceRate(subject));assert.equal(durationFor(count,questionRate(subject,true,false)),duration);
 }
 for(const level of ["weak","average","strong"] as const) {
  const r=konkurRequest({level,goal:"konkur"},"",420)!;
  assert.deepEqual([r.low,r.high],studyVolumeBands[level]);
 }
 assert.deepEqual([konkurRequest({level:"weak",goal:"konkur"},"روزی ۱۲ تست",420)?.low,konkurRequest({level:"weak",goal:"konkur"},"روزی ۱۲ تست",420)?.high],[12,12]);
 assert.equal(konkurRequest({level:"unknown",goal:"konkur"},"",420),undefined);
});
test("actual adaptive draft respects level, day capacity, grouping, auto rounding and replay",()=>{
 for(const level of ["weak","average","strong"] as const)for(const kind of ["week","day","part"] as const){
  const b=input(level,600,kind);const before=structuredClone(b);
  const {input:effective,result}=adaptivePlan(b,{text:"",weak:[]});
  assert.deepEqual(b,before);assert.ok(result.items.length,level+" "+kind);
  assert.deepEqual(validateStrategicBatch(effective,result.items),result.plan);
  const rows=sessions(result.plan);
  for(const d of new Set(rows.map(r=>r.day))){
   const day=rows.filter(r=>r.day===d);
   assert.ok(day.reduce((n,r)=>n+r.duration,0)<=600);
   assert.ok(day.reduce((n,r)=>n+r.tests,0)<=studyVolumeBands[level][1]||kind==="part");
   for(const r of day){
    assert.equal(r.duration%5,0);assert.equal(r.tests%5,0);
    if(r.tests)assert.ok(r.duration>=minimumTestMinutes(r.subject,r.tests));
    if(r.categoryId==="exam_analysis")assert.ok(r.duration>=180);
   }
   for(const subject of new Set(day.map(r=>courseKey(r.subject)))){
    const pair=day.filter(r=>courseKey(r.subject)===subject&&r.categoryId!=="exam_analysis"&&r.categoryId!=="rest");
    assert.ok(pair.length<=2);
    if(pair.length===2){
     assert.notEqual(pair[0].tests>0,pair[1].tests>0);
     assert.equal(pair[1].part-pair[0].part,1);
    }
   }
  }
 }
});
test("explicit odd count is not rounded away; low capacity cannot invent time or tests",()=>{
 const b=input("average",150,"part");
 const {result}=adaptivePlan(b,{text:"۱۲ تست مشتق",weak:[]});
 assert.equal(sessions(result.plan).reduce((n,r)=>n+r.tests,0),12);
 const small=input("strong",10,"day"); const x=adaptivePlan(small,{text:"",weak:[]});
 assert.ok(sessions(x.result.plan).reduce((n,r)=>n+r.duration,0)<=10);
 assert.ok(sessions(x.result.plan).filter(r=>r.tests).every(r=>r.tests%5===0));
});

test("real single-part canonical quantities include full solving and checking time, adoption guards edits",()=>{
 for(const [name,count,duration] of [["زیست",45,150],["فیزیک",30,120],["شیمی",35,150],["ریاضی",30,150]] as const){
  const b=input("average",duration,"part");
  const book=library.find(b=>b.grade===12&&b.fields.includes("experimental")&&b.subject.startsWith(name))!;
  assert.ok(book,name);
  const x=adaptivePlan(b,{text:count+" تست",weak:[],restricted:true,picks:[{bookId:book.id,subject:book.subject,unit:book.units[0],origin:"انتخاب مشاور"}]});
  const rows=sessions(x.result.plan);
  assert.equal(rows.length,1,name+" "+x.result.warnings.join(" "));
  assert.equal(rows[0].tests,count,name);assert.equal(rows[0].duration,duration,name);
  const suggestion=x.result.items[0];if(suggestion.op!=="add")throw Error("expected add");
  assert.throws(()=>validateStrategicBatch(x.input,[{...suggestion,duration:5}]));
 }
});
test("existing same-course test stays unchanged, no second test batch on same day",()=>{
 const b=input("strong",400,"day");b.plan.parts=Array.from({length:6},(_,i)=>({id:"p"+i,duration:30}));
 const book=library.find(b=>b.grade===12&&b.fields.includes("experimental")&&b.subject.startsWith("زیست"))!;
 b.plan.cells["0_0"]=cell.parse({locked:true,subject:book.subject,topic:"تمرین ثبت‌شده",testCount:30,duration:100,categoryId:"edu_test"});
 const x=adaptivePlan(b,{text:"فقط تست",weak:[],restricted:true,picks:[{bookId:book.id,subject:book.subject,unit:book.units[0],origin:"انتخاب مشاور"}]});
 assert.deepEqual(x.result.plan.cells["0_0"],b.plan.cells["0_0"]);
 assert.equal(sessions(x.result.plan).filter(r=>r.tests&&courseKey(r.subject)===courseKey(book.subject)).length,1);
});
