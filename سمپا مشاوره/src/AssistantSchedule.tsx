import {useState} from "react";
import {when,times,tasksFor,type Plan} from "../plan";
import {calendarScopeWeeks,scopeSnapshot,type PlannerScope} from "../plannerScope";
import {fa} from "./ui";
import {diff} from "../revisions";
import {CalendarIcon,CalendarDateIcon,ClockCircleIcon,Book2Icon,LockKeyholeIcon,StarsIcon,AltArrowDownIcon} from "@solar-icons/react/bold-duotone";
const modes=[{kind:"part" as const,label:"یک پارت",Icon:ClockCircleIcon},{kind:"day" as const,label:"یک روز",Icon:CalendarDateIcon},{kind:"week" as const,label:"یک هفته",Icon:CalendarIcon}].reverse();
export function ScopeChooser({p,scope,fromDay,onChange}:{p:Plan;scope:PlannerScope;fromDay:number;onChange:(v:PlannerScope)=>void}){
 const weeks=calendarScopeWeeks(p),week=weeks.find(x=>x.days.includes(scope.day));
 const dayView=scopeSnapshot(p,{...scope,kind:"day"},fromDay,0)[0];
 function chooseDay(day:number,kind=scope.kind){
   const picked=weeks.find(w=>w.days.includes(day));
   // A calendar week may begin before this plan or before today.
   // Preserve the selected week while choosing its first editable date.
   if(kind==="week"||day<fromDay||p.blocked.includes(day)){
     const eligible=picked?.days.filter(d=>d>=fromDay&&!p.blocked.includes(d))||[];
     if(!eligible.includes(day)&&eligible.length)day=eligible[0];
   }
   const slots=scopeSnapshot(p,{kind:"day",day,part:0},fromDay,0)[0]?.slots||[];
   onChange({kind,day,part:slots.find(x=>x.state==="open")?.part??0});
 }
 return <div className="assistantScope">
   <div className="assistantScopeOptions" role="group" aria-label="محدودهٔ برنامه">{modes.map(({kind,label,Icon})=><button type="button" key={kind} aria-pressed={scope.kind===kind} onClick={()=>chooseDay(scope.day,kind)}><Icon aria-hidden="true"/><span>{label}</span></button>)}</div>
   <div className="assistantScopeTarget">
      {scope.kind==="week"&&week&&weeks.length===1?<small className="studyOnlyWeek">{when(p.startDate,week.days[0]).caption} تا {when(p.startDate,week.days[week.days.length-1]).caption}</small>:<label>{scope.kind==="week"?"هفتهٔ هدف":"روز انتخابی"}<select aria-label={scope.kind==="week"?"هفته هدف":"روز هدف"} value={scope.kind==="week"?week?.anchor??scope.day:scope.day} onChange={e=>chooseDay(+e.target.value)}>{scope.kind==="week"?weeks.map((w,i)=><option key={w.start} value={w.anchor}>هفته {fa(i+1)} · {when(p.startDate,w.start).caption} تا {when(p.startDate,w.start+6).caption}</option>):Array.from({length:p.weeksCount*7},(_,i)=><option key={i} value={i} disabled={i<fromDay||p.blocked.includes(i)}>{when(p.startDate,i).caption}{i<fromDay?" · گذشته":p.blocked.includes(i)?" · مسدود":""}</option>)}</select></label>}
      {scope.kind==="part"&&<label>پارت انتخابی<select aria-label="پارت هدف" value={scope.part} onChange={e=>onChange({...scope,part:+e.target.value})}>{!dayView?.slots.length&&<option value={0}>پارت اول پیشنهادی</option>}{dayView?.slots.map(slot=><option key={slot.key} value={slot.part} disabled={slot.state!=="open"}>پارت {fa(slot.part+1)} · {slot.range}{slot.state!=="open"?" · در دسترس نیست":""}</option>)}</select></label>}
   </div>
 </div>;
}
const stateText:Record<string,string>={open:"خالی",existing:"ثبت‌شده",locked:"قفل‌شده",rest:"استراحت",suggested:"پیشنهاد جدید",unavailable:"در دسترس نیست"};
type DayRow=ReturnType<typeof scopeSnapshot>[number];
type DaySlot=DayRow["slots"][number];
const localized=(s:string)=>s.replace(/[0-9]/g,x=>"۰۱۲۳۴۵۶۷۸۹"[+x]);
function SlotDetail({p,preview,slot}:{p:Plan;preview?:Plan;slot:DaySlot}){
 const c=preview?.cells[slot.key]??p.cells[slot.key];
 const Icon=slot.state==="suggested"?StarsIcon:slot.state==="locked"?LockKeyholeIcon:slot.state==="rest"||!c?ClockCircleIcon:Book2Icon;
 const category=c&&(preview||p).categories.find(x=>x.id===c.categoryId);
 const duration=c?.duration??p.parts[slot.part]?.duration;
 return <article className="assistantDayActivity" data-tone={slot.state} data-slot={slot.key}>
   <span className="assistantDayActivityIcon"><Icon aria-hidden="true"/></span>
   <div className="assistantDayActivityBody">
     <div className="assistantDayActivityTop"><small>پارت {fa(slot.part+1)}</small><span className="assistantDayBadge" data-tone={slot.state}>{stateText[slot.state]}</span></div>
     <b>{c?.subject||(slot.state==="open"?"پارت خالی":slot.state==="rest"?"استراحت":c?"فعالیت بدون عنوان":"پارت در دسترس نیست")}</b>
     {c?.topic&&<p>{c.topic}</p>}
     <div className="assistantDayActivityMeta">
       {slot.range&&<span><ClockCircleIcon aria-hidden="true"/><TimeRange range={slot.range}/></span>}
       {c&&duration!=null&&!slot.range.includes("دقیقه")&&<span>{fa(duration)} دقیقه</span>}
       {category&&c&&slot.state!=="rest"&&<span>{category.label}</span>}
       {c?.testCount?.trim()&&slot.state!=="rest"&&<span>{localized(c.testCount)} تست</span>}
     </div>
   </div>
 </article>;
}
function DayCard({p,scope,row,preview,defaultOpen}:{p:Plan;scope:PlannerScope;row:DayRow;preview?:Plan;defaultOpen:boolean}){
 const [expanded,setExpanded]=useState<boolean>();
 const ratio=row.capacity?Math.min(1,row.after/row.capacity):0;
 const unavailable=row.outside||row.blocked||row.past;
 const actual=row.slots.filter(slot=>["existing","locked","rest","suggested"].includes(slot.state));
 const visible=scope.kind==="part"?row.slots.filter(slot=>slot.part===scope.part):actual;
 const existing=actual.filter(x=>x.state!=="suggested"&&x.state!=="rest").length,rests=actual.filter(x=>x.state==="rest").length;
 const openSlots=row.slots.filter(x=>x.state==="open");
 const caption=when(p.startDate,row.day).caption;
 return <details className="assistantScheduleRow" key={row.day} data-day={row.day} data-blocked={unavailable?"yes":"no"} open={expanded??defaultOpen} onToggle={e=>setExpanded(e.currentTarget.open)}>
   <summary className="assistantScheduleSummary" aria-label={"جزئیات "+caption+(row.capacity!==null?" · "+fa(row.after)+" از "+fa(row.capacity)+" دقیقه":"")+(row.added?" · "+fa(row.added)+" پیشنهاد":"")}>
     <div className="assistantScheduleDay"><b>{caption}</b><AltArrowDownIcon className="assistantScheduleArrow" aria-hidden="true"/></div>
     <small className="assistantDayCapacity">{row.outside?"خارج از برنامه":row.blocked?"مسدود":row.past?"گذشته":row.capacity===null?"ظرفیت نامشخص":fa(row.after)+" از "+fa(row.capacity)+" دقیقه"}{preview&&row.used!==row.after?" · قبلاً "+fa(row.used):""}</small>
     {row.capacity!==null&&<div className="assistantScheduleLoad" aria-label={"ظرفیت "+fa(row.after)+" از "+fa(row.capacity)+" دقیقه"}><i style={{width:(ratio*100)+"%"}} data-over={row.after>row.capacity?"yes":"no"}/></div>}
     <div className="assistantScheduleSlots">{row.slots.length?row.slots.map(slot=><span key={slot.key} data-state={slot.state} title={"پارت "+fa(slot.part+1)+" · "+stateText[slot.state]+(slot.subject?" · "+slot.subject:"")+" · "+slot.range} aria-label={"پارت "+fa(slot.part+1)+" "+stateText[slot.state]}>{fa(slot.part+1)}</span>):<small>{row.outside?"خارج از برنامه":"پارت‌بندی نشده"}</small>}</div>
     {!unavailable&&<div className="assistantDayMiniStats">
       {!!row.added&&<span data-tone="suggested"><StarsIcon aria-hidden="true"/>{fa(row.added)} پیشنهاد</span>}
       {!!existing&&<span data-tone="existing"><Book2Icon aria-hidden="true"/>{fa(existing)} ثبت‌شده</span>}
       {!!rests&&<span data-tone="rest"><ClockCircleIcon aria-hidden="true"/>{fa(rests)} استراحت</span>}
       {!actual.length&&<span>{fa(openSlots.length)} پارت خالی</span>}
     </div>}
   </summary>
   <div className="assistantDayDetails" aria-label={"فعالیت‌های "+caption}>
     {visible.map(slot=><SlotDetail key={slot.key} p={p} preview={preview} slot={slot}/>)}
     {scope.kind!=="part"&&openSlots.length>0&&<div className="assistantDayOpen"><ClockCircleIcon aria-hidden="true"/><span>پارت‌های خالی: {openSlots.map(x=>fa(x.part+1)).join("، ")}</span></div>}
     {unavailable&&!visible.length&&<small className="assistantScheduleEmpty">در این روز امکان جایگذاری پیشنهاد وجود ندارد.</small>}
     {!unavailable&&!visible.length&&!openSlots.length&&<small className="assistantScheduleEmpty">فعالیتی ثبت نشده؛ ابتدا پارت‌بندی را مشخص کن.</small>}
     {preview&&!row.added&&!unavailable&&<small className="assistantScheduleEmpty">پیشنهاد جدیدی برای این روز انتخاب نشده است.</small>}
   </div>
 </details>;
}
export function AssistantSchedule({p,scope,fromDay,capacity,preview,ready=false}:{p:Plan;scope:PlannerScope;fromDay:number;capacity:number;preview?:Plan;ready?:boolean}){
 const rows=scopeSnapshot(p,scope,fromDay,capacity,preview);
 const changed=rows.filter(x=>x.added>0).length;
 const firstSuggested=rows.find(x=>x.added>0)?.day;
 return <section className={"assistantSchedule"+((!preview||ready)&&scope.kind==="week"?" assistantScheduleCompact":"")} aria-label={ready?"نمای پیشنهاد اولیه":preview?"نمای برنامه پیش‌نویس":"نمای محدوده برنامه"}>
   <div className="assistantScheduleHead"><strong>{ready?"نمای پیشنهاد اولیه":preview?"نمای جایگذاری":"نمای زمان‌بندی"}</strong><small>{preview?fa(changed)+" از "+fa(rows.length)+" روز دارای پیشنهاد":fa(rows.reduce((n,x)=>n+x.open,0))+" خانه خالی"}</small></div>
   <div className="assistantScheduleLegend" aria-label="راهنمای رنگ"><span data-state="open">خالی</span><span data-state="existing">ثبت‌شده</span><span data-state="locked">قفل‌شده</span>{preview&&<span data-state="suggested">پیشنهاد</span>}</div>
   <div className="assistantScheduleRows">{rows.map(row=><DayCard key={scope.kind+":"+row.day} p={p} scope={scope} row={row} preview={preview} defaultOpen={scope.kind!=="week"||!ready&&!!preview&&row.day===firstSuggested}/>)}</div>
 </section>;
}

/** Display chronological times in an isolated LTR run, without changing Persian labels. */
export function TimeRange({range}:{range:string}){
 const chronological=/^\d{2}:\d{2}\s*[–-]\s*\d{2}:\d{2}$/.test(range);
 return <bdi dir={chronological?"ltr":"rtl"} className="assistantTimeRange">{localized(range)}</bdi>;
}
type ComparisonTask=ReturnType<typeof tasksFor>[number];
function CompareActivity({p,task,label}:{p:Plan;task?:ComparisonTask;label:string}){
 const category=task&&p.categories.find(x=>x.id===task.categoryId);
 return <div className="assistantCompareSide" data-empty={!task?"yes":"no"}>
    <small className="assistantCompareLabel">{label}</small>
    {task?<div className="assistantCompareContent">
      <strong>{task.subject||category?.label||"فعالیت بدون عنوان"}</strong>
      {task.topic&&<p>{task.topic}</p>}
      <div className="assistantCompareMeta">
        {task.part>=0&&<span><ClockCircleIcon aria-hidden="true"/>{fa(task.duration)} دقیقه</span>}
        {task.testCount?.trim()&&<span><Book2Icon aria-hidden="true"/>{localized(task.testCount)} تست</span>}
        {task.part>=0&&times(p,task.day)[task.part]?.range&&<span><TimeRange range={times(p,task.day)[task.part].range}/></span>}
        {category&&<span>{category.label}</span>}
      </div>
      {(task.source||task.testsRange)&&<small>{[task.source,task.testsRange].filter(Boolean).join(" · ")}</small>}
    </div>:<span className="assistantCompareEmpty">پارت خالی</span>}
 </div>;
}
export function AssistantChanges({before,after}:{before:Plan;after:Plan}){
 const old=new Map(tasksFor(before).map(t=>[t.key,t])),next=new Map(tasksFor(after).map(t=>[t.key,t]));
 const rows=diff(before,after);
 return <details className="assistantCompare" open>
  <summary>مقایسه <small>{fa(rows.length)} تغییر در پارت‌ها</small><AltArrowDownIcon aria-hidden="true"/></summary>
  <div className="assistantCompareRows">{rows.map(row=>{
   const a=old.get(row.key),b=next.get(row.key),task=b||a;
   if(!task)return null;
   return <article className="assistantCompareRow" key={row.key}>
     <header><CalendarDateIcon aria-hidden="true"/><strong>{when((b?after:before).startDate,task.day).caption}</strong><small>{task.part<0?"هدف روزانه":"پارت "+fa(task.part+1)}</small></header>
     <CompareActivity p={before} task={a} label="قبل"/>
     <CompareActivity p={after} task={b} label="بعد"/>
     {row.before===row.after&&<small>جزئیات تغییر کرده</small>}
   </article>;
  })}</div>
 </details>;
}
