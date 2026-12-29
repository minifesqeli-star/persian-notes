import {useEffect,useRef,useState,type FormEvent} from "react";
import jalali from "jalaali-js";
import { CalendarDateIcon, ChatSquareIcon, ClockCircleIcon, CheckCircleIcon } from "@solar-icons/react/bold-duotone";
import {sessionInstant,sessionMonths,tehranJalaliDay,normalizeSessionDigits,sessionGroups} from "../sessionCalendar";
import {api,fa} from "./ui";
import type {Activity,Context} from "./types";
import "./chatSessions.css";

const range=(n:number)=>Array.from({length:n},(_,i)=>i);
const dayName=new Intl.DateTimeFormat("fa-IR-u-ca-persian",{timeZone:"Asia/Tehran",weekday:"long",day:"numeric",month:"long",year:"numeric"});
const timeName=new Intl.DateTimeFormat("fa-IR",{timeZone:"Asia/Tehran",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const selectNumber=(n:number)=>fa(n).padStart(2,"۰");

type SessionProps = {
  ctx: Context;
  events: Activity[];
  query: string;
  visible: boolean;
  reply: (id: string) => void;
  resetSearch: () => void;
  mobileStudent?:boolean;
};

export default function ChatSessions({ctx,events,query,visible,reply,resetSearch,mobileStudent=false}: SessionProps) {
  const initial=tehranJalaliDay();
  const [year,setYear]=useState(String(initial.jy)),[month,setMonth]=useState(String(initial.jm)),[day,setDay]=useState(String(initial.jd));
  const [hour,setHour]=useState(""),[minute,setMinute]=useState(""),[body,setBody]=useState("");
  const [pending,setPending]=useState(false),[stale,setStale]=useState(false),[error,setError]=useState(""),[success,setSuccess]=useState("");
  const [now,setNow]=useState(Date.now);
  const busy=useRef(false);
  const [expanded,setExpanded]=useState(false);
  const workspace=useRef<HTMLElement>(null),mobileOpen=useRef<HTMLButtonElement>(null),formTitle=useRef<HTMLHeadingElement>(null);
  const visibleRef=useRef(visible);visibleRef.current=visible;
  function openForm(){if(!stale)setSuccess("");setExpanded(true);requestAnimationFrame(()=>{if(workspace.current)workspace.current.scrollTop=0;formTitle.current?.focus({preventScroll:true});});}
  function closeForm(){
    setExpanded(false);
    requestAnimationFrame(()=>{
      if(workspace.current) workspace.current.scrollTop=0;
      mobileOpen.current?.focus({preventScroll:true});
    });
  }
  useEffect(()=>{ if(query.trim())setExpanded(false); },[query]);
  useEffect(() => {
    if (visible && workspace.current) workspace.current.scrollTop = 0;
  }, [visible, query]);
  useEffect(()=>{
    if(!visible)return;
    setNow(Date.now());
    const timer=window.setInterval(()=>setNow(Date.now()),30000);
    return ()=>window.clearInterval(timer);
  },[visible]);
  const parsedYear=Number(normalizeSessionDigits(year)), parsedMonth=Number(month);
  const dayCount=parsedYear>=1300&&parsedYear<=1500?jalali.jalaaliMonthLength(parsedYear,parsedMonth):31;
  const changeDate=(newYear:string,newMonth:string)=>{
    const y=Number(normalizeSessionDigits(newYear)),m=Number(newMonth);
    if(y>=1300&&y<=1500) setDay(old=>Number(old)>jalali.jalaaliMonthLength(y,m)?"":old);
    setYear(newYear); setMonth(newMonth);
  };
  const groups=sessionGroups(events,now);
  const shortcuts=["امروز","فردا","پس‌فردا"].map((label,offset)=>({
    label,...tehranJalaliDay(now + offset * 86400000),
  }));
  let selectedTime: number | undefined;
  if (hour && minute && day && year) {
    try { selectedTime = Date.parse(sessionInstant(year,month,day,hour,minute)); }
    catch { /* Show the validation error on submit, not during typing. */ }
  }
  const timeConflict = selectedTime !== undefined && ctx.data.events.some(
    event => event.kind === "meeting" && event.date && Date.parse(event.date) === selectedTime,
  );
  function showSavedSession() {
    if (!visibleRef.current) return;
    resetSearch();
    if (window.matchMedia("(max-width:1050px)").matches) closeForm();
  }
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(busy.current||stale||!ctx.coach)return;
    setError("");setSuccess("");
    try {
      if(!body.trim())throw new Error("موضوع یا توضیح جلسه را وارد کن.");
      const date=sessionInstant(year,month,day,hour,minute);
      busy.current=true;setPending(true);
      await api(ctx.base+"/event",{kind:"meeting",body:body.trim(),date});
      setBody("");setHour("");setMinute("");setNow(Date.now());setSuccess("جلسه ثبت شد.");
      if(!visibleRef.current)ctx.notify("جلسه ثبت شد.");
      try {
        await ctx.reload();
        setStale(false);
        showSavedSession();
      }
      catch { setStale(true); }
    } catch (x) {setError((x as Error).message);}
    finally {busy.current=false;setPending(false);}
  }
  async function refresh() {
    if(busy.current)return;
    busy.current=true;setPending(true);setError("");
    try{
      await ctx.reload();setStale(false);setSuccess("جلسه ثبت شد.");
      showSavedSession();
    }
    catch{setError("دریافت جلسه انجام نشد. دوباره تلاش کن.");}
    finally{busy.current=false;setPending(false);}
  }
  return <section className={"chatSessions"+(mobileStudent?" phoneSessionSecondary":"")} ref={workspace} hidden={!visible}
    onKeyDown={e => {
      if (expanded && e.key === "Escape" && !e.defaultPrevented && mobileOpen.current &&
          window.matchMedia("(max-width:1050px)").matches) {
        e.preventDefault();
        closeForm();
      }
    }} dir="rtl" aria-label="جلسه‌ها">
    <div className="sessionsWorkspace">
      <div className="sessionsList">
        <header className="sessionsHeading" hidden={mobileStudent&&!ctx.coach}><span className="sessionIcon"><CalendarDateIcon aria-hidden="true"/></span><h3>تقویم جلسه‌ها</h3>{ctx.coach&&<button type="button" ref={mobileOpen} className="mobileSessionToggle" aria-expanded={expanded} aria-controls="session-register" onClick={openForm}>ثبت جلسه</button>}</header>
        {mobileStudent&&!query.trim()&&!events.length?<div className="mobileChatTrueEmpty"><img src="/chat-empty-sessions.webp" alt=""/><b>جلسه‌ای ثبت نشده</b></div>:query.trim()&&!events.length?<div className="sessionEmpty" role="status">جلسه‌ای با این جست‌وجو پیدا نشد.{mobileStudent&&<button type="button" onClick={resetSearch}>پاک کردن جست‌وجو</button>}</div>:<>
          {success && !stale && !expanded && !query &&
            <small className="mobileSessionSuccess sessionSuccess" role="status"><CheckCircleIcon aria-hidden="true"/>{success}</small>}
          <section aria-label="جلسه‌های پیش رو" className="sessionGroup">
            <h4>پیش رو {!mobileStudent&&<span>{fa(groups.upcoming.length)}</span>}</h4>
            {groups.upcoming.length?groups.upcoming.map(e=><SessionRow key={e._id} event={e} reply={reply} type="upcoming"/>):<div className="sessionEmpty" role="status">{!mobileStudent&&<CalendarDateIcon aria-hidden="true"/>}<div><b>جلسه‌ای در پیش نیست</b>{!mobileStudent&&!query.trim()&&<small>{ctx.coach?"برای جلسهٔ بعدی زمان و موضوع انتخاب کن.":"زمان جلسه بعد از ثبت توسط مشاور اینجا نمایش داده می‌شود."}</small>}</div></div>}
          </section>
          {!!groups.past.length&&<section aria-label="جلسه‌های گذشته" className="sessionGroup">
            <h4>{mobileStudent?"جلسه‌های گذشته":"گذشته"} {!mobileStudent&&<span>{fa(groups.past.length)}</span>}</h4>
            {groups.past.map(e=><SessionRow key={e._id} event={e} reply={reply} type="past"/>)}
          </section>}
          {!!groups.unknown.length&&<section aria-label="جلسه‌های بدون زمان مشخص" className="sessionGroup">
            <h4>زمان نامشخص <span>{fa(groups.unknown.length)}</span></h4>
            {groups.unknown.map(e=><SessionRow key={e._id} event={e} reply={reply} type="unknown"/>)}
          </section>}
        </>}
      </div>
      {ctx.coach&&<div className="sessionFormCard" id="session-register" data-expanded={expanded}>
        <header className="sessionsHeading"><span className="sessionIcon"><ClockCircleIcon aria-hidden="true"/></span><h3 ref={formTitle} tabIndex={-1}>ثبت جلسه</h3><button type="button" className="mobileSessionClose" onClick={closeForm}>بستن</button></header>
        <form className="sessionForm" onSubmit={submit} aria-busy={pending} onChange={()=>{setError("");setSuccess("");}}>
          <fieldset disabled={pending||stale}>
            <legend>تاریخ شمسی <small>به وقت ایران</small></legend>
            <div className="sessionPresets">
              {shortcuts.map(({label,jy,jm,jd})=>
                <button type="button" key={label} aria-pressed={parsedYear===jy&&parsedMonth===jm&&Number(day)===jd}
                  onClick={()=>{changeDate(String(jy),String(jm));setDay(String(jd));setError("");setSuccess("");}}>
                  {label}
                </button>)}
            </div>
            <div className="sessionDateFields">
              <label>روز<select aria-label="روز جلسه" required value={day} onChange={e=>setDay(e.target.value)}><option value="">انتخاب</option>{range(dayCount).map(n=><option key={n} value={n+1}>{fa(n+1)}</option>)}</select></label>
              <label>ماه<select aria-label="ماه جلسه" value={month} onChange={e=>changeDate(year,e.target.value)}>{sessionMonths.map((name,i)=><option key={i} value={i+1}>{name}</option>)}</select></label>
              <label>سال<input aria-label="سال جلسه" inputMode="numeric" value={year.replace(/[0-9]/g,n=>"۰۱۲۳۴۵۶۷۸۹"[+n])} maxLength={4} onChange={e=>changeDate(normalizeSessionDigits(e.target.value),month)} required/></label>
            </div>
          </fieldset>
          <fieldset disabled={pending||stale}>
            <legend>ساعت جلسه <small>۲۴ ساعته</small></legend>
            <div className="sessionTimeFields">
              <label>ساعت<select aria-label="ساعت جلسه" required value={hour} onChange={e=>setHour(e.target.value)}><option value="">انتخاب</option>{range(24).map(n=><option key={n} value={n}>{selectNumber(n)}</option>)}</select></label>
              <label>دقیقه<select aria-label="دقیقه جلسه" required value={minute} onChange={e=>setMinute(e.target.value)}><option value="">انتخاب</option>{range(60).map(n=><option key={n} value={n}>{selectNumber(n)}</option>)}</select></label>
            </div>
          </fieldset>
          <div className="sessionTimes" role="group" aria-label="ساعت‌های پیشنهادی">
            {[14,16,18,20].map(h =>
              <button type="button" disabled={pending||stale} key={h}
                aria-pressed={hour===String(h) && minute==="0"}
                onClick={() => {setHour(String(h));setMinute("0");setSuccess("");setError("");}}>
                <bdi>{selectNumber(h)}:۰۰</bdi>
              </button>)}
          </div>
          <label className="sessionBodyLabel">موضوع یا توضیح جلسه<textarea aria-label="موضوع یا توضیح جلسه" value={body} onChange={e=>{setBody(e.target.value);if(!stale)setSuccess("");}} placeholder="مثلاً بررسی عملکرد هفته" required maxLength={2000} rows={2} disabled={pending||stale}/></label>
          {selectedTime !== undefined && <div role="status" className="sessionSummary">
            <span>{dayName.format(selectedTime)} · <bdi>{timeName.format(selectedTime)}</bdi></span>
            {selectedTime < now ? <small>این زمان گذشته است و جلسه در سوابق ثبت می‌شود.</small>
              : timeConflict && <small>جلسه‌ای با همین زمان در این پرونده ثبت شده است.</small>}
          </div>}
          {error&&<p className="sessionError" role="alert">{error}</p>}
          {stale?<div role="status" className="sessionStatus"><b>جلسه ثبت شد؛ فهرست هنوز به‌روز نیست.</b><button type="button" onClick={refresh} disabled={pending}>{pending?"در حال دریافت…":"به‌روزرسانی فهرست"}</button></div>:success&&<small role="status" className="sessionSuccess"><CheckCircleIcon aria-hidden="true"/>{success}</small>}
          <button type="submit" className="primary sessionSave" disabled={pending||stale}><CalendarDateIcon aria-hidden="true"/>{pending?"در حال ثبت…":"ثبت جلسه"}</button>
        </form>
      </div>}
    </div>
  </section>;
}
function SessionRow({event,type,reply}:{event:Activity;type:"upcoming"|"past"|"unknown";reply:(id:string)=>void}) {
  const d=event.date?Date.parse(event.date):NaN;
  const date=Number.isFinite(d)?tehranJalaliDay(d):null;
  return <article className={"sessionRow "+type} data-session-id={event._id}>
    <span className="sessionRowIcon" aria-hidden="true">
      {date ? <><strong>{fa(date.jd)}</strong><small>{sessionMonths[date.jm-1]}</small></> : <CalendarDateIcon/>}
    </span>
    <div className="sessionRowBody"><small className="sessionRowStatus sr-only">جلسهٔ ثبت‌شده</small><p>{event.body}</p>
      {Number.isFinite(d)?<time dateTime={event.date} className="sessionWhen"><span>{dayName.format(d)}</span><span><ClockCircleIcon aria-hidden="true"/><bdi>{timeName.format(d)}</bdi></span></time>:<small>زمان ثبت نشده</small>}
      <button type="button" className="discussSession" onClick={()=>reply(event._id)}>
        <ChatSquareIcon aria-hidden="true"/> گفت‌وگو دربارهٔ جلسه
      </button>
    </div>
  </article>;
}
