import {useMobilePageBack} from "./MobilePageBack";
import {useStudentLayout} from "./StudentAdaptive";
import {lazy,Suspense,useState,useRef,useMemo,type ReactNode} from "react";
import {AltArrowLeftIcon,AltArrowRightIcon,AltArrowDownIcon,CalendarDateIcon,CheckCircleIcon,ClockCircleIcon,FileTextIcon,EyeIcon} from "@solar-icons/react/bold-duotone";
import {serial,when} from "../plan";
import {useStudyDate} from "./DailyTrack";
import {studyTrack} from "../studyTrack";
import {RecordData} from "./types";
import {stamp} from "./Goals";
import {fa,Modal} from "./ui";
import {PdfButton} from "./PdfButton";
import {PlanFormatPicker} from "./Exports";
import "./studentPlan.css";
const date=(v:ReturnType<typeof when>)=>v.caption.split(" ")[0]+" "+stamp(v);
const full=(v:ReturnType<typeof when>)=>stamp(v)+" "+fa(v.year);
const moment=(v:string)=>!Number.isFinite(Date.parse(v))?"ثبت نشده":new Date(v).toLocaleString("fa-IR",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Tehran"});
type Day=ReturnType<typeof studyTrack>[number];
type Step=Day["steps"][number];
const status=(s:Step)=>s.rest?"استراحت":s.report?.done?"انجام‌شده":s.report?"ناتمام":"گزارش ثبت نشده";
const planned=(d:Day)=>d.steps.filter(s=>!s.rest).reduce((sum,s)=>sum+s.task.tests,0);
const DesktopPlanPreview=lazy(()=>import("./DesktopPlanPreview"));
const stateCopy={waiting:"هنوز برنامه‌ای منتشر نشده",writing:"مشاور در حال نوشتن برنامه است",scheduled:"انتشار برنامه زمان‌بندی شده",published:"هنوز برنامه‌ای منتشر نشده"};
export function StudentPlan({data,services,openToday}:{data:RecordData;services:ReactNode;openToday:()=>void}){
 const {wide,desktop}=useStudentLayout();
 const current=data.current,p=current?.plan,st=data.planStatus??"waiting",pending=st==="writing"||st==="scheduled";
 const [view,setView]=useState(false),[week,setWeek]=useState(false),[picked,pick]=useState<number>(),[sheet,setSheet]=useState<string>();
 const enterRef=useRef<HTMLButtonElement>(null),backRef=useRef<HTMLButtonElement>(null),dateRef=useRef<HTMLButtonElement>(null);
 const days=useMemo(()=>current&&(view||desktop)?studyTrack(current,data.reports):[],[current,data.reports,view,desktop]);
 const today=useStudyDate(),now=p?serial(today)-serial(p.startDate):0,n=p?p.weeksCount*7:0,day=Math.max(0,Math.min(n-1,picked??now)),d=days[day];
 const inRange=now>=0&&now<n,range=p?(p.startDate.year===when(p.startDate,n-1).year?stamp(when(p.startDate)):full(when(p.startDate)))+" تا "+full(when(p.startDate,n-1)):"";
 const close=()=>setSheet(undefined),move=(i:number)=>{pick(i);setWeek(false);close();requestAnimationFrame(()=>dateRef.current?.focus({preventScroll:true}));};
 const label=(i:number)=>date(days[i].date)+(i===now?" · امروز":"");
 const rows=()=>days.map((x,i)=><button key={i} type="button" className="sp-week-row" aria-current={i===now?"date":undefined} aria-pressed={i===day} onClick={()=>move(i)}><span className="sp-number">{fa(x.date.day)}<small>{stamp(x.date).split(" ").slice(1).join(" ")}</small></span><span><b>{x.date.caption.split(" ")[0]}{i===now?" · امروز":""}</b><small>{x.blocked?"تعطیل":x.count?fa(x.count)+" فعالیت · "+fa(planned(x))+" تست":x.steps.length?"استراحت":"بدون فعالیت"}</small></span><small>{x.count?fa(x.done)+" از "+fa(x.count):"—"}</small><AltArrowLeftIcon aria-hidden="true"/></button>);
 const step=d?.steps.find(s=>s.task.key===sheet),task=step?.task,report=step?.report;
 const back=()=>{setView(false);requestAnimationFrame(()=>enterRef.current?.focus({preventScroll:true}));};
 const openAt=(index?:number,weekly?:boolean)=>{if(index!==undefined){pick(index);setWeek(false)}if(weekly!==undefined)setWeek(weekly);setView(true);requestAnimationFrame(()=>(backRef.current??document.querySelector<HTMLButtonElement>(".sampa-page-back"))?.focus({preventScroll:true}));};

 const sharedBack=useMobilePageBack(p?.meta.title||"برنامهٔ مطالعه",back,!!(view&&p&&current&&d),20,false,"بازگشت به برنامه");
 if(view&&p&&current&&d)return (
 <section className="student-plan sp-view" data-adaptive-detail={wide&&!week||undefined} aria-label="مشاهدهٔ برنامه">
  <div className="sp-preview-title"><div><h2 className={sharedBack?"sr-only":undefined}>{p.meta.title||"برنامهٔ مطالعه"}</h2><small>{range}</small></div>{!sharedBack&&<button ref={backRef} className="sp-square" type="button" aria-label="بازگشت به برنامه" onClick={back}><AltArrowLeftIcon/></button>}</div>
  <div className="sp-tabs" role="group" aria-label="نمای برنامه"><button aria-pressed={!week} onClick={()=>setWeek(false)}>روزانه</button><button aria-pressed={week} onClick={()=>setWeek(true)}>هفتگی</button></div>{!inRange&&<small role="status">{now<0?"برنامه هنوز شروع نشده":"بازهٔ این برنامه به پایان رسیده"}</small>}
  {week&&desktop?<div className="desktopWeekCalendar" aria-label="تقویم هفتگی برنامه">{Array.from({length:Math.ceil(days.length/7)},(_,w)=><section className="desktopCalendarWeek" key={w}><div className="desktopCommand"><h2>هفته {fa(w+1)}</h2><small>{date(days[w*7].date)} تا {date(days[Math.min(days.length-1,w*7+6)].date)}</small></div><div className="desktopCalendarGrid">{days.slice(w*7,w*7+7).map((item,i)=>{const index=w*7+i;return <article key={index} data-today={index===now||undefined}><button type="button" className="desktopCalendarDay" onClick={()=>move(index)} aria-label={"مشاهدهٔ "+label(index)}><b>{item.date.caption.split(" ")[0]}</b><span>{fa(item.date.day)}</span></button><div className="desktopCalendarTasks">{item.steps.length?item.steps.map(step=><button type="button" key={step.task.key} className="desktopCalendarTask" onClick={()=>{pick(index);setWeek(false);setSheet(step.task.key)}}><i data-state={step.report?.done?"done":step.report?"partial":"pending"}/><b>{step.rest?"استراحت":step.task.subject||"فعالیت"}</b>{step.task.topic&&<small>{step.task.topic}</small>}<span>{fa(step.task.duration)} د{step.task.tests?" · "+fa(step.task.tests)+" تست":""}</span></button>):<small>{item.blocked?"تعطیل":"بدون فعالیت"}</small>}</div></article>})}</div></section>)}</div>:week?<div className="sp-rows">{rows()}</div>:<>{wide&&<nav className="sp-inline-days" aria-label="روزهای برنامه">{rows()}</nav>}<div className="sp-main-day"><div className="sp-day"><button className="sp-square" disabled={day===0} aria-label="روز قبل" onClick={()=>pick(day-1)}><AltArrowRightIcon/></button><button ref={dateRef} className="sp-date" aria-haspopup="dialog" onClick={()=>setSheet("days")}><CalendarDateIcon/><span aria-live="polite">{label(day)}</span><AltArrowDownIcon/></button><button className="sp-square" disabled={day===n-1} aria-label="روز بعد" onClick={()=>pick(day+1)}><AltArrowLeftIcon/></button></div>
  <div className="sp-day-info">{d.count>0&&<small>{fa(d.count)} فعالیت · {fa(planned(d))} تست برنامه‌ریزی‌شده</small>}{inRange&&day!==now&&<button onClick={()=>move(now)}>امروز</button>}</div>{d.blocked||!d.steps.length?<div className="sp-empty"><img src={d.blocked?"/mentor-waiting.webp":"/mentor-empty-history.webp"} alt=""/><h2>{d.blocked?"روز تعطیل":"فعالیتی برای این روز ثبت نشده"}</h2></div>:<div className="sp-rows">{d.steps.map(s=><button key={s.task.key} type="button" className="sp-task-row" aria-haspopup="dialog" onClick={()=>setSheet(s.task.key)}><span className="sp-number">{s.task.part<0?"هدف":fa(s.task.part+1)}</span><span><b>{s.task.subject||p.categories.find(c=>c.id===s.task.categoryId)?.label||"فعالیت"}</b><small>{s.task.topic}</small></span><span className="sp-task-meta"><b>{s.task.testCount&&s.task.tests?fa(s.task.tests)+" تست":""}</b><small data-done={s.report?.done||undefined}>{status(s)}</small></span><AltArrowLeftIcon aria-hidden="true"/></button>)}</div>}{p.busy.filter(b=>b.day===day).map((b,i)=><div className="sp-busy" key={i}>{b.kind}</div>)}{p.meta.notes&&<details className="sp-notes"><summary>یادداشت برنامه</summary><p>{p.meta.notes}</p></details>}</div></>}
  {sheet==="days"?<Modal close={close} title="انتخاب روز"><div className="sp-sheet sp-rows">{rows()}</div></Modal>:task&&step&&<Modal close={close} title={task.subject||"فعالیت"}><div className="sp-sheet sp-detail"><h3>{task.topic}</h3>{Object.entries({روز:label(day),پارت:task.part<0?"هدف روزانه":fa(task.part+1),نوع:p.categories.find(c=>c.id===task.categoryId)?.label,پایه:task.grade,فصل:task.chapter,منبع:task.source,صفحات:task.pages,"بازهٔ تست":task.testsRange,"تعداد تست برنامه":task.testCount,"دستور":task.instruction,"تمرین جزوه":task.exercise,اولویت:task.priority,سختی:task.difficulty,وضعیت:status(step),"مطالعه ثبت‌شده":report&&fa(report.minutes)+" دقیقه","تست ثبت‌شده":report&&fa(report.tests),"دلیل ثبت‌شده":report?.reason,"یادداشت گزارش":report?.note}).filter(([,v])=>v!==undefined&&v!=="").map(([k,v])=><div key={k}><span>{k}</span><b>{v}</b></div>)}{task.attachment&&<a href={task.attachment} target="_blank" rel="noopener noreferrer">فایل یا تدریس ↗</a>}{task.noteUrl&&<a href={task.noteUrl} target="_blank" rel="noopener noreferrer">جزوه در سمپا نوت ↗</a>}{day===now&&<button className="primary" onClick={openToday}>مسیر امروز</button>}</div></Modal>}
 </section>
 );
 return (
 <section className="student-plan" aria-label="دریافت برنامه">
  {p&&current?<div className="sp-delivery"><div className="sp-hero"><div className="sp-doc-top"><span><FileTextIcon/></span><small role="status"><CheckCircleIcon/> نسخهٔ جاری</small></div><h2>{p.meta.title||"برنامهٔ مطالعه"}</h2><p><CalendarDateIcon/> {range}</p><div className="sp-publication"><span>آخرین انتشار</span><time dateTime={current.at}>{moment(current.at)}</time></div></div>
  <div className="sp-actions">{pending&&<div className="sp-revision" role="status"><ClockCircleIcon/>{st==="writing"?"نسخهٔ بعدی در حال نگارش است":"انتشار نسخهٔ بعدی زمان‌بندی شده"}</div>}<PdfButton plan={p} current={pending}/><button ref={enterRef} className="sp-action" onClick={()=>openAt()}><EyeIcon/><span>مشاهدهٔ برنامه</span><AltArrowLeftIcon/></button><PlanFormatPicker p={p}/></div></div>:<div className="sp-empty" role="status"><img alt="" src={'/mentor-'+(st==="writing"?"empty-follow":st==="scheduled"?"waiting":"empty-history")+'.webp'}/><h2>{stateCopy[st]}</h2></div>}
  {desktop&&p&&current&&days.length>0&&<Suspense fallback={null}><DesktopPlanPreview days={days} day={day} now={now} open={openAt}/></Suspense>}
  {services}
 </section>
 );
}
