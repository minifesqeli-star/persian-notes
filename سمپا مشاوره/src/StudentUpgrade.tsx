import {AccountDetailHeading,AccountFacts,AccountOrderAmount,AccountPlanChoices,AccountStatusHeading,AccountFinanceSupport} from "./AccountFinanceMobile";
import {AltArrowLeftIcon,StarsIcon} from "@solar-icons/react/bold-duotone";
import {useState,useRef,useEffect} from "react";
import type {UpgradePending,UpgradeProjection,UpgradeQuote} from "../planUpgrade";
import {PaymentRecoveryLink,usePaymentLinkAlive} from "./PaymentRecoveryLink";
import {date,tiers} from "./adminData";
import {api,fa} from "./ui";

export function StudentUpgrade({projection,refresh,accountEntry=false,focused=false,onOpen,onBack}:{projection:UpgradeProjection;refresh:()=>Promise<void>;accountEntry?:boolean;focused?:boolean;onOpen?:()=>void;onBack?:()=>void}) {
 const [quote,setQuote]=useState<UpgradeQuote>(),[accepted,accept]=useState(false),[busy,wait]=useState(false),[status,setStatus]=useState(""),[issued,setIssued]=useState<UpgradePending>();
 const locked=useRef(false);const [expanded,expand]=useState(false);const [target,setTarget]=useState("");
 useEffect(()=>setIssued(undefined),[projection]);
 const pending=projection.pending||issued;
 const expiry=pending?.linkExpiresAt!==undefined?Math.min(pending.linkExpiresAt,pending.endsAt):undefined;
 const linkAlive=usePaymentLinkAlive(expiry);
 async function run(f:()=>Promise<void>){if(locked.current)return;locked.current=true;wait(true);setStatus("");try{await f()}catch(e){setStatus((e as Error).message);await refresh().catch(()=>{});}finally{wait(false);locked.current=false;}}
 const targetOption=projection.options.find(o=>o.tier===target);
 const getQuote=(tier:UpgradeProjection["options"][number]["tier"])=>void run(async()=>{const q=await api("billing/upgrade/quote",{cycleId:projection.cycleId,tier});setQuote(q);accept(false)});
 if(accountEntry&&focused)return <section className="accountFocused" aria-label="ارتقای فوری">
 {pending?<><AccountStatusHeading title={pending.state==="applied"?"ارتقا تأیید شد":pending.state==="review"?"ارتقا نیازمند بررسی":"در انتظار تأیید ارتقا"}/><AccountOrderAmount amount={pending.amount} tier={tiers[pending.from]+" ← "+tiers[pending.tier]} label="مبلغ ارتقا"/><p className="accountNotice info">{pending.state==="review"?"نتیجه پرداخت در حال بررسی است.":pending.state==="applied"?"اشتراک ارتقا یافت.":"اشتراک فعلی تا تأیید پرداخت تغییر نمی‌کند."}</p>{pending.url&&pending.state==="tracked"&&linkAlive&&<PaymentRecoveryLink url={pending.url} expiresAt={expiry}/>}{pending.state==="tracked"&&!linkAlive&&<p className="accountNotice">مهلت پرداخت پایان یافته است.</p>}{pending.canCheck&&<button type="button" className="primary" disabled={busy} onClick={()=>void run(async()=>{const r:UpgradePending=await api("billing/upgrade/check",{id:pending.id});setIssued(r.state==="applied"?undefined:r);if(r.state==="applied")setStatus("ارتقا تأیید شد.");await refresh()})}>استعلام پرداخت ارتقا</button>}<AccountFinanceSupport/></>:quote?<><AccountDetailHeading title="مرور ارتقا" priority={30} disabled={busy} back={()=>{setQuote(undefined);accept(false)}}/><AccountFacts rows={[["طرح فعلی",tiers[quote.from]],["طرح مقصد",tiers[quote.tier]],["تعرفه فعلی",fa(quote.sourcePrice)+" تومان"],["تعرفه مقصد",fa(quote.targetPrice)+" تومان"],["پایان دوره",date(new Date(quote.endsAt).toISOString())+" (بدون تغییر)"]]}/><div className="accountUpgradeTotal"><b>مبلغ نهایی</b><strong>{fa(quote.amount)} <small>تومان</small></strong>{!!quote.vat&&<small>ارزش افزوده در پرداخت {fa(quote.vat)} تومان</small>}</div><details><summary>شرایط ارتقا</summary><p>{quote.terms}</p></details><label className="financeTerms"><input type="checkbox" checked={accepted} onChange={e=>accept(e.target.checked)}/>شرایط ارتقا را خوانده‌ام و می‌پذیرم.</label><button type="button" className="primary" disabled={!accepted||busy} onClick={()=>void run(async()=>{if(!accepted)return;const r=await api("billing/upgrade/start",{quoteId:quote.id,amount:quote.amount,termsVersion:quote.termsVersion,termsDigest:quote.termsDigest,confirmed:true});setIssued(r);setQuote(undefined);accept(false);await refresh()})}>ثبت ارتقا و دریافت لینک</button></>:<><AccountDetailHeading title="ارتقای اشتراک" disabled={busy} back={onBack}/>{projection.unavailable?<p>ارتقای فوری فعلاً در دسترس نیست.</p>:<>{projection.from&&projection.endsAt&&<AccountFacts rows={[["طرح فعلی",tiers[projection.from]],["پایان دوره",date(new Date(projection.endsAt).toISOString())]]}/>}<h3>طرح مقصد</h3><AccountPlanChoices rows={projection.options.map(o=>({key:o.tier,title:tiers[o.tier],amount:o.amount,hint:"تفاوت قیمت"}))} selected={target} disabled={busy} onSelect={setTarget}/><button type="button" className="primary" disabled={!targetOption||busy} onClick={()=>targetOption&&getQuote(targetOption.tier)}>بررسی ارتقا</button></>}</>}
 {status&&<p role="status">{status}</p>}</section>;
 return <section className={"studentPlanChange panel"+(accountEntry&&!pending&&!quote?" accountEntry":"")} aria-label="ارتقای فوری">
  {accountEntry&&!pending&&!quote?<button className="accountEntryButton" aria-expanded={expanded} onClick={()=>onOpen?onOpen():expand(x=>!x)}><span><StarsIcon aria-hidden="true"/></span><span><b>ارتقای اشتراک</b><small>پرداخت تفاوت قیمت طرح</small></span><AltArrowLeftIcon aria-hidden="true"/></button>:<h3>ارتقای فوری طرح</h3>}
  {(!accountEntry||expanded||pending||quote)&&<>
  {projection.unavailable?<p>ارتقای فوری فعلاً در دسترس نیست.</p>:pending?<>
    <b>{tiers[pending.from]} ← {tiers[pending.tier]} · {fa(pending.amount)} تومان</b>
    <p role="status">{pending.state==="applied"?"ارتقا تأیید شد.":pending.state==="review"?"نتیجه پرداخت در حال بررسی است.":"در انتظار تأیید پرداخت"}</p>
    {pending.url&&pending.state==="tracked"&&linkAlive&&<PaymentRecoveryLink url={pending.url} expiresAt={expiry}/>}
    {pending.state==="tracked"&&!linkAlive&&<p role="status">مهلت پرداخت پایان یافته است.</p>}
    <a href="/about.html#direct-support">پشتیبانی پرداخت</a>
    {pending.canCheck&&<button type="button" disabled={busy} onClick={()=>void run(async()=>{const r:UpgradePending=await api("billing/upgrade/check",{id:pending.id});setIssued(r.state==="applied"?undefined:r);if(r.state==="applied")setStatus("ارتقا تأیید شد.");await refresh()})}>استعلام پرداخت ارتقا</button>}
  </>:!quote?<div className="planChangeOptions">{projection.options.map(o=><div key={o.tier}><div><b>{tiers[o.tier]}</b><span>مابه‌التفاوت {fa(o.amount)} تومان</span></div><button disabled={busy} onClick={()=>void run(async()=>{const q=await api("billing/upgrade/quote",{cycleId:projection.cycleId,tier:o.tier});setQuote(q);accept(false)})}>بررسی ارتقا</button></div>)}</div>:<>
    <b>{tiers[quote.from]} ← {tiers[quote.tier]}</b>
    <small>تعرفهٔ فعلی {fa(quote.sourcePrice)} · مقصد {fa(quote.targetPrice)} تومان</small>
    <strong>{fa(quote.amount)} تومان</strong>{!!quote.vat&&<small>ارزش افزوده در پرداخت {fa(quote.vat)} تومان</small>}
    <p>اعتبار بدون تغییر تا {date(new Date(quote.endsAt).toISOString())}</p>
    <p className="planChangeNote">{quote.terms}</p>
    <label className="financeTerms"><input type="checkbox" checked={accepted} onChange={e=>accept(e.target.checked)}/>شرایط ارتقا را خوانده‌ام و می‌پذیرم.</label>
    <div className="purchaseActions"><button type="button" className="primary" disabled={!accepted||busy} onClick={()=>void run(async()=>{if(!accepted)return;const r=await api("billing/upgrade/start",{quoteId:quote.id,amount:quote.amount,termsVersion:quote.termsVersion,termsDigest:quote.termsDigest,confirmed:true});setIssued(r);setQuote(undefined);accept(false);await refresh()})}>ثبت ارتقا و دریافت لینک</button><button type="button" disabled={busy} onClick={()=>{setQuote(undefined);accept(false)}}>انصراف</button></div>
  </>}
  {status&&<p role="status">{status}</p>}
  </>}
 </section>;
}
