import { test } from "node:test";
import assert from "node:assert/strict";
import { printDays } from "../src/planPdf";
import { newWeek, blank, setGoals, cell } from "../plan";
test("single-sheet model includes goals and 196 distinct tasks in day order without empty placeholders", () => {
  const p = newWeek();
  setGoals(p, 0, "اول\nدوم");
  assert.deepEqual(printDays(p)[0].entries, ["□  اول", "□  دوم"]);
  assert.equal(printDays(p)[1].entries.length, 0);
  p.parts = Array.from({ length: 14 }, (_, i) => ({
    id: String(i),
    duration: 35,
  }));
  p.weeksCount = 2;
  for (let d = 0; d < 14; d++)
    for (let j = 0; j < 14; j++)
      p.cells[d + "_" + j] = cell.parse({
        subject: "زیست",
        topic: "درس " + d + "-" + j,
      });
  const days = printDays(p);
  assert.equal(days.length, 14);
  assert.equal(days.flatMap((d) => d.entries).length, 198);
  assert.equal(new Set(days.flatMap((d) => d.entries)).size, 198);
});

import {documentDays} from "../src/planPdf";
import {receiptDetails} from "../src/receiptPdf";
import type {Order} from "../src/adminData";
test("document rows preserve distinct parts, goals, busy periods, all task details and exact counts",()=>{
  const p=newWeek("نمونه","دوازدهم","مشاور");
  p.parts=[{id:"one",duration:90},{id:"two",duration:15}];
  p.cells["0_0"]=cell.parse({subject:"زیست",topic:"موضوع",source:"کتاب",grade:"دوازدهم",chapter:"فصل",pages:"۱۰–۲۰",testsRange:"۱–۳۰",testCount:"۳۰",priority:"زیاد",difficulty:"متوسط",instruction:"دستور",exercise:"تمرین"});
  p.cells["0_1"]=cell.parse({categoryId:"rest",topic:"استراحت"});
  setGoals(p,0,"هدف");
  p.busy=[{day:0,start:"12:00",end:"13:00",kind:"مدرسه"},{day:1,start:"10:00",end:"11:00",kind:"کلاس"}];p.blocked=[1];
  const d=documentDays(p);
  assert.equal(d.length,7);assert.equal(d[0].entries.length,4);assert.equal(d[0].minutes,90);assert.equal(d[0].parts,1);assert.equal(d[0].tests,30);
  const study=d[0].entries.find(e=>e.kind==="study")!;
  assert.equal(study.fields?.part,1);
  assert.equal(study.fields?.subject,"زیست");
  assert.equal(study.fields?.topic,"موضوع");
  assert.equal(study.fields?.source,"کتاب");
  assert.equal(study.fields?.pages,"۱۰–۲۰");
  assert.equal(study.fields?.testCount,"۳۰");
  assert.equal(study.fields?.testsRange,"۱–۳۰");
  assert.equal(study.fields?.instruction,"دستور");
  for(const field of ["موضوع","دوازدهم","فصل","کتاب","۱۰–۲۰","۱–۳۰","۳۰","زیاد","متوسط","دستور","تمرین"]) assert.ok(study.detail.join(" ").includes(field));
  assert.equal(d[1].blocked,true); assert.equal(d[1].entries[0].kind,"busy");assert.equal(d[1].minutes,0);
  assert.equal(d[2].entries.length,0);
});
test("PDF receipt does not mark unconfirmed or upgrade-review payment as paid",()=>{
 const base:Order={_id:"abc123",student:"s",coach:"c",number:"1",tier:"base",amount:1790000,payout:0,at:"2026-12-27T00:00:00Z",paid:false,ref:"zibal_123",bankRef:"456"};
 assert.equal(receiptDetails(base).paid,false);
 assert.equal(receiptDetails(base).rows.some(([k])=>k.includes("بانک")),false);
 assert.equal(receiptDetails({...base,paid:true,upgradeState:"review"}).status,"پرداخت در انتظار بررسی");
 assert.equal(receiptDetails({...base,paid:true}).status,"پرداخت‌شده");
 assert.equal(receiptDetails({...base,paid:true,amount:0}).status,"هدیهٔ مجموعه");
});
import {pdfPartGroups,pdfTestLabel,pdfDayDuration} from "../src/planPdf";
test("matrix groups preserve exact part numbers and zero/odd/large scopes",()=>{
  assert.deepEqual(pdfPartGroups(0),[[]]);
  assert.deepEqual(pdfPartGroups(5),[[1,2,3,4],[5]]);
  assert.deepEqual(pdfPartGroups(14).flat(),Array.from({length:14},(_,i)=>i+1));
  assert.deepEqual(pdfPartGroups(3,2),[[1,2],[3]]);
});
test("matrix labels retain explicit test count/range and day aggregate without per-part time",()=>{
  assert.equal(pdfTestLabel({testCount:"۳۰",testsRange:"۱ تا ۳۰"}),"۳۰ تست · ۱ تا ۳۰");
  assert.equal(pdfTestLabel({testCount:"",testsRange:"۱ تا ۳۰"}),"تست ۱ تا ۳۰");
  assert.equal(pdfTestLabel({testCount:"",testsRange:""}),"");
  assert.equal(pdfDayDuration(250),"۴ ساعت و ۱۰ دقیقه");
  assert.equal(pdfDayDuration(180),"۳ ساعت");
  assert.equal(pdfDayDuration(0),"");
});
import {planPdfFilename} from "../src/pdfFilename";
test("very long multilingual filename remains within filesystem limits",()=>{
 const filename=planPdfFilename("دانش‌آموز با نام بسیار بلند ".repeat(20),"1405/10/5","موبایل");
 assert.ok(new TextEncoder().encode(filename).length<240);
 assert.ok(filename.endsWith("-1405-10-5-موبایل.pdf"));
 assert.ok(!planPdfFilename("نام/نام","1405/10/5").includes("/"));
});
