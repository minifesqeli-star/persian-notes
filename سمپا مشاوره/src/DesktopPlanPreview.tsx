import {AltArrowLeftIcon} from "@solar-icons/react/bold-duotone";
import {fa} from "./ui";
import {stamp} from "./Goals";
import type {studyTrack} from "../studyTrack";
type Day=ReturnType<typeof studyTrack>[number];
export default function DesktopPlanPreview({days,day,now,open}:{days:Day[];day:number;now:number;open:(index?:number,weekly?:boolean)=>void}){
 const start=Math.floor(day/7)*7;
 return <section className="desktopPlanPreview desktopSurface" aria-label="برنامهٔ این هفته">
  <div className="desktopCommand"><div><h2>برنامهٔ هفته {fa(Math.floor(day/7)+1)}</h2><small>{stamp(days[start].date)} تا {stamp(days[Math.min(days.length-1,start+6)].date)}</small></div><button type="button" className="desktopFilter" onClick={()=>open(undefined,true)}>تقویم کامل <AltArrowLeftIcon aria-hidden="true"/></button></div>
  <div className="desktopPlanPreviewDays">{days.slice(start,start+7).map((item,i)=>{const index=start+i;return <button type="button" key={index} aria-current={index===now?"date":undefined} aria-label={item.date.caption+"، "+(item.count?fa(item.done)+" از "+fa(item.count)+" فعالیت انجام شده":item.blocked?"تعطیل":"بدون فعالیت")} onClick={()=>open(index)}><span>{item.date.caption.split(" ")[0]}</span><strong>{fa(item.date.day)}</strong>{item.count?<><progress value={item.done} max={item.count} aria-hidden="true"/><small>{fa(item.done)} از {fa(item.count)} فعالیت</small></>:<small>{item.blocked?"تعطیل":item.steps.length?"استراحت":"بدون فعالیت"}</small>}</button>})}</div>
 </section>;
}
