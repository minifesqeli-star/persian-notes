import { useEffect, useRef, useState } from "react";
import { ShieldCheckIcon, RefreshIcon } from "@solar-icons/react/bold-duotone";
import { api, fa } from "./ui";
import { askUser } from "./Prompt";
import { tiers } from "./adminData";
import "./adminPurchaseReview.css";

type BuyerRequest={studentId:string;name:string;buyerType:"self-adult"|"guardian"|"unclassified";status:"pending"|"approved"|"declined";requestedAt:number;validUntil?:number;decisionRef?:string};
const stateLabels={
 "awaiting-payment":"در انتظار تأیید پرداخت","payment-expired":"مهلت پرداخت پایان یافت","duplicate-review":"پرداخت تکراری؛ بررسی استرداد",failed:"پرداخت ناموفق",cancelled:"لغوشده","refund-pending":"در انتظار بررسی بازپرداخت",refunded:"بازپرداخت ثبت‌شده","profile-pending":"پرداخت معتبر؛ پرونده ناقص","advisor-pending":"پرداخت معتبر؛ منتظر مشاور",active:"خدمت فعال",expired:"پایان خدمت"
} as const;
type OrderState=keyof typeof stateLabels;
type PurchaseReviewOrder={studentId:string;name:string;orderId:string;tier:keyof typeof tiers;field:string;state:OrderState;amountToman:number;createdAt:number;startsAt?:number;endsAt?:number};
type ReviewData={requests:BuyerRequest[];orders:PurchaseReviewOrder[]};
type BuyerStatus=BuyerRequest["status"]|"expired";
type ReleaseDiagnostic={available:boolean;blockers:{code:string;label:string}[]};
function parseReleaseDiagnostic(raw:unknown):ReleaseDiagnostic{
 const v=raw as ReleaseDiagnostic;
 if(typeof v?.available!=="boolean"||!Array.isArray(v.blockers)||v.blockers.some(k=>!k||typeof k.code!=="string"||typeof k.label!=="string")||v.available!==!v.blockers.length)throw Error("وضعیت انتشار قابل تأیید نیست.");
 return v;
}
function buyerStatus(r:BuyerRequest):BuyerStatus{
 return r.status==="approved"&&(!Number.isFinite(r.validUntil)||r.validUntil!<=Date.now())?"expired":r.status;
}
const buyerLabels:Record<BuyerStatus,string>={pending:"در انتظار بررسی",approved:"تأیید معتبر",declined:"ردشده",expired:"اعتبار پایان‌یافته"};
const fmt=(n:number|undefined)=>typeof n==="number"&&Number.isFinite(n)?new Date(n).toLocaleDateString("fa-IR",{timeZone:"Asia/Tehran"}):"—";
const groups=[["all","همه سفارش‌ها"],["profile-pending","پرونده ناقص"],["advisor-pending","منتظر مشاور"],["active","خدمت فعال"],["refund-pending","بازپرداخت در انتظار"],["other","دیگر وضعیت‌ها"]] as const;
type OrderGroup=typeof groups[number][0];
const groupMatch=(r:PurchaseReviewOrder,g:OrderGroup)=>g==="all"||(g==="other"?["awaiting-payment","payment-expired","duplicate-review","failed","cancelled","refunded","expired"].includes(r.state):g===r.state);
function parseReview(raw:unknown):ReviewData{
 if(!raw||typeof raw!=="object")throw Error("اطلاعات بررسی خرید کامل نیست.");
 const v=raw as ReviewData;
 if(!Array.isArray(v.requests)||!Array.isArray(v.orders)||v.requests.some(r=>!r||typeof r.studentId!=="string"||typeof r.name!=="string"||!["self-adult","guardian","unclassified"].includes(r.buyerType)||!["pending","approved","declined"].includes(r.status)||!Number.isFinite(r.requestedAt))||v.orders.some(r=>!r||typeof r.studentId!=="string"||typeof r.name!=="string"||typeof r.orderId!=="string"||!Object.hasOwn(stateLabels,r.state)||!Object.hasOwn(tiers,r.tier)||typeof r.field!=="string"||!Number.isFinite(r.amountToman)||r.amountToman<0||!Number.isFinite(r.createdAt)))throw Error("اطلاعات بررسی خرید قابل استفاده نیست؛ دریافت دوباره لازم است.");
 return v;
}

export function AdminPurchaseReview({compact=false}:{compact?:boolean}){
 const [open,setOpen]=useState(false),[data,setData]=useState<ReviewData>(),[loading,setLoading]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [buyerFilter,setBuyerFilter]=useState<"all"|BuyerStatus>("pending"),[orderGroup,setOrderGroup]=useState<OrderGroup>("all");
 const [selected,select]=useState<string>(),[decision,choose]=useState<""|"approved"|"declined">(""),[reviewedType,setReviewedType]=useState<""|"self-adult"|"guardian">(""),[ref,setRef]=useState(""),[days,setDays]=useState(""),[saving,setSaving]=useState(false);
 const [release,setRelease]=useState<ReleaseDiagnostic>(),[releaseError,setReleaseError]=useState(false),[releaseLoading,setReleaseLoading]=useState(false);
 const working=useRef(false),active=useRef(true);
 async function diagnose(){
  setReleaseLoading(true);setReleaseError(false);setRelease(undefined);
  try{const r=parseReleaseDiagnostic(await api("admin/purchase-v2/release-diagnostics"));if(active.current)setRelease(r);}
  catch{if(active.current)setReleaseError(true);}
  finally{if(active.current)setReleaseLoading(false);}
 }
 useEffect(()=>{active.current=true;return()=>{active.current=false}},[]);
 async function refresh(){
  setLoading(true);setError("");setData(undefined);select(undefined);
  try{const result=parseReview(await api("admin/purchase-v2/review"));if(active.current)setData(result);return true}
  catch(e){if(active.current)setError((e as Error).message);return false}
  finally{if(active.current)setLoading(false)}
 }
 async function start(){setOpen(true);await Promise.all([refresh(),diagnose()])}
 function edit(id:string){select(id);choose("");setReviewedType("");setRef("");setDays("");setError("");setNotice("")}
 async function submit(r:BuyerRequest){
  if(working.current||r.status!=="pending"||!decision)return;
  const reviewRef=ref.trim();
  if(!reviewRef||reviewRef.length>120||!/^[-_\p{L}\p{N} ]+$/u.test(reviewRef)||/\d{7,}|[۰-۹]{7,}|[٠-٩]{7,}/u.test(reviewRef)){setError("فقط شناسه داخلی بررسی را بدون شماره تلفن یا اطلاعات هویتی وارد کن.");return}
  if(decision==="approved"&&!["7","30","60","90"].includes(days)){setError("مدت اعتبار بررسی را انتخاب کن.");return}
  if(decision==="approved"&&r.buyerType==="unclassified"&&!reviewedType){setError("پس از بررسی مستقل، نوع خریدار را مشخص کن.");return}
  const currentDecision=decision;
  working.current=true;setSaving(true);setError("");setNotice("");
  try{
   if(!await askUser("ثبت تصمیم مستقل خریدار", "تصمیم "+(currentDecision==="approved"?"تأیید":"رد")+" برای "+r.name+" ثبت می‌شود. فقط اگر اختیار قانونی خریدار را مستقل از پذیرش دانش‌آموز بررسی کرده‌ای ادامه بده. این تصمیم پرداخت یا شروع خدمت را تأیید نمی‌کند.","ثبت تصمیم"))return;
   const body={studentId:r.studentId,decision:currentDecision,reviewRef,confirmed:true,...(reviewedType?{buyerType:reviewedType}:{}),...(currentDecision==="approved"?{validUntil:Date.now()+Number(days)*86400000}:{})};
   await api("admin/purchase-v2/buyer-decision",body);
   if(!active.current)return;
   setNotice("تصمیم ثبت شد. در حال دریافت وضعیت جدید؛ عملیات را تکرار نکن.");
   const refreshed=await refresh();if(active.current)setNotice(refreshed?"تصمیم ثبت شد؛ وضعیت تازه دریافت شد.":"تصمیم ثبت شد؛ دریافت وضعیت جدید ناموفق بود. عملیات را تکرار نکن.");
  }catch(e){if(active.current)setError((e as Error).message)}
  finally{working.current=false;if(active.current)setSaving(false)}
 }
 return <section className={"adminPurchaseReview"+(compact?" adminPurchaseCompact":"")} aria-label="بررسی مستقل خرید V2">
   <div className="apr-head"><span className="apr-mark"><ShieldCheckIcon aria-hidden="true"/></span><div><h3>خرید و شروع خدمت</h3><p>{compact&&!open?"سفارش‌های مسیر جدید": "بررسی مستقل خریدار و وضعیت سفارش‌های مسیر جدید"}</p></div>{open?<button type="button" className="ghost" aria-expanded="true" onClick={()=>{setOpen(false);select(undefined)}} disabled={saving||loading}>بستن</button>:<button type="button" aria-expanded="false" aria-label={compact?"باز کردن خرید و شروع خدمت":undefined} onClick={()=>void start()}>{compact?"بررسی":"باز کردن"}</button>}</div>
   {open&&<div className="apr-body">
    <section className="apr-section" aria-label="وضعیت انتشار خرید جدید"><div className="apr-head"><h4>وضعیت انتشار مسیر خرید جدید</h4><button type="button" className="ghost" disabled={releaseLoading} onClick={()=>void diagnose()}><RefreshIcon aria-hidden="true"/> بررسی انتشار</button></div>
    {releaseLoading?<p role="status">در حال بررسی پیش‌شرط‌های انتشار…</p>:releaseError?<p role="alert">وضعیت انتشار دریافت نشد.</p>:release?<><p role="status"><b>{release.available?"انتشار فعال است":"انتشار بسته است"}</b></p>{!!release.blockers.length&&<ul className="apr-release-blockers">{release.blockers.map(k=><li key={k.code}>{k.label}</li>)}</ul>}<small>فقط وضعیت پیش‌شرط‌ها؛ این ابزار انتشار را تغییر نمی‌دهد.</small></>:null}
    </section>
    <p className="apr-policy">خریدار باید دارای اختیار قانونی باشد. برای دانش‌آموز زیر ۱۸ سال تأیید ولی یا سرپرست قانونی جداگانه بررسی می‌شود؛ پذیرش شرایط توسط دانش‌آموز کافی نیست.</p>
    <div className="apr-head"><h4>وضعیت ثبت‌شده سرور</h4><button type="button" className="ghost" disabled={loading||saving} onClick={()=>void refresh()}><RefreshIcon aria-hidden="true"/> دریافت دوباره</button></div>
    {loading&&<p role="status">در حال دریافت درخواست‌ها و سفارش‌ها…</p>}{notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className="apr-error">{error}</p>}
    {!!data&&<><section aria-label="درخواست‌های بررسی خریدار" className="apr-section">
      <div className="apr-head"><h4>اختیار قانونی خریدار</h4><label>وضعیت<select aria-label="فیلتر بررسی خریدار" value={buyerFilter} onChange={e=>{setBuyerFilter(e.target.value as typeof buyerFilter);select(undefined)}} disabled={saving}><option value="all">همه</option>{Object.entries(buyerLabels).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label></div>
      {data.requests.filter(r=>buyerFilter==="all"||buyerStatus(r)===buyerFilter).length===0&&<p role="status">در این وضعیت درخواستی ثبت نشده است.</p>}
      {data.requests.filter(r=>buyerFilter==="all"||buyerStatus(r)===buyerFilter).map(r=><article className="apr-item" key={r.studentId}>
       <div className="apr-head"><div><b>{r.name}</b><small>{r.buyerType==="guardian"?"ولی یا سرپرست قانونی":r.buyerType==="self-adult"?"خریدار بزرگسال · خود فرد":"نیازمند بررسی"} · درخواست {fmt(r.requestedAt)}</small></div><span className={"chip "+(buyerStatus(r)==="approved"?"ok":"warn")}>{buyerLabels[buyerStatus(r)]}</span></div>
       {r.status==="approved"&&<small>پایان اعتبار: {fmt(r.validUntil)}</small>}
       {r.status==="pending"&&(selected===r.studentId?<form className="apr-form" onSubmit={e=>{e.preventDefault();void submit(r)}}>
         <label>تصمیم بررسی مستقل<select aria-label="تصمیم بررسی مستقل" value={decision} onChange={e=>choose(e.target.value as typeof decision)} required disabled={saving}><option value="">انتخاب تصمیم</option><option value="approved">تأیید اختیار قانونی</option><option value="declined">رد درخواست</option></select></label>
         {decision==="approved"&&r.buyerType==="unclassified"&&<label>نتیجه بررسی اختیار خریدار<select value={reviewedType} onChange={e=>setReviewedType(e.target.value as typeof reviewedType)} required disabled={saving}><option value="">پس از بررسی انتخاب کن</option><option value="self-adult">خریدار بالغ</option><option value="guardian">ولی یا سرپرست قانونی</option></select></label>}
         <label>شناسه داخلی شاهد بررسی<input aria-label="شناسه داخلی شاهد بررسی" value={ref} onChange={e=>setRef(e.target.value)} maxLength={120} required disabled={saving} placeholder="مثلاً REF-12"/></label>
         <small>صرفاً شناسه پروندهٔ بررسی معتبر؛ اطلاعات هویتی، سند، شماره تلفن یا تصویر وارد نکن.</small>
         {decision==="approved"&&<label>مدت اعتبار نتیجه<select aria-label="مدت اعتبار نتیجه" value={days} onChange={e=>setDays(e.target.value)} required disabled={saving}><option value="">انتخاب مدت</option>{[7,30,60,90].map(d=><option key={d} value={String(d)}>{fa(d)} روز از زمان ثبت</option>)}</select></label>}
         <div className="apr-actions"><button type="submit" className="primary" disabled={saving||!decision||!ref.trim()||(decision==="approved"&&(!days||r.buyerType==="unclassified"&&!reviewedType))}>بازبینی و ثبت تصمیم</button><button type="button" disabled={saving} onClick={()=>select(undefined)}>انصراف</button></div>
       </form>:<button type="button" disabled={saving} onClick={()=>edit(r.studentId)}>بررسی مستقل خریدار</button>)}
      </article>)}
    </section>
    <section className="apr-section" aria-label="وضعیت سفارش‌های مسیر جدید">
      <div className="apr-head"><h4>سفارش‌های مسیر جدید</h4><small>{fa(data.orders.length)} سفارش</small></div>
      <p className="apr-muted">تاریخ شروع خدمت فقط پس از تکمیل پرونده و تخصیص معتبر نمایش داده می‌شود. بازپرداخت در انتظار، انجام‌شده نیست.</p>
      <div className="apr-orders" aria-label="گروه‌های سفارش">{groups.map(([id,label])=><button type="button" key={id} aria-pressed={orderGroup===id} onClick={()=>setOrderGroup(id)}><b>{fa(data.orders.filter(o=>groupMatch(o,id)).length)}</b><span>{label}</span></button>)}</div>
      {!data.orders.some(o=>groupMatch(o,orderGroup))&&<p role="status">سفارشی در این گروه ثبت نشده است.</p>}
      {data.orders.filter(o=>groupMatch(o,orderGroup)).map(o=><article className="apr-item" key={o.orderId}><div className="apr-head"><div><b>{o.name}</b><small>{tiers[o.tier]} · {o.field} · {fmt(o.createdAt)}</small></div><span className="chip">{stateLabels[o.state]}</span></div><div className="apr-orderMeta"><span>مبلغ سفارش <b>{fa(o.amountToman)} تومان</b></span>{o.startsAt&&<span>شروع {fmt(o.startsAt)}</span>}{o.endsAt&&<span>پایان {fmt(o.endsAt)}</span>}</div></article>)}
    </section></>}
   </div>}
 </section>
}
