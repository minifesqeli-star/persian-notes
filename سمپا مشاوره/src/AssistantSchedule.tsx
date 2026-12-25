import {when,type Plan} from "../plan";
import {calendarScopeWeeks,scopeSnapshot,type PlannerScope} from "../plannerScope";
import {fa} from "./ui";
import {CalendarIcon,CalendarDateIcon,ClockCircleIcon} from "@solar-icons/react/bold-duotone";
const modes=[{kind:"part" as const,label:"یک پارت",Icon:ClockCircleIcon},{kind:"day" as const,label:"یک روز",Icon:CalendarDateIcon},{kind:"week" as const,label:"یک هفته",Icon:CalendarIcon}];
export function ScopeChooser({p,scope,fromDay,onChange}:{p:Plan;scope:PlannerScope;fromDay:number;onChange:(v:PlannerScope)=>void}){
 const weeks=calendarScopeWeeks(p),week=weeks.find(x=>x.days.includes(scope.day));
 const dayView=scopeSnapshot(p,{...scope,kind:"day"},fromDay,0)[0];
 function chooseDay(day:number,kind=scope.kind){
   const slots=scopeSnapshot(p,{kind:"day",day,part:0},fromDay,0)[0]?.slots||[];
   onChange({kind,day,part:slots.find(x=>x.state==="open")?.part??0});
 }
 return <div className="assistantScope">
   <div className="assistantScopeOptions" role="group" aria-label="محدودهٔ برنامه">{modes.map(({kind,label,Icon})=><button type="button" key={kind} aria-pressed={scope.kind===kind} onClick={()=>chooseDay(scope.day,kind)}><Icon aria-hidden="true"/><span>{label}</span></button>)}</div>
   <div className="assistantScopeTarget">
      <label>{scope.kind==="week"?"هفتهٔ هدف":"روز انتخابی"}<select aria-label={scope.kind==="week"?"هفته هدف":"روز هدف"} value={scope.kind==="week"?week?.anchor??scope.day:scope.day} onChange={e=>chooseDay(+e.target.value)}>{scope.kind==="week"?weeks.map((w,i)=><option key={w.start} value={w.anchor}>هفته {fa(i+1)} · {when(p.startDate,w.start).caption} تا {when(p.startDate,w.start+6).caption}</option>):Array.from({length:p.weeksCount*7},(_,i)=><option key={i} value={i}>{when(p.startDate,i).caption}{i<fromDay?" · گذشته":p.blocked.includes(i)?" · مسدود":""}</option>)}</select></label>
      {scope.kind==="part"&&<label>پارت انتخابی<select aria-label="پارت هدف" value={scope.part} onChange={e=>onChange({...scope,part:+e.target.value})}>{!dayView?.slots.length&&<option value={0}>پارت‌بندی نشده</option>}{dayView?.slots.map(slot=><option key={slot.key} value={slot.part} disabled={slot.state!=="open"}>پارت {fa(slot.part+1)} · {slot.range}{slot.state!=="open"?" · در دسترس نیست":""}</option>)}</select></label>}
   </div>
 </div>;
}
const stateText:Record<string,string>={open:"خالی",existing:"ثبت‌شده",locked:"قفل‌شده",rest:"استراحت",suggested:"پیشنهاد جدید",unavailable:"در دسترس نیست"};
export function AssistantSchedule({p,scope,fromDay,capacity,preview}:{p:Plan;scope:PlannerScope;fromDay:number;capacity:number;preview?:Plan}){
 const rows=scopeSnapshot(p,scope,fromDay,capacity,preview);
 const changed=rows.filter(x=>x.added>0).length;
 return <section className={"assistantSchedule"+(!preview&&scope.kind==="week"?" assistantScheduleCompact":"")} aria-label={preview?"نمای برنامه پیش‌نویس":"نمای محدوده برنامه"}>
   <div className="assistantScheduleHead"><strong>{preview?"نمای جایگذاری":"نمای زمان‌بندی"}</strong><small>{preview?fa(changed)+" از "+fa(rows.length)+" روز دارای پیشنهاد":fa(rows.reduce((n,x)=>n+x.open,0))+" خانه خالی"}</small></div>
   <div className="assistantScheduleLegend" aria-label="راهنمای رنگ"><span data-state="open">خالی</span><span data-state="existing">ثبت‌شده</span><span data-state="locked">قفل‌شده</span>{preview&&<span data-state="suggested">پیشنهاد</span>}</div>
   <div className="assistantScheduleRows">{rows.map(row=>{
      const ratio=row.capacity?Math.min(1,row.after/row.capacity):0;
      return <div className="assistantScheduleRow" key={row.day} data-day={row.day} data-blocked={row.outside||row.blocked||row.past?"yes":"no"}>
        <div className="assistantScheduleDay"><b>{when(p.startDate,row.day).caption}</b><small>{row.outside?"خارج از برنامه":row.blocked?"مسدود":row.past?"گذشته":row.capacity===null?"ظرفیت نامشخص":fa(row.after)+" از "+fa(row.capacity)+" دقیقه"}{preview&&row.added>0?" · "+fa(row.added)+" پارت جدید":""}</small></div>
        {row.capacity!==null&&<div className="assistantScheduleLoad" aria-label={"ظرفیت "+fa(row.after)+" از "+fa(row.capacity)+" دقیقه"}><i style={{width:(ratio*100)+"%"}} data-over={row.after>row.capacity?"yes":"no"}/></div>}
        <div className="assistantScheduleSlots">{row.slots.length?row.slots.map(slot=><span key={slot.key} data-state={slot.state} title={"پارت "+fa(slot.part+1)+" · "+stateText[slot.state]+(slot.subject?" · "+slot.subject:"")+" · "+slot.range} aria-label={"پارت "+fa(slot.part+1)+" "+stateText[slot.state]}>{fa(slot.part+1)}</span>):<small>{row.outside?"خارج از برنامه":"پارت‌بندی نشده"}</small>}</div>
        {preview&&!row.added&&!row.outside&&!row.blocked&&!row.past&&<small className="assistantScheduleEmpty">پیشنهاد جدید در این روز قرار نگرفت.</small>}
      </div>
   })}</div>
 </section>;
}
