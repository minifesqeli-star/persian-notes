import { coachFieldText } from "../coachRoster";
import { LockKeyholeIcon, CheckCircleIcon, WalletIcon, UserRoundedIcon, CalendarDateIcon, UsersGroupRoundedIcon } from "@solar-icons/react/bold-duotone";
import { api, fa } from "./ui";
import {useEffect,useRef,useState} from "react";
import {fieldNames,readPurchaseMode,type PurchaseMode,type PurchaseView} from "./purchaseFirstState";
import {readPublicCoaches,publicCoachProfileHref,type PublicCoach} from "../publicCoach";
import { journeySteps, type JourneyAction, purchaseJourney } from "../purchaseJourney";

type View = ReturnType<typeof purchaseJourney>;
// Only rendered by the future verified V2 adapter. Not wired to legacy Desk.
export function PurchaseJourney({ view, onAction }: { view: View; onAction: (action: JourneyAction) => void }) {
  return (
    <section className="panel stack profileForm purchaseJourney" aria-labelledby="purchase-journey-title">
      <header>
        <h2 id="purchase-journey-title">{view.title}</h2>
        <p role="status">{view.description}</p>
      </header>
      <ol className="profileSteps" aria-label="مراحل شروع مشاوره">
        {journeySteps.map((label, index) => (
          <li key={label} data-complete={index < view.currentStep || undefined} aria-current={index === view.currentStep ? "step" : undefined}>
            {index < view.currentStep ? <span><CheckCircleIcon aria-hidden /></span> : <span>{fa(index+1)}</span>}
            {label}
          </li>
        ))}
      </ol>
      {!view.profileUnlocked && (
        <div className="row"><LockKeyholeIcon aria-hidden /><small>فرم کامل پرونده در این مرحله باز نیست.</small></div>
      )}
      {!view.counselorUnlocked && view.currentStep < 3 && (
        <div className="row"><LockKeyholeIcon aria-hidden /><small>انتخاب مشاور پس از تأیید خرید و تکمیل پرونده فعال می‌شود.</small></div>
      )}
      <button type="button" className="primary" onClick={() => onAction(view.action)}>{view.actionLabel}</button>
      <a href="/about.html#direct-support">راهنمای پشتیبانی</a>
    </section>
  );
}

const stageLabels=["خرید اشتراک","پروندهٔ تحصیلی","انتخاب مشاور","شروع دوره"] as const;
function stepFor(state:PurchaseView["state"]){return state==="active"?3:state==="advisor-pending"?2:state==="profile-pending"?1:0;}
export function PurchaseFirstJourney({mode,go,refresh}:{mode:PurchaseMode;go:(page:string)=>void;refresh:()=>Promise<void>}){
 const state=mode.view?.state||"conflict",step=stepFor(state);
 const [error,setError]=useState(""),[busy,setBusy]=useState(false);
 const retry=async()=>{setBusy(true);setError("");try{await refresh();}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 const text=state==="conflict"?["وضعیت خرید نیاز به بررسی دارد","هنوز نمی‌توان پرونده یا دوره را فعال کرد.","بررسی وضعیت"]:
 state==="awaiting-payment"?["پرداخت در انتظار تأیید","پس از تأیید پرداخت، پرونده باز می‌شود.","بررسی وضعیت پرداخت"]:
 state==="profile-pending"?["پرداخت تأیید شد","فرم تحصیلی را کامل کن. دوره هنوز آغاز نشده.","تکمیل پرونده"]:
 state==="advisor-pending"?["پرونده آماده است","مشاور دارای ظرفیت رشته‌ات را انتخاب کن.","انتخاب مشاور"]:
 state==="refund-pending"?["استرداد در حال بررسی","تکمیل پرونده یا سفارش جدید فعلاً ممکن نیست.","پیگیری وضعیت"]:
 state==="active"?["مشاوره فعال است","دوره از تخصیص معتبر مشاور آغاز شده است.","ورود به پنل"]:
 state==="expired"?["دوره پایان یافته است","برای شروع دورهٔ تازه طرح تمدید را بررسی کن.","مشاهده طرح‌ها"]:
 state==="refunded"?["استرداد تأیید شد","این سفارش دورهٔ فعال ندارد.","مشاهده طرح‌ها"]:
 state==="failed"||state==="cancelled"?["پرداخت نهایی نشد","خدمت هنوز آغاز نشده است.","مشاهده طرح‌ها"]:
 ["حسابت آماده است","برای باز شدن پروندهٔ تحصیلی، ابتدا اشتراک را خریداری کن.","خرید اشتراک"];
 const icons=[WalletIcon,UserRoundedIcon,UsersGroupRoundedIcon,CalendarDateIcon];
 return <section className="panel stack profileForm purchaseFirstJourney" aria-labelledby="purchase-first-heading">
 <header className="purchaseJourneyHeader"><span className="symbol">{step===0?<LockKeyholeIcon/>:step===1?<UserRoundedIcon/>:step===2?<UsersGroupRoundedIcon/>:<CheckCircleIcon/>}</span><div><h2 id="purchase-first-heading">{text[0]}</h2><p role="status">{text[1]}</p></div></header>
 <ol className="purchaseSteps" aria-label="مراحل شروع مشاوره">{stageLabels.map((label,i)=>{const Icon=icons[i];return <li key={label} data-stage={i<step?"done":i===step?"current":"locked"} aria-current={i===step?"step":undefined}><span className="purchaseStepIcon">{i<step?<CheckCircleIcon aria-hidden="true"/>:i>step?<LockKeyholeIcon aria-hidden="true"/>:<Icon aria-hidden="true"/>}</span><span>{label}</span></li>;})}</ol>
 {step===0&&state!=="conflict"&&<div className="purchaseLockedProfile" aria-label="پرونده تحصیلی قفل است"><div aria-hidden="true" className="purchaseGhostForm"><i/><i/><i/><i/></div><div className="purchaseLock"><LockKeyholeIcon aria-hidden="true"/><b>پروندهٔ تحصیلی قفل است</b><small>بعد از تأیید خرید باز می‌شود</small></div></div>}
 {error&&<p role="alert">{error}</p>}
 <button type="button" className="primary" disabled={busy} onClick={()=>state==="conflict"?void retry():state==="refund-pending"?go("امور مالی"):state==="profile-pending"||state==="advisor-pending"?go("پرونده"):state==="active"?go("خانه"):go("امور مالی")}>{busy?"در حال بررسی…":text[2]}</button>
 <a className="purchaseSupport" href="/about.html#direct-support">راهنمای پشتیبانی</a>
 </section>;
}

export function AssignedCompletion({name,enter}:{name:string;enter:()=>Promise<void>}){
 const [busy,wait]=useState(false),[error,fail]=useState("");
 return <section className="panel stack profileForm purchaseCoachChoice" aria-label="تکمیل پرونده و تخصیص"><div className="purchaseCompletionIntro"><span className="symbol"><CheckCircleIcon aria-hidden="true"/></span><h2>پرونده‌ات تکمیل شد.</h2></div><div className="purchaseCompleted"><p><CheckCircleIcon/> پرداخت تأیید شد</p><p><CheckCircleIcon/> پرونده تحصیلی ثبت شد</p><p><CheckCircleIcon/> {name} تخصیص یافت</p></div><p role="status">دوره از تخصیص تأییدشده آغاز شده است.</p><button type="button" className="primary" disabled={busy} onClick={async()=>{wait(true);fail("");try{await enter()}catch(e){fail((e as Error).message)}finally{wait(false)}}}>ورود به پنل</button>{error&&<p role="alert">{error}</p>}</section>;
}
export function EligibleCoachChoice({mode,assigned}:{mode:PurchaseMode;assigned:(orderId:string,name:string)=>void}){
 const view=mode.view;
 const [rows,setRows]=useState<PublicCoach[]>(),[error,setError]=useState(""),[attempt,setAttempt]=useState(0),[selected,setSelected]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false);
 const flight=useRef(false);
 useEffect(()=>{if(!view?.orderId||view.state!=="advisor-pending")return;let active=true;const controller=new AbortController();setRows(undefined);setSelected("");setConfirmed(false);setError("");api("purchase-v2/coaches",undefined,controller.signal).then(r=>{if(active)setRows(readPublicCoaches(r.coaches));}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;controller.abort();};},[view?.orderId,view?.state,attempt]);
 if(!view?.orderId||view.state!=="advisor-pending")return null;
 const choose=async()=>{if(flight.current||!confirmed||!rows?.some(r=>r.uid===selected))return;flight.current=true;setBusy(true);setError("");try{const v=readPurchaseMode(await api("purchase-v2/coach/select",{orderId:view.orderId,coachId:selected,startServiceConfirmed:true}));if(v?.view?.state!=="active"||!v.view.orderId||v.view.orderId!==view.orderId)throw Error("تخصیص مشاور هنوز تأیید نشده است.");assigned(v.view.orderId,rows.find(r=>r.uid===selected)!.name);}catch(e){setError((e as Error).message);}finally{flight.current=false;setBusy(false);}};
 return <section className="panel stack profileForm purchaseCoachChoice" aria-label="انتخاب مشاور پس از خرید">{rows?.length!==0&&<><div className="pageIntro profileIntro"><span className="symbol"><UsersGroupRoundedIcon aria-hidden="true"/></span><h2>مشاورت را انتخاب کن</h2></div><p>رشته: {view.field&&fieldNames[view.field]} · دورهٔ ۳۰روزه هنوز شروع نشده است.</p></>}
 {!rows&&!error&&<p role="status">در حال بررسی ظرفیت مشاوران…</p>}
 {rows?.length===0&&<div className="purchaseNoCoach" role="status"><div className="purchaseCompletionIntro"><span className="symbol"><CheckCircleIcon aria-hidden="true"/></span><h2>پرونده‌ات تکمیل شد.</h2></div><div className="purchaseCompleted"><p><CheckCircleIcon aria-hidden="true"/> پرداخت تأیید شد</p><p><CheckCircleIcon aria-hidden="true"/> پرونده تحصیلی ثبت شد</p><p><LockKeyholeIcon aria-hidden="true"/> در انتظار تخصیص مشاور</p></div><b>فعلاً مشاور دارای ظرفیت نیست.</b><p>مدت اشتراک از زمان تخصیص معتبر مشاور شروع می‌شود.</p><p>برای انصراف به امور مالی برو.</p></div>}
 {rows&&rows.length>0&&<div className="purchaseCoachList" role="group" aria-label="مشاوران مجاز دارای ظرفیت">{rows.map(c=><article key={c.uid} data-selected={selected===c.uid}><span className="purchaseCoachAvatar">{c.profile?.photoPath?<img src={c.profile.photoPath} alt="" loading="lazy"/>:c.name.slice(0,1)}</span><div><b>{c.name}</b>{!!c.serviceFields?.length&&<small className="purchaseCoachFields">{coachFieldText(c.serviceFields)}</small>}{c.profile?.education&&<small>{c.profile.education}</small>}{publicCoachProfileHref(c)&&<a href={publicCoachProfileHref(c)} target="_blank" rel="noopener">معرفی کامل</a>}</div><button type="button" disabled={busy} aria-pressed={selected===c.uid} onClick={()=>{setSelected(c.uid);setConfirmed(false);setError("");}}>{selected===c.uid?"انتخاب شد":"انتخاب"}</button></article>)}</div>}
 {selected&&<label className="profileConsent"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/><span>مشاور انتخابی و آغاز خدمت ۳۰روزه از تخصیص معتبر را تأیید می‌کنم.</span></label>}
 {error&&<p role="alert">{error}</p>}
 {rows&&rows.length>0&&<button type="button" className="primary" disabled={!confirmed||!selected||busy} onClick={choose}>{busy?"در حال بررسی ظرفیت…":"انتخاب مشاور"}</button>}
 <button type="button" disabled={busy} onClick={()=>setAttempt(n=>n+1)}>بررسی دوبارهٔ ظرفیت</button>
 <a href="/about.html#direct-support">راهنمای پشتیبانی</a></section>;
}
