import {useState} from "react";
import jalali from "jalaali-js";
import {sessionMonths} from "../sessionCalendar";
import {fa} from "./ui";
export const examDay=(iso?:string)=>iso?new Date(iso+"T12:00:00Z").toLocaleDateString("fa-IR-u-ca-persian",{timeZone:"Asia/Tehran",day:"numeric",month:"long",year:"numeric"}):"";
export function examDateIso(year:string,month:string,day:string){
  if(!/^\d{4}$/.test(year)||!/^\d{1,2}$/.test(month)||!/^\d{1,2}$/.test(day)||+year<1300||+year>1500||!jalali.isValidJalaaliDate(+year,+month,+day))return "";
  const {gy,gm,gd}=jalali.toGregorian(+year,+month,+day);
  return [gy,String(gm).padStart(2,"0"),String(gd).padStart(2,"0")].join("-");
}
export function ExamDateFields({onChange}:{onChange:(date:string,incomplete:boolean)=>void}){
 const [date,set]=useState(["","",""]);
 const [year,month,day]=date;
 const n=year&&month?jalali.jalaaliMonthLength(+year,+month):31;
 const update=(i:number,value:string)=>{const a=[...date];a[i]=value;if(a[0]&&a[1]&&a[2]&&!examDateIso(...a as [string,string,string]))a[2]="";set(a);const iso=examDateIso(...a as [string,string,string]);onChange(iso,!!a.some(Boolean)&&!iso)};
 const yearText=(v:number)=>v.toLocaleString("fa-IR",{useGrouping:false});
 const field=(i:number,label:string,values:[number,string][])=> <label>{label}<select aria-label={label+" آزمون"} value={date[i]} onChange={e=>update(i,e.target.value)}><option value="">{label}</option>{values.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>;
 return <div className="examDateFields" aria-label="تاریخ آزمون شمسی"><b>تاریخ آزمون (شمسی)</b><div>{field(2,"روز",Array.from({length:n},(_,i)=>[i+1,fa(i+1)]))}{field(1,"ماه",sessionMonths.map((m,i)=>[i+1,m]))}{field(0,"سال",Array.from({length:201},(_,i)=>[1300+i,yearText(1300+i)]))}</div>{date.some(Boolean)&&<button type="button" className="examDateClear" onClick={()=>{set(["","",""]);onChange("",false)}}>پاک کردن تاریخ</button>}</div>
}
