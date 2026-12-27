import {useState} from "react";
import {CalendarIcon,CheckCircleIcon} from "@solar-icons/react/bold-duotone";
import {planRanks,selectedPlanChange,type PlanChangeProjection} from "../planChange";
import type {PlanKey} from "../planIdentity";
import {date,tiers} from "./adminData";
import {fa} from "./ui";

export function StudentPlanChange({plan,busy,onSave,onChoose}:{plan:PlanChangeProjection;busy:boolean;onSave:(tier:PlanKey|null)=>void;onChoose?:(tier:PlanKey)=>void}){
  const [expanded,setExpanded]=useState(false);
  const selected=selectedPlanChange(plan);
  return <section className="studentPlanChange panel" aria-label="تغییر و ارتقای طرح">
    <div className="planChangeHead">
      <span className="renewalIcon"><CalendarIcon aria-hidden="true"/></span>
      <div><h3>تغییر و ارتقای طرح</h3><small><CalendarIcon aria-hidden="true"/> {plan.state==="active"?"برای دورهٔ بعد از ":"پایان دوره: "}{date(new Date(plan.endsAt).toISOString())}</small></div>
      <button type="button" aria-expanded={expanded} disabled={busy} onClick={()=>setExpanded(!expanded)}>{expanded?"بستن":plan.selectedTier?"ویرایش انتخاب":"مشاهدهٔ طرح‌ها"}</button>
    </div>
    {selected&&<div className="planChangeSaved"><CheckCircleIcon aria-hidden="true"/><div><b>{tiers[selected.tier]} · {planRanks[selected.tier]>planRanks[plan.currentTier]?"ارتقا برای تمدید":"تغییر برای تمدید"}</b><small>تعرفهٔ امروز {fa(selected.amountToman)} تومان</small></div>{onChoose&&<button type="button" className="primary" disabled={busy} onClick={()=>onChoose(selected.tier)}>ادامهٔ خرید</button>}</div>}
    {plan.selectedTier&&!selected&&<p role="status">طرح انتخاب‌شده فعلاً در دسترس نیست؛ می‌توانی انتخابت را تغییر دهی.</p>}
    {expanded&&<>
      <p className="planChangeNote">انتخاب برای دورهٔ بعد است. اشتراک فعلی بدون تغییر می‌ماند؛ خرید و پرداخت کامل، پس از پایان دوره و با تأیید خودت انجام می‌شود.</p>
      <div className="planChangeOptions">{plan.options.map(o=><div key={o.tier} data-selected={o.tier===plan.selectedTier}>
        <div><b>{tiers[o.tier]}</b><span>{fa(o.periodDays)} روز · {fa(o.amountToman)} تومان</span></div>
        <button type="button" disabled={busy||o.tier===plan.selectedTier} aria-pressed={o.tier===plan.selectedTier} onClick={()=>onSave(o.tier)}>{o.tier===plan.selectedTier?"انتخاب‌شده":planRanks[o.tier]>planRanks[plan.currentTier]?"انتخاب ارتقا":"انتخاب تغییر"}</button>
      </div>)}</div>
      {plan.selectedTier&&<button type="button" className="planChangeCancel" disabled={busy} onClick={()=>onSave(null)}>حذف انتخاب دورهٔ بعد</button>}
    </>}
  </section>;
}
