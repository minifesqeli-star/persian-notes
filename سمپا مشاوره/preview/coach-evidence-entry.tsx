import {createRoot} from "react-dom/client";
import {useState} from "react";
import {PlanningEvidence} from "../src/PlanningEvidence";
import {blank,cell,when,saturday} from "../plan";
import type {RecordData,Student,Report} from "../src/types";
import "../src/style.css";
import "../src/coachTools.css";
import "../src/studio.css";
import "../src/plannerDrawer.css";
import "./coach-evidence-preview.css";
const day=when({year:1405,month:10,day:4});
const current=blank("دانش‌آموز نمونه","دوازدهم","مشاور نمونه");current.weeksCount=1;current.startDate=saturday(day);
current.cells["0_0"]=cell.parse({subject:"درس نمونه",topic:"مرور",duration:45,categoryId:"review_book"});
const previous=blank("دانش‌آموز نمونه","دوازدهم","مشاور نمونه");previous.weeksCount=1;previous.startDate=when(saturday(day),-7);
previous.cells["0_0"]=cell.parse({subject:"درس نمونه",topic:"فعالیت گزارش‌شده",duration:45,categoryId:"edu_test"});
previous.cells["1_0"]=cell.parse({subject:"درس نمونه",topic:"فعالیت ناتمام",duration:30,categoryId:"edu_test"});
previous.cells["2_0"]=cell.parse({subject:"درس نمونه",topic:"فعالیت بدون گزارش",duration:60,categoryId:"review_book"});
const version={_id:"fixture-history-version",plan:previous,at:"2026-12-18T12:00:00Z"};
const report=(key:string,done:boolean,minutes:number,topic:string):Report=>({key,version:version._id,done,minutes,tests:0,note:"",at:"2026-12-19T12:00:00Z",subject:"درس نمونه",topic});
const record:RecordData={versions:[version],draft:null,current:version,events:[],reports:[
 report("0_0",true,45,"فعالیت گزارش‌شده"),report("1_0",false,0,"فعالیت ناتمام")
],templates:[]};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه",grade:"دوازدهم",goal:"",level:"",availability:"",resources:"",preferred:"",dailyMinutes:180};
function Preview(){
 const [index,setIndex]=useState(0),[chosen,setChosen]=useState<string[]>([]);
 return <main className="qa-evidence-shell" dir="rtl"><header><img src="/mark.svg" width="50" height="50" alt="سمپا"/><div><h1>شواهد برنامه‌ریزی مشاور</h1><p>پیش‌نمایش مؤلفه واقعی پنل با داده‌های مصنوعی؛ نه حساب دانش‌آموز واقعی</p></div></header>
 <div className="desk"><div className="planStudio"><div className="planDrawer qa-evidence-drawer">
 <PlanningEvidence student={student.student} p={current} index={index} select={setIndex} profile={student} base="fixture" data={record} day={when(current.startDate,index)} add={items=>setChosen(x=>[...x,...items.map(i=>i.text)])} close={()=>{}}/>
 </div></div></div>
 <aside className="qa-chosen" aria-label="پیشنهاد دستی"><h2>پیشنهادهای انتخابی نمونه</h2>{chosen.length?chosen.map((s,i)=><p key={i}>{s}</p>):<p>هنوز موردی انتخاب نشده است.</p>}</aside></main>;
}
createRoot(document.getElementById("root")!).render(<Preview/>);
