import {DesktopRowButton} from "./DesktopRowButton";
import {useMobilePageBack} from "./MobilePageBack";
import {useStudentLayout} from "./StudentAdaptive";
import {useEffect,useRef,useState,ReactNode} from "react";
import {AltArrowLeftIcon,CalendarDateIcon,FilterIcon,FileDownloadIcon,CheckCircleIcon,ClockCircleIcon,ClipboardCheckIcon,PenNewSquareIcon,BookBookmarkIcon,HistoryIcon} from "@solar-icons/react/bold-duotone";
import {tasksFor,when,serial,today} from "../plan";
import {reportFor} from "../revisions";
import type {Context,Report,Version} from "./types";
import {api,fa} from "./ui";
const stamp=(time:string)=>new Date(time).toLocaleString("fa-IR",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Tehran"});
import {PlannerDrawer} from "./PlannerDrawer";
import {createLatestRequestGate} from "../latestRequestGate";
import {excel} from "./GroupTools";
import "./mobileHomeDetails.css";
type Task=ReturnType<typeof tasksFor>[number];
type Entry={t:Task;r?:Report;d:ReturnType<typeof when>;status:string};
const emptyMessages={follow:"هنوز فعالیتی برای پیگیری ثبت نشده",subjects:"هنوز برنامه‌ای منتشر نشده",history:"هنوز نسخه‌ای از برنامه منتشر نشده"};
export function HomeSectionHead({title,back,priority=10}:{title:string;back?:()=>void;priority?:number}){return useMobilePageBack(title,()=>back?.(),!!back,priority)?null:<div className="mh-details-title"><h2>{title}</h2>{back&&<button aria-label="بازگشت" onClick={back}><AltArrowLeftIcon/></button>}</div>}
export function HomeEmpty({kind,children,action,label="برنامه‌های من",filtered=false}:{kind:keyof typeof emptyMessages;children?:ReactNode;action?:()=>void;label?:string;filtered?:boolean}){return <div className="mh-empty" role="status">{filtered?<FilterIcon aria-hidden="true"/>:<img src={"/mentor-empty-"+kind+".webp"} alt="" width="140" height="140" onError={e=>{e.currentTarget.hidden=true}}/>}<b>{children||emptyMessages[kind]}</b>{action&&<button className="primary" type="button" onClick={action}>{label}</button>}</div>}
const need=(status:string)=>status==="ناتمام"||status==="بدون گزارش";
export function MobileFollow({ctx,entries,filter,subject,pick,choose,track,back,openPlan}:{ctx:Context;entries:Entry[];filter:string;subject:string;pick:(s:string)=>void;choose:(s:string)=>void;track:(t:Task)=>ReactNode;back:()=>void;openPlan?:()=>void}){
 const {desktop}=useStudentLayout();
 const [editing,edit]=useState(""),[filters,openFilters]=useState(false),[draftStatus,setDraft]=useState(filter),[draftSubject,setSubject]=useState(subject);
 const states=["همه","نیاز به پیگیری","در انتظار","انجام شده"],allStates=[...states,"ناتمام","بدون گزارش"];
 const statusMatch=(a:Entry,s:string)=>s==="همه"||(s==="نیاز به پیگیری"?need(a.status):a.status===s);
 const rows=entries.filter(a=>(!subject||subject===a.t.subject)&&statusMatch(a,filter)).sort((a,b)=>serial(a.d)-serial(b.d));
 const done=entries.filter(a=>a.r?.done).length,waiting=entries.filter(a=>need(a.status)).length;
 const detail=(desktop?rows:entries).find(a=>a.t.key===editing)||(desktop?rows[0]:undefined);
 const dateLabel=(e:Entry)=>e.d.caption.split(" ")[0]+" "+fa(e.d.day)+" "+("فروردین اردیبهشت خرداد تیر مرداد شهریور مهر آبان آذر دی بهمن اسفند".split(" ")[e.d.month-1]);
 const exportRows=()=>excel("پیگیری",[["روز","درس","مبحث","وضعیت","دقیقه","تست"],...rows.map(({t,d,r,status})=>[d.caption,t.subject,t.topic,status,r?.minutes??"",r?.tests??""])]).catch(()=>ctx.notify("خروجی ساخته نشد"));
 const tabs=states.map(state=>({state,count:entries.filter(a=>(!subject||subject===a.t.subject)&&statusMatch(a,state)).length}));
 return <section className="mobileHomeDetails mobileFollow">
 <HomeSectionHead title="پیگیری فعالیت‌ها" back={back}/>
 {!!entries.length&&<div className="mh-summary"><div><small>پیشرفت برنامه جاری</small><strong>{fa(done)} <small>از {fa(entries.length)} فعالیت</small></strong></div><div><small>نیاز به پیگیری</small><strong>{fa(waiting)}</strong></div><progress aria-label="پیشرفت برنامه جاری" max={entries.length} value={done}/></div>}
 {!!entries.length&&<><div className="mh-tabrow"><div className="mh-tabs" role="group" aria-label="وضعیت فعالیت">{tabs.map(({state,count})=><button key={state} aria-pressed={filter===state||(state==="نیاز به پیگیری"&&need(filter))} onClick={()=>pick(state)}>{state==="نیاز به پیگیری"?"پیگیری":state==="انجام شده"?"انجام‌شده":state==="در انتظار"?"انتظار":state}<b>{fa(count)}</b></button>)}</div><button className="mh-filter" aria-label="فیلتر درس و وضعیت" onClick={()=>{setDraft(filter);setSubject(subject);openFilters(true)}}><FilterIcon/></button></div>
 <div className="mh-toolbar"><small>{fa(rows.length)} فعالیت{subject&&" · "+subject}</small><button disabled={!rows.length} onClick={exportRows}><FileDownloadIcon/> اکسل</button></div></>}
 {desktop&&rows.length?<div className="desktopFollowWorkspace"><div className="desktopSurface"><table className="desktopDataTable"><thead><tr><th>روز / درس و مبحث</th><th>مطالعه</th><th>تست</th><th>وضعیت</th></tr></thead><tbody>{rows.map(entry=>{const {t,r,status}=entry;return <tr key={t.key} data-selected={detail?.t.key===t.key||undefined}><th scope="row"><DesktopRowButton className="desktopExamSelect" aria-pressed={detail?.t.key===t.key} onClick={()=>edit(t.key)}><b>{t.subject||"فعالیت"} · {t.topic||t.source}</b><small>{dateLabel(entry)}</small></DesktopRowButton></th><td>{r?fa(r.minutes):"—"} / {fa(t.duration)} د</td><td>{r?fa(r.tests):"—"} / {fa(t.tests)}</td><td><span className="desktopStatus" data-state={r?.done?"done":r?"partial":"pending"}>{status}</span></td></tr>})}</tbody></table></div>{detail&&<section className="desktopSurface desktopFollowInspector"><div className="desktopCommand"><h2>{detail.t.subject||"فعالیت"}</h2><span className="desktopStatus" data-state={detail.r?.done?"done":detail.r?"partial":"pending"}>{detail.status}</span></div><div className="mh-detail-content"><b>{detail.t.topic||detail.t.source}</b><dl className="mh-detail-facts"><div><dt>هدف مطالعه</dt><dd>{fa(detail.t.duration)} دقیقه</dd></div><div><dt>هدف تست</dt><dd>{fa(detail.t.tests)}</dd></div><div><dt>مطالعه ثبت‌شده</dt><dd>{detail.r?fa(detail.r.minutes)+" دقیقه":"—"}</dd></div><div><dt>تست ثبت‌شده</dt><dd>{detail.r?fa(detail.r.tests):"—"}</dd></div></dl>{track(detail.t)}</div></section>}</div>:!rows.length?<HomeEmpty kind="follow" filtered={!!entries.length} label={entries.length?"پاک کردن فیلترها":"برنامه‌های من"} action={entries.length?()=>{choose("");pick("همه")}:openPlan}>{entries.length?"موردی با این انتخاب پیدا نشد":undefined}</HomeEmpty>:<div className="mh-daylist">{rows.map((entry,i)=>{const {t,r,status,d}=entry;return <div key={t.key}>{(i===0||serial(rows[i-1].d)!==serial(d))&&<h4 className="mh-day">{dateLabel(entry)}</h4>}<article className="mh-follow-row"><span className={"mh-state "+(r?.done?"done":r?"partial":"")} aria-hidden="true">{r?.done?<CheckCircleIcon/>:r?<ClipboardCheckIcon/>:<ClockCircleIcon/>}</span><div className="mh-follow-info"><b>{t.subject||"فعالیت"}</b><span>{t.topic||t.source}</span><small>{r?fa(r.minutes)+" دقیقه · "+fa(r.tests)+" تست":"هدف: "+fa(t.duration)+" دقیقه · "+fa(t.tests)+" تست"}</small></div><div className="mh-follow-action"><small data-status={status}>{status}</small><button onClick={()=>edit(t.key)} aria-label={(r?"جزئیات ":"ثبت گزارش ")+t.subject+" "+t.topic}><PenNewSquareIcon/>{r?"جزئیات":"ثبت گزارش"}</button></div></article></div>})}</div>}
 {filters&&<PlannerDrawer compact title="فیلتر فعالیت‌ها" close={()=>openFilters(false)}><div className="mh-filter-form"><label>وضعیت<select value={draftStatus} onChange={e=>setDraft(e.target.value)}>{allStates.map(s=><option key={s}>{s}</option>)}</select></label><label>درس<select value={draftSubject} onChange={e=>setSubject(e.target.value)}><option value="">همه درس‌ها</option>{[...new Set(entries.map(a=>a.t.subject).filter(Boolean))].map(s=><option key={s}>{s}</option>)}</select></label><button className="primary" onClick={()=>{pick(draftStatus);choose(draftSubject);openFilters(false)}}>نمایش نتایج</button></div></PlannerDrawer>}
 {!desktop&&detail&&<PlannerDrawer compact title={detail.t.subject||"فعالیت"} subtitle={detail.t.topic||detail.t.source} close={()=>edit("")}><div className="mh-detail-content"><div className="mh-toolbar"><small>{dateLabel(detail)}</small><b>{detail.status}</b></div><dl className="mh-detail-facts"><div><dt>هدف مطالعه</dt><dd>{fa(detail.t.duration)} دقیقه</dd></div><div><dt>هدف تست</dt><dd>{fa(detail.t.tests)} تست</dd></div><div><dt>مطالعه ثبت‌شده</dt><dd>{detail.r?fa(detail.r.minutes)+" دقیقه":"—"}</dd></div><div><dt>تست ثبت‌شده</dt><dd>{detail.r?fa(detail.r.tests)+" تست":"—"}</dd></div></dl>{track(detail.t)}</div></PlannerDrawer>}
 </section>
}

export function MobileHistory({ctx,back,render,openPlan}:{ctx:Context;back:()=>void;render:(v:Version)=>ReactNode;openPlan?:()=>void}){
 const {wide,desktop}=useStudentLayout();
 const {data,base}=ctx,[selected,select]=useState<Version|undefined>(()=>desktop?ctx.data.current??undefined:undefined),[pending,load]=useState(""),[error,fail]=useState("");
 const gate=useRef(createLatestRequestGate());
 useEffect(()=>()=>{gate.current.invalidate()},[]);
 const current=data.current;
 async function open(id:string){const request=gate.current.begin();fail("");if(current?._id===id){select(current);load("");return}load(id);try{const v=await api(base+"/history/"+id);if(gate.current.isCurrent(request)){if(v?._id!==id)throw Error("نسخه پیدا نشد");select(v)}}catch{if(gate.current.isCurrent(request))fail(id)}finally{if(gate.current.isCurrent(request))load("")}}
 function goBack(){gate.current.invalidate();select(undefined);load("");fail("")}
 return <section className="mobileHomeDetails mobileHistory" data-adaptive-detail={wide&&!!selected||undefined}><HomeSectionHead title={selected&&!wide?"جزئیات نسخه":"تاریخچه برنامه"} back={selected&&!wide?goBack:back} priority={selected&&!wide?20:10}/>
 {selected&&<div className="mh-version-detail"><small className="mh-version-label">{selected._id===current?._id?"نسخه جاری":"نسخه قبلی"} · {stamp(selected.at)} · فقط مشاهده</small>{render(selected._id===current?._id?current:selected)}</div>}
 {(!selected||wide)&&<>
 {!!data.versions.length&&<div className="mh-toolbar"><b>نسخه‌های منتشرشده</b><small>{fa(data.versions.length)} نسخه</small></div>}
 {!data.versions.length?<HomeEmpty kind="history" action={openPlan}/>:<div className="mh-version-list">{data.versions.map(v=><button key={v._id} onClick={()=>open(v._id)} aria-current={wide&&selected?._id===v._id?"true":undefined} disabled={!!pending} aria-label={(v.plan.meta.title||"برنامه مطالعه")+"، "+stamp(v.at)}><span className="mh-state"><CalendarDateIcon/></span><span className="mh-version-info"><small className={v._id===current?._id?"active":""}>{v._id===current?._id?"نسخه جاری":"نسخه قبلی"}</small><b>{v.plan.meta.title||"برنامهٔ مطالعه"}</b><small>{when(v.plan.startDate).caption} تا {when(v.plan.startDate,v.plan.weeksCount*7-1).caption} · {stamp(v.at)}</small></span><AltArrowLeftIcon/></button>)}</div>}
 {pending&&<p role="status">در حال دریافت نسخه…</p>}{error&&<div className="mh-error" role="alert">دریافت نسخه انجام نشد.<button onClick={()=>open(error)}>تلاش دوباره</button></div>}
 </>}</section>
}
