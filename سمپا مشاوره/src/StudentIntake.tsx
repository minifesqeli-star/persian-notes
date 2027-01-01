import {useMobilePageBack} from "./MobilePageBack";
import {useEffect,useRef,useState} from "react";
import {AltArrowLeftIcon,AltArrowRightIcon,CheckCircleIcon,CheckReadIcon,ClockCircleIcon,CalendarDateIcon,Book2Icon,UserRoundedIcon,AddCircleIcon,TrashBinTrashIcon,StarsIcon,UsersGroupRoundedIcon,ClipboardPenIcon} from "@solar-icons/react/bold-duotone";
import {api,fa,Modal} from "./ui";
import {readPurchaseMode,type PurchaseView} from "./purchaseFirstState";
import {emptyIntake,intakeDays,intakeLevels,intakeGoals,intakeSubjects,intakeChallenges,intakeExams,intakeCallTimes,intakeStepNames,intakeError,intakeMinutes,chooseChallenge,intakeGradeText,normalizeIntakeExams,chooseExam,displayIntakeExams,type StudentIntake as Draft} from "../studentIntake";
import type {Student} from "./types";
import {ClayAvatar} from "./ClayAvatar";
import {askUser} from "./Prompt";
import type {StudentServiceView} from "./StudentServiceViews";
import "./studentIntake.css";

const ascii=(v:string)=>v.replace(/[۰-۹]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).replace(/[٠-٩]/g,c=>String("٠١٢٣٤٥٦٧٨٩".indexOf(c)));
const num=(v:string)=>v.trim()===""?null:Number(ascii(v));
const profileSections=["identity","levels","habits","capacity","fixed","contact"] as const;
const profileTitles=["نام و هدف","سطح درس‌ها","عادت‌ها و چالش‌های مطالعه","زمان آزاد هر روز","محدودیت‌های ثابت","آزمون و ارتباط"];
const localDigits=(v:number|string|null)=>v==null?"":String(v).replace(/[0-9]/g,n=>"۰۱۲۳۴۵۶۷۸۹"[+n]);
const twoDigits=(v:string)=>ascii(v).replace(/[^0-9]/g,"").slice(0,2);
function TimeChoice({label,value,onChange}:{label:"از"|"تا";value:string;onChange:(value:string)=>void}){
 const [open,setOpen]=useState(false),[hour,setHour]=useState(""),[minute,setMinute]=useState("");
 const trigger=useRef<HTMLButtonElement>(null),navigating=useRef(false);
 const start=()=>{const parts=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);setHour(parts?.[1]||"");setMinute(parts?.[2]||"");history.pushState({...history.state,sampaIntakeTimePicker:true},"");setOpen(true);};
 const close=()=>{navigating.current=false;setOpen(false);requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}));};
 const cancel=()=>{if(navigating.current)return;if(history.state?.sampaIntakeTimePicker===true){navigating.current=true;history.back();}else close();};
 const valid=hour!==""&&minute!==""&&Number(hour)<=23&&Number(minute)<=59;
 useEffect(()=>{if(!open)return;const back=(event:PopStateEvent)=>{event.stopImmediatePropagation();close();};window.addEventListener("popstate",back,true);return()=>window.removeEventListener("popstate",back,true);},[open]);
 const apply=(time:string)=>{onChange(time);cancel();};
 return <div className="intakeTimeField"><b>{label}</b><button type="button" ref={trigger} className="intakeTimeTrigger" aria-label={label+"، انتخاب ساعت"+(value?"، "+localDigits(value):"")} aria-haspopup="dialog" aria-expanded={open} onClick={start}><ClockCircleIcon aria-hidden="true"/><span dir="ltr">{value?localDigits(value):"—:—"}</span></button>
 {open&&<Modal title={label==="از"?"ساعت شروع":"ساعت پایان"} close={cancel}><div className="intakeTimePicker" dir="rtl">
  <div className="intakeTimeDigits">
   <label>ساعت<input autoComplete="off" type="text" inputMode="numeric" dir="ltr" maxLength={2} placeholder="۰۰" value={localDigits(hour)} onChange={e=>setHour(twoDigits(e.target.value))} aria-label="ساعت" /></label>
   <span aria-hidden="true">:</span>
   <label>دقیقه<input autoComplete="off" type="text" inputMode="numeric" dir="ltr" maxLength={2} placeholder="۰۰" value={localDigits(minute)} onChange={e=>setMinute(twoDigits(e.target.value))} aria-label="دقیقه" /></label>
  </div><p className="intakeTimeHint">ساعت ۰۰ تا ۲۳ · دقیقه ۰۰ تا ۵۹</p>
  <div className="intakeTimeActions"><button type="button" className="intakeTimeClear" onClick={()=>apply("")}>پاک کردن</button><button type="button" onClick={cancel}>انصراف</button><button type="button" className="primary" disabled={!valid} onClick={()=>apply(hour.padStart(2,"0")+":"+minute.padStart(2,"0"))}>تأیید</button></div>
 </div></Modal>}</div>;
}
const normalizedDraft=(d:Draft):Draft=>({...d,exam:normalizeIntakeExams(d.exam)});
const stepTitles=["خودت رو معرفی کن","سطح درسی تو","عادت‌های مطالعه","زمان آزاد هر روز","محدودیت‌های ثابت","آزمون و ارتباط"];
const stepIcons=[UserRoundedIcon,Book2Icon,CheckReadIcon,ClockCircleIcon,CalendarDateIcon,CheckCircleIcon];
const labels:Record<string,string>={"تمرکز":"حواس‌پرتی حین مطالعه","استمرار":"پایبندی به برنامه","مرور":"فراموشی مطالب","تست‌زنی":"حل و سرعت تست","تحلیل آزمون":"بررسی غلط و نزده","مدیریت زمان":"تقسیم زمان مطالعه","شروع مطالعه":"اهمال در شروع"};
function Choice({name,values,value,onChange,compact=false}:{name:string;values:readonly string[];value:string;onChange:(v:string)=>void;compact?:boolean}){
 return <div className={"intakeChoices "+(compact?"compact":"")} role="group" aria-label={name}>{values.map(v=><button type="button" aria-pressed={value===v} key={v} onClick={()=>onChange(v)}>{v}{value===v&&<CheckCircleIcon aria-hidden="true"/>}</button>)}</div>;
}
function formInitial(name:string,s?:Student,active=false):Draft{
 if(s?.intake)return normalizedDraft(s.intake);
 const [firstName="",...last]=name==="کاربر سمپا"?[]:name.trim().split(/\s+/);
 const goal=active?intakeGoals.find(g=>g===s?.goal):undefined;
 return {...emptyIntake(),firstName,lastName:last.join(" "),...(goal?{goal}:{})};
}
export function MobileProfileHero({name,detail,avatarPath,edit,disabled,label="ویرایش نام و هدف"}:{name:string;detail:string;avatarPath?:string;edit:()=>void;disabled?:boolean;label?:string}) {
 return <div className="mobileProfileHero"><span className="mobileProfileAvatar"><ClayAvatar path={avatarPath} name={name}/></span><div><h2>{name}</h2><p>{detail}</p></div><button type="button" data-profile-edit="identity" aria-label={label} disabled={disabled} onClick={edit}>ویرایش</button></div>;
}
export function MobileProfileRow({icon:Icon,label,description,id,edit,disabled}:{icon:typeof Book2Icon;label:string;description:string;id:string;edit:()=>void;disabled?:boolean}) {
 return <button type="button" data-profile-edit={id} onClick={edit} disabled={disabled}><span className="mobileProfileRowIcon"><Icon aria-hidden="true"/></span><span><b>{label}</b><small>{description}</small></span><AltArrowLeftIcon aria-hidden="true"/></button>;
}
export function MobileProfileServices({service,busy}:{service?:(view:StudentServiceView)=>void;busy?:boolean}) {
 const rows=[[StarsIcon,"رضایت از مشاور","rating"],[UsersGroupRoundedIcon,"تغییر مشاور","change"],[ClipboardPenIcon,"درخواست‌های من","requests"]] as const;
 return <><h3 className="mobileProfileGroupTitle" data-profile-group="service">خدمات مشاوره</h3><div className="mobileProfileRows" data-profile-group="service">{rows.map(([Icon,label,id])=><button type="button" key={id} data-profile-service={id} disabled={busy} onClick={()=>service?.(id)}><span className="mobileProfileRowIcon"><Icon aria-hidden="true"/></span><b>{label}</b><AltArrowLeftIcon aria-hidden="true"/></button>)}</div></>;
}
export function StudentIntake({view,student,accountName,saved,active=false,mobile=false,service,avatarPath,registerExit,headerActive=true}:{view:PurchaseView;student?:Student;accountName:string;saved:()=>Promise<void>;active?:boolean;mobile?:boolean;service?:(view:StudentServiceView)=>void;avatarPath?:string;registerExit?:(guard?:()=>Promise<boolean>)=>void;headerActive?:boolean}){
 const field=view.field!,grade=view.grade!,orderId=view.orderId!;
 const [draft,setDraft]=useState<Draft>(()=>formInitial(accountName,student,active)),[step,setStep]=useState(0),[loaded,setLoaded]=useState(active),[status,setStatus]=useState<"idle"|"saving"|"saved"|"failed">("idle"),[error,setError]=useState(""),[busy,setBusy]=useState(false),[consent,setConsent]=useState(active),[loadRetry,retryLoad]=useState(0);
 const [resumeStep,setResumeStep]=useState<number>(),[editing,setEditing]=useState(false),[confirmed,setConfirmed]=useState<"idle"|"saved"|"stale">("idle");
 const base=useRef(draft);
 const bodyRef=useRef<HTMLDivElement>(null),asking=useRef(false);
 const title=useRef<HTMLHeadingElement>(null),queue=useRef<Promise<unknown>>(Promise.resolve()),dirty=useRef(false),flight=useRef(false),skip=useRef(false);
 useEffect(()=>{if(active)return;let alive=true;setLoaded(false);setResumeStep(undefined);setError("");api("purchase-v2/profile/draft?orderId="+encodeURIComponent(orderId)).then(r=>{if(!alive)return;if(r.draft){const i=Number.isInteger(r.step)?Math.max(0,Math.min(5,r.step)):0;setDraft(normalizedDraft(r.draft));setStep(i);setResumeStep(i);setStatus("saved");}dirty.current=false;setLoaded(true);}).catch(e=>{if(alive)setError(e.message);});return()=>{alive=false;};},[active,orderId,loadRetry]);
 useEffect(()=>{if(mobile&&!editing&&!busy&&confirmed!=="stale"&&student?.intake){base.current=normalizedDraft(student.intake);setDraft(base.current);}},[mobile,editing,busy,confirmed,student?.intake]);
 useEffect(()=>{if(mobile&&dirty.current)setEditing(true);},[mobile]);
 useEffect(()=>{if(!mobile||!editing)return;const guard=(e:BeforeUnloadEvent)=>{if(dirty.current){e.preventDefault();e.returnValue="";}};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[mobile,editing]);
 const focusSection=()=>requestAnimationFrame(()=>title.current?.focus());
 const open=(i:number)=>{if(busy||confirmed==="stale")return;setStep(i);setDraft(base.current);setConsent(true);setError("");setEditing(true);dirty.current=false;focusSection();};
 const exit=async()=>{if(busy||flight.current||asking.current)return false;asking.current=true;try{if(dirty.current&&!(await askUser("تغییرات ذخیره نشده","بدون ذخیره به پرونده برگردی؟","بازگشت بدون ذخیره")))return false;dirty.current=false;setDraft(base.current);setConsent(true);setError("");setEditing(false);return true;}finally{asking.current=false;}};
 const back=async()=>{if(await exit())requestAnimationFrame(()=>document.querySelector<HTMLElement>('[data-profile-edit="'+profileSections[step]+'"]')?.focus());};
 const sharedBack=useMobilePageBack(profileTitles[step],back,active&&mobile&&editing&&headerActive,20,busy,"بازگشت به پرونده");
 useEffect(()=>{if(mobile&&editing&&registerExit){registerExit(exit);return()=>registerExit(undefined);}},[mobile,editing,busy,registerExit]);
 useEffect(()=>{if(bodyRef.current)bodyRef.current.inert=mobile&&busy;},[mobile,busy,editing]);
 const refreshConfirmed=async()=>{if(flight.current)return;flight.current=true;setBusy(true);try{await saved();setConfirmed("saved");}catch{setConfirmed("stale");}finally{flight.current=false;setBusy(false);}};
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
  for(let i=0;i<6;i++){const issue=intakeError(draft,field,i);if(issue){setStep(i);setError(issue);if(mobile){setEditing(true);focusSection();}return;}}
  if(!consent){setError("دسترسی مشاور تخصیص‌یافته به پرونده را تأیید کن.");if(mobile){setStep(5);focusSection();}return;}
  flight.current=true;setBusy(true);setError("");skip.current=true;
  try{await queue.current.catch(()=>{});const r=readPurchaseMode(await api("purchase-v2/profile/intake",{orderId,draft,consent:true}));if(r?.view?.state!==(active?"active":"advisor-pending"))throw Error("ثبت پرونده تأیید نشد.");
  if(mobile){dirty.current=false;base.current={...draft,firstName:draft.firstName.trim(),lastName:draft.lastName.trim(),actualTests:draft.goal==="امتحانات نهایی"?null:draft.actualTests};setDraft(base.current);setEditing(false);setConfirmed("saved");try{await saved();}catch{setConfirmed("stale");}finally{flight.current=false;setBusy(false);skip.current=false;}return;}
  await saved();}
  catch(e){setError((e as Error).message);skip.current=false;flight.current=false;setBusy(false);}
 };
 const Icon=stepIcons[step],total=draft.capacity.reduce<number>((s,n)=>s+(n??0),0),done=draft.capacity.every(n=>n!==null);
 if(mobile&&!editing){const rows=[
 [Book2Icon,"سطح درس‌ها",intakeSubjects[field].some(s=>draft.levels[s])?fa(intakeSubjects[field].filter(s=>draft.levels[s]).length)+" درس · خودارزیابی":"ثبت نشده",1],
 [ClockCircleIcon,"زمان آزاد",done?intakeMinutes(total)+" در هفته":"تکمیل نشده",3],
 [CalendarDateIcon,"محدودیت‌های ثابت",draft.fixed==="yes"?fa(draft.blocks.length)+" محدودیت ثبت شده":draft.fixed==="no"?"ندارم":"ثبت نشده",4],
 [CalendarDateIcon,"آزمون و ارتباط",[displayIntakeExams(draft.exam),draft.callTime&&"تماس "+draft.callTime].filter(Boolean).join(" · ")||"ثبت نشده",5],
 ] as const; const canEdit=!busy&&confirmed!=="stale";
 return <section className="mobileIntakeOverview" aria-label="پروندهٔ من">
  {confirmed==="saved"&&<p className="mobileProfileNotice saved" role="status">تغییرات ذخیره شد.</p>}
  {confirmed==="stale"&&<div className="mobileProfileNotice" role="status">ذخیره تأیید شد؛ نمایش پرونده هنوز به‌روز نیست.<button type="button" disabled={busy} data-profile-action="refresh" onClick={()=>void refreshConfirmed()}>به‌روزرسانی پرونده</button></div>}
  <MobileProfileHero name={[draft.firstName,draft.lastName].filter(Boolean).join(" ")||student?.name||accountName} detail={[intakeGradeText(grade,field),draft.goal].filter(Boolean).join(" · ")} avatarPath={student?.avatarPath||avatarPath} edit={()=>open(0)} disabled={!canEdit}/>
  <h3 className="mobileProfileGroupTitle" data-profile-group="study">وضعیت مطالعه</h3>
  <div className="mobileProfileHabits"><div><b>عادت‌ها و چالش‌ها</b><button type="button" data-profile-edit="habits" aria-label="ویرایش عادت‌ها و چالش‌های مطالعه" disabled={!canEdit} onClick={()=>open(2)}>ویرایش <AltArrowLeftIcon aria-hidden="true"/></button></div><dl><div><dt>میانگین روزانه</dt><dd>{draft.actualMinutes===null?"ثبت نشده":intakeMinutes(draft.actualMinutes)}</dd></div>{draft.goal!=="امتحانات نهایی"&&<div><dt>میانگین تست</dt><dd>{draft.actualTests===null?"ثبت نشده":fa(draft.actualTests)+" تست"}</dd></div>}</dl>{draft.challenges.length?<div className="mobileChallengeTags">{draft.challenges.map(c=><span key={c}>{c}</span>)}</div>:<div className="mobileChallengeUnknown"><img src="/mentor-empty-follow.webp" alt="" loading="lazy"/><span>چالش‌ها هنوز مشخص نشده‌اند</span></div>}</div>
  <div className="mobileProfileRows" data-profile-group="study">{rows.map(([Icon,label,description,i])=><MobileProfileRow key={i} icon={Icon} label={label} description={description} id={profileSections[i]} edit={()=>open(i)} disabled={!canEdit}/>)}</div>
  <MobileProfileServices service={service} busy={busy}/>
 </section>;}
 if(!loaded)return <section className="panel intakeShell">{error?<><p role="alert">{error}</p><button type="button" onClick={()=>retryLoad(i=>i+1)}>تلاش مجدد</button></>:<p role="status">در حال دریافت پرونده…</p>}</section>;
 if(!active&&resumeStep!==undefined){
  const show=(i:number)=>{setStep(i);setResumeStep(undefined);setError("");focusSection();};
  const completed=profileTitles.map((label,i)=>({label,complete:i<resumeStep&&!intakeError(draft,field,i)}));
  return <section className="panel intakeShell intakeResume" aria-label="ادامه پرونده ذخیره‌شده">
   <div className="intakeResumeIntro"><span className="symbol"><UserRoundedIcon aria-hidden="true"/></span><h2>ادامه تکمیل پرونده</h2></div>
   <div className="intakeHeader"><div><small>پیشرفت پرونده</small><b>{fa(resumeStep+1)} از {fa(6)}</b></div><div className="intakeProgress" aria-label={"مرحله "+fa(resumeStep+1)+" از ۶"}>{completed.map(({label,complete},i)=><i key={label} data-done={complete||i===resumeStep}/>)}</div></div>
   <ol className="intakeResumeSteps">{completed.map(({label,complete},i)=><li key={label} aria-current={i===resumeStep?"step":undefined}><span>{complete?<CheckCircleIcon aria-label="تکمیل‌شده"/>:fa(i+1)}</span><b>{label}</b><small>{complete?"تکمیل‌شده":i===resumeStep?"مرحله فعلی":i<resumeStep?"نیازمند بازبینی":"در ادامه"}</small></li>)}</ol>
   <p role="status" className="intakeReadonly"><CheckCircleIcon aria-hidden="true"/> اطلاعات قبلی ذخیره شده است.</p>
   <div className="intakeActions"><button type="button" className="primary" onClick={()=>show(resumeStep)}>ادامه از مرحله {fa(resumeStep+1)}<AltArrowLeftIcon aria-hidden="true"/></button></div>
   <button type="button" onClick={()=>show(0)}>مرور اطلاعات قبلی</button>
  </section>;
 }
 return <section className={mobile?"intakeShell mobileIntakeEditor":"panel intakeShell"} data-profile-section={mobile?profileSections[step]:undefined} dir="rtl" aria-label={mobile?"ویرایش پرونده":"تکمیل پرونده تحصیلی"}>
  {!mobile&&<div className="intakeHeader"><div><small>{active?"ویرایش پرونده":"پرونده تحصیلی"}</small><b>{fa(step+1)} از {fa(6)}</b></div><div className="intakeProgress" aria-label={"مرحله "+fa(step+1)+" از ۶"}>{intakeStepNames.map((x,i)=><i key={x} data-done={i<=step}/>)}</div></div>}
  <div className={sharedBack?"sr-only":"intakeTitle"}>{!mobile&&<span><Icon aria-hidden="true"/></span>}<h2 ref={title} tabIndex={-1}>{mobile?profileTitles[step]:stepTitles[step]}</h2>{mobile&&!sharedBack&&<button type="button" data-profile-action="back" aria-label="بازگشت به پرونده" disabled={busy} onClick={()=>void back()}><AltArrowRightIcon aria-hidden="true"/></button>}</div>
  <div className="intakeBody" aria-busy={busy} ref={bodyRef}>
  {step===0&&<>
    <div className="intakeTwo"><label>نام {!mobile&&<small>الزامی</small>}<input autoComplete="given-name" maxLength={50} value={draft.firstName} onChange={e=>update("firstName",e.target.value)}/></label><label>نام خانوادگی {!mobile&&<small>الزامی</small>}<input autoComplete="family-name" maxLength={50} value={draft.lastName} onChange={e=>update("lastName",e.target.value)}/></label></div>
    <fieldset><legend>هدف مشاوره {!mobile&&<small>الزامی</small>}</legend><Choice name="هدف" values={intakeGoals} value={draft.goal} onChange={v=>update("goal",v as Draft["goal"])}/></fieldset>
    <div className="intakeReadonly"><CheckCircleIcon aria-hidden="true"/>{intakeGradeText(grade,field)}</div>
  </>}
  {step===1&&<div className="intakeSubjects">{intakeSubjects[field].map(subject=><fieldset key={subject}><legend>{subject} {!mobile&&<small>الزامی</small>}</legend><Choice compact name={subject} values={intakeLevels} value={draft.levels[subject]||""} onChange={v=>update("levels",{...draft.levels,[subject]:v as Draft["levels"][string]})}/></fieldset>)}</div>}
  {step===2&&<>
    <div className="intakeTwo"><label>میانگین مطالعه روزانه <small>اختیاری</small><div className="intakeNumber"><input inputMode="numeric" name={mobile?"actualMinutes":undefined} value={mobile?localDigits(draft.actualMinutes):draft.actualMinutes??""} onChange={e=>{const n=num(e.target.value);if(n===null||Number.isInteger(n)&&n>=0&&n<=1440)update("actualMinutes",n);}}/><span>دقیقه</span></div></label>
    {draft.goal!=="امتحانات نهایی"&&<label>میانگین تست روزانه <small>اختیاری</small><div className="intakeNumber"><input inputMode="numeric" name={mobile?"actualTests":undefined} value={mobile?localDigits(draft.actualTests):draft.actualTests??""} onChange={e=>{const n=num(e.target.value);if(n===null||Number.isInteger(n)&&n>=0&&n<=500)update("actualTests",n);}}/><span>تست</span></div></label>}</div>
    <fieldset className="intakeChallengeField"><legend>چالش‌های مطالعاتی <small>چند انتخاب</small></legend>
      <div className="intakeChallengeGrid">{intakeChallenges.filter(x=>x!=="موردی ندارم").map(x=><label key={x} className="intakeChallenge" data-selected={draft.challenges.includes(x)}><input type="checkbox" name={mobile?"challenge":undefined} value={mobile?x:undefined} checked={draft.challenges.includes(x)} onChange={()=>update("challenges",chooseChallenge(draft.challenges,x))}/><span><b>{x}</b><small>{labels[x]}</small></span></label>)}</div>
      <label className="intakeChallenge none" data-selected={draft.challenges.includes("موردی ندارم")}><input type="checkbox" name={mobile?"challenge":undefined} value={mobile?"موردی ندارم":undefined} checked={draft.challenges.includes("موردی ندارم")} onChange={()=>update("challenges",chooseChallenge(draft.challenges,"موردی ندارم"))}/><b>موردی ندارم</b></label>
    </fieldset>
  </>}
  {step===3&&<>
    <p className="intakeHint">زمان مطالعه شخصی، جدا از مدرسه و کلاس.</p>
    <div className="intakeCapacity">{intakeDays.map((day,i)=><div key={day} className="intakeDay"><label htmlFor={"capacity-"+i}>{day}</label><div className="intakeStepper"><button type="button" aria-label={"کاهش "+day} onClick={()=>update("capacity",draft.capacity.map((n,j)=>j===i?Math.max(0,(n??0)-30):n))}>−</button><input id={"capacity-"+i} inputMode="numeric" aria-label={day+" دقیقه"} placeholder="—" value={mobile?localDigits(draft.capacity[i]):draft.capacity[i]??""} onChange={e=>{const n=num(e.target.value);if(n===null||Number.isInteger(n)&&n>=0&&n<=1440)update("capacity",draft.capacity.map((v,j)=>j===i?n:v));}}/><span>دقیقه</span><button type="button" aria-label={"افزایش "+day} onClick={()=>update("capacity",draft.capacity.map((n,j)=>j===i?Math.min(1440,(n??0)+30):n))}>+</button></div></div>)}</div>
    <div className="intakeReadonly">مجموع هفتگی <b>{done?intakeMinutes(total):"تکمیل نشده"}</b></div>
  </>}
  {step===4&&<>
    <fieldset><legend>مدرسه، کلاس یا محدودیت ثابت {!mobile&&<small>الزامی</small>}</legend><Choice name="محدودیت" values={["دارم","ندارم"]} value={draft.fixed==="yes"?"دارم":draft.fixed==="no"?"ندارم":""} onChange={v=>{if(v==="ندارم"){dirty.current=true;setDraft(d=>({...d,fixed:"no",blocks:[]}));}else{dirty.current=true;setDraft(d=>({...d,fixed:"yes",blocks:d.blocks.length?d.blocks:[{title:"",days:[],start:"",end:""}]}));}setError("");}}/></fieldset>
    {draft.fixed==="yes"&&<>{draft.blocks.map((block,i)=>{
      const edit=(patch:Partial<typeof block>)=>update("blocks",draft.blocks.map((b,j)=>j===i?{...b,...patch}:b));
      return <div className="intakeBlock" key={i}><div className="intakeBlockHead"><label htmlFor={"intake-block-title-"+i}>نام محدودیت</label><input id={"intake-block-title-"+i} value={block.title} maxLength={80} onChange={e=>edit({title:e.target.value})} placeholder="مثلاً مدرسه"/><button aria-label={"حذف محدودیت "+fa(i+1)} type="button" onClick={()=>update("blocks",draft.blocks.filter((_,j)=>j!==i))}><TrashBinTrashIcon/></button></div><div role="group" aria-label="روزهای محدودیت" className="intakeDayOptions">{intakeDays.map((day,j)=><button type="button" key={day} aria-label={day} aria-pressed={block.days.includes(j)} onClick={()=>edit({days:block.days.includes(j)?block.days.filter(x=>x!==j):[...block.days,j]})}>{mobile?day:day.slice(0,1)}</button>)}</div><div className="intakeTwo"><TimeChoice label="از" value={block.start} onChange={start=>edit({start})}/><TimeChoice label="تا" value={block.end} onChange={end=>edit({end})}/></div></div>;
    })}{draft.blocks.length<12&&<button type="button" className="intakeAdd" onClick={()=>update("blocks",[...draft.blocks,{title:"",days:[],start:"",end:""}])}><AddCircleIcon/> افزودن زمان ثابت</button>}</>}
  </>}
  {step===5&&<>
    <fieldset><legend>آزمون آزمایشی <small>چند انتخاب</small></legend><div className="intakeChoices compact" role="group" aria-label="آزمون">{intakeExams.map(v=><button type="button" key={v} aria-pressed={draft.exam.includes(v)} onClick={()=>update("exam",chooseExam(draft.exam,v))}>{v}{draft.exam.includes(v)&&<CheckCircleIcon aria-hidden="true"/>}</button>)}</div></fieldset>
    <fieldset><legend>زمان مناسب تماس <small>اختیاری</small></legend><Choice compact name="زمان تماس" values={mobile?[...intakeCallTimes,"بدون ترجیح"]:intakeCallTimes} value={mobile?draft.callTime||"بدون ترجیح":draft.callTime} onChange={v=>update("callTime",v==="بدون ترجیح"||v===draft.callTime?"":v as Draft["callTime"])}/></fieldset>
    <label>توضیحات تکمیلی <small>اختیاری</small><textarea maxLength={1000} value={draft.notes} onChange={e=>update("notes",e.target.value)} placeholder="نکته‌ای که مشاور باید بدونه"/></label>
    <label className="profileConsent"><input type="checkbox" name={mobile?"consent":undefined} checked={consent} onChange={e=>{if(mobile)dirty.current=true;setConsent(e.target.checked);}}/><span>دسترسی مشاور تخصیص‌یافته به اطلاعات تحصیلی را تأیید می‌کنم.</span></label>
  </>}
  </div>
  {error&&<div className="intakeError" role="alert">{error}</div>}
  <div className="intakeFooter">
    {!active&&<small role="status" className="intakeSaveStatus">{status==="saving"?"در حال ذخیره…":status==="saved"?"ذخیره شد":status==="failed"?"ذخیره انجام نشد":""}</small>}
    <div className="intakeActions">{!mobile&&step>0&&<button type="button" aria-label="مرحله قبل" disabled={busy} onClick={()=>void go(step-1)}><AltArrowRightIcon/></button>}<button type="button" className="primary" data-profile-action={mobile?"save":undefined} disabled={busy} onClick={()=>mobile||step===5?void submit():void go(step+1)}>{busy?"در حال ثبت…":mobile?"ذخیره تغییرات":step===5?active?"ذخیره پرونده":"ثبت پرونده و انتخاب مشاور":"ادامه"}{mobile?<CheckCircleIcon/>:<AltArrowLeftIcon/>}</button></div>
  </div>
 </section>;
}
