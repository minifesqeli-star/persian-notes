import test from "node:test";
import assert from "node:assert/strict";
import {newWeek,sessions,cell} from "../plan";
import {adaptivePlan,requestMinutes} from "../saie/adaptive";
import {requestedLevel} from "../saieIntegrationProfile";
import {resolveDraftCapacity} from "../saie/draftSettings";
import {library} from "../saie/library";
import {loadSummary} from "../saie/konkurPlan";
import {minimumTestMinutes,studyVolumeBands,courseKey} from "../saie/volumePolicy";
import {validateStrategicBatch,type StrategicPlanningInput,type StrategicTopic} from "../saie/strategicPlanning";
const setup=(level:"weak"|"average"|"strong"="average",cap=480,goal:"balanced"|"konkur"="balanced"):StrategicPlanningInput=>{
 const plan=newWeek();plan.startDate={year:1405,month:10,day:5};
 return {plan,scope:{kind:"week",day:0,part:0},fromDay:0,dailyCapacityMinutes:cap,weeklyCapacityHours:cap*7/60,profile:{grade:12,field:"experimental",level,goal},topics:[]};
};
const run=(base:StrategicPlanningInput,text="",recovery=false)=>{
 const before=structuredClone(base),x=adaptivePlan(base,{text,weak:[],recovery});
 assert.deepEqual(base,before);
 if(x.result.items.length)assert.deepEqual(validateStrategicBatch(x.input,x.result.items),x.result.plan);
 for(const d of x.result.capacity){
  const rows=sessions(x.result.plan).filter(r=>r.day===d.day);
  assert.ok(d.after<=Math.max(d.before,(d.cap??0)-d.reserved));
  for(const row of rows.filter(r=>!base.plan.cells[r.key])){
   assert.equal(row.duration%5,0);assert.equal(row.tests%5,0);assert.ok(row.duration>=minimumTestMinutes(row.subject,row.tests));
   const group=rows.filter(r=>courseKey(r.subject)===courseKey(row.subject));
   assert.ok(group.length<=2);if(group.length===2){assert.notEqual(group[0].tests>0,group[1].tests>0);assert.equal(group[1].part-group[0].part,1);}
  }
 }
 return {...x,load:loadSummary(x.result.plan,x.input.konkur!)};
};
test("coach's Persian daily durations and explicit level, not per-subject allocations or clock windows",()=>{
 for(const [text,value] of [["برنامه کنکور ۸ ساعت",480],["روزی ۸ ساعت و نیم",510],["روزانه ۷ ساعت و ۳۰ دقیقه مطالعه",450],["۴۸۰ دقیقه در روز",480],["روزی ۱ ساعت نهایی، روزانه ۷ ساعت مطالعه",420],["روزی ٣٦٠ دقیقه",360],["روزی ۷٫۵ ساعت",450]] as const)assert.equal(requestMinutes(text),value,text);
 assert.equal(requestMinutes("از ساعت ۸ تا ۱۲"),undefined);
 assert.equal(requestMinutes("روزی ۱ ساعت برای زیست"),undefined);
 assert.equal(requestedLevel("دانش اموز متوسط رشته تجربی"),"average");
 assert.equal(requestedLevel("سطح فعلی قوی"),"strong");
 assert.equal(requestedLevel("شیمی ضعیفه"),undefined);
 assert.equal(requestedLevel("دانش‌آموز متوسط یا قوی"),undefined);
 const b=setup();b.plan.days={"0":{start:"08:00",limit:4,gap:15,capacity:180}};
 assert.equal(resolveDraftCapacity(b.plan,b.scope,0,0,"",480).limit,480);
 assert.equal(resolveDraftCapacity(b.plan,b.scope,480,600,"",420).limit,480);
});
test("poor historical completion no longer imposes a tiny 20-minute packet on normal weeks",()=>{
 for(const [level,cap] of [["weak",420],["average",480],["strong",600]] as const)for(const goal of ["konkur","balanced"] as const){
  const b=setup(level,cap,goal);b.adaptation={sample:10,completed:3,plannedMinutes:600,actualMinutes:350,source:"matched reports"};
  const x=run(b);
  assert.equal(x.result.adaptation.reserveRatio,.1);
  assert.equal(x.load.missing,0,JSON.stringify(x.load));
  assert.ok(x.load.days.every(d=>d.tests>=studyVolumeBands[level][0]&&d.tests<=studyVolumeBands[level][1]));
  assert.ok(x.result.capacity.every(d=>d.after>=(d.cap??0)-d.reserved-10));
  assert.ok(x.result.evidence.some(t=>(t.effort?.minutes??0)>20));
 }
 const light=run(setup(),"",true);
 assert.ok(sessions(light.result.plan).every(r=>r.duration<=20));
 assert.ok(light.load.missing>0);
});
test("after test ceiling, leftover time is useful study, not unfilled hours or invented tests",()=>{
 for(const level of ["weak","average"] as const)for(const goal of ["konkur","balanced"] as const){
   const b=setup(level,720,goal),x=run(b);
   assert.ok(x.load.days.every(d=>d.tests===studyVolumeBands[level][1]&&d.minutes===720),JSON.stringify(x.load));
   assert.ok(x.load.days.every(d=>d.study>0));
 }
});
test("large report backlog cannot consume the whole day before tests, and exact prior commitments stay untouched",()=>{
 const b=setup();
 b.plan.parts=Array.from({length:6},(_,i)=>({id:"p"+i,duration:60}));
 const books=library.filter(b=>b.grade===12&&b.fields.includes("experimental")&&/زیست|شیمی|فیزیک|ریاضی/.test(b.subject));
 b.topics=Array.from({length:28},(_,i):StrategicTopic=>{const book=books[i%books.length];return{id:"history-"+i,subject:book.subject,topic:book.units[i%book.units.length]+" سابقه "+i,action:"catchup",source:{kind:"reported",ref:"matched report"},effort:{source:"reported",minutes:60,tests:0}};});
 b.plan.cells["0_0"]=cell.parse({locked:true,subject:"کار ثبت‌شده",topic:"مرور",duration:30,categoryId:"textbook"});
 const x=run(b);
 assert.equal(x.load.missing,0,JSON.stringify(x.load));
 assert.ok(x.load.days.every(d=>d.minutes>=450));
 assert.deepEqual(x.result.plan.cells["0_0"],b.plan.cells["0_0"]);
 assert.ok(x.result.warnings.some(w=>w.includes("موکول شد")));
});
test("genuinely short or subject-only request remains constrained and reports actual deficit",()=>{
 const x=run(setup("average",120));
 assert.ok(x.load.missing>0);
 assert.ok(x.load.days.every(d=>d.minutes<=120));
 const y=run(setup(),"فقط شیمی");
 assert.ok(y.load.missing>0);
 assert.ok(sessions(y.result.plan).every(r=>r.subject==="شیمی"));
 assert.ok(y.result.warnings.some(w=>w.includes("ظرفیت مطالعه")));
});
