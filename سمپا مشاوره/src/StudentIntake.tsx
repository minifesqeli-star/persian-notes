import {useEffect,useRef,useState} from "react";
import {AltArrowLeftIcon,AltArrowRightIcon,CheckCircleIcon,CheckReadIcon,ClockCircleIcon,CalendarDateIcon,Book2Icon,UserRoundedIcon,AddCircleIcon,TrashBinTrashIcon} from "@solar-icons/react/bold-duotone";
import {api,fa} from "./ui";
import {readPurchaseMode,type PurchaseView} from "./purchaseFirstState";
import {emptyIntake,intakeDays,intakeLevels,intakeGoals,intakeSubjects,intakeChallenges,intakeExams,intakeCallTimes,intakeStepNames,intakeError,intakeMinutes,chooseChallenge,intakeGradeText,type StudentIntake as Draft} from "../studentIntake";
import type {Student} from "./types";
import "./studentIntake.css";

const num=(v:string)=>v.trim()===""?null:Number(v.replace(/[۰-۹]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).replace(/[٠-٩]/g,c=>String("٠١٢٣٤٥٦٧٨٩".indexOf(c))));
const stepTitles=["خودت رو معرفی کن","سطح درسی تو","عادت‌های مطالعه","زمان آزاد هر روز","محدودیت‌های ثابت","آزمون و ارتباط"];
const stepIcons=[UserRoundedIcon,Book2Icon,CheckReadIcon,ClockCircleIcon,CalendarDateIcon,CheckCircleIcon];
const labels:Record<string,string>={"تمرکز":"حواس‌پرتی حین مطالعه","استمرار":"پایبندی به برنامه","مرور":"فراموشی مطالب","تست‌زنی":"حل و سرعت تست","تحلیل آزمون":"بررسی غلط و نزده","مدیریت زمان":"تقسیم زمان مطالعه","شروع مطالعه":"اهمال در شروع"};
function Choice({name,values,value,onChange,compact=false}:{name:string;values:readonly string[];value:string;onChange:(v:string)=>void;compact?:boolean}){
 return <div className={"intakeChoices "+(compact?"compact":"")} role="group" aria-label={name}>{values.map(v=><button type="button" aria-pressed={value===v} key={v} onClick={()=>onChange(v)}>{v}{value===v&&<CheckCircleIcon aria-hidden="true"/>}</button>)}</div>;
}
function formInitial(name:string,s?:Student):Draft{
 if(s?.intake)return s.intake;
 const [firstName="",...last]=name==="کاربر سمپا"?[]:name.trim().split(/\s+/);
 return {...emptyIntake(),firstName,lastName:last.join(" ")};
}
export function StudentIntake({view,student,accountName,saved,active=false}:{view:PurchaseView;student?:Student;accountName:string;saved:()=>Promise<void>;active?:boolean}){
 const field=view.field!,grade=view.grade!,orderId=view.orderId!;
 const [draft,setDraft]=useState<Draft>(()=>formInitial(accountName,student)),[step,setStep]=useState(0),[loaded,setLoaded]=useState(active),[status,setStatus]=useState<"idle"|"saving"|"saved"|"failed">("idle"),[error,setError]=useState(""),[busy,setBusy]=useState(false),[consent,setConsent]=useState(active),[loadRetry,retryLoad]=useState(0);
 const title=useRef<HTMLHeadingElement>(null),queue=useRef<Promise<unknown>>(Promise.resolve()),dirty=useRef(false),flight=useRef(false),skip=useRef(false);
 useEffect(()=>{if(active)return;let alive=true;setLoaded(false);setError("");api("purchase-v2/profile/draft?orderId="+encodeURIComponent(orderId)).then(r=>{if(!alive)return;if(r.draft){setDraft(r.draft);setStep(Math.max(0,Math.min(5,r.step)));setStatus("saved");}dirty.current=false;setLoaded(true);}).catch(e=>{if(alive)setError(e.message);});return()=>{alive=false;};},[active,orderId,loadRetry]);
 const write=(d:Draft,i:number)=>{
  if(active)return Promise.resolve();
  const next=queue.current.catch(()=>{}).then(async()=>{if(skip.current)return;setStatus("saving");await api("purchase-v2/profile/draft",{orderId,draft:d,step:i});setStatus("saved");});
  queue.current=next;next.catch(()=>setStatus("failed"));return next;
 };
 useEffect(()=>{if(!loaded||!dirty.current||active)return;const t=window.setTimeout(()=>void write(draft,step).catch(()=>{}),450);return()=>clearTimeout(t);},[draft,step,loaded,active]);
 const update=<K extends keyof Draft>(key:K,value:Draft[K])=>{dirty.current=true;if(!active)setStatus("saving");setError("");setDraft(d=>({...d,[key]:value}));};
 const go=async(i:number)=>{
  if(flight.current)return;
  if(i>step){const issue=intakeError(draft,field,step);if(issue){setError(issue);return;}}
  flight.current=true;setBusy(true);
  try{if(!active)await write(draft,i);setStep(i);dirty.current=false;setError("");requestAnimationFrame(()=>title.current?.focus());}
  catch{setError("ذخیرهٔ مرحله انجام نشد. دوباره تلاش کن.");}
  finally{flight.current=false;setBusy(false);}
 };
 const submit=async()=>{
  if(flight.current)return;
  for(let i=0;i<6;i++){const issue=intakeError(draft,field,i);if(issue){setStep(i);setError(issue);return;}}
  if(!consent){setError("دسترسی مشاور تخصیص‌یافته به پرونده را تأیید کن.");return;}
  flight.current=true;setBusy(true);setError("");skip.current=true;
  try{await queue.current.catch(()=>{});const r=readPurchaseMode(await api("purchase-v2/profile/intake",{orderId,draft,consent:true}));if(r?.view?.state!==(active?"active":"advisor-pending"))throw Error("ثبت پرونده تأیید نشد.");await saved();}
  catch(e){setError((e as Error).message);skip.current=false;flight.current=false;setBusy(false);}
 };
 const Icon=stepIcons[step],total=draft.capacity.reduce<number>((s,n)=>s+(n??0),0),done=draft.capacity.every(n=>n!==null);
 if(!loaded)return <section className="panel intakeShell">{error?<><p role="alert">{error}</p><button type="button" onClick={()=>retryLoad(i=>i+1)}>تلاش مجدد</button></>:<p role="status">در حال دریافت پرونده…</p>}</section>;
 return <section className="panel intakeShell" dir="rtl" aria-label="تکمیل پرونده تحصیلی">
  <div className="intakeHeader"><div><small>{active?"ویرایش پرونده":"پرونده تحصیلی"}</small><b>{fa(step+1)} از {fa(6)}</b></div><div className="intakeProgress" aria-label={"مرحله "+fa(step+1)+" از ۶"}>{intakeStepNames.map((x,i)=><i key={x} data-done={i<=step}/>)}</div></div>
  <div className="intakeTitle"><span><Icon aria-hidden="true"/></span><h2 ref={title} tabIndex={-1}>{stepTitles[step]}</h2></div>
  <div className="intakeBody" aria-busy={busy}>
  {step===0&&<>
    <div className="intakeTwo"><label>نام <small>الزامی</small><input autoComplete="given-name" maxLength={50} value={draft.firstName} onChange={e=>update("firstName",e.target.value)}/></label><label>نام خانوادگی <small>الزامی</small><input autoComplete="family-name" maxLength={50} value={draft.lastName} onChange={e=>update("lastName",e.target.value)}/></label></div>
    <fieldset><legend>هدف مشاوره <small>الزامی</small></legend><Choice name="هدف" values={intakeGoals} value={draft.goal} onChange={v=>update("goal",v as Draft["goal"])}/></fieldset>
    <div className="intakeReadonly"><CheckCircleIcon aria-hidden="true"/>{intakeGradeText(grade,field)}</div>
  </>}
  {step===1&&<div className="intakeSubjects">{intakeSubjects[field].map(subject=><fieldset key={subject}><legend>{subject} <small>الزامی</small></legend><Choice compact name={subject} values={intakeLevels} value={draft.levels[subject]||""} onChange={v=>update("levels",{...draft.levels,[subject]:v as Draft["levels"][string]})}/></fieldset>)}</div>}
  {step===2&&<>
    <div className="intakeTwo"><label>میانگین مطالعه روزانه <small>اختیاری</small><div className="intakeNumber"><input inputMode="numeric" value={draft.actualMinutes??""} onChange={e=>{const n=num(e.target.value);if(n===null||Number.isInteger(n)&&n>=0&&n<=1440)update("actualMinutes",n);}}/><span>دقیقه</span></div></label>
    {draft.goal!=="امتحانات نهایی"&&<label>میانگین تست روزانه <small>اختیاری</small><div className="intakeNumber"><input inputMode="numeric" value={draft.actualTests??""} onChange={e=>{const n=num(e.target.value);if(n===null||Number.isInteger(n)&&n>=0&&n<=500)update("actualTests",n);}}/><span>تست</span></div></label>}</div>
    <fieldset className="intakeChallengeField"><legend>چالش‌های مطالعاتی <small>چند انتخاب</small></legend>
      <div className="intakeChallengeGrid">{intakeChallenges.filter(x=>x!=="موردی ندارم").map(x=><label key={x} className="intakeChallenge" data-selected={draft.challenges.includes(x)}><input type="checkbox" checked={draft.challenges.includes(x)} onChange={()=>update("challenges",chooseChallenge(draft.challenges,x))}/><span><b>{x}</b><small>{labels[x]}</small></span></label>)}</div>
      <label className="intakeChallenge none" data-selected={draft.challenges.includes("موردی ندارم")}><input type="checkbox" checked={draft.challenges.includes("موردی ندارم")} onChange={()=>update("challenges",chooseChallenge(draft.challenges,"موردی ندارم"))}/><b>موردی ندارم</b></label>
    </fieldset>
  </>}
  {step===3&&<>
    <p className="intakeHint">زمان مطالعه شخصی، جدا از مدرسه و کلاس.</p>
    <div className="intakeCapacity">{intakeDays.map((day,i)=><div key={day} className="intakeDay"><label htmlFor={"capacity-"+i}>{day}</label><div className="intakeStepper"><button type="button" aria-label={"کاهش "+day} onClick={()=>update("capacity",draft.capacity.map((n,j)=>j===i?Math.max(0,(n??0)-30):n))}>−</button><input id={"capacity-"+i} inputMode="numeric" aria-label={day+" دقیقه"} placeholder="—" value={draft.capacity[i]??""} onChange={e=>{const n=num(e.target.value);if(n===null||Number.isInteger(n)&&n>=0&&n<=1440)update("capacity",draft.capacity.map((v,j)=>j===i?n:v));}}/><span>دقیقه</span><button type="button" aria-label={"افزایش "+day} onClick={()=>update("capacity",draft.capacity.map((n,j)=>j===i?Math.min(1440,(n??0)+30):n))}>+</button></div></div>)}</div>
    <div className="intakeReadonly">مجموع هفتگی <b>{done?intakeMinutes(total):"تکمیل نشده"}</b></div>
  </>}
  {step===4&&<>
    <fieldset><legend>مدرسه، کلاس یا محدودیت ثابت <small>الزامی</small></legend><Choice name="محدودیت" values={["دارم","ندارم"]} value={draft.fixed==="yes"?"دارم":draft.fixed==="no"?"ندارم":""} onChange={v=>{if(v==="ندارم"){dirty.current=true;setDraft(d=>({...d,fixed:"no",blocks:[]}));}else{dirty.current=true;setDraft(d=>({...d,fixed:"yes",blocks:d.blocks.length?d.blocks:[{title:"",days:[],start:"",end:""}]}));}setError("");}}/></fieldset>
    {draft.fixed==="yes"&&<>{draft.blocks.map((block,i)=>{
      const edit=(patch:Partial<typeof block>)=>update("blocks",draft.blocks.map((b,j)=>j===i?{...b,...patch}:b));
      return <div className="intakeBlock" key={i}><div className="intakeBlockHead"><label>نام محدودیت<input value={block.title} maxLength={80} onChange={e=>edit({title:e.target.value})} placeholder="مثلاً مدرسه"/></label><button aria-label={"حذف محدودیت "+fa(i+1)} type="button" onClick={()=>update("blocks",draft.blocks.filter((_,j)=>j!==i))}><TrashBinTrashIcon/></button></div><div role="group" aria-label="روزهای محدودیت" className="intakeDayOptions">{intakeDays.map((day,j)=><button type="button" key={day} aria-label={day} aria-pressed={block.days.includes(j)} onClick={()=>edit({days:block.days.includes(j)?block.days.filter(x=>x!==j):[...block.days,j]})}>{day.slice(0,1)}</button>)}</div><div className="intakeTwo"><label>از<input type="time" value={block.start} onChange={e=>edit({start:e.target.value})}/></label><label>تا<input type="time" value={block.end} onChange={e=>edit({end:e.target.value})}/></label></div></div>;
    })}{draft.blocks.length<12&&<button type="button" className="intakeAdd" onClick={()=>update("blocks",[...draft.blocks,{title:"",days:[],start:"",end:""}])}><AddCircleIcon/> افزودن زمان ثابت</button>}</>}
  </>}
  {step===5&&<>
    <fieldset><legend>آزمون آزمایشی <small>الزامی</small></legend><Choice compact name="آزمون" values={intakeExams} value={draft.exam} onChange={v=>update("exam",v as Draft["exam"])}/></fieldset>
    <fieldset><legend>زمان مناسب تماس <small>اختیاری</small></legend><Choice compact name="زمان تماس" values={intakeCallTimes} value={draft.callTime} onChange={v=>update("callTime",v===draft.callTime?"":v as Draft["callTime"])}/></fieldset>
    <label>توضیحات تکمیلی <small>اختیاری</small><textarea maxLength={1000} value={draft.notes} onChange={e=>update("notes",e.target.value)} placeholder="نکته‌ای که مشاور باید بدونه"/></label>
    <label className="profileConsent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>دسترسی مشاور تخصیص‌یافته به اطلاعات تحصیلی را تأیید می‌کنم.</span></label>
  </>}
  </div>
  {error&&<div className="intakeError" role="alert">{error}</div>}
  <div className="intakeFooter">
    {!active&&<small role="status" className="intakeSaveStatus">{status==="saving"?"در حال ذخیره…":status==="saved"?"ذخیره شد":status==="failed"?"ذخیره انجام نشد":""}</small>}
    <div className="intakeActions">{step>0&&<button type="button" aria-label="مرحله قبل" disabled={busy} onClick={()=>void go(step-1)}><AltArrowRightIcon/></button>}<button type="button" className="primary" disabled={busy} onClick={()=>step===5?void submit():void go(step+1)}>{busy?"در حال ثبت…":step===5?active?"ذخیره پرونده":"ثبت پرونده و انتخاب مشاور":"ادامه"}<AltArrowLeftIcon/></button></div>
  </div>
 </section>;
}
