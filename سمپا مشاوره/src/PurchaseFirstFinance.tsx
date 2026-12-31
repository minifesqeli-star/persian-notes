import {buyerAuthorityStatement} from "../buyerAuthority";
import {usePhoneLayout} from "./preferences";
import {useStudentLayout} from "./StudentAdaptive";
import {AccountFinanceSummary,AccountFinanceGroups,AccountFinanceHistory,AccountFinanceSupport,AccountDetailHeading,AccountFacts,AccountStatusHeading,AccountOrderAmount,AccountLinkClock} from "./AccountFinanceMobile";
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
 const layout=useStudentLayout(),phoneMode=usePhoneLayout(),phone=phoneMode||layout.student,[showAccountCheckout,setShowAccountCheckout]=useState(false),[detail,setDetail]=useState<"upgrade"|"next"|"refund"|undefined>();
 const linkAlive=usePaymentLinkAlive(view?.linkExpiresAt);
 const expired=state==="awaiting-payment"&&!!view?.orderId&&view.paymentRequestState!=="none"&&!linkAlive;
 const canRequest=view?.paymentRequestState==="none"||view?.paymentRequestState==="tracked"&&linkAlive;
 const retryable=["payment-expired","failed","cancelled"].includes(state);
 const eligible=["registered","payment-expired","failed","cancelled","refunded","expired","duplicate-review"].includes(state);
 const [retrySelection,setRetrySelection]=useState<string>();
 const retryChoice=retryable&&mode.newOrdersEnabled&&mode.newPurchaseAllowed&&retrySelection!==view?.orderId;
 const firstCheckout=(state==="registered"||retryable)&&mode.newOrdersEnabled&&mode.newPurchaseAllowed;
 const [offers,setOffers]=useState<Offer[]>(),[history,setHistory]=useState<(Order & {v2OrderId?:string})[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [renewalDue,setRenewalDue]=useState<RenewalDue|null>(null),[planChange,setPlanChange]=useState<PlanChangeProjection|null>(null),[upgrade,setUpgrade]=useState<UpgradeProjection|null>(null),[paidLevel,setPaidLevel]=useState(0);
 const [field,setField]=useState<StudyField| "">(()=>view?.field||(["experimental","math","humanities"].includes(sessionStorage.getItem("sampa.purchaseField")||"")?sessionStorage.getItem("sampa.purchaseField") as StudyField:""));
 const [grade,setGrade]=useState<IntakeGrade|"">(()=>view?.grade||(intakeGrades.includes(sessionStorage.getItem("sampa.purchaseGrade") as IntakeGrade)?sessionStorage.getItem("sampa.purchaseGrade") as IntakeGrade:""));
 const [stage,setStage]=useState(0),[coupon,setCoupon]=useState(""),[couponOpen,setCouponOpen]=useState(false),[capacityOK,setCapacityOK]=useState(false);
 const startOrder=useRef(false);
 const [tier,setTier]=useState<ServiceTier|"">(()=>{const s=sessionStorage.getItem("sampa.selectedOffer");return s==="base"||s==="smart"||s==="all"?s:"";});
 const [cancelConfirmed,confirmCancel]=useState(false),[autoChecking,setAutoChecking]=useState(false);
 const [recovery,setRecovery]=useState<ReturnType<typeof recoveryOrderLink>>();
 const [quote,setQuote]=useState<QuoteEnvelope>(),[accepted,setAccepted]=useState(false),[authority,setAuthority]=useState(false),[buyerRequested,setBuyerRequested]=useState(false),[attempt,setAttempt]=useState(0),[now,setNow]=useState(Date.now());
 const inFlight=useRef(false),sequence=useRef(0);
 useEffect(()=>{let active=true; api("billing").then(r=>{if(active){if(!Array.isArray(r?.offers))throw Error("تعرفه‌ها دریافت نشد.");setHistory(Array.isArray(r.orders)?r.orders:[]);setRenewalDue(r.renewalDue||null);setPlanChange(r.planChange||null);setUpgrade(r.upgrade||null);setPaidLevel(r.level||0);setOffers(r.offers.filter((o:Offer)=>o.enabled&&o.days===30&&Number.isSafeInteger(o.amount)&&o.amount>0&&["base","smart","all"].includes(o.tier)));}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[attempt,state,view?.orderId]);
 useEffect(()=>{if(!quote&&state!=="active")return;const timer=window.setInterval(()=>setNow(Date.now()),quote?1000:60_000);return()=>window.clearInterval(timer);},[quote,state]);
 useEffect(()=>{if(state!=="active")return;const timer=window.setInterval(()=>{if(!document.hidden)setAttempt(n=>n+1);},60_000);return()=>window.clearInterval(timer);},[state]);
 useEffect(()=>{if(state!=="awaiting-payment"||!view?.orderId||recovery&&recovery.orderId!==view.orderId||view.paymentRequestState&&["verified","review","verifying"].includes(view.paymentRequestState))setRecovery(undefined);},[state,view?.orderId,view?.paymentRequestState]);
 const clear=()=>{sequence.current++;setQuote(undefined);setAccepted(false);setAuthority(false);setError("");};
 const declaration=mode.buyerAuthorityMode==="self-declaration";
 useEffect(()=>{if(retryable){setStage(0);setCapacityOK(false);setRecovery(undefined);setRetrySelection(undefined);clear();}},[state,view?.orderId]);
 const buyerPending=mode.buyerStatus?mode.buyerStatus==="pending":buyerRequested;
 const daysLeft=state==="active"&&view?.endsAt?remainingDays(view.endsAt,now):null;
 const accountActive=phone&&state==="active",accountExpired=phone&&state==="expired"&&!showAccountCheckout&&mode.newOrdersEnabled&&mode.newPurchaseAllowed&&!upgrade?.pending;
 const accountPayment=phone&&state==="awaiting-payment";
 const accountRefund=phone&&state==="refund-pending";
 const accountConflict=phone&&state==="conflict";
 const refundForm=phone&&detail==="refund"&&(state==="profile-pending"||state==="advisor-pending");
 const focus=accountActive?(upgrade?.pending?"upgrade":detail==="upgrade"||detail==="next"?detail:undefined):undefined;
 const accountPresentation=accountActive||accountExpired||accountPayment||accountRefund||accountConflict||refundForm;
 const pendingTitle=view?.paymentRequestState==="none"?"سفارش آماده پرداخت":expired?"مهلت لینک پایان یافت":"در انتظار تأیید پرداخت";
 const currentReceipt=history.find(o=>o.v2OrderId===view?.orderId&&!!view?.orderId&&o.paid);
 const previousReceipts=history.filter(o=>o._id!==view?.orderId&&(!view?.orderId||o.v2OrderId!==view.orderId));
 const validQuote=quote&&quote.quote.tier===tier&&quote.quote.field===field&&quote.quote.grade===grade&&(quote.quote.coupon?.code||"")===coupon.trim().toUpperCase()&&quote.quote.expiresAt>Date.now()&&quote.quote.expiresAt>now;
 const act=async(fn:()=>Promise<void>)=>{if(inFlight.current)return;inFlight.current=true;setBusy(true);setError("");try{await fn();}catch(e){setError((e as Error).message);}finally{inFlight.current=false;setBusy(false);}};
 const refresh=()=>act(onRefresh);
 const refreshRef=useRef(onRefresh);refreshRef.current=onRefresh;
 useEffect(()=>{if(declaration||stage!==2||mode.buyerApproved||!buyerPending)return;const check=()=>{if(!document.hidden&&!inFlight.current)void refreshRef.current().catch(()=>{});};const timer=window.setInterval(check,15000);document.addEventListener("visibilitychange",check);return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",check);};},[declaration,stage,mode.buyerApproved,buyerPending]);
 const reboundPreview=useRef<string>();
 useEffect(()=>{
  if(declaration||stage!==2||!mode.buyerApproved||!quote||quote.checkoutReady!==false||!tier||!field||!grade||reboundPreview.current===quote.quote.id||busy)return;
  reboundPreview.current=quote.quote.id;const before=quote;
  void act(async()=>{const r=readPurchaseQuote(await api("purchase-v2/quote",{tier,field,grade,...(coupon.trim()?{code:coupon.trim().toUpperCase()}:{})}),tier,field,Date.now());await verifyTermsContent(r.terms);if(r.checkoutReady===false)throw Error("تأیید خرید هنوز در دسترس نیست.");setQuote(r);setNow(Date.now());if(r.quote.amountToman!==before.quote.amountToman||r.terms.contentDigest!==before.terms.contentDigest)setAccepted(false);setAuthority(false);});
 },[declaration,stage,mode.buyerApproved,quote,tier,field,grade,coupon,busy]);
 const verifyState=(r:unknown)=>{const next=readPurchaseMode(r);if(!next||next.mode!=="v2")throw Error("وضعیت سفارش قابل تأیید نیست. دوباره بررسی کن.");return next;};
 useExpiredPaymentCheck(state==="awaiting-payment"&&view?.orderId&&["requesting","tracked","review","verified","verifying"].includes(view.paymentRequestState||"")?view.orderId+":"+(expired?"expired":"active"):undefined,async()=>{if(inFlight.current||!view?.orderId)return;inFlight.current=true;setAutoChecking(true);try{verifyState(await api("purchase-v2/payment/check",{orderId:view.orderId}));await onRefresh();}catch{/* keep original order for manual recheck */}finally{inFlight.current=false;setAutoChecking(false);}});
 const requestDirect=()=>act(async()=>{const r=await api("purchase-v2/payment/request",{orderId:view?.orderId});const next=verifyState(r.state);const link=recoveryOrderLink(r.url,next.view?.orderId,r.linkExpiresAt);
 if(!link||link.orderId!==view?.orderId||next.view?.state!=="awaiting-payment"||next.view.paymentRequestState!=="tracked")throw Error("لینک مستقیم این سفارش در دسترس نیست؛ وضعیت را بررسی کن.");
 setRecovery(link);await onRefresh();});
 const paymentDirect=view&&(!accountPayment||canRequest)&&!(recovery?.orderId===view.orderId&&linkAlive)&&<button type="button" disabled={busy||!canRequest} onClick={requestDirect}>دریافت لینک مستقیم</button>;
 const chooseRenewal=(t:ServiceTier)=>{setTier(t);sessionStorage.setItem("sampa.selectedOffer",t);clear();if(accountExpired)setShowAccountCheckout(true);};
 const upgradeControl=upgrade&&<StudentUpgrade projection={upgrade} accountEntry={accountActive} focused={focus==="upgrade"} onOpen={()=>setDetail("upgrade")} onBack={()=>setDetail(undefined)} refresh={async()=>{await onRefresh();setAttempt(n=>n+1)}}/>;
 const planChangeControl=(state==="active"||state==="expired")&&planChange&&<StudentPlanChange key={planChange.cycleId} plan={planChange} accountEntry={accountActive} focused={focus==="next"} onOpen={()=>setDetail("next")} onBack={()=>setDetail(undefined)} busy={busy} onSave={targetTier=>void act(async()=>{const r=await api("billing/plan-change",{cycleId:planChange.cycleId,targetTier});setPlanChange(r.planChange||null);setAttempt(n=>n+1);})} onChoose={state==="expired"&&mode.newOrdersEnabled&&mode.newPurchaseAllowed?chooseRenewal:undefined}/>;
 const renewalControl=renewalDue&&(state==="active"||state==="expired")&&<RenewalNotice due={renewalDue} accountEntry={accountPresentation} selectedPlan={selectedPlanChange(planChange)} onChoose={state==="expired"&&mode.newOrdersEnabled&&mode.newPurchaseAllowed?()=>chooseRenewal(selectedPlanChange(planChange)?.tier||renewalDue.tier):undefined}/>;
 return <div className={"stack moneyPage purchaseFirstFinance"+(accountPresentation?" accountFinanceMobile":"")+(accountPayment?" accountPaymentMobile":"")} data-finance-focus={focus}>
 {refundForm?<AccountDetailHeading title="درخواست انصراف" disabled={busy} back={()=>setDetail(undefined)}/>:accountPayment?<AccountStatusHeading title={pendingTitle} kind={view?.paymentRequestState==="none"?"ready":"wait"}/>:accountRefund?<AccountStatusHeading title="استرداد در حال بررسی"/>:accountConflict?<AccountStatusHeading title="نیازمند بررسی" kind="error"><p>وضعیت اشتراک قابل تأیید نیست.</p></AccountStatusHeading>:accountPresentation?<AccountFinanceSummary state={accountActive?"active":"expired"} name={view?.tier?(accountActive&&paidLevel?planNameForLevel(paidLevel):tiers[view.tier]):""} endsAt={view?.endsAt} remaining={daysLeft} period={30}/>:!firstCheckout&&<><PageIntro icon={WalletIcon} title="اشتراک من" hint=""/>
 <div className="balance"><div><small>{state==="active"?"طرح فعال":"وضعیت اشتراک"}</small><h2>{state==="active"&&view?.tier?paidLevel?planNameForLevel(paidLevel):tiers[view.tier]:state==="profile-pending"||state==="advisor-pending"?view?.complimentary?"اشتراک رایگان ثبت شد":"پرداخت تأیید شد":state==="awaiting-payment"?(expired?"مهلت پرداخت پایان یافته":"در انتظار تأیید پرداخت"):state==="expired"?"پایان دوره":state==="conflict"?"نیازمند بررسی":state==="refund-pending"?"استرداد در حال بررسی":state==="refunded"?"استرداد تأیید شد":"بدون اشتراک فعال"}</h2>
 {state==="active"&&view?.endsAt&&daysLeft!==null?<div className="subscriptionTime"><span className="remainingDays"><strong>{fa(daysLeft)}</strong> روز باقی‌مانده</span><p><CalendarIcon/> اعتبار تا {date(new Date(view.endsAt).toISOString())}</p></div>:null}</div><span className="financeBalanceIcon"><WalletIcon aria-hidden="true"/></span></div></>}
 {!!mode.duplicatePayments?.length&&<section className="panel" role="status"><b>پرداخت تکراری ثبت شد</b><p>{fa(mode.duplicatePayments.reduce((sum,row)=>sum+row.amountToman,0))} تومان در انتظار بررسی استرداد.</p><a href="/about.html#direct-support">پیگیری استرداد</a></section>}
 {accountActive?<>{renewalControl}{(upgradeControl||planChangeControl)&&<AccountFinanceGroups>{upgradeControl}{planChangeControl}</AccountFinanceGroups>}</>:<>{upgradeControl}{planChangeControl}{renewalControl}</>}
 {accountExpired&&!renewalControl&&<button type="button" className="primary accountFinanceContinue" onClick={()=>setShowAccountCheckout(true)}>انتخاب طرح تمدید</button>}
 {accountConflict?<button type="button" className="primary accountFinanceContinue" disabled={busy} onClick={refresh}>تلاش مجدد</button>:state==="conflict"&&<Feedback title="وضعیت اشتراک نیاز به بررسی دارد" body="تا تأیید وضعیت، خرید جدید یا فعال‌سازی پرونده ممکن نیست." onClick={refresh}/>}
 {view?.tier&&view.orderId&&!eligible&&!accountActive&&<section className="panel purchaseOrder" aria-label="وضعیت سفارش"><div className="purchaseOrderHeader"><h3>{tiers[view.tier]}</h3>{view.field&&<span>{fieldNames[view.field]}</span>}</div>{(accountPayment||accountRefund)&&<AccountOrderAmount amount={view.amountToman} tier={tiers[view.tier]} days={30} label={accountRefund?"مبلغ پرداخت‌شده":"مبلغ سفارش"}/>}
 {(accountPayment&&linkAlive&&view.linkExpiresAt)&&<AccountLinkClock expiry={view.linkExpiresAt}/>}
 {!accountPayment&&!accountRefund&&!refundForm&&view.amountToman!==undefined&&<b>{fa(view.amountToman)} تومان</b>}
 {state==="awaiting-payment"&&<>{expired&&<p role="status">{autoChecking?(accountPayment?"در حال بررسی پرداخت…":"در حال استعلام خودکار از بانک…"):"نتیجه پرداخت از زیبال دریافت می‌شود."}</p>}<div className="purchaseActions">{(!accountPayment||canRequest)&&<button type="button" className="primary" disabled={busy||!canRequest} onClick={()=>act(async()=>{const r=await api("purchase-v2/payment/request",{orderId:view.orderId});const checked=verifyState(r.state);if(checked.view?.state==="awaiting-payment"&&checked.view.orderId===view.orderId&&r.url&&paymentLinkLive(r.linkExpiresAt)){location.assign(safePaymentUrl(r.url));return;}await onRefresh();})}>{accountPayment&&view.paymentRequestState!=="none"?"ادامه پرداخت":"پرداخت"}</button>}{accountPayment&&paymentDirect}<button type="button" disabled={busy||autoChecking} onClick={()=>act(async()=>{verifyState(await api("purchase-v2/payment/check",{orderId:view.orderId}));await onRefresh();})}>بررسی دوباره</button>{!accountPayment&&paymentDirect}</div>{recovery?.orderId===view.orderId&&linkAlive&&view.paymentRequestState==="tracked"&&<PaymentRecoveryLink key={view.orderId} url={recovery.url} expiresAt={recovery.expiresAt}/>}{view.paymentRequestState==="none"&&<details className="purchaseRefund"><summary>لغو سفارش ثبت‌شده</summary><label className="financeTerms"><input type="checkbox" checked={cancelConfirmed} onChange={e=>confirmCancel(e.target.checked)}/>لغو سفارش بدون درخواست پرداخت را تأیید می‌کنم.</label><button type="button" disabled={busy||!cancelConfirmed} onClick={()=>act(async()=>{verifyState(await api("purchase-v2/payment/cancel",{orderId:view.orderId}));confirmCancel(false);await onRefresh();})}>لغو سفارش</button></details>}</>}
 {(state==="profile-pending"||state==="advisor-pending")&&<>{!refundForm&&<><p>دوره هنوز شروع نشده است.</p><button type="button" className="primary" onClick={()=>go("پرونده")}>{state==="profile-pending"?"تکمیل پرونده":"انتخاب مشاور"}</button></>}<RefundRequest orderId={view.orderId} busy={busy} run={act} refresh={onRefresh} verify={verifyState} focused={refundForm} mobile={phone} tier={tiers[view.tier]} amount={view.amountToman} complimentary={view.complimentary} onOpen={()=>setDetail("refund")}/></>}
 {state==="refund-pending"&&<p role="status">{accountRefund?"هنوز وجه برگشت داده نشده است.":"نتیجهٔ درخواست استرداد را از پشتیبانی پیگیری کن؛ پرداخت برگشت داده‌شده تلقی نمی‌شود."}</p>}
 {state==="active"&&<><button type="button" className="primary" onClick={()=>go("خانه")}>ورود به پنل مشاوره</button>{currentReceipt&&<Invoice order={currentReceipt}/>}</>}
 </section>}
 {retryChoice&&view?.orderId&&<section className="panel intakeCheckout" aria-label="شروع دوباره خرید">
  <AccountStatusHeading title={state==="failed"?"پرداخت ناموفق":state==="cancelled"?"پرداخت لغو شد":"مهلت پرداخت گذشت"}/>
  <div className="purchaseActions">
    {view.tier&&view.grade&&view.field&&<button type="button" className="primary" disabled={busy} onClick={()=>act(async()=>{
      const f=view.field!,g=view.grade!,t=view.tier!;const availability=await api("purchase-v2/eligibility",{field:f});if(availability?.field!==f||availability.available!==true)throw Error("فعلاً مشاور دارای ظرفیت در این رشته موجود نیست.");
      const r=readPurchaseQuote(await api("purchase-v2/quote",{tier:t,field:f,grade:g,...(coupon.trim()?{code:coupon.trim().toUpperCase()}:{})}),t,f,Date.now());
      await verifyTermsContent(r.terms);setField(f);setGrade(g);setTier(t);setQuote(r);setNow(Date.now());setAccepted(false);setAuthority(false);setCapacityOK(true);setStage(2);setRetrySelection(view.orderId);
    })}>ادامه خرید</button>}
    <button type="button" disabled={busy} onClick={()=>act(async()=>{clear();setCapacityOK(false);setRetrySelection(view.orderId);setStage(0);
      if(view.field&&view.grade){
        setField(view.field);setGrade(view.grade);
        const r=await api("purchase-v2/eligibility",{field:view.field});
        if(r?.field===view.field&&r.available===true){setCapacityOK(true);setStage(1);}
      }
    })}>تغییر طرح</button>
  </div>
 </section>}
 {!accountExpired&&(eligible||expired)&&!retryChoice&&!upgrade?.pending&&!(accountPayment&&expired&&!mode.newPurchaseAllowed)&&((!mode.newOrdersEnabled||!mode.newPurchaseAllowed)?<Feedback title="ثبت سفارش جدید فعلاً در دسترس نیست" body="وضعیت خریدهای قبلی محفوظ است." onClick={refresh}/>:<section className="panel intakeCheckout" aria-label="خرید اشتراک">
  <div className="intakeHeader"><div><small>خرید اشتراک</small><b>{fa(stage+1)} از ۳</b></div><div className="intakeProgress">{[0,1,2].map(n=><i key={n} data-done={n<=stage}/>)}</div></div>
  {stage===0&&<>
    <h3>اطلاعات تحصیلی</h3>
    <fieldset><legend>پایه تحصیلی <small>الزامی</small></legend><div className="intakeChoices gradeChoice">{intakeGrades.map(g=><button type="button" aria-pressed={g===grade} key={g} disabled={busy} onClick={()=>{setGrade(g);sessionStorage.setItem("sampa.purchaseGrade",g);clear();}}>{g}{g===grade&&<CheckCircleIcon/>}</button>)}</div></fieldset>
    <fieldset><legend>رشته <small>الزامی</small></legend><div className="intakeChoices fieldChoice">{(Object.entries(fieldNames) as [StudyField,string][]).map(([k,v])=><button type="button" key={k} aria-pressed={field===k} disabled={busy} onClick={()=>{setField(k);setCapacityOK(false);sessionStorage.setItem("sampa.purchaseField",k);clear();}}>{k==="math"?"ریاضی‌فیزیک":k==="experimental"?"علوم تجربی":v}{field===k&&<CheckCircleIcon/>}</button>)}</div></fieldset>
    {capacityOK&&<p className="checkoutCapacityOK"><CheckCircleIcon/> ظرفیت مشاور متناسب با رشته موجود است.</p>}

    <button className="primary intakeNext" type="button" disabled={busy||!field||!grade} onClick={()=>act(async()=>{if(!field||!grade)return;const r=await api("purchase-v2/eligibility",{field});if(r?.field!==field||r.available!==true)throw Error("فعلاً مشاور دارای ظرفیت در این رشته موجود نیست.");setCapacityOK(true);setStage(1);})}>انتخاب طرح <AltArrowLeftIcon/></button>
  </>}
  {stage===1&&<>
    <h3>طرح مشاوره</h3>
    {!offers?<p role="status">دریافت تعرفه‌ها…</p>:!offers.length?<p>طرح فعالی در دسترس نیست.</p>:<div className="intakeOfferGrid">{offers.map(o=><button type="button" className="intakeOffer" key={o.tier} aria-pressed={tier===o.tier} disabled={busy} onClick={()=>{setTier(o.tier);sessionStorage.setItem("sampa.selectedOffer",o.tier);clear();}}><span className="intakeOfferTitle"><b>{tiers[o.tier]}</b>{tier===o.tier&&<CheckCircleIcon/>}</span><span className="intakeOfferPrice"><strong>{fa(o.firstMonth??o.amount)}</strong><small>تومان</small>{o.firstMonth&&<em>ماه اول</em>}</span>{o.firstMonth?<span className="intakeOfferOld">قیمت عادی <del>{fa(o.amount)}</del> تومان / ۳۰ روز</span>:<small>۳۰ روز</small>}</button>)}</div>}
    <a className="checkoutCompare" href="/plans.html" target="_blank" rel="noopener">مقایسه کامل طرح‌ها</a>
    <div className="intakeActions"><button type="button" aria-label="مرحله قبل" onClick={()=>{setStage(0);clear();}} disabled={busy}><AltArrowRightIcon/></button><button type="button" className="primary" disabled={busy||!tier||!field||!grade||!capacityOK||!offers?.some(o=>o.tier===tier)} onClick={()=>act(async()=>{if(!tier||!field||!grade)return;const n=++sequence.current;const r=readPurchaseQuote(await api("purchase-v2/quote",{tier,field,grade,...(coupon.trim()?{code:coupon.trim().toUpperCase()}:{})}),tier,field,Date.now());if(r.quote.grade!==grade)throw Error("پایه سفارش معتبر نیست.");await verifyTermsContent(r.terms);if(n===sequence.current){setQuote(r);setNow(Date.now());setAccepted(false);setAuthority(false);setStage(2);}})}>ادامه خرید <AltArrowLeftIcon/></button></div>
  </>}
  {stage===2&&<>
    <h3>مرور سفارش</h3>
    <div className="intakeOrderSummary"><div><span>طرح</span><b>{tier&&tiers[tier]}</b></div><div><span>مدت اشتراک</span><b>۳۰ روز</b></div><div><span>پایه و رشته</span><b>{grade} {field&&fieldNames[field]}</b></div></div>
    {!couponOpen?<button className="checkoutCouponToggle" type="button" onClick={()=>setCouponOpen(true)}>کد تخفیف داری؟ <small>اختیاری</small><b>+</b></button>:<label className="checkoutCouponLabel">کد تخفیف <small>اختیاری</small><div className="checkoutCoupon"><input dir="ltr" value={coupon} maxLength={30} onChange={e=>{setCoupon(e.target.value);clear();}} placeholder="کد تخفیف"/><button type="button" disabled={busy||!tier||!field||!grade} onClick={()=>act(async()=>{if(!tier||!field||!grade)return;const r=readPurchaseQuote(await api("purchase-v2/quote",{tier,field,grade,...(coupon.trim()?{code:coupon.trim().toUpperCase()}:{})}),tier,field,Date.now());if(r.quote.grade!==grade)throw Error("پایه سفارش معتبر نیست.");await verifyTermsContent(r.terms);setQuote(r);setNow(Date.now());setAccepted(false);setAuthority(false);})}>اعمال</button></div></label>}
    {quote?<div className="intakeQuote"><small>مبلغ قابل پرداخت</small><strong>{fa(quote.quote.amountToman)} <span>تومان</span></strong>{quote.quote.coupon&&<small>کد تخفیف اعمال شد</small>}{!!quote.quote.vatToman&&<small>ارزش افزوده {quote.quote.vatAdded?"افزوده به پایه":"داخل قیمت"} · {fa(quote.quote.vatToman)} تومان</small>}</div>:<p role="status">مبلغ را بررسی کن.</p>}
    {quote&&<details className="checkoutTerms"><summary>شرایط استفاده، پرداخت و انصراف</summary><div tabIndex={0} role="region" aria-label="متن کامل شرایط خرید">{quote.terms.content.split(/(https:\/\/trustseal\.enamad\.ir\/\?id=9400097&Code=jPnd9ovlThYBfBO2PrDAn176w64iVfCD)/).map((part,i)=>part==="https://trustseal.enamad.ir/?id=9400097&Code=jPnd9ovlThYBfBO2PrDAn176w64iVfCD"?<a key={i} href={part} target="_blank" rel="noopener" referrerPolicy="origin">مشاهدهٔ نشان اعتماد</a>:part)}</div></details>}
    <label className="financeTerms"><input type="checkbox" checked={accepted} disabled={busy||!validQuote} onChange={e=>setAccepted(e.target.checked)}/><span>شرایط خرید را خوانده‌ام و می‌پذیرم.</span></label>
    {declaration&&<label className="financeTerms"><input type="checkbox" checked={authority} disabled={busy||!validQuote} onChange={e=>setAuthority(e.target.checked)}/><span>{buyerAuthorityStatement}</span></label>}
    {(!validQuote||(declaration||mode.buyerApproved)&&quote?.checkoutReady===false)&&<button type="button" disabled={busy||!tier||!field||!grade} onClick={()=>act(async()=>{if(!tier||!field||!grade)return;const r=readPurchaseQuote(await api("purchase-v2/quote",{tier,field,grade,...(coupon.trim()?{code:coupon.trim().toUpperCase()}:{})}),tier,field,Date.now());await verifyTermsContent(r.terms);setQuote(r);setNow(Date.now());setAccepted(false);setAuthority(false);})}>بررسی مبلغ</button>}
    {!declaration&&!mode.buyerApproved&&buyerPending&&<p role="status">در انتظار تأیید خرید. <button type="button" className="ghost" onClick={refresh} disabled={busy}>به‌روزرسانی</button></p>}
    <div className="intakeActions"><button type="button" aria-label="مرحله قبل" onClick={()=>{setStage(1);clear();}} disabled={busy}><AltArrowRightIcon/></button>{!declaration&&!mode.buyerApproved?<button className="primary" type="button" disabled={busy||!accepted||!validQuote||buyerPending} onClick={()=>act(async()=>{verifyState(await api("purchase-v2/buyer/request",{}));setBuyerRequested(true);await onRefresh();})}>{buyerPending?"در انتظار تأیید خرید":"ثبت درخواست خرید"}</button>:<button className="primary" type="button" disabled={busy||!accepted||!validQuote||quote?.checkoutReady===false||declaration&&!authority} onClick={()=>act(async()=>{if(!(declaration?authority:mode.buyerApproved)||!validQuote||!accepted||quote.checkoutReady===false||startOrder.current)return;startOrder.current=true;try{const q=quote.quote;const next=verifyState(await api("purchase-v2/checkout",{quoteId:q.id,displayedAmountToman:q.amountToman,termsVersion:q.termsVersion,termsDigest:q.termsDigest,confirmed:true,...(declaration?{buyerAuthorityConfirmed:true}:{})}));if(q.complimentary===true){if(next.view?.state!=="profile-pending"||!next.view.complimentary||!next.view.orderId)throw Error("ثبت اشتراک رایگان قابل تأیید نیست.");setCoupon("");await onRefresh();go("پرونده");return;}if(next.view?.state!=="awaiting-payment"||!next.view.orderId)throw Error("سفارش ثبت‌شده قابل تأیید نیست.");const r=await api("purchase-v2/payment/request",{orderId:next.view.orderId});const checked=verifyState(r.state);if(checked.view?.state==="awaiting-payment"&&checked.view.orderId===next.view.orderId&&r.url&&paymentLinkLive(r.linkExpiresAt)){location.assign(safePaymentUrl(r.url));return;}await onRefresh();}catch(e){await onRefresh().catch(()=>{});throw e;}finally{startOrder.current=false;}})}>{quote?.quote.complimentary?"ثبت اشتراک رایگان":"پرداخت با زیبال"} <AltArrowLeftIcon/></button>}</div>
  </>}
 </section>)}
 {error&&<div role="alert" className="panel purchaseError"><p>{error}</p><button onClick={()=>{setAttempt(n=>n+1);void refresh();}} type="button">تلاش مجدد</button></div>}
 {accountPresentation?<>{(!accountPayment&&!refundForm&&!accountRefund&&!accountConflict||previousReceipts.length>0)&&<AccountFinanceHistory orders={currentReceipt?[currentReceipt,...previousReceipts]:previousReceipts}/>}</>:!firstCheckout&&<section className="panel financeHistory" aria-label="سوابق مالی قبلی"><h3>سوابق مالی قبلی</h3>{previousReceipts.length===0&&<p>سفارش قبلی در فهرست نیست.</p>}{previousReceipts.map(o=><article key={o._id} className="financeReceipt"><div className="financeReceiptInfo"><small>{date(o.at)}</small><b>{o.kind==="upgrade"?"ارتقا به ":""}{tiers[o.tier]}</b><strong>{fa(o.amount)} تومان</strong><p>{o.paid?(o.until?"اعتبار تا "+date(o.until):"پرداخت ثبت شده"):"در انتظار پرداخت"}</p></div><div className="financeReceiptActions">{o.paid&&<span className="financePaid">{o.upgradeState==="review"?"پرداخت در انتظار بررسی":o.paymentState==="complimentary"?"اشتراک رایگان":"پرداخت‌شده"}</span>}{o.paid&&<Invoice order={o}/>}</div></article>)}</section>}
 {accountPresentation?<AccountFinanceSupport/>:<a className="purchaseSupport" href="/about.html#direct-support">راهنمای پشتیبانی</a>}
 </div>;
}
function RefundRequest({orderId,busy,run,refresh,verify,focused,mobile,tier,amount,complimentary,onOpen}:{orderId:string;busy:boolean;run:(f:()=>Promise<void>)=>Promise<void>;refresh:()=>Promise<void>;verify:(v:unknown)=>unknown;focused?:boolean;mobile?:boolean;tier?:string;amount?:number;complimentary?:boolean;onOpen?:()=>void}){
 const [confirm,setConfirm]=useState(false);
 if(mobile&&!focused)return <button type="button" className="purchaseRefund" onClick={onOpen}>انصراف پیش از شروع دوره</button>;
 if(focused)return <div className="accountFocused"><AccountFacts rows={[["طرح",tier],...(amount!==undefined?[["مبلغ پرداخت‌شده",fa(amount)+" تومان"]] as [string,string][]:[])]}/><p className="accountNotice">{complimentary?"با انصراف، اشتراک رایگان لغو می‌شود؛ کد دوباره قابل استفاده نیست.":"ثبت درخواست به معنی بازگشت وجه نیست."}</p><label className="financeTerms"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>{complimentary?"انصراف از اشتراک رایگان را تأیید می‌کنم.":"درخواست انصراف و بررسی استرداد دارم."}</label><button type="button" className="primary" disabled={busy||!confirm} onClick={()=>run(async()=>{verify(await api("purchase-v2/refund/request",{orderId}));await refresh();})}>{complimentary?"لغو اشتراک رایگان":"ثبت درخواست استرداد"}</button></div>;
 return <details className="purchaseRefund"><summary>انصراف پیش از شروع دوره</summary><p>{complimentary?"اشتراک رایگان لغو می‌شود و کد مصرف‌شده بازنمی‌گردد.":"این درخواست برای بررسی است؛ ثبت آن به معنی بازگشت وجه نیست."}</p><label className="financeTerms"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>{complimentary?"انصراف از اشتراک رایگان را تأیید می‌کنم.":"درخواست انصراف و بررسی استرداد دارم."}</label><button type="button" disabled={busy||!confirm} onClick={()=>run(async()=>{verify(await api("purchase-v2/refund/request",{orderId}));await refresh();})}>{complimentary?"لغو اشتراک رایگان":"ثبت درخواست استرداد"}</button></details>;
}
