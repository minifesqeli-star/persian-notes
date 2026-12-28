import test from "node:test";
import assert from "node:assert/strict";
import {blank,newWeek,today,when,serial,saturday,parseDate,calendarWeeks,editedPlanStart,correctedPlanDay,hasDatedPlanContent,cell,schema} from "../plan";
const names=["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"];
const weekdays=(w:ReturnType<typeof calendarWeeks>[number])=>w.days.map(d=>d.date.caption.split(" ")[0]);
test("Tehran Friday/Saturday boundary, independent of machine timezone",()=>{
 const friday=today(new Date("2026-12-25T20:29:59Z")),sat=today(new Date("2026-12-25T20:30:00Z"));
 assert.equal(when(friday).caption.split(" ")[0],"جمعه");
 assert.equal(when(sat).caption.split(" ")[0],"شنبه");
 assert.equal(serial(sat)-serial(friday),1);assert.equal(serial(saturday(friday)),serial(friday)-6);assert.deepEqual(saturday(sat),sat);
 assert.equal(when(blank().startDate).caption.split(" ")[0],"شنبه");
 assert.equal(when(newWeek().startDate).caption.split(" ")[0],"شنبه");
});
test("calendar weeks never alter legacy Wednesday–Tuesday task offsets",()=>{
 const p=newWeek();p.startDate=parseDate("1405/10/2");p.parts=[{id:"a",duration:30}];p.cells["0_0"]=cell.parse({subject:"فعالیت چهارشنبه",topic:"نمونه"});p.cells["6_0"]=cell.parse({subject:"فعالیت سه‌شنبه",topic:"نمونه"});
 const snapshot=structuredClone(p),groups=calendarWeeks(p.startDate,7);
 assert.equal(groups.length,2);groups.forEach(w=>assert.deepEqual(weekdays(w),names));
 assert.deepEqual(groups.flatMap(w=>w.days.filter(d=>d.inPlan).map(d=>d.offset)),[0,1,2,3,4,5,6]);
 assert.equal(groups[0].days.find(d=>d.offset===0)?.date.caption,when(p.startDate,0).caption);
 assert.equal(groups[1].days.find(d=>d.offset===6)?.date.caption,when(p.startDate,6).caption);
 assert.equal(groups.flatMap(w=>w.days.filter(d=>!d.inPlan)).length,7);
 assert.equal(groups.flatMap(w=>w.days.filter(d=>d.selectable)).length,7);
 assert.deepEqual(p,snapshot);assert.deepEqual(schema.parse(p).startDate,snapshot.startDate);
 const extended=calendarWeeks(p.startDate,7,14);assert.equal(extended.length,3);
 assert.equal(extended.flatMap(w=>w.days.filter(d=>d.selectable)).length,14);
 assert.equal(extended.flatMap(w=>w.days.filter(d=>d.inPlan)).length,7);
});
test("unchanged Persian or Latin date never silently reanchors an existing plan",()=>{
 const legacy=parseDate("1405/10/2");assert.deepEqual(editedPlanStart(legacy,"۱۴۰۵/۱۰/۲"),legacy);
 assert.deepEqual(editedPlanStart(legacy,"1405/10/2"),legacy);
 assert.equal(when(editedPlanStart(legacy,"۱۴۰۵/۱۰/۹")).caption.split(" ")[0],"شنبه");
 assert.deepEqual(correctedPlanDay(legacy,0,"۱۴۰۵/۱۰/۲"),legacy);
 assert.equal(serial(correctedPlanDay(legacy,0,"۱۴۰۵/۱۰/۹")),serial(legacy)+7);
 assert.throws(()=>correctedPlanDay(legacy,0,"۱۴۰۵/۱۰/۳"),/همان روز هفته/);
 const p=newWeek();assert.equal(hasDatedPlanContent(p),false);p.blocked=[0];assert.equal(hasDatedPlanContent(p),true);
});
