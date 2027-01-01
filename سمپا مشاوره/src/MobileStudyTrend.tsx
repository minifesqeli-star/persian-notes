import {useMobilePageBack} from "./MobilePageBack";
import {useStudentLayout} from "./StudentAdaptive";
import {useEffect,useRef,useState,useId} from "react";
import {AltArrowLeftIcon,AltArrowDownIcon,ShareIcon} from "@solar-icons/react/bold-duotone";
import {fa} from "./ui";
import {PlannerDrawer} from "./PlannerDrawer";
import {heatLevel,rangeDays,rangeSum,trendAxis,trendDays,trendGroups,type TrendDay,type TrendPeriod,type TrendStats} from "./mobileTrendModel";
import "./mobileStudyTrend.css";
const dateFormatter=new Intl.DateTimeFormat("fa-IR-u-ca-persian",{day:"numeric",month:"long",year:"numeric",weekday:"long",timeZone:"Asia/Tehran"});
const dateParts=(d:Date)=>Object.fromEntries(dateFormatter.formatToParts(d).map(x=>[x.type,x.value]));
const exact=(d:Date)=>{const a=dateParts(d);return [a.weekday,a.day,a.month,a.year].join(" ")};
const short=(d:Date)=>{const a=dateParts(d);return a.day+" "+a.month};
const dateRange=(g:TrendDay[])=>{const a=dateParts(g[g.length-1].date),b=dateParts(g[0].date);return g.length===1?short(g[0].date):(a.month===b.month&&a.year===b.year?a.day:a.day+" "+a.month+(a.year!==b.year?" "+a.year:""))+" تا "+b.day+" "+b.month+(a.year!==b.year?" "+b.year:"")};
const format=(v:number|null)=>v===null?"بدون گزارش":fa(v)+" دقیقه";
const periods=[7,30,60] as const;
function Cubes({days,choose,selected}:{days:TrendDay[];choose?:(d:TrendDay)=>void;selected?:number}){
 // Today's (or the selected interval's newest) report occupies the top-right cell.
 // DOM and CSS row-major ordering proceed right to left, then into the next row.
 return <div className="mst-hero" data-period={days.length} role={choose?"group":"img"} aria-label={dateRange(days)+"، "+format(rangeSum(days).minutes)+" مطالعه، "+fa(rangeSum(days).reported)+" از "+fa(days.length)+" روز گزارش‌شده؛ تیره تا روشن: کم تا زیاد، قاب نقطه‌دار: صفر، خط‌چین: بدون گزارش"}>
 {choose&&<div className="desktopTrendTotals"><div><small>مطالعهٔ ثبت‌شده</small><strong>{format(rangeSum(days).minutes)}</strong></div><div><small>روزهای دارای گزارش</small><b>{fa(rangeSum(days).reported)} از {fa(days.length)} روز</b></div></div>}
 <div className="mst-cubes" dir="rtl" aria-hidden={choose?undefined:true}>{days.map(d=>choose?<button type="button" className="desktopHeatCell" key={d.offset} data-offset={d.offset} data-level={heatLevel(d.minutes)} aria-pressed={selected===d.offset} aria-label={exact(d.date)+"، "+format(d.minutes)} title={exact(d.date)+"، "+format(d.minutes)} onClick={()=>choose(d)}/>:<i key={d.offset} data-offset={d.offset} data-level={heatLevel(d.minutes)} title={exact(d.date)+"، "+format(d.minutes)}/>)}</div>
 <div className="mst-legend" aria-hidden="true"><span className="mst-intensity" title="شدت مطالعه به دقیقه: ۱–۶۰، ۶۱–۱۲۰، ۱۲۱–۱۸۰، ۱۸۱ و بیشتر">کم {["h1","h2","h3","h4"].map(h=><i key={h} data-level={h}/>)} زیاد</span><span><i data-level="zero"/> صفر</span><span><i data-level="missing"/> بدون گزارش</span></div></div>
}
function TrendRow({days,max,weekly=false,open}:{days:TrendDay[];max:number;weekly?:boolean;open:()=>void}){
 const {minutes,reported}=rangeSum(days),row=days[0],partial=weekly&&days.length<7,today=!weekly&&row.offset===0;
 return <button type="button" className="mst-row" data-today={today} data-partial={partial} data-offset={row.offset} aria-haspopup="dialog" aria-label={(weekly?"بازه "+dateRange(days):exact(row.date)+(today?"، امروز":""))+"، "+format(minutes)+(weekly?"، "+fa(reported)+" روز از "+fa(days.length)+" روز دارای گزارش":"")+(partial?"، بازه کوتاه، خارج از مقایسه میله‌های هفتگی":"")} onClick={open}>
 <span className="mst-date"><b>{weekly?dateRange(days):today?"امروز":dateParts(row.date).weekday}</b><small>{weekly?fa(reported)+" از "+fa(days.length)+" روز":short(row.date)}</small></span>
 <span className="mst-track" aria-hidden="true" data-state={minutes===null||partial?"missing":minutes===0?"zero":"positive"}>{minutes===null||partial?<i/>:minutes===0?<i className="mst-zero"/>:<i className="mst-fill" style={{width:Math.min(100,minutes/Math.max(max,1)*100)+"%"}}/>}</span>
 <span className="mst-value" data-missing={minutes===null}>{minutes===null?"بدون گزارش":fa(minutes)}</span><AltArrowLeftIcon aria-hidden="true"/></button>
}
export function MobileStudyTrend({m,now,target,hasPlan,back,openPlan,openReport,notify,coachCase=false}:{coachCase?:boolean;m:TrendStats;now:number;target:number;hasPlan:boolean;back:()=>void;openPlan?:()=>void;openReport?:()=>void;notify:(s:string)=>void}){
 const {wide,desktop}=useStudentLayout();
 const [period,setPeriod]=useState<TrendPeriod>(coachCase||wide?60:30),[prior,setPrior]=useState(false),[stats,showStats]=useState(false);
 const [detail,setDetail]=useState<TrendDay[]|null>(null),[group,setGroup]=useState<TrendDay[]|null>(null),[sharing,setSharing]=useState(false),[busy,setBusy]=useState(false);
 const statsId=useId(),head=useRef<HTMLHeadingElement>(null),shareRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{head.current?.focus({preventScroll:true});head.current?.scrollIntoView({block:"start",behavior:"instant"})},[]);
 const all=trendDays(m,now),rows=rangeDays(all,period,prior),groups=trendGroups(rows,period),max=trendAxis(groups,period),total=rangeSum(rows),hasData=m.reported.some(Boolean);
 const selected=detail&&rangeSum(detail);
 const sharedBack=useMobilePageBack("روند مطالعه",back,!coachCase);
 function viewGroup(g:TrendDay[]){setGroup(g.length>1?g:null);setDetail(g)}
 function closeDetail(){setDetail(null);setGroup(null)}
 const statsRows:[string,string][]=[
 ["مجموع بازه · "+dateRange(rows),format(total.minutes)],["روزهای دارای گزارش",fa(total.reported)+" از "+fa(rows.length)+" روز"],["رکورد روزانهٔ ۶۰ روز",format(hasData?m.best:null)],["تداوم مطالعه ثبت‌شده",fa(m.streak)+" روز"],
 ...(target?[["هدف هفتگی",fa(target)+" دقیقه"] as [string,string]]:[]),
 ...([["۷ روز اخیر",0,7],["۷ روز قبل",7,7],["۳۰ روز اخیر",0,30],["۳۰ روز قبل",30,30]] as const).map(([label,start,length]):[string,string]=>[label,format(rangeSum(all.slice(start,start+length)).minutes)])
 ];
 async function share(){if(busy||!shareRef.current)return;setBusy(true);try{
 const {toBlob}=await import("html-to-image");const node=shareRef.current;const blob=await toBlob(node,{pixelRatio:2,backgroundColor:getComputedStyle(node).backgroundColor});
 if(!blob)throw Error();const file=new File([blob],"sampa-study-trend.png",{type:"image/png"});
 if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file]});else{const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
 }catch(e){if((e as Error).name!=="AbortError")notify("ساخت تصویر ممکن نشد")}finally{setBusy(false)}}
 return <section className="mobileHomeDetails mobileStudyTrend" dir="rtl">
 <div className={sharedBack&&!hasData?"sr-only":"mh-details-title mst-title"+(coachCase?" cc-trend-toolbar":"")}><h2 className={coachCase||sharedBack?"sr-only":undefined} tabIndex={-1} ref={head}>روند مطالعه</h2><div className="mst-title-actions" style={sharedBack?{marginInlineStart:"auto"}:undefined}>{hasData&&<button type="button" className="mst-share" aria-label="اشتراک تصویر بدون نام" onClick={()=>setSharing(true)}><ShareIcon/></button>}{!coachCase&&!sharedBack&&<button aria-label="بازگشت" onClick={back}><AltArrowLeftIcon/></button>}</div></div>
 {!hasData?<div className="mst-empty"><img src="/mentor-empty-trend.webp" alt="" width="180" height="180"/><b>هنوز گزارشی ثبت نشده</b>{(hasPlan?openReport:openPlan)&&<button type="button" className="primary" onClick={hasPlan?openReport:openPlan}>{hasPlan?(coachCase?"گزارش مطالعه":"ثبت گزارش"):(coachCase?"برنامه‌ساز":"برنامه‌های من")}</button>}</div>:<>
 <div className="mst-periods" role="group" aria-label="بازه مطالعه">{periods.map(n=><button type="button" key={n} aria-pressed={period===n} onClick={()=>{setPeriod(n);setPrior(false);showStats(false)}}>{fa(n)} روز{prior&&n===period?" قبل":""}</button>)}</div>
 <div className="mst-panel"><Cubes days={rows} choose={desktop&&!coachCase?d=>viewGroup([d]):undefined} selected={detail?.length===1?detail[0].offset:undefined}/><div className="mst-chart"><div className="mst-chart-head"><b>{period===7?"مطالعهٔ روزانه":"مطالعهٔ هفتگی"}</b><small>۰ تا {fa(max)} دقیقه</small></div><div className="mst-rows">{groups.map(g=><TrendRow key={g[0].offset} days={g} max={max} weekly={period!==7} open={()=>viewGroup(g)}/>)}</div>{period!==7&&rows.length%7!==0&&<div className="mst-partial-note">بازهٔ پایانی: {fa(rows.length%7)} روز</div>}</div></div>
 <div className="mst-utility"><button className="mst-action" type="button" aria-expanded={stats} aria-controls={statsId} onClick={()=>showStats(!stats)}>جزئیات آماری<AltArrowDownIcon aria-hidden="true"/></button><div id={statsId} hidden={!stats} className="mst-stats">{statsRows.map(([label,value])=><div key={label}><span>{label}</span><b>{value}</b></div>)}{period!==60&&<button className="mst-action" type="button" onClick={()=>{setPrior(!prior);head.current?.scrollIntoView({block:"start",behavior:"instant"})}}>{prior?"بازگشت به "+fa(period)+" روز اخیر":"مشاهدهٔ "+fa(period)+" روز قبل"}<AltArrowLeftIcon/></button>}</div></div></>}
 {desktop&&!coachCase&&detail&&selected?<section className="desktopSurface desktopTrendDetail"><div className="desktopCommand"><h2>{detail.length===1?exact(detail[0].date):dateRange(detail)}</h2><button className="desktopFilter" onClick={closeDetail}>بستن</button></div><div className="mst-sheet"><div className="mst-sheet-summary"><strong>{format(selected.minutes)}</strong><small>{detail.length===1?selected.minutes===null?"بدون گزارش":selected.minutes===0?"صفر ثبت‌شده":"گزارش ثبت‌شده":fa(selected.reported)+" از "+fa(detail.length)+" روز گزارش‌شده"}</small></div>{detail.length===1?<><div className="mst-fact"><span>تست‌های ثبت‌شده</span><b>{detail[0].tests===null?"—":fa(detail[0].tests)}</b></div>{group&&<button className="primary" onClick={()=>setDetail(group)}>بازگشت به بازه</button>}</>:<div className="mst-rows">{detail.map(d=><TrendRow key={d.offset} days={[d]} max={Math.max(1,...detail.map(r=>r.minutes??0))} open={()=>setDetail([d])}/>)}</div>}</div></section>:detail&&selected&&<PlannerDrawer compact title={detail.length===1?exact(detail[0].date):dateRange(detail)} close={closeDetail}><div className="mst-sheet"><div className="mst-sheet-summary"><strong>{format(selected.minutes)}</strong><small>{detail.length===1?selected.minutes===null?"بدون گزارش":selected.minutes===0?"صفر ثبت‌شده":"گزارش ثبت‌شده":fa(selected.reported)+" از "+fa(detail.length)+" روز گزارش‌شده"}</small></div>{detail.length===1?<><div className="mst-fact"><span>تست‌های ثبت‌شده</span><b>{detail[0].tests===null?"—":fa(detail[0].tests)}</b></div>{group&&<button className="primary" onClick={()=>setDetail(group)}>بازگشت به بازه</button>}</>:<div className="mst-rows">{detail.map(d=><TrendRow key={d.offset} days={[d]} max={Math.max(1,...detail.map(r=>r.minutes??0))} open={()=>setDetail([d])}/>)}</div>}</div></PlannerDrawer>}
 {sharing&&<PlannerDrawer compact title="اشتراک تصویر بدون نام" close={()=>setSharing(false)}><div className="mst-sheet"><div ref={shareRef} className="mst-share-card"><b>سمپا مشاوره · {fa(period)} روز {prior?"قبل":"اخیر"}</b><small>{dateRange(rows)}</small><strong>{format(total.minutes)}</strong><small>{fa(total.reported)} از {fa(rows.length)} روز دارای گزارش</small></div><button className="primary" disabled={busy} onClick={()=>void share()}>اشتراک تصویر</button></div></PlannerDrawer>}
 </section>
}
