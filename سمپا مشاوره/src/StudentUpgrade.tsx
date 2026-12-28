import {useState,useRef,useEffect} from "react";
import type {UpgradePending,UpgradeProjection,UpgradeQuote} from "../planUpgrade";
import {PaymentRecoveryLink,usePaymentLinkAlive} from "./PaymentRecoveryLink";
import {date,tiers} from "./adminData";
import {api,fa} from "./ui";

export function StudentUpgrade({projection,refresh}:{projection:UpgradeProjection;refresh:()=>Promise<void>}) {
 const [quote,setQuote]=useState<UpgradeQuote>(),[accepted,accept]=useState(false),[busy,wait]=useState(false),[status,setStatus]=useState(""),[issued,setIssued]=useState<UpgradePending>();
 const locked=useRef(false);
 useEffect(()=>setIssued(undefined),[projection]);
 const pending=projection.pending||issued;
 const expiry=pending?.linkExpiresAt!==undefined?Math.min(pending.linkExpiresAt,pending.endsAt):undefined;
 const linkAlive=usePaymentLinkAlive(expiry);
 async function run(f:()=>Promise<void>){if(locked.current)return;locked.current=true;wait(true);setStatus("");try{await f()}catch(e){setStatus((e as Error).message);await refresh().catch(()=>{});}finally{wait(false);locked.current=false;}}
 return <section className="studentPlanChange panel" aria-label="ارتقای فوری">
  <h3>ارتقای فوری طرح</h3>
  {projection.unavailable?<p>درگاه امن ارتقا فعلاً آماده نیست. انتخاب طرح برای تمدید همچنان در دسترس است.</p>:pending?<>
    <b>{tiers[pending.from]} ← {tiers[pending.tier]} · {fa(pending.amount)} تومان</b>
    <p role="status">{pending.state==="applied"?"ارتقا تأیید شد.":pending.state==="review"?"تراکنش نیازمند بررسی پشتیبانی است؛ دوباره پرداخت نکن.":"در انتظار تأیید مستقل پرداخت"}</p>
    {pending.url&&pending.state==="tracked"&&linkAlive&&<PaymentRecoveryLink url={pending.url} expiresAt={expiry}/>}
    {pending.state==="tracked"&&!linkAlive&&<p role="status">اعتبار لینک ارتقا پایان یافته؛ وضعیت همان تراکنش را بررسی کن.</p>}
    <small>اگر پرداخت لغو شد، لینک منقضی شد یا وجه کسر شد، برای تعیین تکلیف همین سفارش از <a href="/about.html#direct-support">پشتیبانی</a> کمک بگیر.</small>
    {pending.canCheck&&<button type="button" disabled={busy} onClick={()=>void run(async()=>{const r:UpgradePending=await api("billing/upgrade/check",{id:pending.id});setIssued(r.state==="applied"?undefined:r);if(r.state==="applied")setStatus("ارتقا تأیید شد.");await refresh()})}>استعلام پرداخت ارتقا</button>}
  </>:!quote?<div className="planChangeOptions">{projection.options.map(o=><div key={o.tier}><div><b>{tiers[o.tier]}</b><span>مابه‌التفاوت {fa(o.amount)} تومان</span></div><button disabled={busy} onClick={()=>void run(async()=>{const q=await api("billing/upgrade/quote",{cycleId:projection.cycleId,tier:o.tier});setQuote(q);accept(false)})}>بررسی ارتقا</button></div>)}</div>:<>
    <b>{tiers[quote.from]} ← {tiers[quote.tier]}</b>
    <small>تعرفهٔ فعلی {fa(quote.sourcePrice)} · مقصد {fa(quote.targetPrice)} تومان</small>
    <strong>{fa(quote.amount)} تومان پرداخت یکجا</strong>{!!quote.vat&&<small>ارزش افزوده در پرداخت {fa(quote.vat)} تومان</small>}
    <p>اعتبار بدون تغییر تا {date(new Date(quote.endsAt).toISOString())}</p>
    <p className="planChangeNote">{quote.terms}</p>
    <label className="financeTerms"><input type="checkbox" checked={accepted} onChange={e=>accept(e.target.checked)}/>شرایط ارتقا را خوانده‌ام و می‌پذیرم.</label>
    <div className="purchaseActions"><button type="button" className="primary" disabled={!accepted||busy} onClick={()=>void run(async()=>{if(!accepted)return;const r=await api("billing/upgrade/start",{quoteId:quote.id,amount:quote.amount,termsVersion:quote.termsVersion,termsDigest:quote.termsDigest,confirmed:true});setIssued(r);setQuote(undefined);accept(false);await refresh()})}>ثبت ارتقا و دریافت لینک</button><button type="button" disabled={busy} onClick={()=>{setQuote(undefined);accept(false)}}>انصراف</button></div>
  </>}
  {status&&<p role="status">{status}</p>}
 </section>;
}
