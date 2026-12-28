import type {PlanChangeOption} from "../planChange";
import type { RenewalDue } from "../subscriptionRenewal";
import { CalendarIcon, ClockCircleIcon, AltArrowLeftIcon } from "@solar-icons/react/bold-duotone";
import { date, tiers } from "./adminData";
import { fa } from "./ui";
export function RenewalNotice({due,onChoose,selectedPlan,accountEntry=false}:{due:RenewalDue;onChoose?:()=>void;selectedPlan?:PlanChangeOption;accountEntry?:boolean}){
  if(!due||!(Object.hasOwn(tiers,due.tier))||!Number.isSafeInteger(due.dueAt)||!Number.isSafeInteger(due.amountToman)||due.amountToman<=0)return null;
  return <section className={"renewalNotice"+(accountEntry?" accountRenewal":"")} aria-label="سررسید تمدید">
    <span className="renewalIcon"><CalendarIcon aria-hidden="true"/></span>
    <div><h3>{accountEntry&&due.status==="available"?"تمدید "+tiers[selectedPlan?.tier||due.tier]:"سررسید تمدید"}</h3>{!accountEntry&&<b>{tiers[selectedPlan?.tier||due.tier]} · {fa(selectedPlan?.periodDays??due.periodDays)} روز</b>}<small>{accountEntry?due.status==="available"?"دوره "+fa(selectedPlan?.periodDays??due.periodDays)+" روزه":new Date(due.dueAt).toLocaleDateString("fa-IR",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Tehran"})+" · "+fa(selectedPlan?.periodDays??due.periodDays)+" روز":"سررسید: "+date(new Date(due.dueAt).toISOString())}</small></div>
    <div className="renewalAmount">
      <strong>{fa(selectedPlan?.amountToman??due.amountToman)}{accountEntry?<small>تومان</small>:" تومان"}</strong>
      {!selectedPlan&&due.priceChanged&&<small>تعرفه تغییر کرده است.</small>}
      {due.status==="available"&&onChoose?<button type="button" className="primary" onClick={onChoose}>انتخاب طرح تمدید{accountEntry&&<AltArrowLeftIcon aria-hidden="true"/>}</button>:<span className="renewalState"><ClockCircleIcon aria-hidden="true"/> {due.status==="available"?"بررسی امکان تمدید":"پرداخت پس از پایان دوره"}</span>}
    </div>
  </section>;
}
