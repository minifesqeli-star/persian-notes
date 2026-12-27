import {useEffect,useRef,useState} from "react";
import {directZibalLink,paymentLinkLive} from "../paymentRecovery";
import "./paymentRecovery.css";

/** No browser storage: the customer can explicitly save this single-order
 * provider URL, including outside this origin. Never creates a new order. */
export function usePaymentLinkAlive(expiresAt:unknown){
 const [,tick]=useState(0);
 useEffect(()=>{
  if(!paymentLinkLive(expiresAt))return;
  const refresh=()=>tick(n=>n+1),timer=window.setTimeout(refresh,Math.max(0,expiresAt-Date.now())),interval=window.setInterval(refresh,1000);
  window.addEventListener("pageshow",refresh);document.addEventListener("visibilitychange",refresh);
  return()=>{clearTimeout(timer);clearInterval(interval);window.removeEventListener("pageshow",refresh);document.removeEventListener("visibilitychange",refresh);};
 },[expiresAt]);
 return paymentLinkLive(expiresAt);
}
export function PaymentRecoveryLink({url,expiresAt}:{url:string;expiresAt?:number}){
 const link=directZibalLink(url),[copied,setCopied]=useState(false),alive=usePaymentLinkAlive(expiresAt);
 if(!link||!alive)return null;
 return <div className="paymentRecovery" aria-label="لینک مستقیم پرداخت">
  <div><b>لینک مستقیم زیبال</b><small>لینک همین سفارش را ذخیره کن. در زمان اختلال سایت، این لینک حداکثر پنج دقیقه از زمان صدور اعتبار دارد. اگر وجه کسر شده، دوباره پرداخت نکن.</small></div>
  <div className="paymentRecoveryActions"><a href={link} onClick={e=>{if(!paymentLinkLive(expiresAt))e.preventDefault();}} target="_blank" rel="noopener" referrerPolicy="strict-origin">باز کردن درگاه</a><button type="button" onClick={async()=>{if(!paymentLinkLive(expiresAt))return;try{await navigator.clipboard.writeText(link);setCopied(true);}catch{setCopied(false);}}}>{copied?"کپی شد":"کپی لینک"}</button></div>
  <input aria-label="نشانی مستقیم درگاه برای ذخیره" readOnly dir="ltr" value={link} onFocus={e=>e.currentTarget.select()}/>
  <small role="status">ثبت نهایی و فعال شدن اشتراک پس از تأیید تراکنش در سمپا انجام می‌شود.</small>
 </div>;
}

/** Check the existing order automatically, never request a new payment. A
 * bounded visible-page retry covers slow independent provider settlement. */
export function useExpiredPaymentCheck(key:string|undefined,run:()=>Promise<void>){
 const latest=useRef(run);latest.current=run;
 useEffect(()=>{
  if(!key)return;
  let stopped=false,attempts=0,timer:number;
  async function check(){
   if(stopped||attempts>=4)return;
   if(!document.hidden){attempts++;try{await latest.current();}catch{/* the explicit recheck remains available */}}
   if(!stopped&&attempts<4)timer=window.setTimeout(check,15_000);
  }
  void check();return()=>{stopped=true;clearTimeout(timer);};
 },[key]);
}
