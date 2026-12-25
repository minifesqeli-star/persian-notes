import {useEffect,useRef,useState} from "react";
import {PurchaseJourney} from "../src/PurchaseJourney";
import {fa} from "../src/ui";
import type {createPurchaseStageClient,DisplayedQuoteAcceptance} from "../src/purchaseStageClient";
import type {JourneyAction} from "../purchaseJourney";
type Client=ReturnType<typeof createPurchaseStageClient>;
type View=Awaited<ReturnType<Client["read"]>>;
type Quote=Omit<DisplayedQuoteAcceptance,"confirmed">&{title:string;termsText:string};
type Coach={id:string;name:string};

/** Isolated visual acceptance harness. This is not a production route,
 * actual profile editor, or real payment page. */
export function PurchaseStagePreview({client,quote,coaches}:{client:Client;quote:Quote;coaches:Coach[]}) {
 const [view,setView]=useState<View|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[expanded,setExpanded]=useState<JourneyAction|null>(null);
 const [accepted,setAccepted]=useState(false),[coach,setCoach]=useState("");
 const [requestedOrder,setRequestedOrder]=useState<string|null>(null);
 const lock=useRef(false),alive=useRef(false);
 async function perform(task:()=>Promise<View>,close=false){
   if(lock.current)return;lock.current=true;setBusy(true);setError("");
   try{const update=await task();if(alive.current){setView(update);if(close)setExpanded(null);}}
   catch(e){if(alive.current)setError(e instanceof Error?e.message:"دریافت وضعیت ناموفق بود.");}
   finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 useEffect(()=>{alive.current=true;void perform(()=>client.read());return()=>{alive.current=false;};},[client]);
 const action=(a:JourneyAction)=>{
   if(a==="check-payment"){void perform(()=>client.read());return;}
   if(a==="browse-plans"){setAccepted(false);}
   setExpanded(a);
 };
 return <main className="qa-stage" dir="rtl">
   <header className="qa-header"><img src="/mark.svg" alt="سمپا" width="56" height="56"/><span>مسیر شروع مشاوره</span><small>پیش‌نمایش آزمایشی • داده ساختگی</small></header>
   <div className="qa-content" aria-busy={busy}>
     {error&&<aside className="qa-alert" role="alert">{error}<button type="button" className="ghost" disabled={busy} onClick={()=>void perform(()=>client.read())}>دریافت مجدد وضعیت</button></aside>}
     {!view&&!error&&<p role="status">در حال دریافت وضعیت…</p>}
     {view?.result==="conflict"&&<section className="panel"><h2>وضعیت سفارش نیاز به بررسی دارد</h2><p>{view.message}</p><a href="/about.html#direct-support">راهنمای پشتیبانی</a></section>}
     {view?.journey&&<PurchaseJourney view={view.journey} onAction={action}/>}
     {view?.newPurchaseAllowed&&expanded==="browse-plans"&&<section className="panel stack qa-detail" aria-label="بررسی طرح">
       <h3>{quote.title}</h3><p className="qa-price">{fa(quote.displayedAmountToman)} تومان <small>برای یک دوره ۳۰ روزه</small></p>
       <p>{quote.termsText}</p>
       <label className="qa-check"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/> شرایط نمونه این پیشنهاد را بررسی و تأیید کردم.</label>
       <button className="primary" type="button" disabled={!accepted||busy} onClick={()=>void perform(()=>client.checkout({quoteId:quote.quoteId,displayedAmountToman:quote.displayedAmountToman,termsVersion:quote.termsVersion,termsDigest:quote.termsDigest,confirmed:true}),true)}>ثبت سفارش آزمایشی</button>
     </section>}
     {view?.journey?.state==="awaiting-payment"&&view.order&&<section className="panel stack qa-detail" aria-label="درخواست پرداخت آزمایشی">
       <h3>پرداخت آزمایشی زیبال</h3>
       <p>در این محیط هیچ وجهی دریافت نمی‌شود. نتیجه پرداخت فقط از شاهد مستقل سمت سرور ثبت می‌شود.</p>
       {requestedOrder===view.order.id
         ? <p role="status">درخواست آزمایشی ثبت شد. منتظر تأیید مستقل پرداخت بمان.</p>
         : <button className="primary" type="button" disabled={busy} onClick={()=>void perform(async()=>{const id=view.order!.id;const next=await client.requestPayment(id);if(alive.current)setRequestedOrder(id);return next;})}>ارسال درخواست پرداخت آزمایشی</button>}
     </section>}
     {view?.journey?.state==="profile-pending"&&view.order&&expanded==="complete-profile"&&<section className="panel stack qa-detail" aria-label="پرونده نمونه">
       <h3>پرونده تحصیلی نمونه</h3><p>در این محیط، اطلاعات ساختگی پرونده از fixture معتبر سرور دریافت می‌شود. فرم اصلی هنوز به این مسیر متصل نیست.</p>
       <div className="qa-field"><span>رشته</span><strong>ریاضی</strong></div><div className="qa-field"><span>پایه</span><strong>دوازدهم</strong></div>
       <button className="primary" type="button" disabled={busy} onClick={()=>void perform(()=>client.completeProfile(view.order!.id),true)}>ثبت پرونده نمونه</button>
     </section>}
     {view?.journey?.state==="advisor-pending"&&view.order&&expanded==="choose-counselor"&&<section className="panel stack qa-detail" aria-label="انتخاب مشاور نمونه">
       <h3>مشاور دارای ظرفیت را انتخاب کن</h3>
       {coaches.map(c=><label key={c.id} className="qa-coach"><input type="radio" name="qa-coach" value={c.id} checked={coach===c.id} onChange={()=>setCoach(c.id)}/><span><strong>{c.name}</strong><small>مشاور نمونه، ظرفیت تأییدشده در fixture</small></span></label>)}
       <button className="primary" type="button" disabled={!coach||busy} onClick={()=>void perform(()=>client.selectCoach(view.order!.id,coach),true)}>تأیید انتخاب مشاور</button>
     </section>}
     {view?.journey?.state==="active"&&view.order?.startsAt!==undefined&&view.order.endsAt!==undefined&&<section className="panel stack qa-detail"><h3>دوره نمونه فعال است</h3><div className="qa-field"><span>مدت دوره</span><strong>۳۰ روز</strong></div><p>شروع دوره با تخصیص مستقل سرور ثبت شده است. این حساب، سفارش و مشاور واقعی نیستند.</p></section>}
     {expanded==="support"&&<p role="status">مسیر پیگیری پشتیبانی در نسخه اصلی فعال است؛ اینجا هیچ پیام واقعی ارسال نمی‌شود.</p>}
     {expanded==="open-dashboard"&&<p role="status">پیش‌نمایش مسیر شروع تکمیل شد. اتصال به پنل اصلی هنوز در انتظار پذیرش است.</p>}
   </div>
 </main>;
}
