import {createRoot} from "react-dom/client";
import {useState} from "react";
import {Assistant} from "../src/Assistant";
import {blank,cell} from "../plan";
import "../src/style.css";
import "./assistant-context-preview.css";
const initial=blank("دانش‌آموز نمونه","دوازدهم","مشاور نمونه");initial.weeksCount=1;
function Preview(){
 const [p,setP]=useState(initial),[capacity,setCapacity]=useState(180);
 return <main className="qa-assistant-shell" dir="rtl">
  <div className="panel"><h1>دستیار برنامه‌ساز نمونه</h1><p>مؤلفه واقعی با داده مصنوعی؛ هیچ برنامه‌ای منتشر نمی‌شود.</p></div>
  <div className="panel stack">
   <h2>برنامه نمونه</h2><p>ظرفیت: {capacity} دقیقه · تعداد پارت: {Object.keys(p.cells).length}</p>
   <div className="row"><button onClick={()=>setCapacity(120)}>تغییر ظرفیت نمونه</button><button onClick={()=>setP(v=>({...v,cells:{...v.cells,"6_0":cell.parse({subject:"فعالیت ثبت‌شده",duration:20,categoryId:"review_book"})}}))}>ویرایش نمونه برنامه</button></div>
  </div>
  <div className="panel stack"><Assistant p={p} student="fixture-student" capacity={capacity} apply={setP}/></div>
 </main>;
}
createRoot(document.getElementById("root")!).render(<Preview/>);
