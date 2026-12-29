import {useEffect,useMemo,useRef,useState} from "react";
import {ClockCircleIcon,RefreshIcon} from "@solar-icons/react/bold-duotone";
import {api,fa} from "./ui";

type EventRow={id:string;occurredAt:string;type:string;actorRole:string;actorId:string;actorName?:string;subjectId?:string;subjectName?:string;resourceId?:string;label:string};
type Feed={items:EventRow[];nextCursor:string|null;retentionDays:number;health?:{captureEnabled:boolean;writeErrors?:number;invalidEvents?:number}};
const roles:Record<string,string>={student:"دانش‌آموز",coach:"مشاور",admin:"مدیر",system:"سامانه"};
const types:Record<string,string>={registered:"ثبت‌نام", "payment-verified":"تأیید پرداخت", "complimentary-redeemed":"اشتراک رایگان", "plan-published":"انتشار برنامه", "plan-revised":"اصلاح برنامه", "study-report":"گزارش مطالعه", "exam-report":"گزارش آزمون", "exam-analysis":"تحلیل آزمون", "meeting-updated":"جلسه", "profile-updated":"پرونده", "advisor-selected":"انتخاب مشاور", "message-sent":"پیام", "upgrade-verified":"ارتقای اشتراک", "purchase-cancelled":"لغو خرید", "refund-requested":"درخواست بازپرداخت", "intake-completed":"تکمیل پرونده", "advisor-assigned":"تخصیص مشاور", "account-status-changed":"تغییر وضعیت حساب", "plan-scheduled":"زمان‌بندی برنامه", "plan-draft-saved":"پیش‌نویس برنامه", "template-created":"قالب برنامه", "exam-file-submitted":"ارسال فایل آزمون", "exam-file-removed":"حذف فایل آزمون", "advisor-request":"درخواست مشاوره", "support-request":"درخواست پشتیبانی", "rating-submitted":"ثبت رضایت", "settlement-requested":"درخواست تسویه", "plan-change":"تغییر طرح", "consent-updated":"تغییر رضایت", "avatar-updated":"تغییر تصویر حساب", "payment-review":"بررسی پرداخت", "upgrade-review":"بررسی ارتقا", "complimentary-granted":"هدیه اشتراک", "buyer-review-requested":"بررسی خریدار", "coach-work-recorded":"ثبت فعالیت مشاور"};
const day=(at:string)=>new Date(at).toLocaleDateString("fa-IR",{timeZone:"Asia/Tehran",dateStyle:"long"});
const time=(at:string)=>new Date(at).toLocaleTimeString("fa-IR",{timeZone:"Asia/Tehran",hour:"2-digit",minute:"2-digit"});
export function AdminActivity({actors=[]}:{actors?:{id:string;name:string;role:string}[]}){
 const [role,setRole]=useState(""),[type,setType]=useState(""),[range,setRange]=useState(""),[actor,setActor]=useState(""),[feed,setFeed]=useState<Feed>(),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const from=useMemo(()=>range?new Date(Date.now()-Number(range)*86400000).toISOString():"",[range]);
 const seq=useRef(0),abort=useRef<AbortController>();
 async function load(cursor?:string){
  const id=++seq.current;abort.current?.abort();const ctrl=new AbortController();abort.current=ctrl;
  setBusy(true);setError(false);if(!cursor)setFeed(undefined);
  const params=new URLSearchParams({limit:"30"});
  if(cursor)params.set("cursor",cursor);if(role)params.set("actorRole",role);if(type)params.set("type",type);if(actor)params.set("actorId",actor);
  if(from)params.set("from",from);
  try{const r:Feed=await api("admin/activity?"+params,undefined,ctrl.signal);if(id!==seq.current)return;
   if(!Array.isArray(r?.items)||r.items.some(e=>!e||typeof e.id!=="string"||typeof e.label!=="string"||!Number.isFinite(Date.parse(e.occurredAt)))||!(r.nextCursor===null||typeof r.nextCursor==="string")||!Number.isFinite(r.retentionDays))throw Error("invalid feed");
   setFeed(old=>cursor&&old?{...r,items:Array.from(new Map([...old.items,...r.items].map(x=>[x.id,x])).values())}:r);
  }catch{if(id===seq.current&&!ctrl.signal.aborted)setError(true);}finally{if(id===seq.current)setBusy(false);}
 }
 useEffect(()=>{void load();return()=>{seq.current++;abort.current?.abort();};},[role,type,range,actor]);
 return <section className="panel adminActivity" aria-label="فعالیت‌های مجموعه">
   <div className="row split"><h2>فهرست رویدادها</h2><button type="button" className="ghost" aria-label="دریافت دوباره فعالیت‌ها" disabled={busy} onClick={()=>void load()}><RefreshIcon aria-hidden="true"/></button></div>
   <div className="adminActivityFilters"><label>نقش<select aria-label="نقش" value={role} onChange={e=>{setRole(e.target.value);setActor("");}}><option value="">همه نقش‌ها</option>{Object.entries(roles).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label><label>نوع فعالیت<select aria-label="نوع فعالیت" value={type} onChange={e=>setType(e.target.value)}><option value="">همه فعالیت‌ها</option>{Object.entries(types).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label><label>بازه زمانی<select aria-label="بازه زمانی" value={range} onChange={e=>setRange(e.target.value)}><option value="">همه سوابق قابل دریافت</option><option value="1">۲۴ ساعت اخیر</option><option value="7">۷ روز اخیر</option><option value="30">۳۰ روز اخیر</option></select></label><label>شخص<select aria-label="شخص" value={actor} onChange={e=>setActor(e.target.value)}><option value="">همه افراد</option>{actors.filter(x=>!role||x.role===role).map(x=><option key={x.role+x.id} value={x.id}>{x.name} · {roles[x.role]}</option>)}</select></label></div>
   {busy&&!feed&&<p role="status">در حال دریافت فعالیت‌ها…</p>}
   {error&&<div role="alert" className="adminActivityEmpty"><b>دریافت فعالیت‌ها ممکن نشد.</b><button type="button" onClick={()=>void load(feed?.nextCursor||undefined)}>تلاش مجدد</button></div>}
   {feed&&<>{feed.health&&(!feed.health.captureEnabled||Number(feed.health.writeErrors)>0||Number(feed.health.invalidEvents)>0)&&<p role="status" className="adminActivityWarning">ثبت بعضی رویدادها ممکن است کامل نباشد.</p>}<small role="status">{fa(feed.items.length)} رویداد دریافت‌شده · نگهداری {fa(feed.retentionDays)} روز</small>{feed.items.length===0?<div className="adminActivityEmpty"><ClockCircleIcon aria-hidden="true"/><b>فعالیتی در این بازه ثبت نشده.</b></div>:<ol className="adminActivityTimeline">{feed.items.map((row,i)=><li key={row.id}>{(i===0||day(row.occurredAt)!==day(feed.items[i-1].occurredAt))&&<h3>{day(row.occurredAt)}</h3>}<article><span className="adminActivityIcon"><ClockCircleIcon aria-hidden="true"/></span><div><b>{row.label}</b><small>{row.actorName||roles[row.actorRole]||"کاربر"}{row.actorName&&roles[row.actorRole]?" · "+roles[row.actorRole]:""}{row.subjectName?" · "+row.subjectName:""}</small></div><time dateTime={row.occurredAt}>{time(row.occurredAt)}</time></article></li>)}</ol>}{feed.nextCursor&&<button type="button" disabled={busy} onClick={()=>void load(feed.nextCursor!)}>{busy?"در حال دریافت…":"فعالیت‌های قبلی"}</button>}</>}
 </section>;
}
