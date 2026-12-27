import type {PlanChangeOption} from "../planChange";
import type { RenewalDue } from "../subscriptionRenewal";
import { CalendarIcon, ClockCircleIcon } from "@solar-icons/react/bold-duotone";
import { date, tiers } from "./adminData";
import { fa } from "./ui";
export function RenewalNotice({due,onChoose,selectedPlan}:{due:RenewalDue;onChoose?:()=>void;selectedPlan?:PlanChangeOption}){
  if(!due||!(Object.hasOwn(tiers,due.tier))||!Number.isSafeInteger(due.dueAt)||!Number.isSafeInteger(due.amountToman)||due.amountToman<=0)return null;
  return <section className="renewalNotice" aria-label="سررسید تمدید">
    <span className="renewalIcon"><CalendarIcon aria-hidden="true"/></span>
    <div><h3>سررسید تمدید</h3><b>{tiers[selectedPlan?.tier||due.tier]} · {fa(selectedPlan?.periodDays??due.periodDays)} روز</b><small>سررسید: {date(new Date(due.dueAt).toISOString())}</small></div>
    <div className="renewalAmount">
      <strong>{fa(selectedPlan?.amountToman??due.amountToman)} تومان</strong>
      <small>{selectedPlan?"تعرفهٔ امروز؛ مبلغ نهایی در زمان خرید تأیید می‌شود.":due.priceChanged?"تعرفه تغییر کرده؛ مبلغ نهایی دوباره بررسی می‌شود.":"مبلغ در زمان خرید تأیید می‌شود."}</small>
      {due.status==="available"&&onChoose?<button type="button" className="primary" onClick={onChoose}>انتخاب طرح تمدید</button>:<span className="renewalState"><ClockCircleIcon aria-hidden="true"/> {due.status==="available"?"بررسی امکان تمدید":"پرداخت پس از پایان دوره"}</span>}
    </div>
  </section>;
}
