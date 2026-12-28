import {useMemo,useState} from "react";
import {createPilot,awardPilotActivity,pilotSummary,type PilotPolicy,type PilotEvidence} from "../economy/scmActivityPilot";
import {rates} from "../economy/rates";
import {micro,supply} from "../economy/math";
import {fa} from "./ui";
const whole=(v:bigint)=>{const a=v/micro,b=v%micro;return a.toString()+(b?"."+b.toString().padStart(6,"0").replace(/0+$/,""):"");};
function microAmount(value:string){
 const normalized=value.trim().replace(/[۰-۹]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).replace("٫",".");
 if(!/^\d{1,5}(?:\.\d{1,6})?$/.test(normalized))throw Error("عدد سکه را با حداکثر شش رقم اعشار وارد کن.");
 const [a,b=""]=normalized.split("."),result=BigInt(a)*micro+BigInt(b.padEnd(6,"0"));
 if(result<=0n||result>supply)throw Error("مقدار باید مثبت و در محدوده عرضه باشد.");
 return result;
}
const approvedUnits=rates.filter(r=>r.unit!=="pending");
const errors:Record<string,string>={PILOT_BUDGET_EXHAUSTED:"سهمیه دوره یا مانده تخصیص‌نیافته کافی نیست.",PILOT_REFERENCE_CONFLICT:"این مرجع قبلاً با اطلاعات دیگری ثبت شده؛ تخصیص انجام نشد.",PILOT_ACTIVITY_NOT_APPROVED:"تعداد یا واحد فعالیت مطابق سیاست نمونه نیست.",PILOT_PERIOD_POLICY_CHANGED:"سیاست دوره پس از تخصیص تغییر نکردنی است؛ برای شبیه‌سازی تازه ابتدا بازنشانی کن."};
export function SCMActivityPilotPanel(){
 const [state,setState]=useState(createPilot),[budget,setBudget]=useState("10"),
   [code,setCode]=useState("C04"),[ruleRates,setRuleRates]=useState<Record<string,string>>({}),[quantity,setQuantity]=useState("1"),
   [member,setMember]=useState("fixture_coach_a"),[reference,setReference]=useState("fixture_activity_1"),
   [notice,show]=useState(""),[policy,setPolicy]=useState<PilotPolicy>();
 const source=approvedUnits.find(x=>x.code===code)!;
 const summary=useMemo(()=>pilotSummary(state),[state]);
 const locked=state.awards.length>0;
 const configured=approvedUnits.filter(r=>ruleRates[r.code]?.trim());
 const rate=ruleRates[code]||"";
 function allocate(){
  show("");
  try{
   const nextPolicy=policy||{mode:"synthetic" as const,id:"fixture_policy",period:"fixture_period",ownerDecision:"fixture_owner",independentDecision:"fixture_approval",budget:microAmount(budget),
    rules:configured.map(r=>({code:r.code,microScmPerUnit:microAmount(ruleRates[r.code]),maxQuantity:r.unit==="item"?1:100}))};
   const evidence:PilotEvidence={reference,member,code,quantity:Number(quantity),period:nextPolicy.period,policyId:nextPolicy.id,reviewedBy:"fixture_reviewer",originator:"fixture_origin"};
   const next=awardPilotActivity(state,nextPolicy,evidence);
   setPolicy(nextPolicy);setState(next);
   show(next===state?"این شناسه قبلاً دقیقاً ثبت شده بود؛ مانده تغییر نکرد.":"تخصیص نمونه ثبت شد؛ هیچ کیف پول واقعی تغییر نکرد.");
  }catch(e){const code=e instanceof Error?e.message:"";show(errors[code]||code||"ورودی نمونه معتبر نیست.");}
 }
 function reset(){setState(createPilot());setPolicy(undefined);setRuleRates({});setBudget("10");setQuantity("1");setReference("fixture_activity_1");show("شبیه‌سازی پاک شد، عرضه ثابت است.");}
 return <div className="scm-pilot stack">
  <div className="panel stack">
   <h2>شبیه‌ساز تخصیص SCM بر اساس فعالیت</h2>
   <p>صرفاً داده مصنوعی. نرخ‌نامه CP، قیمت یا نرخ تبدیل SCM نیست. نرخ مستقیم SCM را جداگانه وارد کن.</p>
   <div className="scm-pilot-stats">
    <div><small>عرضه ثابت</small><strong>{fa(10000)} SCM</strong></div>
    <div><small>مانده تخصیص‌نیافته</small><strong>{whole(BigInt(summary.unallocatedMicroScm))} SCM</strong></div>
    <div><small>تخصیص نمونه</small><strong>{whole(BigInt(summary.distributedMicroScm))} SCM</strong></div>
    <div><small>قیمت تومان</small><strong>تعیین نشده</strong></div>
   </div>
  </div>
  <div className="panel stack">
   <h3>سیاست نمونه دوره</h3>
   <label>سهمیه حداکثر تخصیص (SCM)<input inputMode="decimal" dir="ltr" value={budget} disabled={locked} onChange={e=>setBudget(e.target.value)}/></label>
   <label>فعالیت دارای واحد مشخص<select value={code} onChange={e=>setCode(e.target.value)}>
    {(locked?configured:approvedUnits).map(r=><option key={r.code} value={r.code}>{r.code} · {r.title}</option>)}
   </select></label>
   <p>امتیاز مرجع: {source.cp} CP · واحد: {source.unit==="item"?"مورد":source.unit==="hour"?"ساعت":"سؤال"}. {rates.length-approvedUnits.length} فعالیت با واحد تعیین‌نشده در این شبیه‌ساز قابل تخصیص نیستند.</p>
   <label>نرخ صریح نمونه SCM برای هر واحد<input dir="ltr" inputMode="decimal" placeholder="مقدار را خودت تعیین کن" value={rate} disabled={locked} onChange={e=>setRuleRates(v=>({...v,[code]:e.target.value}))}/></label>
   {configured.length>0&&<div>{configured.map(r=><p key={r.code}>{r.code} · {r.title}: {ruleRates[r.code]} SCM</p>)}</div>}
   {locked?<small>سیاست پس از اولین تخصیص نمونه ثابت است. برای تغییر نرخ، شبیه‌سازی تازه بساز.</small>:<small>می‌توانی پیش از اولین تخصیص، برای چند فعالیت نرخ نمونه تعیین کنی و بین آن‌ها جابه‌جا شوی.</small>}
  </div>
  <div className="panel stack">
   <h3>فعالیت تأییدشدهٔ نمونه</h3>
   <label>عضو نمونه<select value={member} onChange={e=>setMember(e.target.value)}><option value="fixture_coach_a">مشاور نمونه اول</option><option value="fixture_coach_b">مشاور نمونه دوم</option></select></label>
   <label>شناسه یکتا<input dir="ltr" value={reference} onChange={e=>setReference(e.target.value)}/></label>
   <label>تعداد واحد<input dir="ltr" type="number" min={1} max={source.unit==="item"?1:100} value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
   <small>در این محیط، نقش‌های ثبت و تأیید صرفاً نمونه مستقل هستند؛ مدرک واقعی دریافت نمی‌شود.</small>
   <div className="row"><button className="primary" onClick={allocate}>شبیه‌سازی تخصیص</button><button onClick={reset}>بازنشانی نمونه</button></div>
   {notice&&<p role="status">{notice}</p>}
  </div>
  <div className="panel stack">
   <h3>کیف پول‌های نمونه</h3>
   {Object.entries(summary.wallets).length===0?<p>هنوز تخصیصی انجام نشده است.</p>:Object.entries(summary.wallets).map(([m,v])=><div key={m} className="row split"><b>{m==="fixture_coach_a"?"مشاور نمونه اول":"مشاور نمونه دوم"}</b><span>{whole(BigInt(v))} SCM</span></div>)}
   <h4>سوابق نمونه · {fa(state.awards.length)} رخداد</h4>
   {state.awards.map(a=><div key={a.reference} className="scm-pilot-row"><bdi>{a.reference}</bdi><span>{a.code} · {whole(a.microScm)} SCM</span></div>)}
   <small>قیمت، جبران خدمات، مالکیت ذخیره و قرارداد واقعی باید جداگانه تصویب شوند.</small>
  </div>
 </div>;
}
