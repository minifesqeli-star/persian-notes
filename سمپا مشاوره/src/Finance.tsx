import {usePhoneLayout} from "./preferences";
import {AccountFinanceSummary,AccountFinanceGroups,AccountFinanceHistory,AccountFinanceSupport,AccountFinanceCompare,AccountStatusHeading,AccountOrderAmount,AccountLinkClock} from "./AccountFinanceMobile";
import {StudentUpgrade} from "./StudentUpgrade";
import type {UpgradeProjection} from "../planUpgrade";
import {selectedPlanChange,type PlanChangeProjection} from "../planChange";
import {StudentPlanChange} from "./StudentPlanChange";
import { planNameForLevel, orderMatchingLevel } from "../planIdentity";
import { decodeCheckoutQuote, type CheckoutQuote } from "./checkoutQuoteState";
import { Feedback } from "./Experience";
import {
  WalletIcon,
  CalendarIcon,
  CheckCircleIcon,
  RefreshIcon,
  ShieldCheckIcon,
  ClockCircleIcon,
  AltArrowLeftIcon,
} from "@solar-icons/react/bold-duotone";
import { Invoice } from "./Invoice";
import { useEffect, useRef, useState } from "react";
import { api, fa } from "./ui";
import {
  Offer,
  Order,
  date,
  Tier,
  orderState,
  tiers,
  paymentReferences,
} from "./adminData";

import "./checkout.css";
import { remainingDays, type RenewalDue, type SubscriptionSummary } from "../subscriptionRenewal";
import { RenewalNotice } from "./StudentRenewal";
import {PaymentRecoveryLink,usePaymentLinkAlive,useExpiredPaymentCheck} from "./PaymentRecoveryLink";
import {recoveryOrderLink,paymentLinkLive} from "../paymentRecovery";
import "./financeStudent.css";

type Pending = {
  id: string;
  tier: Tier;
  amount: number;
  days: number;
  state: string;
  canCheck: boolean;
  canResume: boolean;
  linkExpiresAt?:number;
};
type Account = {
  offers: (Offer & { firstMonth?: number | null })[];
  orders: Order[];
  level: number;
  on: boolean;
  provider: "zibal" | "signed" | null;
  eligibility: "ready" | "profile" | "coach" | "closed";
  pending?: Pending | null;
  subscription?: SubscriptionSummary|null;
  renewalDue?: RenewalDue|null;
  planChange?: PlanChangeProjection|null;
  upgrade?: UpgradeProjection|null;
};
type Quote = CheckoutQuote & { key:string };
const key = "sampa.selectedOffer";
const draftKey = "sampa.paymentDraft";

function readDraft(owner: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(draftKey) || "null");
    if (
      saved?.owner === owner &&
      saved.tier === sessionStorage.getItem(key) &&
      saved.installments === 1 &&
      typeof saved.coupon === "string"
    )
      return {
        installments: 1,
        coupon: saved.coupon.slice(0, 30) as string,
      };
  } catch {
    sessionStorage.removeItem(draftKey);
  }
  return { installments: 1, coupon: "" };
}

// AbortController is supported on older iPhones without AbortSignal.timeout.
async function paymentApi(path: string, data?: object, ms = 15000) {
  const request = new AbortController();
  const timer = window.setTimeout(() => request.abort(), ms);
  try {
    return await api(path, data, request.signal);
  } finally {
    window.clearTimeout(timer);
  }
}
const names: Tier[] = ["base", "smart", "all"];
const name = (tier: Tier) => tiers[tier];
const price = (amount: number) => fa(amount) + " تومان";
const blockers = {
  profile: "اول پرونده‌ات را تکمیل کن تا مشاور برایت تعیین شود.",
  closed: "پرونده بایگانی شده است. برای فعال‌سازی با پشتیبانی تماس بگیر.",
  coach: "درخواستت ثبت شده است. بعد از تخصیص مشاور می‌توانی پرداخت کنی.",
  ready: "",
};
export function Finance({
  openProfile,
  owner,
}: {
  openProfile?: () => void;
  owner: string;
}) {
  const phone=usePhoneLayout(),[detail,setDetail]=useState<"upgrade"|"next"|undefined>();
  const [draft] = useState(() => readDraft(owner));
  const [account, set] = useState<Account>(),
    [error, fail] = useState(""),
    [selection, select] = useState(() => sessionStorage.getItem(key) || ""),
    [coupon, code] = useState(draft.coupon),
    [accepted, agree] = useState(""),
    [busy, wait] = useState(false),
    [quote, setQuote] = useState<Quote>(),
    [quoteError, quoteFail] = useState(""),
    [attempt, retry] = useState(0),
    [returned, setReturn] = useState(() =>
      new URLSearchParams(location.search).get("payment"),
    );
  const [now,setNow]=useState(Date.now());
  const [recovery,setRecovery]=useState<ReturnType<typeof recoveryOrderLink>>();
  const requestId = useRef(0),
    locked = useRef(false);
  const pending = account?.pending;
  const linkAlive=usePaymentLinkAlive(pending?.linkExpiresAt);
  const canResume=!!pending?.canResume&&(account?.provider!=="zibal"&&pending.linkExpiresAt===undefined||linkAlive);
  const expired=!!pending&&pending.canCheck&&pending.linkExpiresAt!==undefined&&!linkAlive&&pending.state!=="starting";
  const [autoChecking,setAutoChecking]=useState(false);
  const offer = account?.offers.find((o) => o.tier === selection);
  const quoteKey = JSON.stringify([
    selection,
    coupon.trim(),
    1,
    attempt,
  ]);
  const current = quote?.key === quoteKey ? quote : undefined;
  const consent = current
    ? JSON.stringify([quoteKey, current.amount, current.days])
    : "";
  const cart = !!(offer && !account?.level && !pending&&!account?.upgrade?.pending);
  const allowed =
    account?.eligibility === "ready" && account.on && !account.level&&!pending&&!account.upgrade?.pending;
  async function refresh() {
    const id = ++requestId.current;
    try {
      const data: Account = await paymentApi("billing");
      if (id !== requestId.current) return;
      set(data);
      if(!data.pending&&!data.level&&(expired||pending&&data.orders.some(o=>o._id===pending.id&&(o.paymentState==="expired"||o.retryExpiredAt))||!account&&(data.orders[0]?.paymentState==="expired"||data.orders[0]?.retryExpiredAt&&!data.orders[0]?.paid&&data.orders[0]?.paymentState!=="failed"))){
        select("");code("");agree("");setQuote(undefined);quoteFail("");setReturn(null);fail("");
        sessionStorage.removeItem(key);sessionStorage.removeItem(draftKey);
      }else if(!data.pending&&!data.level&&returned==="pending")setReturn(null);
      setRecovery(link=>link&&data.pending?.id===link.orderId&&data.pending.canResume?link:undefined);
      if (
        data.level ||
        (selection && !data.offers.some((o) => o.tier === selection))
      ) {
        select("");
        sessionStorage.removeItem(key);
        sessionStorage.removeItem(draftKey);
        code("");
      }
    } catch (e) {
      if (id === requestId.current) fail((e as Error).message);
    }
  }
  useExpiredPaymentCheck(expired?pending?.id:undefined,async()=>{
    if(locked.current||!pending)return;
    locked.current=true;setAutoChecking(true);
    try{await refresh();}
    catch{/* retry the local refresh; no bank-dependent block */}finally{locked.current=false;setAutoChecking(false);}
  });
  useEffect(() => {
    if (returned) history.replaceState(history.state, "", "/#/panel");
    void refresh();
    const back = (e: PageTransitionEvent) => {
      if (e.persisted) {
        locked.current = false;
        wait(false);
        agree("");
        retry((n) => n + 1);
        void refresh();
      }
    };
    window.addEventListener("pageshow", back);
    return () => {
      requestId.current++;
      window.removeEventListener("pageshow", back);
    };
  }, []);
  useEffect(()=>{
    if(!account?.level)return;
    const tick=window.setInterval(()=>{setNow(Date.now());if(!document.hidden&&!locked.current)void refresh();},60_000);
    return ()=>window.clearInterval(tick);
  },[account?.level]);
  useEffect(() => {
    if (!pending) return;
    let count = 0;
    const timer = setInterval(() => {
      if (++count >= 72) clearInterval(timer);
      if (!document.hidden && !locked.current) void refresh();
    }, 5000);
    const visible=()=>{if(!document.hidden&&!locked.current)void refresh();};
    document.addEventListener("visibilitychange",visible);
    return () => {clearInterval(timer);document.removeEventListener("visibilitychange",visible);};
  }, [pending?.id]);
  useEffect(() => {
    if (selection && cart)
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({ owner, tier: selection, installments:1, coupon }),
      );
  }, [cart, selection, owner, coupon]);
  useEffect(() => {
    agree("");
    quoteFail("");
    setQuote(undefined);
    if (!cart) return;
    let active = true;
    const timer = window.setTimeout(
      () => {
        paymentApi(
          "billing/quote",
          { tier: selection, code: coupon.trim(), installments:1 },
          12000,
        )
          .then((q) => {
            if (active) setQuote({ ...decodeCheckoutQuote(q,{tier:selection,code:coupon.trim(),attempt}), key: quoteKey });
          })
          .catch((e) => {
            if (active) quoteFail(e.message);
          });
      },
      coupon ? 350 : 0,
    );
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [cart, quoteKey]);
  function choose(tier: string) {
    if (tier) sessionStorage.setItem(key, tier);
    else {
      sessionStorage.removeItem(key);
      sessionStorage.removeItem(draftKey);
      code("");
    }
    select(tier);
    agree("");
    fail("");
    setReturn(null);
  }
  async function saveChange(tier: Tier|null) {
    if(locked.current||!account?.planChange)return;
    const cycleId=account.planChange.cycleId;
    locked.current=true;wait(true);fail("");
    try{
      const data=await paymentApi("billing/plan-change",{cycleId,targetTier:tier});
      set(previous=>previous?{...previous,planChange:data.planChange}:previous);
      await refresh();
    }catch(e){fail((e as Error).message);await refresh();}
    finally{wait(false);locked.current=false;}
  }
  async function submit(action: "order" | "resume" | "recheck" | "refresh",keepLink=false) {
    if (locked.current) return;
    locked.current = true;
    wait(true);
    fail("");
    let leaving = false;
    try {
      if (action === "refresh") {
        retry((n) => n + 1);
        await refresh();
        return;
      }
      if (
        action === "order" &&
        (!allowed || !current || !consent || accepted !== consent)
      )
        return;
      if(action==="resume"&&!canResume){await refresh();return;}
      const result = await paymentApi(
        "billing/" + action,
        action === "order"
          ? {
              tier: selection,
              expectedAmount: current!.amount,expectedPolicy:current!.policy,
              expectedDays: current!.days,
              code: coupon.trim(),
              installments:1,
              acceptTerms: true,
              termsVersion: "2026-12-21-v2",
            }
          : { id: pending!.id, expectedAmount: pending!.amount },
        32000,
      );
      if (action === "recheck") {
        setReturn(result.status);
        await refresh();
        return;
      }
      if((account?.provider==="zibal"||result.linkExpiresAt!==undefined)&&!paymentLinkLive(result.linkExpiresAt)){await refresh();return;}
      if (
        typeof result.url !== "string" ||
        new URL(result.url).protocol !== "https:"
      )
        throw Error("لینک پرداخت معتبر نیست. وضعیت سفارش را بررسی کن.");
      // Send only the merchant origin for the bank's domain check. Other
      // external links retain the site's default no-referrer policy.
      const link = document.createElement("a");
      link.href = result.url;
      if (account?.provider === "zibal") {
        if (
          link.origin !== "https://gateway.zibal.ir" ||
          !/^\/start\/[1-9]\d*$/.test(link.pathname)
        )
          throw Error("لینک پرداخت زیبال معتبر نیست. وضعیت سفارش را بررسی کن.");
        link.referrerPolicy = "strict-origin";
      }
      if(keepLink){
        const issued=recoveryOrderLink(result.url,result.orderId,result.linkExpiresAt);
        if(!issued||account?.provider!=="zibal"||action==="resume"&&issued.orderId!==pending?.id)throw Error("لینک مستقیم این سفارش در دسترس نیست.");
        setRecovery(issued);
        await refresh();
        return;
      }
      link.click();
      leaving = true;
    } catch (e) {
      fail((e as Error).message);
      agree("");
      retry((n) => n + 1);
      await refresh();
    } finally {
      if (!leaving) {
        locked.current = false;
        wait(false);
      }
    }
  }
  if (!account)
    return error ? (
      <Feedback
        title="اطلاعات مالی در دسترس نیست"
        body={error}
        onClick={() => submit("refresh")}
      />
    ) : (
      <p role="status">دریافت اطلاعات…</p>
    );
  const active = orderMatchingLevel(account.orders, account.level, now);
  const endsAt = account.subscription===undefined?(active?.until?Date.parse(active.until):undefined):account.subscription?.endsAt;
  const daysLeft=endsAt===undefined?null:remainingDays(endsAt,now);
  const blocker =
    blockers[account.eligibility] ||
    (!account.on
      ? "پرداخت آنلاین فعلاً در دسترس نیست. سبد خریدت محفوظ است."
      : "");
  const accountActive=phone&&!!account.level&&!pending;
  const accountSelector=phone&&!account.level&&!pending&&!account.upgrade?.pending&&!blocker&&!error&&!recovery&&!returned;
  const accountExpired=accountSelector&&!!account.renewalDue&&account.renewalDue.status==="available";
  const accountPayment=phone&&!!pending;
  const accountBlocked=phone&&!account.level&&!pending&&!account.upgrade?.pending&&!recovery&&!!blocker&&!error;
  const planPresentation=accountSelector||accountBlocked;
  const accountPresentation=accountActive||planPresentation||accountPayment;
  const focus=accountActive?(account.upgrade?.pending?"upgrade":detail):undefined;
  const gatewayOff=accountBlocked&&account.eligibility==="ready"&&!account.on;
  const pendingTitle=pending?.state==="starting"?"در حال آماده‌سازی پرداخت":["checking","verifying"].includes(pending?.state||"")?"در انتظار تأیید بانک":expired?"مهلت لینک پایان یافت":"سفارش باز";
  const upgradeControl=account.upgrade&&<StudentUpgrade projection={account.upgrade} accountEntry={accountActive} focused={focus==="upgrade"} onOpen={()=>setDetail("upgrade")} onBack={()=>setDetail(undefined)} refresh={refresh}/>;
  const changeControl=!pending&&account.planChange&&<StudentPlanChange key={account.planChange.cycleId} plan={account.planChange} accountEntry={accountActive} focused={focus==="next"} onOpen={()=>setDetail("next")} onBack={()=>setDetail(undefined)} busy={busy} onSave={saveChange} onChoose={!account.level&&account.eligibility==="ready"&&account.on?choose:undefined}/>;
  return (
    <section className={"moneyPage legacyFinance"+(accountPresentation?" accountFinanceMobile":"")+(accountExpired&&!selection?" accountRenewalClosed":"")+(accountPayment?" accountPaymentMobile":"")} data-finance-focus={focus} aria-label="اشتراک من" aria-busy={busy}>
      {accountPayment?<AccountStatusHeading title={pendingTitle}/>:accountPresentation?<AccountFinanceSummary state={accountActive?"active":accountExpired?"expired":"none"} name={gatewayOff?"انتخاب طرح":accountExpired&&account.renewalDue?name(account.renewalDue.tier):planNameForLevel(account.level)} endsAt={accountExpired?account.renewalDue?.dueAt:endsAt} remaining={daysLeft} emptyArt={accountSelector&&!accountExpired} period={active?.until&&active.at?Math.ceil((Date.parse(active.until)-Date.parse(active.at))/86400000):undefined}/>:<div className="balance">
        <div>
          <small>اشتراک من</small>
          <h2>
            {planNameForLevel(account.level)}
          </h2>
          {account.level&&endsAt!==undefined&&daysLeft!==null ? (
            <div className="subscriptionTime"><span className="remainingDays"><strong>{fa(daysLeft)}</strong> روز باقی‌مانده</span><p><CalendarIcon /> اعتبار تا {date(new Date(endsAt).toISOString())}</p></div>
          ) : account.level ? (
            <p>تاریخ پایان اشتراک مشخص نیست.</p>
          ) : null}
        </div>
        <span className="financeBalanceIcon"><WalletIcon aria-hidden="true" /></span>
      </div>}
      <div className="purchaseBody">
        {!accountPayment&&recovery&&!account.level&&(!pending||pending.id===recovery.orderId&&canResume)&&<PaymentRecoveryLink key={recovery.orderId} url={recovery.url} expiresAt={recovery.expiresAt}/>}
        {error && (
          <div className="payNotice" role="alert">
            {error}{" "}
            <button disabled={busy} onClick={() => submit("refresh")}>
              بررسی دوباره
            </button>
          </div>
        )}
        {accountActive?<>{account.renewalDue&&<RenewalNotice accountEntry due={account.renewalDue} selectedPlan={selectedPlanChange(account.planChange)}/>}
        {(upgradeControl||changeControl)&&<AccountFinanceGroups>{upgradeControl}{changeControl}</AccountFinanceGroups>}</>:<>{upgradeControl}{changeControl}</>}
        {pending && (
          <section className="payPending" aria-live="polite">
            <h3>
              <ClockCircleIcon />
              {pending.state === "starting"
                ? "در حال آماده‌سازی پرداخت"
                : ["checking", "verifying"].includes(pending.state)
                  ? "در انتظار تأیید بانک"
                  : (account.provider==="zibal"||pending.linkExpiresAt!==undefined)&&!linkAlive?"مهلت پرداخت پایان یافته":"سفارش باز"}
            </h3>
            {accountPayment&&<><AccountOrderAmount amount={pending.amount} tier={name(pending.tier)} days={pending.days}/>{canResume&&pending.linkExpiresAt&&linkAlive&&<AccountLinkClock expiry={pending.linkExpiresAt}/>}</>}
            <div className="pendingSummary">
              <b>{name(pending.tier)} · {fa(pending.days)} روز</b>
              <strong>{price(pending.amount)}</strong>
            </div>
            <small>
              شناسهٔ پیگیری <bdi>{pending.id}</bdi>
            </small>
            {!pending.canCheck &&
              !canResume &&
              pending.state !== "starting" && (
                <p>برای بررسی سفارش قبلی، شناسهٔ پیگیری را به پشتیبانی بده.</p>
              )}
            {!accountPayment&&!expired&&returned === "pending" && (
              <p>هنوز پاسخ قطعی دریافت نشده است. همین صفحه به‌روز می‌شود.</p>
            )}

            <div className="row pendingActions">
              {canResume && (!accountPayment||!recovery) && (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => submit("resume")}
                >
                  ادامهٔ پرداخت <AltArrowLeftIcon />
                </button>
              )}
              {canResume&&account.provider==="zibal"&&recovery?.orderId!==pending.id&&<button disabled={busy} type="button" onClick={()=>submit("resume",true)}>دریافت لینک مستقیم</button>}
              <button
                disabled={busy||autoChecking}
                onClick={() => submit(pending.canCheck ? "recheck" : "refresh")}
              >
                <RefreshIcon />
                {busy||autoChecking
                  ? "در حال بررسی…"
                  : pending.canCheck
                    ? accountPayment?"بررسی وضعیت پرداخت":"استعلام از بانک"
                    : "به‌روزرسانی"}
              </button>
            </div>
            {accountPayment&&recovery&&pending.id===recovery.orderId&&canResume&&<PaymentRecoveryLink key={recovery.orderId} url={recovery.url} expiresAt={recovery.expiresAt}/>}
            {accountPayment&&!recovery&&pending.state!=="starting"&&<p className="accountNotice">اگر از حساب مبلغی کم شده، دوباره پرداخت نکن.</p>}
          </section>
        )}

        {!pending&&(account.upgrade?.pending ? null : account.level ? (
          accountActive?null:account.renewalDue?<RenewalNotice due={account.renewalDue} selectedPlan={selectedPlanChange(account.planChange)}/>:<p className="payNotice" role="status">
            <CheckCircleIcon />
            <span>اشتراک فعال است.</span>
          </p>
        ) : (
          <>
            {account.renewalDue&&<RenewalNotice accountEntry={accountExpired} due={account.renewalDue} selectedPlan={selectedPlanChange(account.planChange)} onChoose={()=>choose(selectedPlanChange(account.planChange)?.tier||account.renewalDue!.tier)}/>}
            {!pending&&returned && (
              <p className="payNotice" role="status">
                {returned==="review"?"پرداخت اضافه برای بررسی استرداد ثبت شد.": ["cancelled","failed"].includes(returned)
                  ? "پرداخت قبلی ناموفق بود. اکنون می‌توانی طرح را انتخاب و سفارش جدید ثبت کنی."
                  : "پرداخت تأییدشده‌ای برای اشتراک فعال پیدا نشد. اگر وجه کسر شده، پیش از تلاش دوباره سوابق مالی را بررسی کن."}
              </p>
            )}
            {account.orders.some(o=>(o.paymentState==="expired"||o.retryExpiredAt&&o.paymentState!=="failed")&&!o.paid)&&<p className="payNotice" role="status">اگر از حساب بانکی‌ات مبلغی کسر شده، قبل از پرداخت دوباره با پشتیبانی تماس بگیر.</p>}
            {accountBlocked?<><p className="accountNotice" role="status">{blocker}</p>{!gatewayOff&&<button type="button" className="primary accountFinanceContinue" disabled={busy} onClick={account.eligibility==="profile"&&openProfile?openProfile:()=>submit("refresh")}>{account.eligibility==="profile"&&openProfile?"تکمیل پرونده":"بررسی وضعیت"}</button>}</>:blocker && (
              <div className="payNotice" role="status">
                <span>{blocker}</span>
                {account.eligibility === "profile" && openProfile ? (
                  <button onClick={openProfile}>تکمیل پرونده</button>
                ) : (
                  <button disabled={busy} onClick={() => submit("refresh")}>
                    <RefreshIcon />
                    بررسی وضعیت
                  </button>
                )}
              </div>
            )}
            <section className={"payOffers"+(planPresentation?" accountFinanceOffers":"")} aria-label="انتخاب طرح">
              {names.map((t) => {
                const o = account.offers.find((x) => x.tier === t);
                return (
                  o && (
                    <button
                      key={t}
                      aria-pressed={t === selection}
                      aria-label={"انتخاب طرح " + name(t)}
                      disabled={busy}
                      onClick={() => choose(t)}
                    >
                      <b>
                        {name(t)}
                        {t === selection && <CheckCircleIcon />}
                      </b>
                      {planPresentation?<><span className="accountOfferNormal">{o.firstMonth?<><small>قیمت عادی</small><del>{price(o.amount)}</del></>:<small>{fa(o.days)} روز</small>}</span><span className="accountOfferPrice"><strong>{fa(o.firstMonth??o.amount)}</strong><small>تومان{o.firstMonth?" · ماه اول":""}</small></span></>:<><strong>{price(o.firstMonth ?? o.amount)}</strong><small>{o.firstMonth?"ماه اول · تمدید " + price(o.amount):fa(o.days) + " روز"}</small></>}
                    </button>
                  )
                );
              })}
            </section>
            {accountSelector&&!!account.offers.length&&<><AccountFinanceCompare/><button type="button" className="primary accountFinanceContinue" disabled={!offer||busy} onClick={()=>{const cart=document.querySelector<HTMLElement>(".payCart");cart?.scrollIntoView({block:"start"});cart?.querySelector("input")?.focus({preventScroll:true});}}>انتخاب طرح <AltArrowLeftIcon aria-hidden="true"/></button></>}
            {gatewayOff&&<button type="button" className="primary accountFinanceContinue" disabled={busy} onClick={()=>submit("refresh")}>بررسی وضعیت <RefreshIcon aria-hidden="true"/></button>}
            {!account.offers.length && <p>در حال حاضر طرح فعالی وجود ندارد.</p>}

            {offer && !pending && !accountBlocked && (
              <section className="payCart" aria-label="سبد خرید">
                <div className="payFields">
                  <h3>سبد خرید · {name(offer.tier)}</h3>
                  <input
                    aria-label="کد تخفیف (اختیاری)"
                    placeholder="کد تخفیف"
                    dir="ltr"
                    value={coupon}
                    maxLength={30}
                    disabled={busy}
                    onChange={(e) => {
                      code(e.target.value);
                      fail("");
                    }}
                  />
                  <button
                    className="ghost"
                    disabled={busy}
                    onClick={() => choose("")}
                  >
                    حذف طرح
                  </button>
                </div>
                <div className="payTotal" aria-live="polite">
                  {current ? (
                    <>
                      <span>
                        مبلغ قابل پرداخت · {fa(current.days)} روز
                        {current.discount > 0 &&
                          " · تخفیف " + fa(current.discount) + "٪"}
                      </span>
                      <strong>{price(current.amount)}</strong>{!!current.vat&&<small>ارزش افزوده · {price(current.vat)}</small>}
                    </>
                  ) : quoteError ? (
                    <>
                      <span role="alert">{quoteError}</span>
                      <button onClick={() => retry((n) => n + 1)}>
                        محاسبه دوباره
                      </button>
                    </>
                  ) : (
                    "در حال محاسبه…"
                  )}
                </div>
                <div className="payConfirm">
                  <label>
                    <input
                      type="checkbox"
                      checked={!!consent && accepted === consent}
                      disabled={!current || busy}
                      onChange={(e) => agree(e.target.checked ? consent : "")}
                    />
                    <span>
                      <a
                        href="/terms.html"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        شرایط استفاده و انصراف
                      </a>{" "}
                      را خوانده‌ام و می‌پذیرم.
                    </span>
                  </label>
                  <div className="payActions">
                    <button
                      type="button"
                      className="primary"
                      disabled={!allowed || !!recovery || busy || !current || !consent || accepted !== consent}
                      onClick={() => submit("order")}
                    >
                      <ShieldCheckIcon aria-hidden="true" />
                      {busy ? "در حال انتقال…" : "پرداخت"}
                    </button>
                    {account.provider === "zibal" && !recovery && (
                      <button
                        type="button"
                        disabled={!allowed || busy || !current || !consent || accepted !== consent}
                        onClick={() => submit("order", true)}
                      >
                        دریافت لینک مستقیم
                      </button>
                    )}
                  </div>
                </div>
              </section>
            )}
          </>
        ))}
        {accountPresentation?<>{(!accountPayment||account.orders.length>0)&&<AccountFinanceHistory orders={account.orders}/>}<AccountFinanceSupport/></>:<section className="payHistory" aria-label="سوابق مالی"><h3>سوابق مالی</h3>
        {!account.orders.length && <p>هنوز تراکنشی ثبت نشده است.</p>}
        {account.orders.map((o) => (
          <article key={o._id} className="receipt">
            <div className="receiptMain">
              <small>{date(o.at)}</small>
              <b>{o.kind==="upgrade"?"ارتقا به ":""}{name(o.tier)}</b>
              <strong>{price(o.amount)}</strong>
              {o.paid&&o.until&&<p>اعتبار تا {date(o.until)}</p>}
              {paymentReferences(o).map(([label, value]) => (
                <small key={label}>
                  {label} <bdi>{value}</bdi>
                </small>
              ))}
            </div>
            <div className="receiptActions"><span className="studentPaymentStatus" data-paid={o.paid&&o.paymentState!=="duplicate-review"}>{o.paid&&o.upgradeState!=="review"&&o.paymentState!=="duplicate-review"?"پرداخت‌شده":orderState(o)}</span>{o.paid && <Invoice order={o} />}</div>
          </article>
        ))}</section>}
      </div>
    </section>
  );
}
