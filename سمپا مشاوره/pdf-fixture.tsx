import React from "react";
import {createRoot} from "react-dom/client";
import {blank,newWeek,cell,setGoals} from "./plan";
import {PdfButton} from "./src/PdfButton";
import {Exports} from "./src/Exports";
import {Invoice} from "./src/Invoice";
import {planPdf} from "./src/planPdf";
import {receiptPdf} from "./src/receiptPdf";
import "./src/style.css";
import {planPdf as baselinePdf} from "./src/baselinePlanPdf";
import {savePdf} from "./src/pdfCanvas";
const q=new URLSearchParams(location.search),scenario=q.get("case")||"normal";
const p=scenario==="empty"?newWeek("دانش‌آموز نمونه","دوازدهم تجربی","مشاور نمونه"):blank("دانش‌آموز نمونه","دوازدهم تجربی","مشاور نمونه");
p.startDate={year:1405,month:10,day:5};
p.weeksCount=scenario==="dense"||scenario==="max"?2:1;
p.parts=Array.from({length:scenario==="dense"?14:scenario==="max"?3:6},(_,i)=>({id:"p"+i,duration:scenario==="dense"?35:60}));
p.meta.notes=scenario==="max"?"راهنمای مطالعاتی و توضیحات بسیار طولانی برای آزمون. ".repeat(70)+" پایان یادداشت کامل":"پایان هر روز، نتیجهٔ تست‌ها را بررسی کن و موارد باقی‌مانده را برای مشاور ثبت کن.";
if(scenario==="max"){p.meta.student="دانش‌آموز با نام بسیار بلند ".repeat(5);p.meta.counselor="مشاور با نام بسیار بلند ".repeat(5);p.meta.title="برنامهٔ مطالعاتی با عنوان بسیار طولانی ".repeat(4);}
if(scenario!=="empty"){
 const subjects=["زیست‌شناسی","شیمی","ریاضی","فیزیک"];
 for(let d=0;d<p.weeksCount*7;d++){
   if(d===3&&scenario==="normal"){p.blocked.push(d);continue;}
   p.days??={};p.days[d]={start:"08:00",limit:p.parts.length,gap:10,capacity:800};
   const n=scenario==="dense"?14:scenario==="max"?3:4;
   for(let j=0;j<n;j++){
     const subject=subjects[(j+Math.floor(d/2))%4];
     p.cells[d+"_"+j]=cell.parse({subject,categoryId:j%2?"edu_test":"textbook",topic:scenario==="dense"?"مبحث یکتا "+d+"-"+j:scenario==="max"?"مبحث مفصل و توضیح چند خطی برای مطالعه با جزئیات کامل. ".repeat(8)+" مبحث-پایان-"+d+"-"+j:["مادهٔ وراثتی و بیان ژن","اسیدها و بازها","تابع و معادله","حرکت‌شناسی"][j%4],source:"کتاب درسی و خیلی سبز",pages:"۱۲ تا ۱۸",testCount:j%2?"۳۰":"",testsRange:j%2?"۱ تا ۳۰":"",instruction:scenario==="max"?"راهنمای طولانی و جزییات دقیق برای خواندن و یادگیری. ".repeat(8)+" دستور-پایان-"+d+"-"+j:j===0?"ابتدا شکل‌ها و نکات مهم را مرور کن.":"",exercise:scenario==="max"?"تمرین ویژه ".repeat(10):"",floating:scenario==="dense"&&j===13});
   }
   if(d===0){setGoals(p,d,"مرور نکات آزمون قبلی\nتنظیم گزارش مطالعه");p.busy.push({day:d,start:"16:00",end:"17:00",kind:"کلاس مدرسه"});}
 }
}
const order={_id:"65fac12bdea6ef4cae012345",student:"fixture",coach:"fixture",number:"1",tier:"smart" as const,amount:1790000,payout:0,at:"2026-12-27T08:30:00Z",paid:true,until:"2027-01-26T08:30:00Z",coupon:"SAMPA10",ref:"zibal_10827891",bankRef:"765432109876"};
Object.assign(window,{fixture:{p,order,planPdf,receiptPdf}});
createRoot(document.getElementById("root")!).render(<main><PdfButton plan={p}/><Exports p={p} downloadsOnly/><Invoice order={order}/><button onClick={async()=>savePdf(await baselinePdf(p,()=>{}),"baseline.pdf")}>خروجی قدیمی</button></main>);
