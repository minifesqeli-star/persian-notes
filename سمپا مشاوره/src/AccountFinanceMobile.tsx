import {useStudentLayout} from "./StudentAdaptive";
import {useMobilePageBack} from "./MobilePageBack";
import {WalletIcon,CheckCircleIcon,CalendarIcon,AltArrowLeftIcon,ChatSquareIcon,ClockCircleIcon,DangerTriangleIcon,AltArrowRightIcon} from "@solar-icons/react/bold-duotone";
import {fa} from "./ui";
import {Invoice} from "./Invoice";
import {date,tiers,orderState,paymentReferences,type Order} from "./adminData";
import {useEffect,useRef,useState,type ReactNode} from "react";
import "./accountFinanceMobile.css";
const longDate=(n:number)=>new Date(n).toLocaleDateString("fa-IR",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Tehran"});

export function AccountFinanceSummary({state,name,endsAt,remaining,period,emptyArt=true}:{state:"active"|"expired"|"none";name:string;endsAt?:number;remaining?:number|null;period?:number;emptyArt?:boolean}){
 const known=typeof endsAt==="number"&&Number.isFinite(endsAt)&&endsAt>0;
 const ratio=typeof remaining==="number"&&typeof period==="number"&&period>0?Math.max(0,Math.min(100,100*remaining/period)):undefined;
 if(state==="none")return <div className="accountFinanceNoneHead"><h2 className="accountFinanceNone">{name||"بدون اشتراک فعال"}</h2>{emptyArt&&<img src="/finance-empty-subscription.webp" width={85} height={85} alt=""/>}</div>;
 if(state==="expired")return <div className="accountFinanceExpired"><span><CalendarIcon aria-hidden="true"/></span><h2>دوره به پایان رسید</h2>{name&&<small>{name}{known&&" · پایان "+longDate(endsAt!)}</small>}</div>;
 return <section className="accountFinanceSummary" aria-label="اشتراک من">
  <div className="accountFinanceSummaryTop"><small><WalletIcon aria-hidden="true"/> اشتراک من</small><span><CheckCircleIcon aria-hidden="true"/> فعال</span></div>
  <h2>{name}</h2>
  {remaining!=null&&known?<><div className="accountFinanceTime"><div><strong>{fa(remaining)}</strong><small>روز باقی‌مانده</small></div><div><small>پایان دوره</small><b>{longDate(endsAt!)}</b></div></div>{ratio!==undefined&&<div className="accountFinanceMeter" aria-label={fa(remaining)+" روز از "+fa(period!)+" روز باقی‌مانده"} role="meter" aria-valuemin={0} aria-valuemax={period} aria-valuenow={Math.min(period!,remaining)}><i style={{width:ratio+"%"}}/></div>}</>:<small>تاریخ پایان اشتراک مشخص نیست.</small>}
 </section>;
}
export function AccountFinanceHistory({orders}:{orders:Order[]}){
 const {desktop}=useStudentLayout();
 if(desktop&&orders.length)return <section className="accountFinanceHistory desktopSurface" aria-label="سوابق مالی"><div className="desktopCommand"><h2>سوابق مالی</h2><small>{fa(orders.length)} تراکنش</small></div><table className="desktopDataTable"><thead><tr><th>طرح و تاریخ</th><th>مبلغ (تومان)</th><th>وضعیت</th><th>رسید</th></tr></thead><tbody>{orders.map(o=>{const paid=o.paid&&o.paymentState!=="duplicate-review"&&o.upgradeState!=="review";return <tr key={o._id}><th scope="row"><b>{o.kind==="upgrade"?"ارتقا به ":""}{tiers[o.tier]}</b><small>{date(o.at)}</small>{o.paid&&o.until&&<small>اعتبار تا {date(o.until)}</small>}{paymentReferences(o).map(([label,value])=><small key={label}>{label} <bdi>{value}</bdi></small>)}</th><td><strong>{fa(o.amount)}</strong></td><td><span className="desktopStatus" data-state={paid?"done":"pending"}>{paid?o.paymentState==="complimentary"?"اشتراک رایگان":"پرداخت‌شده":orderState(o)}</span></td><td>{o.paid?<Invoice order={o} compact/>:"—"}</td></tr>})}</tbody></table></section>;
 return <section className="accountFinanceHistory" aria-label="سوابق مالی"><h3>سوابق مالی</h3><div className="accountFinanceReceipts">
 {!orders.length?<div className="accountFinanceEmpty"><p>هنوز تراکنشی ثبت نشده است.</p><img src="/finance-empty-history.webp" width={88} height={88} alt=""/></div>:orders.map(o=>{
 const paid=o.paid&&o.paymentState!=="duplicate-review"&&o.upgradeState!=="review";
 return <article className="receipt accountFinanceReceipt" key={o._id}>
  <div className="accountFinanceReceiptMain"><b>{o.kind==="upgrade"?"ارتقا به ":""}{tiers[o.tier]}</b><small>{date(o.at)}</small>{o.paid&&o.until&&<small>اعتبار تا {date(o.until)}</small>}{paymentReferences(o).map(([label,value])=><small key={label}>{label} <bdi>{value}</bdi></small>)}<span className="accountFinanceStatus" data-paid={paid}>{paid&&<CheckCircleIcon aria-hidden="true"/>}{paid?o.paymentState==="complimentary"?"اشتراک رایگان":"پرداخت‌شده":orderState(o)}</span></div>
  <div className="accountFinanceReceiptPrice"><strong>{fa(o.amount)}</strong><small>تومان</small></div>{o.paid&&<Invoice order={o} compact/>}
 </article>})}</div></section>;
}
export function AccountFinanceGroups({children}:{children:ReactNode}){return <div className="accountFinanceGroups">{children}</div>}
export function AccountFinanceSupport(){return <a className="accountFinanceSupport" href="/about.html#direct-support"><ChatSquareIcon aria-hidden="true"/> پشتیبانی</a>}
export function AccountFinanceCompare(){return <a className="accountFinanceCompare" href="/plans.html" target="_blank" rel="noopener">مقایسه طرح‌ها <AltArrowLeftIcon aria-hidden="true"/></a>}

export function AccountDetailHeading({title,back,disabled=false,priority=20}:{title:string;back?:()=>void;disabled?:boolean;priority?:number}){const heading=useRef<HTMLHeadingElement>(null);const sharedBack=useMobilePageBack(title,()=>back?.(),!!back,priority,disabled,"بازگشت به اشتراک");useEffect(()=>{heading.current?.focus({preventScroll:true})},[title]);return <div className={sharedBack?"sr-only":"accountDetailHeading"}>{back&&!sharedBack&&<button type="button" aria-label="بازگشت به اشتراک" disabled={disabled} onClick={back}><AltArrowRightIcon aria-hidden="true"/></button>}<h2 ref={heading} tabIndex={-1}>{title}</h2></div>}
export function AccountStatusHeading({title,kind="wait",children}:{title:string;kind?:"wait"|"error"|"ready";children?:ReactNode}){return <div className="accountStatusHeading" data-kind={kind}><span>{kind==="error"?<DangerTriangleIcon aria-hidden="true"/>:kind==="ready"?<WalletIcon aria-hidden="true"/>:<ClockCircleIcon aria-hidden="true"/>}</span><h2>{title}</h2>{children}</div>}
export function AccountFacts({rows}:{rows:[string,ReactNode][]}){return <div className="accountFacts">{rows.map(([k,v])=><div key={k}><small>{k}</small><b>{v}</b></div>)}</div>}
export function AccountOrderAmount({amount,tier,days,label="مبلغ سفارش"}:{amount?:number;tier:string;days?:number;label?:string}){return <div className="accountOrderAmount">{amount!==undefined&&<div><small>{label}</small><strong>{fa(amount)} <small>تومان</small></strong></div>}<small>{tier}{days&&" · "+fa(days)+" روز"}</small></div>}
export function AccountLinkClock({expiry}:{expiry:number}){const [now,setNow]=useState(Date.now);useEffect(()=>{const t=window.setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t)},[expiry]);const seconds=Math.max(0,Math.ceil((expiry-now)/1000));if(!seconds)return null;return <div className="accountLinkClock"><small>اعتبار لینک پرداخت</small><bdi>{String(Math.floor(seconds/60)).padStart(2,"0").replace(/\d/g,n=>"۰۱۲۳۴۵۶۷۸۹"[+n])}:{String(seconds%60).padStart(2,"0").replace(/\d/g,n=>"۰۱۲۳۴۵۶۷۸۹"[+n])}</bdi></div>}
export function AccountPlanChoices({rows,selected,onSelect,disabled=false}:{rows:{key:string;title:string;amount:number;hint:string}[];selected:string;onSelect:(key:string)=>void;disabled?:boolean}){return <div className="accountPlanChoices" role="group" aria-label="انتخاب طرح">{rows.map(o=><button type="button" key={o.key} aria-pressed={selected===o.key} disabled={disabled} onClick={()=>onSelect(o.key)}><span><b>{o.title}</b><small>{o.hint}</small></span><span><strong>{fa(o.amount)}</strong><small>تومان</small></span></button>)}</div>}
