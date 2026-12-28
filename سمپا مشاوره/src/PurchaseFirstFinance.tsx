import {StudentUpgrade} from "./StudentUpgrade";
import type {UpgradeProjection} from "../planUpgrade";
import {planNameForLevel} from "../planIdentity";
import {selectedPlanChange,type PlanChangeProjection} from "../planChange";
import {StudentPlanChange} from "./StudentPlanChange";
import {useEffect,useRef,useState} from "react";
import {WalletIcon,CalendarIcon} from "@solar-icons/react/bold-duotone";
import {PageIntro,Feedback} from "./Experience";
import {api,fa} from "./ui";
import {date,tiers,type Offer,type Order} from "./adminData";
import {fieldNames,readPurchaseMode,readPurchaseQuote,verifyTermsContent,safePaymentUrl,type PurchaseMode,type QuoteEnvelope} from "./purchaseFirstState";
import type {ServiceTier,StudyField} from "../orderServiceV2";
import "./financeStudent.css";
import "./purchaseFirst.css";
import {Invoice} from "./Invoice";
import {remainingDays,type RenewalDue} from "../subscriptionRenewal";
import {RenewalNotice} from "./StudentRenewal";
import {PaymentRecoveryLink,usePaymentLinkAlive,useExpiredPaymentCheck} from "./PaymentRecoveryLink";
import {recoveryOrderLink,paymentLinkLive} from "../paymentRecovery";

export function PurchaseFirstFinance({mode,onRefresh,go}:{mode:PurchaseMode;onRefresh:()=>Promise<void>;go:(page:string)=>void}){
 const view=mode.view,state=view?.state||"registered";
 const linkAlive=usePaymentLinkAlive(view?.linkExpiresAt);
 const expired=state==="awaiting-payment"&&!!view?.orderId&&view.paymentRequestState!=="none"&&!linkAlive;
 const canRequest=view?.paymentRequestState==="none"||view?.paymentRequestState==="tracked"&&linkAlive;
 const eligible=["registered","failed","cancelled","refunded","expired"].includes(state);
 const [offers,setOffers]=useState<Offer[]>(),[history,setHistory]=useState<(Order & {v2OrderId?:string})[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [renewalDue,setRenewalDue]=useState<RenewalDue|null>(null),[planChange,setPlanChange]=useState<PlanChangeProjection|null>(null),[upgrade,setUpgrade]=useState<UpgradeProjection|null>(null),[paidLevel,setPaidLevel]=useState(0);
 const [field,setField]=useState<StudyField| "">(view?.field||"");
 const [tier,setTier]=useState<ServiceTier|"">(()=>{const s=sessionStorage.getItem("sampa.selectedOffer");return s==="base"||s==="smart"||s==="all"?s:"";});
 const [cancelConfirmed,confirmCancel]=useState(false),[autoChecking,setAutoChecking]=useState(false);
 const [recovery,setRecovery]=useState<ReturnType<typeof recoveryOrderLink>>();
 const [quote,setQuote]=useState<QuoteEnvelope>(),[accepted,setAccepted]=useState(false),[buyer,setBuyer]=useState<"self-adult"|"guardian"|"">(""),[buyerRequested,setBuyerRequested]=useState(false),[attempt,setAttempt]=useState(0),[now,setNow]=useState(Date.now());
 const inFlight=useRef(false),sequence=useRef(0);
 useEffect(()=>{let active=true; api("billing").then(r=>{if(active){if(!Array.isArray(r?.offers))throw Error("تعرفه‌ها دریافت نشد.");setHistory(Array.isArray(r.orders)?r.orders:[]);setRenewalDue(r.renewalDue||null);setPlanChange(r.planChange||null);setUpgrade(r.upgrade||null);setPaidLevel(r.level||0);setOffers(r.offers.filter((o:Offer)=>o.enabled&&o.days===30&&Number.isSafeInteger(o.amount)&&o.amount>0&&["base","smart","all"].includes(o.tier)));}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[attempt,state,view?.orderId]);
 useEffect(()=>{if(!quote&&state!=="active")return;const timer=window.setInterval(()=>setNow(Date.now()),quote?1000:60_000);return()=>window.clearInterval(timer);},[quote,state]);
 useEffect(()=>{if(state!=="active")return;const timer=window.setInterval(()=>{if(!document.hidden)setAttempt(n=>n+1);},60_000);return()=>window.clearInterval(timer);},[state]);
 useEffect(()=>{if(state!=="awaiting-payment"||!view?.orderId||recovery&&recovery.orderId!==view.orderId||view.paymentRequestState&&["verified","review","verifying"].includes(view.paymentRequestState))setRecovery(undefined);},[state,view?.orderId,view?.paymentRequestState]);
 const clear=()=>{sequence.current++;setQuote(undefined);setAccepted(false);setError("");};
 const buyerPending=mode.buyerStatus?mode.buyerStatus==="pending":buyerRequested;
 const daysLeft=state==="active"&&view?.endsAt?remainingDays(view.endsAt,now):null;
 const currentReceipt=history.find(o=>o.v2OrderId===view?.orderId&&!!view?.orderId&&o.paid);
 const previousReceipts=history.filter(o=>o._id!==view?.orderId&&(!view?.orderId||o.v2OrderId!==view.orderId));
 const validQuote=quote&&quote.quote.tier===tier&&quote.quote.field===field&&quote.quote.expiresAt>Date.now()&&quote.quote.expiresAt>now;
 const act=async(fn:()=>Promise<void>)=>{if(inFlight.current)return;inFlight.current=true;setBusy(true);setError("");try{await fn();}catch(e){setError((e as Error).message);}finally{inFlight.current=false;setBusy(false);}};
 const refresh=()=>act(onRefresh);
 const verifyState=(r:unknown)=>{const next=readPurchaseMode(r);if(!next||next.mode!=="v2")throw Error("وضعیت سفارش قابل تأیید نیست. دوباره بررسی کن.");return next;};
 useExpiredPaymentCheck(expired&&view?.orderId&&["tracked","review","verified"].includes(view.paymentRequestState||"")?view.orderId:undefined,async()=>{if(inFlight.current||!view?.orderId)return;inFlight.current=true;setAutoChecking(true);try{verifyState(await api("purchase-v2/payment/check",{orderId:view.orderId}));await onRefresh();}catch{/* keep original order for manual recheck */}finally{inFlight.current=false;setAutoChecking(false);}});
 const requestDirect=()=>act(async()=>{const r=await api("purchase-v2/payment/request",{orderId:view?.orderId});const next=verifyState(r.state);const link=recoveryOrderLink(r.url,next.view?.orderId,r.linkExpiresAt);
 if(!link||link.orderId!==view?.orderId||next.view?.state!=="awaiting-payment"||next.view.paymentRequestState!=="tracked")throw Error("لینک مستقیم این سفارش در دسترس نیست؛ وضعیت را بررسی کن.");
 setRecovery(link);await onRefresh();});
 return <div className="stack moneyPage purchaseFirstFinance">
 <PageIntro icon={WalletIcon} title="اشتراک من" hint=""/>
 <div className="balance"><div><small>{state==="active"?"طرح فعال":"وضعیت اشتراک"}</small><h2>{state==="active"&&view?.tier?paidLevel?planNameForLevel(paidLevel):tiers[view.tier]:state==="profile-pending"||state==="advisor-pending"?"پرداخت تأیید شد":state==="awaiting-payment"?(expired?"مهلت پرداخت پایان یافته":"در انتظار تأیید پرداخت"):state==="expired"?"پایان دوره":state==="conflict"?"نیازمند بررسی":state==="refund-pending"?"استرداد در حال بررسی":state==="refunded"?"استرداد تأیید شد":"بدون اشتراک فعال"}</h2>
 {state==="active"&&view?.endsAt&&daysLeft!==null?<div className="subscriptionTime"><span className="remainingDays"><strong>{fa(daysLeft)}</strong> روز باقی‌مانده</span><p><CalendarIcon/> اعتبار تا {date(new Date(view.endsAt).toISOString())}</p></div>:<p>دورهٔ ۳۰روزه از تخصیص معتبر مشاور آغاز می‌شود.</p>}</div><span className="financeBalanceIcon"><WalletIcon aria-hidden="true"/></span></div>
 {upgrade&&<StudentUpgrade projection={upgrade} refresh={async()=>{await onRefresh();setAttempt(n=>n+1)}}/>}
 {(state==="active"||state==="expired")&&planChange&&<StudentPlanChange key={planChange.cycleId} plan={planChange} busy={busy} onSave={targetTier=>void act(async()=>{const r=await api("billing/plan-change",{cycleId:planChange.cycleId,targetTier});setPlanChange(r.planChange||null);setAttempt(n=>n+1);})} onChoose={state==="expired"&&mode.newOrdersEnabled&&mode.newPurchaseAllowed?t=>{setTier(t);sessionStorage.setItem("sampa.selectedOffer",t);clear();}:undefined}/>}
 {renewalDue&&(state==="active"||state==="expired")&&<RenewalNotice due={renewalDue} selectedPlan={selectedPlanChange(planChange)} onChoose={state==="expired"&&mode.newOrdersEnabled&&mode.newPurchaseAllowed?()=>{const t=selectedPlanChange(planChange)?.tier||renewalDue.tier;setTier(t);sessionStorage.setItem("sampa.selectedOffer",t);clear();}:undefined}/>}
 {state==="conflict"&&<Feedback title="وضعیت اشتراک نیاز به بررسی دارد" body="تا تأیید وضعیت، خرید جدید یا فعال‌سازی پرونده ممکن نیست." onClick={refresh}/>}
 {view?.tier&&view.orderId&&<section className="panel purchaseOrder" aria-label="وضعیت سفارش"><div className="purchaseOrderHeader"><h3>{tiers[view.tier]}</h3>{view.field&&<span>{fieldNames[view.field]}</span>}</div>{view.amountToman!==undefined&&<b>{fa(view.amountToman)} تومان</b>}
 {state==="awaiting-payment"&&<><p role="status">تا تأیید پرداخت هیچ خدمتی فعال نمی‌شود.</p>{expired&&<p role="status">{autoChecking?"در حال استعلام خودکار از بانک…":"اعتبار لینک پایان یافته؛ طرح جدیدت را انتخاب کن. پرداخت پس از نتیجه قطعی بانک فعال می‌شود."}</p>}<div className="purchaseActions"><button type="button" className="primary" disabled={busy||!canRequest} onClick={()=>act(async()=>{const r=await api("purchase-v2/payment/request",{orderId:view.orderId});verifyState(r.state);if(r.url&&paymentLinkLive(r.linkExpiresAt)){location.assign(safePaymentUrl(r.url));return;}await onRefresh();})}>ورود به درگاه پرداخت</button><button type="button" disabled={busy||autoChecking} onClick={()=>act(async()=>{verifyState(await api("purchase-v2/payment/check",{orderId:view.orderId}));await onRefresh();})}>بررسی وضعیت پرداخت</button>{!(recovery?.orderId===view.orderId&&linkAlive)&&<button type="button" disabled={busy||!canRequest} onClick={requestDirect}>دریافت لینک مستقیم</button>}</div>{recovery?.orderId===view.orderId&&linkAlive&&view.paymentRequestState==="tracked"&&<PaymentRecoveryLink key={view.orderId} url={recovery.url} expiresAt={recovery.expiresAt}/>}{view.paymentRequestState==="none"&&<details className="purchaseRefund"><summary>لغو سفارش ثبت‌شده</summary><label className="financeTerms"><input type="checkbox" checked={cancelConfirmed} onChange={e=>confirmCancel(e.target.checked)}/>لغو سفارش بدون درخواست پرداخت را تأیید می‌کنم.</label><button type="button" disabled={busy||!cancelConfirmed} onClick={()=>act(async()=>{verifyState(await api("purchase-v2/payment/cancel",{orderId:view.orderId}));confirmCancel(false);await onRefresh();})}>لغو سفارش</button></details>}</>}
 {(state==="profile-pending"||state==="advisor-pending")&&<><p>دوره هنوز شروع نشده است.</p><button type="button" className="primary" onClick={()=>go("پرونده")}>{state==="profile-pending"?"تکمیل پرونده":"انتخاب مشاور"}</button><RefundRequest orderId={view.orderId} busy={busy} run={act} refresh={onRefresh} verify={verifyState}/></>}
 {state==="refund-pending"&&<p role="status">نتیجهٔ درخواست استرداد را از پشتیبانی پیگیری کن؛ پرداخت برگشت داده‌شده تلقی نمی‌شود.</p>}
 {state==="active"&&<><button type="button" className="primary" onClick={()=>go("خانه")}>ورود به پنل مشاوره</button>{currentReceipt&&<Invoice order={currentReceipt}/>}</>}
 </section>}
 {(eligible||expired)&&!upgrade?.pending&&((!expired&&(!mode.newOrdersEnabled||!mode.newPurchaseAllowed))?<Feedback title="ثبت سفارش جدید فعلاً در دسترس نیست" body="وضعیت خریدهای قبلی محفوظ است." onClick={refresh}/>:<section className="panel financePlans" aria-label="انتخاب طرح">
 <h3>طرح‌های مشاوره</h3>{expired&&<p role="status">انتخاب طرح آزاد است؛ ادامه خرید جدید بعد از تعیین تکلیف سفارش قبلی.</p>}
 <label className="purchaseField">رشتهٔ تحصیلی<select value={field} disabled={busy} onChange={e=>{setField(e.target.value as StudyField);clear();}}><option value="">رشته را انتخاب کن</option>{Object.entries(fieldNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 {!offers?<p role="status">دریافت تعرفه‌ها…</p>:!offers.length?<p>طرح فعالی در دسترس نیست.</p>:<div className="financeOfferList">{offers.map(o=><div className="financeOffer" key={o.tier} data-selected={tier===o.tier}><div className="financeOfferMain"><b>{tiers[o.tier]}</b><small>۳۰ روز · تعرفهٔ اعلام‌شده</small><span className="financeOfferPrice"><strong>{fa(o.amount)}</strong> <small>تومان</small></span></div><button type="button" aria-pressed={tier===o.tier} disabled={busy} onClick={()=>{setTier(o.tier);sessionStorage.setItem("sampa.selectedOffer",o.tier);clear();}}>{tier===o.tier?"انتخاب شد":"انتخاب طرح"}</button></div>)}</div>}
 {!expired&&!mode.buyerApproved&&<div className="purchaseEligibility"><h4>تأیید خریدار</h4><p>خریدار بالغ یا ولی قانونی باید جداگانه تأیید شود.</p>{(mode.buyerStatus==="declined"||mode.buyerStatus==="expired")&&<p role="status">تأیید قبلی معتبر نیست؛ برای بررسی دوباره اقدام کن.</p>}<label>نوع خریدار<select value={buyer} disabled={busy||buyerPending} onChange={e=>setBuyer(e.target.value as typeof buyer)}><option value="">انتخاب کن</option><option value="self-adult">خریدار بالغ</option><option value="guardian">ولی قانونی</option></select></label><button type="button" disabled={busy||!buyer||buyerPending} onClick={()=>act(async()=>{verifyState(await api("purchase-v2/buyer/request",{buyerType:buyer}));setBuyerRequested(true);await onRefresh();})}>{buyerPending?"درخواست بررسی ثبت شد":"درخواست بررسی خریدار"}</button><button type="button" disabled={busy} onClick={refresh}>بررسی وضعیت تأیید</button></div>}
 <button type="button" className="primary" disabled={busy||expired||!mode.newOrdersEnabled||!mode.newPurchaseAllowed||!tier||!field||!mode.buyerApproved||!offers?.some(o=>o.tier===tier)} onClick={()=>act(async()=>{if(expired||!mode.newPurchaseAllowed||!mode.newOrdersEnabled||!tier||!field)return;const n=++sequence.current;setQuote(undefined);setAccepted(false);const r=readPurchaseQuote(await api("purchase-v2/quote",{tier,field}),tier,field,Date.now());await verifyTermsContent(r.terms);if(n===sequence.current){setQuote(r);setNow(Date.now());}})}>بررسی مبلغ و شرایط خرید</button>
 </section>)}
 {eligible&&!upgrade?.pending&&quote&&mode.newOrdersEnabled&&mode.newPurchaseAllowed&&mode.buyerApproved&&<section className="panel financeCart purchaseQuote" aria-label="خلاصه خرید"><div className="row split"><h3>خلاصه خرید</h3><button type="button" onClick={clear} disabled={busy}>انصراف</button></div><div className="financeCartOffer"><b>{tiers[quote.quote.tier]}</b><span>{fieldNames[quote.quote.field]} · ۳۰ روز</span><small>تعرفهٔ عادی {fa(quote.quote.listAmountToman)} تومان</small></div><div className="financeQuote"><b>مبلغ کامل دوره <span>{fa(quote.quote.amountToman)} تومان</span></b>{!!quote.quote.vatToman&&<small>ارزش افزوده {quote.quote.vatAdded?"افزوده به پایه":"داخل قیمت"} · {fa(quote.quote.vatToman)} تومان</small>}{quote.quote.discountToman>0&&<small>تخفیف {fa(quote.quote.discountToman)} تومان</small>}</div>
 <div className="purchaseTerms"><h4>شرایط دقیق سفارش</h4><small>{quote.terms.version}</small><div tabIndex={0} className="purchaseTermsText" role="region" aria-label="متن کامل شرایط خرید">{quote.terms.content}</div></div>
 <label className="financeTerms"><input type="checkbox" checked={accepted} disabled={busy||!validQuote} onChange={e=>setAccepted(e.target.checked)}/><span>شرایط بالا را مطالعه کرده‌ام و می‌پذیرم.</span></label>
 {!validQuote&&<p role="status">اعتبار مبلغ پایان یافته است. دوباره محاسبه کن.</p>}
 <small>پرداخت یکجا · بدون تمدید خودکار</small>
 <button className="primary" type="button" disabled={busy||!accepted||!validQuote} onClick={()=>act(async()=>{if(!validQuote||!accepted)return;const q=quote.quote;verifyState(await api("purchase-v2/checkout",{quoteId:q.id,displayedAmountToman:q.amountToman,termsVersion:q.termsVersion,termsDigest:q.termsDigest,confirmed:true}));clear();await onRefresh();})}>ثبت سفارش و ادامه پرداخت</button>
 </section>}
 {error&&<div role="alert" className="panel purchaseError"><p>{error}</p><button onClick={()=>{setAttempt(n=>n+1);void refresh();}} type="button">تلاش مجدد</button></div>}
 <section className="panel financeHistory" aria-label="سوابق مالی قبلی"><h3>سوابق مالی قبلی</h3>{previousReceipts.length===0&&<p>سفارش قبلی در فهرست نیست.</p>}{previousReceipts.map(o=><article key={o._id} className="financeReceipt"><div className="financeReceiptInfo"><small>{date(o.at)}</small><b>{o.kind==="upgrade"?"ارتقا به ":""}{tiers[o.tier]}</b><strong>{fa(o.amount)} تومان</strong><p>{o.paid?(o.until?"اعتبار تا "+date(o.until):"پرداخت ثبت شده"):"در انتظار پرداخت"}</p></div><div className="financeReceiptActions">{o.paid&&<span className="financePaid">{o.upgradeState==="review"?"پرداخت در انتظار بررسی":"پرداخت‌شده"}</span>}{o.paid&&<Invoice order={o}/>}</div></article>)}</section>
 <a className="purchaseSupport" href="/about.html#direct-support">راهنمای پشتیبانی</a>
 </div>;
}
function RefundRequest({orderId,busy,run,refresh,verify}:{orderId:string;busy:boolean;run:(f:()=>Promise<void>)=>Promise<void>;refresh:()=>Promise<void>;verify:(v:unknown)=>unknown}){
 const [confirm,setConfirm]=useState(false);
 return <details className="purchaseRefund"><summary>انصراف پیش از شروع دوره</summary><p>این درخواست برای بررسی است؛ ثبت آن به معنی بازگشت وجه نیست.</p><label className="financeTerms"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>درخواست انصراف و بررسی استرداد دارم.</label><button type="button" disabled={busy||!confirm} onClick={()=>run(async()=>{verify(await api("purchase-v2/refund/request",{orderId}));await refresh();})}>ثبت درخواست استرداد</button></details>;
}
