import {useMobilePageBack} from "./MobilePageBack";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { StarsIcon, UsersGroupRoundedIcon, ClipboardPenIcon, CheckCircleIcon, AltArrowRightIcon, AltArrowLeftIcon } from "@solar-icons/react/bold-duotone";
import { api, fa } from "./ui";
import { date } from "./adminData";
import { recordedTicketStatus, ticketReference } from "./ticketStatus";
import "./studentServiceViews.css";

export type StudentServiceView = "profile" | "rating" | "change" | "requests";
type RequestKind = "تغییر مشاور" | "انصراف" | "اصلاح اطلاعات حساب" | "حذف اطلاعات";
type Ticket = { _id:string;kind:RequestKind;at:string;closed?:string;result?:string };
type Receipt = { reference?:string;kind:RequestKind };
const accountKinds:RequestKind[]=["اصلاح اطلاعات حساب","حذف اطلاعات"];
const otherKinds:RequestKind[]=["انصراف",...accountKinds];
const ratingLabels = ["کاملاً ناراضی","ناراضی","متوسط","راضی","کاملاً راضی"];
function message(error:unknown) {return error instanceof Error ? error.message : "ارتباط برقرار نشد. دوباره تلاش کن.";}
function ReceiptLine({receipt}:{receipt:Receipt}) {
  return <div role="status" className="serviceReceipt"><CheckCircleIcon aria-hidden="true"/><div><strong>درخواست ثبت شد</strong>{receipt.reference&&<small>شماره پیگیری: <bdi dir="ltr">{receipt.reference}</bdi></small>}</div></div>;
}
export function StudentServiceViews({view,hasCase,hasCoach,showRequests,mobile=false,back}:{view:StudentServiceView;hasCase:boolean;hasCoach:boolean;showRequests:()=>void;mobile?:boolean;back?:()=>void}) {
  const [requestForm,setRequestForm]=useState(false);
  const [rows,setRows]=useState<Ticket[]>();
  const [loading,setLoading]=useState(false),[loadError,setLoadError]=useState("");
  const [receipt,setReceipt]=useState<Receipt>();
  const [rating,setRating]=useState(0),[ratingBusy,setRatingBusy]=useState(false),[ratingError,setRatingError]=useState(""),[ratingSaved,setRatingSaved]=useState(false);
  const [changeReason,setChangeReason]=useState(""),[kind,setKind]=useState<RequestKind|"">(""),[reason,setReason]=useState("");
  const [requestBusy,setRequestBusy]=useState<RequestKind|"">(""),[changeError,setChangeError]=useState(""),[requestError,setRequestError]=useState("");
  const listGeneration=useRef(0),ratingPending=useRef(false),requestPending=useRef(false),listInitialized=useRef(false);
  const load=async()=>{
    const generation=++listGeneration.current;setLoading(true);setLoadError("");
    try {const value=await api("service");if(generation===listGeneration.current){setRows(value);listInitialized.current=true;}}
    catch(e){if(generation===listGeneration.current)setLoadError(message(e));}
    finally{if(generation===listGeneration.current)setLoading(false);}
  };
  useEffect(()=>{if((view==="requests"||view==="change")&&!listInitialized.current)void load();},[view]);
  const rate=async(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault();if(!hasCoach||ratingPending.current||rating<1||rating>5)return;
    ratingPending.current=true;setRatingBusy(true);setRatingError("");setRatingSaved(false);
    try{await api("service/rating",{rating});setRatingSaved(true);}
    catch(e){setRatingError(message(e));}
    finally{ratingPending.current=false;setRatingBusy(false);}
  };
  const submitRequest=async(e:FormEvent<HTMLFormElement>,type:RequestKind|"",description:string,change:boolean)=>{
    e.preventDefault();
    if(requestPending.current||!type||!description.trim()||(change&&!hasCoach)||(!change&&!(hasCase?otherKinds:accountKinds).includes(type)))return;
    requestPending.current=true;setRequestBusy(type);const setError=change?setChangeError:setRequestError;setError("");
    try{
      const saved=await api("service/request",{kind:type,reason:description.trim()});
      const reference=ticketReference(saved?.reference);
      setReceipt({reference,kind:type});
      if(change)setChangeReason("");else{setReason("");setKind("");if(mobile)setRequestForm(false);}
      // A successful create is acknowledged even if history refresh fails.
      await load();
    }catch(e){setError(message(e));}
    finally{requestPending.current=false;setRequestBusy("");}
  };
  const pendingChange=rows?.find(row=>row.kind==="تغییر مشاور"&&!row.closed);
  const choices=hasCase?otherKinds:accountKinds;
  const leaveRequest=()=>{setRequestForm(false);requestAnimationFrame(()=>document.querySelector<HTMLElement>('[data-profile-action="new-request"]')?.focus());};
  const pageTitle=view==="rating"?"رضایت از مشاور":view==="change"?"تغییر مشاور":requestForm?"درخواست جدید":"درخواست‌های من";
  const sharedBack=useMobilePageBack({title:pageTitle,onBack:()=>view==="requests"&&requestForm?leaveRequest():back?.(),enabled:mobile&&view!=="profile"&&(view==="requests"||hasCase)&&!!back,priority:view==="requests"&&requestForm?30:20,label:view==="requests"&&requestForm?"بازگشت به درخواست‌های من":"بازگشت به پرونده"});
  const serviceTitle=(title:string,id:string,Icon:typeof StarsIcon,onBack=back)=>{const promoted=sharedBack&&id==="service-"+view+"-title";return <div className={promoted?"sr-only":"pageIntro studentServiceTitle"}>{!mobile&&<span className="symbol"><Icon aria-hidden="true"/></span>}<h2 id={id} tabIndex={mobile?-1:undefined}>{title}</h2>{mobile&&!promoted&&<button type="button" aria-label="بازگشت به پرونده" data-profile-action="service-back" onClick={onBack}><AltArrowRightIcon aria-hidden="true"/></button>}</div>};
  const empty=(image:string,text:string)=>mobile?<div className="mobileProfileEmpty" role="status"><img src={image} alt="" loading="lazy"/><h3>{text}</h3></div>:<p className="serviceUnavailable" role="status">{text}</p>;
  const showForm=()=>{setRequestForm(true);requestAnimationFrame(()=>document.getElementById("service-requests-title")?.focus({preventScroll:true}));};
  return <div className={"studentServiceViews"+(mobile?" mobileServicePanel":"")} hidden={view==="profile"}>
    {hasCase&&<section id="student-service-rating" className="panel studentServicePage" hidden={view!=="rating"} aria-labelledby="service-rating-title">
      {serviceTitle("رضایت از مشاور","service-rating-title",StarsIcon)}
      {hasCoach?<form className="studentServiceForm" onSubmit={rate} aria-busy={ratingBusy}>
        <fieldset className="serviceRating" disabled={ratingBusy}>
          <legend>امتیاز تو از مشاور</legend>
          <div className="serviceRatingOptions">{[1,2,3,4,5].map(n=><label key={n} className="serviceRatingOption">
            <input type="radio" name="rating" value={n} checked={rating===n} required
             onChange={()=>{setRating(n);setRatingSaved(false);setRatingError("");}} />
            <span>{fa(n)}</span><span className="sr-only">{ratingLabels[n-1]}</span>
          </label>)}</div>
          <div className="serviceRatingScale"><small>کاملاً ناراضی</small>{rating > 0 && <small className="serviceRatingSelected" role="status">انتخاب: {ratingLabels[rating - 1]}</small>}<small>کاملاً راضی</small></div>
        </fieldset>
        {ratingError&&<p role="alert" className="serviceError">{ratingError}</p>}
        {ratingSaved&&<div role="status" className="serviceReceipt"><CheckCircleIcon aria-hidden="true"/>امتیاز ثبت شد.</div>}
        <button type="submit" className="primary" disabled={!rating||ratingBusy}>{ratingBusy?"در حال ثبت…":"ثبت امتیاز"}</button>
      </form>:empty("/mentor-waiting.webp","هنوز مشاوری تعیین نشده است.")}
    </section>}
    {hasCase&&<section id="student-service-change" className="panel studentServicePage" hidden={view!=="change"} aria-labelledby="service-change-title">
      {serviceTitle("تغییر مشاور","service-change-title",UsersGroupRoundedIcon)}
      {!hasCoach?empty("/mentor-waiting.webp","هنوز مشاوری تعیین نشده است."):<>
        <p className="serviceImportant">مشاور فعلی تا بررسی و تأیید مجموعه تغییر نمی‌کند.</p>
        {pendingChange?<div className="servicePending"><strong>درخواست تغییر مشاور در حال بررسی است.</strong><button type="button" onClick={showRequests}>مشاهده درخواست</button></div>:
          <form onSubmit={e=>void submitRequest(e,"تغییر مشاور",changeReason,true)} className="studentServiceForm" aria-busy={requestBusy==="تغییر مشاور"}>
            <label>دلیل تغییر مشاور<textarea dir="rtl" name="changeReason" rows={4} maxLength={2000} required value={changeReason}
              placeholder="دلیل درخواستت را بنویس…" onChange={e=>{setChangeReason(e.target.value);setChangeError("");}} disabled={!!requestBusy}/></label>
            {changeError&&<p role="alert" className="serviceError">{changeError}</p>}
            <button type="submit" className="primary" disabled={!changeReason.trim()||!!requestBusy}>{requestBusy==="تغییر مشاور"?"در حال ارسال…":"ثبت درخواست تغییر مشاور"}</button>
          </form>}
        {receipt?.kind==="تغییر مشاور"&&<ReceiptLine receipt={receipt}/>}
      </>}
    </section>}
    <section id="student-service-requests" className="panel studentServicePage" hidden={view!=="requests"} aria-labelledby="service-requests-title">
      {serviceTitle(mobile&&requestForm?"درخواست جدید":"درخواست‌های من","service-requests-title",ClipboardPenIcon,mobile&&requestForm?leaveRequest:back)}
      {mobile&&!requestForm&&<button type="button" className="primary mobileNewRequest" data-profile-action="new-request" onClick={showForm}>درخواست جدید <AltArrowLeftIcon aria-hidden="true"/></button>}
      <form hidden={mobile&&!requestForm} onSubmit={e=>void submitRequest(e,kind,reason,false)} className="studentServiceForm" aria-busy={!!requestBusy&&requestBusy!=="تغییر مشاور"}>
        {!mobile&&<h3>درخواست جدید</h3>}
        <label>نوع درخواست<select name="kind" value={kind} onChange={e=>{setKind(e.target.value as RequestKind|"");setRequestError("");}} required disabled={!!requestBusy}>
          <option value="" disabled>انتخاب نوع درخواست</option>{choices.map(k=><option key={k}>{k}</option>)}
        </select></label>
        <label>توضیحات<small className="serviceSafeHint" id="student-request-safe-hint">رمز عبور، کد ورود و مدارک حساس را در این قسمت نفرست.</small><textarea dir="rtl" name="reason" aria-describedby="student-request-safe-hint" required rows={4} maxLength={2000} value={reason} placeholder="درخواستت را توضیح بده…" onChange={e=>{setReason(e.target.value);setRequestError("");}} disabled={!!requestBusy}/></label>
        {requestError&&<p role="alert" className="serviceError">{requestError}</p>}
        <button type="submit" className="primary" disabled={!kind||!reason.trim()||!!requestBusy}>{requestBusy&&requestBusy!=="تغییر مشاور"?"در حال ارسال…":"ثبت درخواست"}</button>
      </form>
      {(!mobile||!requestForm)&&receipt&&<ReceiptLine receipt={receipt}/>}
      <div className="serviceHistory" hidden={mobile&&requestForm} aria-busy={loading}>
        <div className="serviceHistoryHeading"><h3>سوابق</h3><button type="button" onClick={()=>void load()} disabled={loading}>{loading?"در حال دریافت…":"به‌روزرسانی"}</button></div>
        {loadError&&<p role="alert" className="serviceError">{loadError} <button type="button" onClick={()=>void load()} disabled={loading}>تلاش مجدد</button></p>}
        {loading&&!rows&&<p role="status">دریافت درخواست‌ها…</p>}
        {!loading&&!loadError&&rows?.length===0&&empty("/mentor-empty-history.webp","هنوز درخواستی ثبت نشده است.")}
        {!!rows?.length&&<ul className="serviceHistoryList">{rows.map(t=><li key={t._id}>
          <div className="serviceHistoryLine"><strong>{t.kind}</strong><span className="serviceStatus">{recordedTicketStatus(t)}</span></div>
          <small>{date(t.at)}{t.closed?" · بسته‌شده در "+date(t.closed):""}</small>
          {ticketReference(t._id)&&<small>شماره پیگیری: <bdi dir="ltr">{t._id}</bdi></small>}
          {t.result&&<p>{t.result}</p>}
        </li>)}</ul>}
      </div>
      {(!mobile||!requestForm)&&<><p className="serviceImportant">ثبت یا بسته‌شدن درخواست به معنی تکمیل استرداد، حذف اطلاعات یا تغییر مشاور نیست.</p>
      <a className="serviceSupport" href="/about.html#direct-support">ارتباط مستقل با پشتیبانی</a></>}
    </section>
  </div>;
}
