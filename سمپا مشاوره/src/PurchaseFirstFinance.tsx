import {intakeGrades,type IntakeGrade} from "../studentIntake";
import {AltArrowRightIcon,AltArrowLeftIcon,CheckCircleIcon} from "@solar-icons/react/bold-duotone";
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
import "./intakeCheckout.css";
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
 const firstCheckout=state==="registered"&&mode.newOrdersEnabled&&mode.newPurchaseAllowed;
 const [offers,setOffers]=useState<Offer[]>(),[history,setHistory]=useState<(Order & {v2OrderId?:string})[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [renewalDue,setRenewalDue]=useState<RenewalDue|null>(null),[planChange,setPlanChange]=useState<PlanChangeProjection|null>(null),[upgrade,setUpgrade]=useState<UpgradeProjection|null>(null),[paidLevel,setPaidLevel]=useState(0);
 const [field,setField]=useState<StudyField| "">(()=>view?.field||(["experimental","math","humanities"].includes(sessionStorage.getItem("sampa.purchaseField")||"")?sessionStorage.getItem("sampa.purchaseField") as StudyField:""));
 const [grade,setGrade]=useState<IntakeGrade|"">(()=>view?.grade||(intakeGrades.includes(sessionStorage.getItem("sampa.purchaseGrade") as IntakeGrade)?sessionStorage.getItem("sampa.purchaseGrade") as IntakeGrade:""));
 const [stage,setStage]=useState(0),[coupon,setCoupon]=useState(""),[couponOpen,setCouponOpen]=useState(false),[capacityOK,setCapacityOK]=useState(false);
 const startOrder=useRef(false);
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
 const validQuote=quote&&quote.quote.tier===tier&&quote.quote.field===field&&quote.quote.grade===grade&&(quote.quote.coupon?.code||"")===coupon.trim().toUpperCase()&&quote.quote.expiresAt>Date.now()&&quote.quote.expiresAt>now;
 const act=async(fn:()=>Promise<void>)=>{if(inFlight.current)return;inFlight.current=true;setBusy(true);setError("");try{await fn();}catch(e){setError((e as Error).message);}finally{inFlight.current=false;setBusy(false);}};
 const refresh=()=>act(onRefresh);
 const verifyState=(r:unknown)=>{const next=readPurchaseMode(r);if(!next||next.mode!=="v2")throw Error("وضعیت سفارش قابل تأیید نیست. دوباره بررسی کن.");return next;};
 useExpiredPaymentCheck(expired&&view?.orderId&&["tracked","review","verified"].includes(view.paymentRequestState||"")?view.orderId:undefined,async()=>{if(inFlight.current||!view?.orderId)return;inFlight.current=true;setAutoChecking(true);try{verifyState(await api("purchase-v2/payment/check",{orderId:view.orderId}));await onRefresh();}catch{/* keep original order for manual recheck */}finally{inFlight.current=false;setAutoChecking(false);}});
 const requestDirect=()=>act(async()=>{const r=await api("purchase-v2/payment/request",{orderId:view?.orderId});const next=verifyState(r.state);const link=recoveryOrderLink(r.url,next.view?.orderId,r.linkExpiresAt);
 if(!link||link.orderId!==view?.orderId||next.view?.state!=="awaiting-payment"||next.view.paymentRequestState!=="tracked")throw Error("لینک مستقیم این سفارش در دسترس نیست؛ وضعیت را بررسی کن.");
 setRecovery(link);await onRefresh();});
 return <div className="stack moneyPage purchaseFirstFinance">
 {!firstCheckout&&<><PageIntro icon={WalletIcon} title="اشتراک من" hint=""/>
 <div className="balance"><div><small>{state==="active"?"طرح فعال":"وضعیت اشتراک"}</small><h2>{state==="active"&&view?.tier?paidLevel?planNameForLevel(paidLevel):tiers[view.tier]:state==="profile-pending"||state==="advisor-pending"?"پرداخت تأیید شد":state==="awaiting-payment"?(expired?"مهلت پرداخت پایان یافته":"در انتظار تأیید پرداخت"):state==="expired"?"پایان دوره":state==="conflict"?"نیازمند بررسی":state==="refund-pending"?"استرداد در حال بررسی":state==="refunded"?"استرداد تأیید شد":"بدون اشتراک فعال"}</h2>
 {state==="active"&&view?.endsAt&&daysLeft!==null?<div className="subscriptionTime"><span className="remainingDays"><strong>{fa(daysLeft)}</strong> روز باقی‌مانده</span><p><CalendarIcon/> اعتبار تا {date(new Date(view.endsAt).toISOString())}</p></div>:null}</div><span className="financeBalanceIcon"><WalletIcon aria-hidden="true"/></span></div></>}
 {upgrade&&<StudentUpgrade projection={upgrade} refresh={async()=>{await onRefresh();setAttempt(n=>n+1)}}/>}
 {(state==="active"||state==="expired")&&planChange&&<StudentPlanChange key={planChange.cycleId} plan={planChange} busy={busy} onSave={targetTier=>void act(async()=>{const r=await api("billing/plan-change",{cycleId:planChange.cycleId,targetTier});setPlanChange(r.planChange||null);setAttempt(n=>n+1);})} onChoose={state==="expired"&&mode.newOrdersEnabled&&mode.newPurchaseAllowed?t=>{setTier(t);sessionStorage.setItem("sampa.selectedOffer",t);clear();}:undefined}/>}
 {renewalDue&&(state==="active"||state==="expired")&&<RenewalNotice due={renewalDue} selectedPlan={selectedPlanChange(planChange)} onChoose={state==="expired"&&mode.newOrdersEnabled&&mode.newPurchaseAllowed?()=>{const t=selectedPlanChange(planChange)?.tier||renewalDue.tier;setTier(t);sessionStorage.setItem("sampa.selectedOffer",t);clear();}:undefined}/>}
 {state==="conflict"&&<Feedback title="وضعیت اشتراک نیاز به بررسی دارد" body="تا تأیید وضعیت، خرید جدید یا فعال‌سازی پرونده ممکن نیست." onClick={refresh}/>}
 {view?.tier&&view.orderId&&!eligible&&<section className="panel purchaseOrder" aria-label="وضعیت سفارش"><div className="purchaseOrderHeader"><h3>{tiers[view.tier]}</h3>{view.field&&<span>{fieldNames[view.field]}</span>}</div>{view.amountToman!==undefined&&<b>{fa(view.amountToman)} تومان</b>}
 {state==="awaiting-payment"&&<>{expired&&<p role="status">{autoChecking?"در حال استعلام خودکار از بانک…":"در انتظار نتیجهٔ بانک"}</p>}<div className="purchaseActions"><button type="button" className="primary" disabled={busy||!canRequest} onClick={()=>act(async()=>{const r=await api("purchase-v2/payment/request",{orderId:view.orderId});verifyState(r.state);if(r.url&&paymentLinkLive(r.linkExpiresAt)){location.assign(safePaymentUrl(r.url));return;}await onRefresh();})}>پرداخت</button><button type="button" disabled={busy||autoChecking} onClick={()=>act(async()=>{verifyState(await api("purchase-v2/payment/check",{orderId:view.orderId}));await onRefresh();})}>بررسی وضعیت پرداخت</button>{!(recovery?.orderId===view.orderId&&linkAlive)&&<button type="button" disabled={busy||!canRequest} onClick={requestDirect}>دریافت لینک مستقیم</button>}</div>{recovery?.orderId===view.orderId&&linkAlive&&view.paymentRequestState==="tracked"&&<PaymentRecoveryLink key={view.orderId} url={recovery.url} expiresAt={recovery.expiresAt}/>}{view.paymentRequestState==="none"&&<details className="purchaseRefund"><summary>لغو سفارش ثبت‌شده</summary><label className="financeTerms"><input type="checkbox" checked={cancelConfirmed} onChange={e=>confirmCancel(e.target.checked)}/>لغو سفارش بدون درخواست پرداخت را تأیید می‌کنم.</label><button type="button" disabled={busy||!cancelConfirmed} onClick={()=>act(async()=>{verifyState(await api("purchase-v2/payment/cancel",{orderId:view.orderId}));confirmCancel(false);await onRefresh();})}>لغو سفارش</button></details>}</>}
 {(state==="profile-pending"||state==="advisor-pending")&&<><p>دوره هنوز شروع نشده است.</p><button type="button" className="primary" onClick={()=>go("پرونده")}>{state==="profile-pending"?"تکمیل پرونده":"انتخاب مشاور"}</button><RefundRequest orderId={view.orderId} busy={busy} run={act} refresh={onRefresh} verify={verifyState}/></>}
 {state==="refund-pending"&&<p role="status">نتیجهٔ درخواست استرداد را از پشتیبانی پیگیری کن؛ پرداخت برگشت داده‌شده تلقی نمی‌شود.</p>}
 {state==="active"&&<><button type="button" className="primary" onClick={()=>go("خانه")}>ورود به پنل مشاوره</button>{currentReceipt&&<Invoice order={currentReceipt}/>}</>}
 </section>}
 {(eligible||expired)&&!upgrade?.pending&&((!mode.newOrdersEnabled||!mode.newPurchaseAllowed)?<Feedback title="ثبت سفارش جدید فعلاً در دسترس نیست" body="وضعیت خریدهای قبلی محفوظ است." onClick={refresh}/>:<section className="panel intakeCheckout" aria-label="خرید اشتراک">
  <div className="intakeHeader"><div><small>خرید اشتراک</small><b>{fa(stage+1)} از ۳</b></div><div className="intakeProgress">{[0,1,2].map(n=><i key={n} data-done={n<=stage}/>)}</div></div>
  {stage===0&&<>
    <h3>اطلاعات تحصیلی</h3>
    <fieldset><legend>پایه تحصیلی <small>الزامی</small></legend><div className="intakeChoices gradeChoice">{intakeGrades.map(g=><button type="button" aria-pressed={g===grade} key={g} disabled={busy} onClick={()=>{setGrade(g);sessionStorage.setItem("sampa.purchaseGrade",g);clear();}}>{g}{g===grade&&<CheckCircleIcon/>}</button>)}</div></fieldset>
    <fieldset><legend>رشته <small>الزامی</small></legend><div className="intakeChoices fieldChoice">{(Object.entries(fieldNames) as [StudyField,string][]).map(([k,v])=><button type="button" key={k} aria-pressed={field===k} disabled={busy} onClick={()=>{setField(k);setCapacityOK(false);sessionStorage.setItem("sampa.purchaseField",k);clear();}}>{k==="math"?"ریاضی‌فیزیک":k==="experimental"?"علوم تجربی":v}{field===k&&<CheckCircleIcon/>}</button>)}</div></fieldset>
    {capacityOK&&<p className="checkoutCapacityOK"><CheckCircleIcon/> ظرفیت مشاور متناسب با رشته موجود است.</p>}
    {!mode.buyerApproved&&<div className="purchaseEligibility"><h4>تأیید خریدار</h4>{(mode.buyerStatus==="declined"||mode.buyerStatus==="expired")&&<p role="status">تأیید قبلی معتبر نیست.</p>}<label>نوع خریدار<select value={buyer} disabled={busy||buyerPending} onChange={e=>setBuyer(e.target.value as typeof buyer)}><option value="">انتخاب کن</option><option value="self-adult">خریدار بالغ</option><option value="guardian">ولی قانونی</option></select></label><button type="button" disabled={busy||!buyer||buyerPending} onClick={()=>act(async()=>{verifyState(await api("purchase-v2/buyer/request",{buyerType:buyer}));setBuyerRequested(true);await onRefresh();})}>{buyerPending?"درخواست بررسی ثبت شد":"درخواست بررسی خریدار"}</button><button type="button" disabled={busy} onClick={refresh}>بررسی وضعیت تأیید</button></div>}
    <button className="primary intakeNext" type="button" disabled={busy||!field||!grade||!mode.buyerApproved} onClick={()=>act(async()=>{if(!field||!grade)return;const r=await api("purchase-v2/eligibility",{field});if(r?.field!==field||r.available!==true)throw Error("فعلاً مشاور دارای ظرفیت در این رشته موجود نیست.");setCapacityOK(true);setStage(1);})}>انتخاب طرح <AltArrowLeftIcon/></button>
  </>}
  {stage===1&&<>
    <h3>طرح مشاوره</h3>
    {!offers?<p role="status">دریافت تعرفه‌ها…</p>:!offers.length?<p>طرح فعالی در دسترس نیست.</p>:<div className="intakeOfferGrid">{offers.map(o=><button type="button" className="intakeOffer" key={o.tier} aria-pressed={tier===o.tier} disabled={busy} onClick={()=>{setTier(o.tier);sessionStorage.setItem("sampa.selectedOffer",o.tier);clear();}}><span className="intakeOfferTitle"><b>{tiers[o.tier]}</b>{tier===o.tier&&<CheckCircleIcon/>}</span><span className="intakeOfferPrice"><strong>{fa(o.firstMonth??o.amount)}</strong><small>تومان</small>{o.firstMonth&&<em>ماه اول</em>}</span>{o.firstMonth?<span className="intakeOfferOld">قیمت عادی <del>{fa(o.amount)}</del> تومان / ۳۰ روز</span>:<small>۳۰ روز</small>}</button>)}</div>}
    <a className="checkoutCompare" href="/plans.html" target="_blank" rel="noopener">مقایسه کامل طرح‌ها</a>
    <div className="intakeActions"><button type="button" aria-label="مرحله قبل" onClick={()=>{setStage(0);clear();}} disabled={busy}><AltArrowRightIcon/></button><button type="button" className="primary" disabled={busy||!tier||!field||!grade||!mode.buyerApproved||!capacityOK||!offers?.some(o=>o.tier===tier)} onClick={()=>act(async()=>{if(!tier||!field||!grade)return;const n=++sequence.current;const r=readPurchaseQuote(await api("purchase-v2/quote",{tier,field,grade,...(coupon.trim()?{code:coupon.trim().toUpperCase()}:{})}),tier,field,Date.now());if(r.quote.grade!==grade)throw Error("پایه سفارش معتبر نیست.");await verifyTermsContent(r.terms);if(n===sequence.current){setQuote(r);setNow(Date.now());setAccepted(false);setStage(2);}})}>ادامه خرید <AltArrowLeftIcon/></button></div>
  </>}
  {stage===2&&<>
    <h3>مرور سفارش</h3>
    <div className="intakeOrderSummary"><div><span>طرح</span><b>{tier&&tiers[tier]}</b></div><div><span>مدت اشتراک</span><b>۳۰ روز</b></div><div><span>پایه و رشته</span><b>{grade} {field&&fieldNames[field]}</b></div></div>
    {!couponOpen?<button className="checkoutCouponToggle" type="button" onClick={()=>setCouponOpen(true)}>کد تخفیف داری؟ <small>اختیاری</small><b>+</b></button>:<label className="checkoutCouponLabel">کد تخفیف <small>اختیاری</small><div className="checkoutCoupon"><input dir="ltr" value={coupon} maxLength={30} onChange={e=>{setCoupon(e.target.value);clear();}} placeholder="کد تخفیف"/><button type="button" disabled={busy||!tier||!field||!grade} onClick={()=>act(async()=>{if(!tier||!field||!grade)return;const r=readPurchaseQuote(await api("purchase-v2/quote",{tier,field,grade,...(coupon.trim()?{code:coupon.trim().toUpperCase()}:{})}),tier,field,Date.now());if(r.quote.grade!==grade)throw Error("پایه سفارش معتبر نیست.");await verifyTermsContent(r.terms);setQuote(r);setNow(Date.now());setAccepted(false);})}>اعمال</button></div></label>}
    {quote?<div className="intakeQuote"><small>مبلغ قابل پرداخت</small><strong>{fa(quote.quote.amountToman)} <span>تومان</span></strong>{quote.quote.coupon&&<small>کد تخفیف اعمال شد</small>}{!!quote.quote.vatToman&&<small>ارزش افزوده {quote.quote.vatAdded?"افزوده به پایه":"داخل قیمت"} · {fa(quote.quote.vatToman)} تومان</small>}</div>:<p role="status">مبلغ را بررسی کن.</p>}
    {quote&&<details className="checkoutTerms"><summary>شرایط استفاده، پرداخت و انصراف</summary><div tabIndex={0} role="region" aria-label="متن کامل شرایط خرید">{quote.terms.content}</div></details>}
    <label className="financeTerms"><input type="checkbox" checked={accepted} disabled={busy||!validQuote} onChange={e=>setAccepted(e.target.checked)}/><span>شرایط خرید را خوانده‌ام و می‌پذیرم.</span></label>
    {!validQuote&&<button type="button" disabled={busy||!tier||!field||!grade} onClick={()=>act(async()=>{if(!tier||!field||!grade)return;const r=readPurchaseQuote(await api("purchase-v2/quote",{tier,field,grade,...(coupon.trim()?{code:coupon.trim().toUpperCase()}:{})}),tier,field,Date.now());await verifyTermsContent(r.terms);setQuote(r);setNow(Date.now());setAccepted(false);})}>بررسی مبلغ</button>}
    <div className="intakeActions"><button type="button" aria-label="مرحله قبل" onClick={()=>{setStage(1);clear();}} disabled={busy}><AltArrowRightIcon/></button><button className="primary" type="button" disabled={busy||!accepted||!validQuote} onClick={()=>act(async()=>{if(!validQuote||!accepted||startOrder.current)return;startOrder.current=true;try{const q=quote.quote;const next=verifyState(await api("purchase-v2/checkout",{quoteId:q.id,displayedAmountToman:q.amountToman,termsVersion:q.termsVersion,termsDigest:q.termsDigest,confirmed:true}));if(next.view?.state!=="awaiting-payment"||!next.view.orderId)throw Error("سفارش ثبت‌شده قابل تأیید نیست.");const r=await api("purchase-v2/payment/request",{orderId:next.view.orderId});verifyState(r.state);if(r.url&&paymentLinkLive(r.linkExpiresAt)){location.assign(safePaymentUrl(r.url));return;}await onRefresh();}catch(e){await onRefresh().catch(()=>{});throw e;}finally{startOrder.current=false;}})}>پرداخت با زیبال <AltArrowLeftIcon/></button></div>
  </>}
 </section>)}
 {error&&<div role="alert" className="panel purchaseError"><p>{error}</p><button onClick={()=>{setAttempt(n=>n+1);void refresh();}} type="button">تلاش مجدد</button></div>}
 {!firstCheckout&&<section className="panel financeHistory" aria-label="سوابق مالی قبلی"><h3>سوابق مالی قبلی</h3>{previousReceipts.length===0&&<p>سفارش قبلی در فهرست نیست.</p>}{previousReceipts.map(o=><article key={o._id} className="financeReceipt"><div className="financeReceiptInfo"><small>{date(o.at)}</small><b>{o.kind==="upgrade"?"ارتقا به ":""}{tiers[o.tier]}</b><strong>{fa(o.amount)} تومان</strong><p>{o.paid?(o.until?"اعتبار تا "+date(o.until):"پرداخت ثبت شده"):"در انتظار پرداخت"}</p></div><div className="financeReceiptActions">{o.paid&&<span className="financePaid">{o.upgradeState==="review"?"پرداخت در انتظار بررسی":"پرداخت‌شده"}</span>}{o.paid&&<Invoice order={o}/>}</div></article>)}</section>}
 <a className="purchaseSupport" href="/about.html#direct-support">راهنمای پشتیبانی</a>
 </div>;
}
function RefundRequest({orderId,busy,run,refresh,verify}:{orderId:string;busy:boolean;run:(f:()=>Promise<void>)=>Promise<void>;refresh:()=>Promise<void>;verify:(v:unknown)=>unknown}){
 const [confirm,setConfirm]=useState(false);
 return <details className="purchaseRefund"><summary>انصراف پیش از شروع دوره</summary><p>این درخواست برای بررسی است؛ ثبت آن به معنی بازگشت وجه نیست.</p><label className="financeTerms"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>درخواست انصراف و بررسی استرداد دارم.</label><button type="button" disabled={busy||!confirm} onClick={()=>run(async()=>{verify(await api("purchase-v2/refund/request",{orderId}));await refresh();})}>ثبت درخواست استرداد</button></details>;
}
