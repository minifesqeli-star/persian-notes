import {AccountDetailHeading,AccountFacts,AccountPlanChoices} from "./AccountFinanceMobile";
import {useState} from "react";
import {CalendarIcon,CheckCircleIcon,AltArrowLeftIcon} from "@solar-icons/react/bold-duotone";
import {planRanks,selectedPlanChange,type PlanChangeProjection} from "../planChange";
import type {PlanKey} from "../planIdentity";
import {date,tiers} from "./adminData";
import {fa} from "./ui";

export function StudentPlanChange({plan,busy,onSave,onChoose,accountEntry=false,focused=false,onOpen,onBack}:{plan:PlanChangeProjection;busy:boolean;onSave:(tier:PlanKey|null)=>void;onChoose?:(tier:PlanKey)=>void;accountEntry?:boolean;focused?:boolean;onOpen?:()=>void;onBack?:()=>void}){
  const [expanded,setExpanded]=useState(false),[target,setTarget]=useState(plan.selectedTier||""),[editing,edit]=useState(false);
  const selected=selectedPlanChange(plan);
  const targetOption=plan.options.find(o=>o.tier===target);
  if(accountEntry&&focused)return <section className="accountFocused" aria-label="تغییر و ارتقای طرح">
   <AccountDetailHeading title="طرح دوره بعد" disabled={busy} back={onBack}/>
   {selected&&!editing?<><AccountFacts rows={[["انتخاب دوره بعد",tiers[selected.tier]],["تعرفه امروز",fa(selected.amountToman)+" تومان"],["پایان دوره فعلی",date(new Date(plan.endsAt).toISOString())]]}/><p className="accountNotice info">انتخاب ذخیره شد؛ پرداختی انجام نشده.</p><button className="primary" type="button" onClick={()=>edit(true)}>ویرایش انتخاب</button>{onChoose&&<button type="button" className="primary" disabled={busy} onClick={()=>onChoose(selected.tier)}>ادامه خرید</button>}<button type="button" className="planChangeCancel" disabled={busy} onClick={()=>{onSave(null);setTarget("");}}>حذف انتخاب دوره بعد</button></>:<>
    <AccountFacts rows={[["پایان دوره",date(new Date(plan.endsAt).toISOString())],["طرح فعلی",tiers[plan.currentTier]]]}/>
    {plan.selectedTier&&!selected&&<p role="status">طرح انتخاب‌شده فعلاً در دسترس نیست؛ می‌توانی انتخابت را تغییر دهی.</p>}
    <AccountPlanChoices rows={plan.options.map(o=>({key:o.tier,title:tiers[o.tier],amount:o.amountToman,hint:fa(o.periodDays)+" روز"}))} selected={target} disabled={busy} onSelect={key=>setTarget(key as PlanKey)}/>
    <p className="accountNotice info">این انتخاب برای تمدید است؛ اکنون پرداختی انجام نمی‌شود.</p><button type="button" className="primary" disabled={busy||!targetOption||targetOption.tier===plan.selectedTier} onClick={()=>{if(targetOption){onSave(targetOption.tier);edit(false)}}}>انتخاب برای دوره بعد</button>
   </>}
  </section>;
  return <section className={"studentPlanChange panel"+(accountEntry?" accountEntry":"")} aria-label="تغییر و ارتقای طرح">
    {accountEntry?<button className="accountEntryButton" disabled={busy} aria-expanded={expanded} onClick={()=>onOpen?onOpen():setExpanded(!expanded)}><span><CalendarIcon aria-hidden="true"/></span><span><b>طرح دوره بعد</b><small>انتخاب بدون پرداخت</small></span><AltArrowLeftIcon aria-hidden="true"/></button>:<div className="planChangeHead">
      <span className="renewalIcon"><CalendarIcon aria-hidden="true"/></span>
      <div><h3>تغییر و ارتقای طرح</h3><small><CalendarIcon aria-hidden="true"/> {plan.state==="active"?"برای دورهٔ بعد از ":"پایان دوره: "}{date(new Date(plan.endsAt).toISOString())}</small></div>
      <button type="button" aria-expanded={expanded} disabled={busy} onClick={()=>setExpanded(!expanded)}>{expanded?"بستن":plan.selectedTier?"ویرایش انتخاب":"مشاهدهٔ طرح‌ها"}</button>
    </div>}
    {selected&&<div className="planChangeSaved"><CheckCircleIcon aria-hidden="true"/><div><b>{tiers[selected.tier]} · {planRanks[selected.tier]>planRanks[plan.currentTier]?"ارتقا برای تمدید":"تغییر برای تمدید"}</b><small>تعرفهٔ امروز {fa(selected.amountToman)} تومان</small></div>{onChoose&&<button type="button" className="primary" disabled={busy} onClick={()=>onChoose(selected.tier)}>ادامهٔ خرید</button>}</div>}
    {plan.selectedTier&&!selected&&<p role="status">طرح انتخاب‌شده فعلاً در دسترس نیست؛ می‌توانی انتخابت را تغییر دهی.</p>}
    {expanded&&<>
      <div className="planChangeOptions">{plan.options.map(o=><div key={o.tier} data-selected={o.tier===plan.selectedTier}>
        <div><b>{tiers[o.tier]}</b><span>{fa(o.periodDays)} روز · {fa(o.amountToman)} تومان</span></div>
        <button type="button" disabled={busy||o.tier===plan.selectedTier} aria-pressed={o.tier===plan.selectedTier} onClick={()=>onSave(o.tier)}>{o.tier===plan.selectedTier?"انتخاب‌شده":planRanks[o.tier]>planRanks[plan.currentTier]?"انتخاب ارتقا":"انتخاب تغییر"}</button>
      </div>)}</div>
      {plan.selectedTier&&<button type="button" className="planChangeCancel" disabled={busy} onClick={()=>onSave(null)}>حذف انتخاب دورهٔ بعد</button>}
    </>}
  </section>;
}
