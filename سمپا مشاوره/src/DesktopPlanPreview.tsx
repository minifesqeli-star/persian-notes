import {useState} from "react";
import {AltArrowLeftIcon,AltArrowRightIcon} from "@solar-icons/react/bold-duotone";
import {fa} from "./ui";
import {stamp} from "./Goals";
import type {studyTrack} from "../studyTrack";

type Day=ReturnType<typeof studyTrack>[number];
export default function DesktopPlanPreview({days,day,now,open}:{
  days:Day[]; day:number; now:number; open:(index?:number,weekly?:boolean)=>void;
}){
  const [offset,setOffset]=useState(0);
  const last=Math.ceil(days.length/7)-1;
  const week=Math.max(0,Math.min(last,Math.floor(day/7)+offset));
  const start=week*7;
  const visible=days.slice(start,start+7);
  const move=(delta:number)=>setOffset(week+delta-Math.floor(day/7));
  return <section className="desktopPlanPreview desktopSurface" aria-label="برنامهٔ هفتگی">
    <div className="desktopCommand">
      <div aria-live="polite" aria-atomic="true">
        <h2>برنامهٔ هفته {fa(week+1)}</h2>
        <small>{stamp(visible[0].date)} تا {stamp(visible[visible.length-1].date)}</small>
      </div>
      <div className="deskWeeks">
        {last>0&&<>
          <button type="button" aria-label="هفتهٔ قبل" disabled={!week} onClick={()=>move(-1)}><AltArrowRightIcon aria-hidden="true"/></button>
          <button type="button" aria-label="هفتهٔ بعد" disabled={week===last} onClick={()=>move(1)}><AltArrowLeftIcon aria-hidden="true"/></button>
        </>}
        <button type="button" className="desktopFilter" onClick={()=>open(undefined,true)}>تقویم کامل <AltArrowLeftIcon aria-hidden="true"/></button>
      </div>
    </div>
    <div className="desktopPlanPreviewDays">
      {visible.map((item,i)=>{
        const index=start+i;
        const minutes=item.steps.reduce((sum,step)=>step.rest?sum:sum+step.task.duration,0);
        const summary=item.count?fa(item.done)+" از "+fa(item.count)+" فعالیت":item.blocked?"تعطیل":item.steps.length?"استراحت":"بدون فعالیت";
        return <button type="button" key={index} aria-current={index===now?"date":undefined}
          aria-label={item.date.caption+"، "+summary+(item.count?" انجام شده":"")+(minutes?"، "+fa(minutes)+" دقیقه برنامه":"")}
          onClick={()=>open(index)}>
          <span>{item.date.caption.split(" ")[0]}</span><strong>{fa(item.date.day)}</strong>
          {item.count>0&&<progress value={item.done} max={item.count} aria-hidden="true"/>}
          <small>{summary}</small>
          {minutes>0&&<small>{fa(minutes)} دقیقه</small>}
        </button>;
      })}
    </div>
  </section>;
}
