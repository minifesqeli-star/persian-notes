import {useState} from "react";
import {directZibalLink} from "../paymentRecovery";
import "./paymentRecovery.css";

/** No browser storage: the customer can explicitly save this single-order
 * provider URL, including outside this origin. Never creates a new order. */
export function PaymentRecoveryLink({url}:{url:string}){
 const link=directZibalLink(url),[copied,setCopied]=useState(false);
 if(!link)return null;
 return <div className="paymentRecovery" aria-label="لینک مستقیم پرداخت">
  <div><b>لینک مستقیم زیبال</b><small>لینک همین سفارش را ذخیره کن. در زمان اختلال سایت، تا زمانی که لینک در زیبال معتبر باشد می‌توانی از آن استفاده کنی. اگر وجه کسر شده، دوباره پرداخت نکن.</small></div>
  <div className="paymentRecoveryActions"><a href={link} target="_blank" rel="noopener" referrerPolicy="strict-origin">باز کردن درگاه</a><button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(link);setCopied(true);}catch{setCopied(false);}}}>{copied?"کپی شد":"کپی لینک"}</button></div>
  <input aria-label="نشانی مستقیم درگاه برای ذخیره" readOnly dir="ltr" value={link} onFocus={e=>e.currentTarget.select()}/>
  <small role="status">ثبت نهایی و فعال شدن اشتراک پس از تأیید تراکنش در سمپا انجام می‌شود.</small>
 </div>;
}
