import {useStudentLayout} from "./StudentAdaptive";
import {useMobilePageBack} from "./MobilePageBack";
import {useEffect,useId,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {AltArrowLeftIcon,AltArrowRightIcon,CalendarDateIcon,ChartSquareIcon,CheckCircleIcon,ClockCircleIcon,CloseCircleIcon,ListCheckIcon,PenNewSquareIcon,AddCircleIcon,TuningIcon,AltArrowDownIcon,ChatSquareIcon} from "@solar-icons/react/bold-duotone";
import {tasksFor, today, when, saturday, serial, dayString} from "../plan";
import {reportAnalytics} from "./reportAnalytics";
import {reportFor} from "../revisions";
import {api,fa} from "./ui";
import {askUser} from "./Prompt";
import {useClock} from "./Focus";
import {saveReportAndRefresh} from "./reportSaveState";
import {reportBlank,reportNumber} from "./studentReportCounts";
import type {Context,Report,Version} from "./types";
import "./mobileReport.css";

type Task=ReturnType<typeof tasksFor>[number];
const digits=(n:number|undefined|null)=>n==null?"—":fa(n);
const fmt=fa;
const month=(n:number)=>"فروردین اردیبهشت خرداد تیر مرداد شهریور مهر آبان آذر دی بهمن اسفند".split(" ")[n-1];
type Fields={minutes:string;tests:string;correct:string;wrong:string;done:string;reason:string;focus:string;mastery:string;note:string};
const init=(r:Report|undefined,minutes?:number):Fields=>({minutes:String(minutes??r?.minutes??""),tests:String(r?.tests??""),correct:String(r?.correct??""),wrong:String(r?.wrong??""),done:r?r.done?"yes":"no":"",reason:r?.reason??"",focus:String(r?.focus??0),mastery:String(r?.mastery??0),note:r?.note??""});
export function QuickReport({activity,version,ctx,minutes,close,saved,next,reset}:{
 activity:Task;version:Version;ctx:Pick<Context,"data"|"base"|"reload"|"notify">;minutes?:number;
 close:()=>void;saved:(outcome:"fresh"|"stale",advance:boolean)=>void;next?:boolean;reset?:()=>void;
}){
 const r=reportFor(ctx.data.reports,version,activity.key);
 const [initial]=useState(()=>init(r,minutes)),[v,set]=useState(initial),[details,show]=useState(false),[busy,pending]=useState(false),[error,fail]=useState("");
 const ref=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null),guard=useRef(false),confirming=useRef(false),id=useId();
 const update=(k:keyof Fields,value:string)=>{set(f=>({...f,[k]:value}));fail("")};
 const numeric=(key:"minutes"|"tests"|"correct"|"wrong")=>reportNumber(v[key],key==="minutes"?1440:9999);
 const blank=reportBlank({tests:numeric("tests"),correct:numeric("correct"),wrong:numeric("wrong")});
 useEffect(()=>{const el=ref.current!,trigger=document.activeElement;el.showModal();heading.current?.focus();const vv=window.visualViewport;
 const layout=()=>{el.style.setProperty("--report-vh",(vv?.height??innerHeight)+"px");el.style.setProperty("--report-bottom",Math.max(0,innerHeight-(vv?.height??innerHeight)-(vv?.offsetTop??0))+"px")};layout();vv?.addEventListener("resize",layout);vv?.addEventListener("scroll",layout);
 return()=>{el.close();vv?.removeEventListener("resize",layout);vv?.removeEventListener("scroll",layout);if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus({preventScroll:true})};
 },[]);
 async function dismiss(){if(guard.current||confirming.current)return;confirming.current=true;
 try{if(JSON.stringify(initial)!==JSON.stringify(v)&&!await askUser("تغییرات ذخیره نشده","با خروج، تغییرات این گزارش ذخیره نمی‌شود.","خروج بدون ذخیره"))return;close()}finally{confirming.current=false}}
 async function submit(advance:boolean){if(guard.current)return;
 const m=numeric("minutes"),t=numeric("tests"),c=numeric("correct"),w=numeric("wrong");
 if(m==null||t==null||!v.done){fail("زمان، تعداد تست و وضعیت فعالیت را مشخص کن.");return}
 if((v.correct.trim()&&c==null)||(v.wrong.trim()&&w==null)||(c??0)+(w??0)>t){show(true);fail("تعداد درست و غلط باید معتبر باشد و از کل تست‌ها بیشتر نشود.");return}
 guard.current=true;pending(true);fail("");
 try{const result=await saveReportAndRefresh(()=>api(ctx.base+"/report",{key:activity.key,version:version._id,minutes:m,tests:t,done:v.done==="yes",correct:c??null,wrong:w??null,reason:v.done==="yes"?"":v.reason,note:v.note,focus:+v.focus,mastery:+v.mastery}),()=>reset?.(),ctx.reload);
 ctx.notify("گزارش ثبت شد.");saved(result,advance&&result==="fresh");
 }catch(e){fail((e as Error).message||"ثبت گزارش انجام نشد.")}finally{guard.current=false;pending(false)}}
 const field=(k:"minutes"|"tests",label:string,unit:string,steps:number[])=><><label className="qr-field">{label}<span><input inputMode="numeric" name={k} value={v[k]} onChange={e=>update(k,e.target.value)} placeholder="—" aria-describedby={error?id+"-error":undefined} aria-invalid={!!error&&numeric(k)==null} disabled={busy}/><small>{unit}</small></span></label><div className="qr-steps">{steps.map(delta=><button type="button" disabled={busy} key={delta} aria-label={fa(Math.abs(delta))+" "+unit+(delta<0?" کمتر":" بیشتر")} onClick={()=>update(k,String(Math.max(0,Math.min(k==="minutes"?1440:9999,(numeric(k)??0)+delta))))}>{delta<0?"−":"+"}{fa(Math.abs(delta))}</button>)}</div></>;
 return createPortal(<dialog className="quickStudyReport" ref={ref} dir="rtl" aria-labelledby={id} onCancel={e=>{e.preventDefault();void dismiss()}}>
 <header><span className="qr-grab" aria-hidden="true"/><div><div><h2 id={id} ref={heading} tabIndex={-1}>{r?"ویرایش گزارش":"ثبت گزارش"}</h2><small>{activity.subject} · {activity.topic}</small></div><button type="button" disabled={busy} onClick={dismiss} aria-label="بستن"><CloseCircleIcon/></button></div></header>
 <form onSubmit={e=>{e.preventDefault();void submit(false)}} id={id+"-form"} className="qr-body" aria-busy={busy}>
 <div className="qr-plan">هدف فعالیت <b>{fmt(activity.duration)} دقیقه · {fmt(activity.tests)} تست</b></div>
 <div className="qr-grid">{field("minutes","مطالعهٔ واقعی","دقیقه",[-5,5,15])}{field("tests","تست‌های زده‌شده","تست",[-5,5,10])}</div>
 <fieldset className="qr-status"><legend>وضعیت فعالیت</legend>{[["yes","کامل شد",CheckCircleIcon],["no","ناتمام",ClockCircleIcon]].map(([key,label,Icon])=><label key={String(key)}><input type="radio" name="done" value={String(key)} checked={v.done===key} disabled={busy} onChange={()=>update("done",String(key))}/>{typeof Icon!=="string"&&<Icon aria-hidden="true"/>}{String(label)}</label>)}</fieldset>
 {v.done==="no"&&<label className="qr-reason">دلیل ناتمام ماندن <small>اختیاری</small><input name="reason" maxLength={140} value={v.reason} disabled={busy} onChange={e=>update("reason",e.target.value)}/></label>}
 <button type="button" className="qr-more" aria-expanded={details} onClick={()=>show(!details)}><TuningIcon/><span>جزئیات گزارش <small>اختیاری</small></span><AltArrowDownIcon/></button>
 {details&&<div className="qr-details"><div className="qr-plan">نتیجه تست <small>نزده: {digits(blank)}</small></div><div className="qr-pair">{(["correct","wrong"] as const).map((k,i)=><label key={k}>{i?"غلط":"درست"}<input name={k} inputMode="numeric" placeholder="—" value={v[k]} disabled={busy} onChange={e=>update(k,e.target.value)}/></label>)}</div><div className="qr-pair">{(["focus","mastery"] as const).map((k,i)=><label key={k}>{i?"تسلط":"تمرکز"}<select name={k} value={v[k]} disabled={busy} onChange={e=>update(k,e.target.value)}>{["بدون ارزیابی","خیلی کم","کم","متوسط","خوب","عالی"].map((t,i)=><option key={i} value={i}>{t}</option>)}</select></label>)}</div><label>یادداشت برای مشاور<textarea name="note" maxLength={2000} rows={3} value={v.note} disabled={busy} onChange={e=>update("note",e.target.value)}/></label></div>}
 {error&&<p id={id+"-error"} role="alert" className="qr-error" ref={el=>el?.scrollIntoView({block:"nearest"})}>{error}</p>}
 </form><footer><button disabled={busy} type="submit" form={id+"-form"}>{busy?"در حال ثبت…":r?"ذخیرهٔ تغییرات":"ثبت گزارش"}</button>{next&&<button disabled={busy} type="button" onClick={()=>submit(true)}>ذخیره و گزارش بعدی <AltArrowLeftIcon/></button>}</footer>
 </dialog>,document.body)
}
export function MobileReport({ctx,back,follow,discuss}:{ctx:Context;back:()=>void;follow:()=>void;discuss:(r:Report)=>void}){
 const [view,setView]=useState<"daily"|"weekly">("daily"),[offset,shift]=useState(0),[chosen,pick]=useState(serial(today())),[metric,metricSet]=useState<"minutes"|"tests">("minutes"),[selected,select]=useState<number|null>(null),[editing,edit]=useState(""),[stale,setStale]=useState(false),[refreshing,refresh]=useState(false),[filter,setFilter]=useState(false);
 const id=useId(),version=ctx.data.current,now=serial(today()),start=when(saturday(),offset*7),timer=useClock(ctx.base);
 const ds=Array.from({length:7},(_,i)=>when(start,i)),day=ds.find(d=>serial(d)===chosen)??ds[0];
 const all=version?tasksFor(version.plan).filter(t=>t.categoryId!=="rest"):[];
 const entries=all.filter(t=>serial(when(version!.plan.startDate,t.day))===serial(day)).map(t=>({t,r:reportFor(ctx.data.reports,version!,t.key)}));
 const sum=(k:"minutes"|"tests")=>entries.reduce((a,{r})=>a+(r?.[k]??0),0),plan=(k:"duration"|"tests")=>entries.reduce((a,{t})=>a+t[k],0);
 const totalReports=entries.filter(a=>a.r).length,done=entries.filter(a=>a.r?.done).length,pendingEntries=entries.filter(a=>!a.r?.done);
 const recordDays=reportAnalytics(ctx.data).map(({report:r,recordedAt})=>({r,date:Date.parse(recordedAt??"")})).filter(a=>Number.isFinite(a.date)).map(a=>({r:a.r,day:serial(today(new Date(a.date)))}));
 const records=ds.map(d=>{const rows=recordDays.filter(a=>a.day===serial(d)).map(a=>a.r);return {d,rows,minutes:rows.reduce((n,r)=>n+r.minutes,0),tests:rows.reduce((n,r)=>n+r.tests,0)}});
 const target=metric==="minutes"?ctx.s.dailyMinutes||0:0,max=Math.max(1,target,...records.map(r=>r[metric]));
 const changeWeek=(n:number)=>{shift(n);const d=when(saturday(),n*7);pick(n===0?now:serial(d));select(null)};
 const current=entries.find(a=>a.t.key===editing)?.t;
 const next=editing?entries.slice(entries.findIndex(a=>a.t.key===editing)+1).find(a=>!a.r?.done):undefined;
 const {desktop}=useStudentLayout();
 const activeDay=selected??(desktop?Math.max(0,records.findIndex(r=>r.rows.length)):null);
 const shared=useMobilePageBack("گزارش مطالعه",back,true,10,false,"بازگشت به گزارش و روند");
 return <section className="mobileReportJournal">
 {!shared&&<div className="mr-title"><h2>گزارش مطالعه</h2><button aria-label="بازگشت به گزارش و روند" onClick={back}><AltArrowLeftIcon/></button></div>}
 <div className="mr-tabs" role="tablist" aria-label="نوع گزارش">{([["daily","ثبت روزانه",CalendarDateIcon],["weekly","روند هفتگی",ChartSquareIcon]] as const).map(([v,label,Icon])=><button id={id+v} type="button" role="tab" aria-selected={view===v} tabIndex={view===v?0:-1} aria-controls={id+"panel"} key={v} onClick={()=>setView(v)} onKeyDown={e=>{if(["ArrowLeft","ArrowRight","Home","End"].includes(e.key)){e.preventDefault();const n=e.key==="Home"?"daily":e.key==="End"?"weekly":v==="daily"?"weekly":"daily";setView(n);document.getElementById(id+n)?.focus()}}}><Icon/>{label}</button>)}</div>
 <div className="mr-week"><button aria-label="هفته قبل" onClick={()=>changeWeek(offset-1)}><AltArrowRightIcon/></button><b>{fa(ds[0].day)} {ds[0].month!==ds[6].month?month(ds[0].month):""} تا {fa(ds[6].day)} {month(ds[6].month)}</b><button aria-label="هفته بعد" disabled={!offset} onClick={()=>changeWeek(offset+1)}><AltArrowLeftIcon/></button></div>
 {stale&&<div className="mr-stale" role="status">گزارش ثبت شد؛ نمایش اطلاعات هنوز به‌روز نیست.<button disabled={refreshing} onClick={async()=>{refresh(true);try{await ctx.reload();setStale(false)}catch{ctx.notify("دریافت اطلاعات هنوز ممکن نیست.")}finally{refresh(false)}}}>به‌روزرسانی</button></div>}
 <div id={id+"panel"} role="tabpanel" aria-labelledby={id+view} data-report-view={view}>{view==="daily"?<>
 <div className="mr-calendar-summary"><div className="mr-days">{ds.map(d=><button key={dayString(d)} aria-label={d.caption} aria-pressed={serial(d)===serial(day)} onClick={()=>{pick(serial(d));setFilter(false)}}><small>{d.caption[0]}</small><b>{fa(d.day)}</b><i data-mark={serial(d)===now||undefined}/></button>)}</div>
 <div className="mr-date"><b>{day.caption.split(" ")[0]} {fa(day.day)} {month(day.month)}</b>{serial(day)===now&&<small>امروز</small>}</div>
 {!!entries.length&&<div className="mr-summary">{([["minutes","مطالعهٔ ثبت‌شده","duration","دقیقه"],["tests","تست ثبت‌شده","tests","تست"]] as const).map(([k,label,p,unit])=><div key={k}><small>{label}</small><div><strong>{totalReports?fmt(sum(k)):"—"}</strong> {unit} <small>از {fmt(plan(p))}</small></div><progress aria-label={label} max={Math.max(1,plan(p))} value={Math.min(plan(p),sum(k))}/></div>)}<footer><small>{fmt(totalReports)} از {fmt(entries.length)} گزارش ثبت شده</small><b>{fmt(done)} فعالیت کامل</b></footer></div>}</div>
 <div className="mr-activity-list"><div className="mr-section"><h3>گزارش فعالیت‌ها</h3><button type="button" aria-pressed={filter} onClick={()=>setFilter(!filter)}><ListCheckIcon/>نیاز به پیگیری</button></div>
 {desktop&&entries.length>0?<table className="desktopDataTable desktopReportRows"><thead><tr><th>فعالیت</th><th>زمان واقعی / هدف</th><th>تست واقعی / هدف</th><th>وضعیت</th><th>گزارش</th></tr></thead><tbody>{entries.filter(a=>!filter||!a.r?.done).map(({t,r})=><tr key={t.key}><th scope="row"><b>{t.subject}</b><small>{t.topic}</small></th><td>{r?fmt(r.minutes)+" از "+fmt(t.duration)+" دقیقه":"— · هدف "+fmt(t.duration)+" دقیقه"}</td><td>{r?fmt(r.tests)+" از "+fmt(t.tests):"— · هدف "+fmt(t.tests)}</td><td><span className="desktopStatus" data-state={r?.done?"done":r?"partial":"pending"}>{r?r.done?"کامل":"ناتمام":"ثبت نشده"}</span></td><td><button className="desktopFilter" disabled={stale||serial(day)>now} onClick={()=>edit(t.key)}>{r?<PenNewSquareIcon/>:<AddCircleIcon/>}{r?"ویرایش":"ثبت"}</button></td></tr>)}</tbody></table>:!entries.length?<div className="mr-empty"><CalendarDateIcon/><b>{serial(day)>now?"فعالیت این روز هنوز در انتظار است":"فعالیتی برای این روز ثبت نشده"}</b></div>:entries.filter(a=>!filter||!a.r?.done).map(({t,r})=><div className="mr-row" key={t.key}><span className={"mr-state "+(r?r.done?"done":"partial":"")}>{r?.done?<CheckCircleIcon/>:r?<ClockCircleIcon/>:<ListCheckIcon/>}</span><div><b>{t.subject}</b><span>{t.topic}</span><small>{r?fmt(r.minutes)+" دقیقه · "+fmt(r.tests)+" تست":"هدف "+fmt(t.duration)+" دقیقه · "+fmt(t.tests)+" تست"}</small></div><div className={"mr-action"+(!r?" unreported":"")}><small>{r?r.done?"کامل":"ناتمام":"ثبت نشده"}</small><button disabled={stale||serial(day)>now} onClick={()=>edit(t.key)}>{r?<PenNewSquareIcon/>:<AddCircleIcon/>}{r?"ویرایش":"ثبت"}</button></div></div>)}
 {!!entries.length&&!pendingEntries.length&&<p className="mr-all"><CheckCircleIcon/>همه فعالیت‌ها کامل شده‌اند.</p>}
 <button className="mr-follow" onClick={follow}>پیگیری فعالیت‌ها <AltArrowLeftIcon/></button></div>
 </>:<>
 <div className="mr-facts">{([["مطالعه ثبت‌شده",records.reduce((n,r)=>n+r.minutes,0),"دقیقه"],["تست",records.reduce((n,r)=>n+r.tests,0),""],["روز دارای گزارش",records.filter(r=>r.rows.length).length,"از ۷"]] as const).map(([label,n,unit])=><div key={label}><small>{label}</small><strong>{label==="روز دارای گزارش"||records.some(r=>r.rows.length)?fmt(n):"—"} <small>{unit}</small></strong></div>)}</div>
 <div className="desktopWeekChart"><div className="mr-section"><h3>روزهای هفته</h3><div className="mr-metrics">{(["minutes","tests"] as const).map(m=><button key={m} aria-pressed={metric===m} onClick={()=>metricSet(m)}>{m==="minutes"?"دقیقه":"تست"}</button>)}</div></div>
 <div className="mr-legend"><small>{target?"هدف روزانه: "+fa(target)+" دقیقه":"تعداد تست ثبت‌شده"}</small><small>— بدون گزارش</small></div>
 {records.map(({d,rows,...n},i)=><button className="mr-bar" aria-pressed={activeDay===i} key={i} aria-label={d.caption+" · "+(rows.length?fmt(n[metric]):"بدون گزارش")} onClick={()=>select(selected===i?null:i)}><span><b>{d.caption.split(" ")[0]}</b><small>{fa(d.day)}</small></span><span className={"mr-track"+(!rows.length?" missing":"")}>{rows.length>0&&(n[metric]===0?<i className="mr-zero"/>:<i style={{width:100*n[metric]/max+"%"}}/>)}{!!target&&<em style={{insetInlineStart:100*target/max+"%"}}/>}</span><b>{rows.length?fmt(n[metric]):"—"}</b><AltArrowLeftIcon/></button>)}
 </div>{activeDay!==null&&<div className="mr-record"><b>{records[activeDay].d.caption}</b>{records[activeDay].rows.length?records[activeDay].rows.map(r=><div key={r.version+r.key}><span>{r.subject} · {r.topic}<small>{r.note||r.reason}</small></span><b>{fmt(r.minutes)} دقیقه · {fmt(r.tests)} تست</b>{r.note?.trim()&&<button aria-label="دیدن در گفت‌وگو" onClick={()=>discuss(r)}><ChatSquareIcon/></button>}</div>):<p>گزارشی برای این روز ثبت نشده.</p>}</div>}
 </>}</div>
 {current&&version&&<QuickReport key={version._id+editing} activity={current} version={version} ctx={ctx} minutes={timer.minutes(version._id+editing)} reset={()=>timer.reset(version._id+editing)} next={!!next} close={()=>edit("")} saved={(outcome,advance)=>{setStale(outcome==="stale");edit(advance&&next?next.t.key:"")}}/>}
 </section>
}
