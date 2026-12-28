import {loadSummary} from "../saie/konkurPlan";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Suggestion } from "../suggestions";
import {reorderCandidates,toRankInput} from "../plannerCopilot";
import { Plan, when, sessions, today, serial, times } from "../plan";
import type { Student, RecordData, Version } from "./types";
import type { Result } from "../academic";
import { buildPersonalContext, historyIds, type PersonalEvidence } from "../personalPlanSuggestion";
import {dayCap,placeScopedTasks,validateScopedPlanBatch,scopeReadiness,preferredPlanningDay,compareScopedPlan,SCOPED_LIMIT,type PlannerScope} from "../plannerScope";
import {ScopeChooser,AssistantSchedule,AssistantChanges} from "./AssistantSchedule";
import { Form, api, fa } from "./ui";
import type {ManualStudyTask} from "../localPlanSuggestion";
import { draftContextMatches, planDraftContext } from "../planDraftContext";
import { StarsIcon, ClockCircleIcon, CloseIcon, CheckCircleIcon, CalendarDateIcon, Book2Icon, Tuning2Icon } from "@solar-icons/react/bold-duotone";
import {SaieStrategy,type StrategyDraft} from "./SaieStrategy";
import {buildStrategicPlan,validateStrategicBatch,strategicAdaptationFromHistory,type StrategicPlanningInput} from "../saie/strategicPlanning";
import {saieFallbackLabel} from "../saieFallbackLabel";
import {presentationCandidates,validatePresentationRank} from "../saieRankPresentation";
import "./planAssistant.css";
import "./studyAssistant.css";
import {AltArrowDownIcon,PenIcon} from "@solar-icons/react/bold-duotone";
import {draftSlots} from "../saie/adaptive";
export function Assistant({
  p,
  student,
  capacity,
  apply,
  profile,
  data,
  base,
  day=0,
  configureParts,configureDay,configurePlan,extendWeek,
}: {
  p: Plan;
  student: string;
  profile: Student;
  data: RecordData;
  base: string;
  day?:number;
  capacity: number;
  apply: (v: Plan) => boolean|void;
  configureParts?:()=>void;
  configureDay?:(d:number)=>void;
  configurePlan?:()=>void;
  extendWeek?:()=>boolean|void;
}) {
  const [scope,setScope]=useState<PlannerScope>({kind:"week",day:preferredPlanningDay(p,0,day),part:0});
  const [remaining,setRemaining]=useState(0);
  const missingRef=useRef<HTMLDetailsElement>(null),manualRef=useRef<HTMLDetailsElement>(null);
  const [items, set] = useState<Suggestion[]>([]),
    [chosen, pick] = useState<number[]>([]),
    [source, setSource] = useState<"local" | "personal" | "ranked" | "saie">("local"),
    [saieInput,setSaieInput]=useState<StrategicPlanningInput>(),[saieWarnings,setSaieWarnings]=useState<string[]>([]),[saieRankOrder,setSaieRankOrder]=useState<number[]>([]),[saieMode,setSaieMode]=useState<"local"|"ai-enhanced">("local"),[saieRankNotice,setSaieRankNotice]=useState(""),
    [strategy,setStrategy]=useState<"balanced"|"early">("balanced"),
    [priorityMode,setPriorityMode]=useState<"evidence"|"catchup"|"exam">("evidence"),
    [ranking,setRanking]=useState(false),[rankingError,setRankingError]=useState(""),
    [estimates,setEstimates]=useState<Record<number,{selected:boolean;minutes:string;tests:string}>>({}),
    [history,setHistory] = useState<Version[] | null>(),
    [exams,setExams] = useState<Result[] | null>(),[examServiceLevel,setExamServiceLevel]=useState(0),
    [historyAttempt,retryHistory] = useState(0),
    [personalEvidence,setPersonalEvidence] = useState<PersonalEvidence[]>([]),
    [planningConsentRequired,setPlanningConsentRequired] = useState(false),
    [externalAvailable, setExternalAvailable] = useState(false),
    [taskCount, setTaskCount] = useState(1),
    [unplaced, setUnplaced] = useState<ReturnType<typeof placeScopedTasks>["unplaced"]>([]),
    [draftContext,setDraftContext] = useState<string>(),[lateNotice,setLateNotice]=useState(false);
  const weekly=profile.weekly||0;
  const now=today();
  // Editable drafts cover their full calendar. Report history still uses today's date.
  const draftStart=0;
  const versions = data.current && !data.versions.some(v=>v._id===data.current?._id) ? [data.current,...data.versions] : data.versions;
  const ids = historyIds(p,versions,now);
  const idsKey = ids.join("|");
  useEffect(()=>{
    let active=true;setHistory(undefined);
    const controller=new AbortController(),timeout=window.setTimeout(()=>controller.abort(),8000);
    Promise.all(ids.map(id=>data.current?._id===id?Promise.resolve(data.current):api(base+"/history/"+id,undefined,controller.signal)))
      .then(items=>{if(active)setHistory(items);})
      .catch(()=>{if(active)setHistory(null);}).finally(()=>window.clearTimeout(timeout));
    return()=>{active=false;window.clearTimeout(timeout);controller.abort();};
  },[idsKey,base,student,data.current,historyAttempt]);
  useEffect(()=>{
    let active=true;setExams(undefined);setExamServiceLevel(0);
    const controller=new AbortController(),timeout=window.setTimeout(()=>controller.abort(),8000);
    api("exams/"+student,undefined,controller.signal).then(v=>{if(active){setExams(Array.isArray(v.results)?v.results:[]);setExamServiceLevel(Number(v.level)||0);}}).catch(()=>{if(active)setExams(null);}).finally(()=>window.clearTimeout(timeout));
    return()=>{active=false;window.clearTimeout(timeout);controller.abort();};
  },[student,historyAttempt]);
  const evidence=buildPersonalContext(p,profile,history||[],data.reports,now,exams||[],SCOPED_LIMIT);
  const strategicEvidence=examServiceLevel>=2?evidence:buildPersonalContext(p,profile,history||[],data.reports,now,[],SCOPED_LIMIT);
  const adaptation=strategicAdaptationFromHistory(p,history||[],data.reports,now);
  useEffect(()=>{setScope(old=>({...old,day:preferredPlanningDay(p,draftStart,day),part:0}))},[p.weeksCount,serial(p.startDate),day]);
  const context=JSON.stringify([planDraftContext(student,p,capacity),profile.grade,profile.exams,profile.subjects,profile.goal,profile.level,profile.availability,profile.dailyMinutes,weekly,strategy,priorityMode,scope,idsKey,history,exams,examServiceLevel,data.reports,serial(now)]);
  const currentContext=useRef(context),requestRevision=useRef(0),lastSaie=useRef<{context:string;plan:Plan}>();
  const [previousSaie,setPreviousSaie]=useState<Plan>();
  currentContext.current=context;
  useEffect(()=>{setEstimates({});if(lastSaie.current?.context!==context){lastSaie.current=undefined;setPreviousSaie(undefined);}},[context]);
  useEffect(()=>{if(scope.kind==="part")setTaskCount(1)},[scope.kind]);
  const stale=(items.length>0||unplaced.length>0)&&!draftContextMatches(draftContext,context);
  function reset(){
    requestRevision.current++;
    set([]);pick([]);setUnplaced([]);setSaieInput(undefined);setSaieWarnings([]);setSaieRankOrder([]);setSaieMode("local");setSaieRankNotice("");setPersonalEvidence([]);setDraftContext(undefined);setLateNotice(false);setRankingError("");setRemaining(0);
  }
  useEffect(() => {
    let active = true;
    setExternalAvailable(false);setPlanningConsentRequired(false);
    api("advisor/" + student + "/availability").then((data) => {
      if (active) {setExternalAvailable(data.planningAvailable===true||(data.planningAvailable===undefined&&data.available===true&&data.planningConsentRequired!==true));setPlanningConsentRequired(data.planningConsentRequired === true);}
    }).catch(() => {});
    return () => { active = false; };
  }, [student]);
  const label = (k: string) => {
    const [d, i] = k.split("_").map(Number);
    return when(p.startDate, d).caption + " · پارت " + fa(i + 1);
  };
  const total = (x: Plan) =>
    sessions(x)
      .filter((t) => t.categoryId !== "rest")
      .reduce((n, t) => n + t.duration, 0);
  const reviewing = items.length > 0 || unplaced.length > 0;
  const reviewHeading = useRef<HTMLDivElement>(null);
  const setupHeading = useRef<HTMLDivElement>(null);
  function editSetup(){
    reset();
    requestAnimationFrame(()=>{
      setupHeading.current?.focus({preventScroll:true});
      setupHeading.current?.scrollIntoView({block:"start"});
    });
  }
  useEffect(() => { if (reviewing){reviewHeading.current?.focus();reviewHeading.current?.scrollIntoView({block:"start"});} }, [reviewing]);
  const legacyCap=capacity||60;
  const legacyPlan=useMemo(()=>draftSlots(p,legacyCap),[p,legacyCap]);
  const activePlan=source==="saie"&&saieInput?saieInput.plan:legacyPlan;
  const activeCap=source==="saie"&&saieInput?saieInput.dailyCapacityMinutes:legacyCap;
  let candidate: Plan | undefined,
    error = "";
  if (!stale && chosen.length)
    try {
      const selected = items.filter((_, i) => chosen.includes(i));
      candidate = source==="saie"&&saieInput?validateStrategicBatch(saieInput,selected):validateScopedPlanBatch(legacyPlan,scope,draftStart,selected,legacyCap,weekly);
    } catch (e) {
      error = (e as Error).message;
    }
  const known=[...evidence.candidates].sort((a,b)=>priorityMode==="catchup"?Number(b.kind==="unfinished")-Number(a.kind==="unfinished")||a.priority-b.priority:priorityMode==="exam"?Number(!!b.examTotal)-Number(!!a.examTotal)||a.priority-b.priority:a.priority-b.priority);
  const selectedEstimates=evidence.missing.map((x,i)=>({x,i,e:estimates[i]})).filter(x=>x.x.actionable&&x.e?.selected);
  function adoptDraft(draft:ReturnType<typeof placeScopedTasks>,nextSource:"local"|"personal"|"ranked",candidates:PersonalEvidence[]=[]){
    reset();setSource(nextSource);
    setDraftContext(context);set(draft.items);pick(draft.items.map((_,i)=>i));setUnplaced(draft.unplaced);setRemaining(draft.remaining);setPersonalEvidence(draft.indices.map(i=>candidates[i]).filter(Boolean));
  }
  function adoptSaie(draft:StrategyDraft,input:StrategicPlanningInput){
    setPreviousSaie(lastSaie.current?.context===context?lastSaie.current.plan:undefined);lastSaie.current={context,plan:draft.plan};
    reset();setSource("saie");setSaieInput(input);setDraftContext(context);set(draft.items);pick(draft.items.map((_,i)=>i));setUnplaced(draft.unplaced);setRemaining(draft.remaining);
    setSaieWarnings(["نسخهٔ موتور: "+draft.version,draft.adaptation.reason,...draft.warnings].filter(Boolean));
    setPersonalEvidence(draft.indices.map((index,i)=>{const t=input.topics[index],q=draft.priorities.find(x=>x.index===index),item=draft.items[i];const priorEvidence=evidence.candidates.find(x=>x.id===t.id);return {...priorEvidence,id:t.id,subject:t.subject,topic:t.topic,kind:priorEvidence?.kind||("coach" as const),task:{subject:t.subject,topic:t.taskTopic||t.topic,minutes:item.op==="add"?item.duration:0,tests:item.op==="add"?item.tests:0},reason:[...(q?.reasons.map(x=>x.detail)||[]),...(t.effort?.ref?[t.effort.ref]:[]),...(t.sequence?.after?["با حذف فعالیت قبلی، تمرین‌های وابسته هم از انتخاب خارج می‌شوند."]:[]),...(q?.notes||[])].join(" · ")||"فعالیت دارای حجم مشخص در پارت آزاد قرار گرفت؛ ظرفیت و محدودیت‌های برنامه حفظ شده‌اند.",source:t.source.ref,date:priorEvidence?.date||"",priority:q?.score||0};}));
  }
  function placeDraft(tasks:ManualStudyTask[],nextSource:"local"|"personal"|"ranked",candidates:PersonalEvidence[]=[]){
    adoptDraft(placeScopedTasks(legacyPlan,scope,draftStart,tasks,legacyCap,weekly,strategy),nextSource,candidates);
  }
  function makeDraft(candidates:PersonalEvidence[],nextSource:"personal"|"ranked"){placeDraft(candidates.map(x=>x.task),nextSource,candidates);}
  const readiness=scopeReadiness(p,scope,draftStart,capacity);
  const freeSlots=scopeReadiness(legacyPlan,scope,draftStart,legacyCap).configuredSlots.length;
  const pending=history===undefined||exams===undefined;
  const catchupCount=known.filter(x=>x.kind==="unfinished").length,examCount=known.filter(x=>!!x.examTotal).length;
  const actionableCount=evidence.missing.filter(x=>x.actionable).length;
  // Pure, ephemeral local recommendation: no save, no external request. The
  // same context binding is checked when the coach opens review and applies.
  const readyDraft=useMemo(()=>!pending&&!reviewing&&known.length?placeScopedTasks(legacyPlan,scope,draftStart,known.map(x=>x.task),legacyCap,weekly,strategy):undefined,[context,pending,reviewing]);
  const readyMinutes=readyDraft?.items.reduce((n,x)=>n+(x.op==="add"?x.duration:0),0)||0;
  const readyDays=new Set(readyDraft?.items.map(x=>x.key.split("_")[0])||[]).size;
  function openReady(){if(readyDraft&&draftContextMatches(context,currentContext.current))adoptDraft(readyDraft,"personal",known);}
  function revealMissing(){const pane=actionableCount>0?missingRef.current:manualRef.current;if(pane){pane.open=true;pane.querySelector<HTMLElement>("input,button")?.focus();}}
  async function rankKnown(){
    if(!externalAvailable||ranking||known.length<2)return;
    setRanking(true);setRankingError("");
    const revision=++requestRevision.current,requested=context;
    try{
      const top=known.slice(0,5);
      const response=await api("advisor/"+student+"/plan-priority",toRankInput(top));
      if(revision!==requestRevision.current)return;
      if(!draftContextMatches(requested,currentContext.current)){setLateNotice(true);return;}
      if(response?.source!=="model"||response?.status!=="review-required")throw Error("پاسخ مدل معتبر نیست.");
      makeDraft([...reorderCandidates(top,response.order),...known.slice(5)],"ranked");
    }catch{if(revision===requestRevision.current)setRankingError("اولویت‌بندی بیرونی آماده نشد؛ پیشنهادهای محلی در دسترس‌اند.");}
    finally{setRanking(false);}
  }
  function createEstimated(includeKnown=false){
    if(!selectedEstimates.length||selectedEstimates.length>5)return;
    if(selectedEstimates.some(({e})=>!/^\d+$/.test(e.minutes.trim())||!/^\d+$/.test(e.tests.trim())||+e.minutes<1||+e.minutes>360||+e.tests<0||+e.tests>500)){setRankingError("برای فعالیت‌های انتخاب‌شده مدت و تعداد تست را مشخص کن؛ صفر تست مجاز است.");return;}
    const manual:PersonalEvidence[]=selectedEstimates.map(({x,i,e})=>({id:"estimated:"+i,subject:x.subject,topic:x.topic,kind:"coach",source:x.source||"بررسی مشاور",reason:x.reason+" حجم با تأیید مشاور تعیین شد.",date:"",priority:5,task:{subject:x.subject.slice(0,120),topic:x.topic.slice(0,300),minutes:+e.minutes,tests:+e.tests}}));
    makeDraft(includeKnown?[...manual,...known]:manual,"personal");
  }
  const rankContext=JSON.stringify([context,items]);const rankCurrent=useRef(rankContext);rankCurrent.current=rankContext;
  useEffect(()=>{setSaieRankOrder([]);setSaieMode("local");setSaieRankNotice("");},[rankContext]);
  const rankBatch=source==="saie"&&externalAvailable&&examServiceLevel>=2&&saieInput&&candidate&&!stale?presentationCandidates(saieInput,buildStrategicPlan(saieInput),items):undefined;
  const slot=(i:number)=>items[i].key.split("_").map(Number);
  const order=saieRankOrder.length===items.length?saieRankOrder:items.map((_,i)=>i).sort((a,b)=>slot(a)[0]-slot(b)[0]||slot(a)[1]-slot(b)[1]);
  // Keep the reviewed lesson chain consistent when an earlier task is removed.
  function toggleTask(i:number) {
    const next=new Set(chosen);
    const parents=personalEvidence.map(ev=>{
      const after=saieInput?.topics.find(t=>t.id===ev.id)?.sequence?.after;
      return after?personalEvidence.findIndex(x=>x.id===after):-1;
    });
    if(next.delete(i)){
      parents.forEach((parent,index)=>{if(parent>=0&&!next.has(parent))next.delete(index)});
    }else{
      for(let j=i;j>=0&&!next.has(j);j=parents[j]??-1)next.add(j);
    }
    pick([...next].sort((a,b)=>a-b));
  }
  const practiceLoad=source==="saie"&&!stale&&!error&&saieInput?.konkur?.days.length?loadSummary(candidate??p,saieInput.konkur):undefined;
  const pickedMinutes=(day:number)=>chosen.reduce((n,i)=>n+(slot(i)[0]===day&&items[i].op==="add"?items[i].duration:0),0);
  const previewTime=(day:number,part:number)=>candidate?times(candidate,day)[part]?.range.replace(/\d/g,d=>"۰۱۲۳۴۵۶۷۸۹"[+d]):"";
  const proofLabel=(i:number)=>{const ev=personalEvidence[i],topic=source==="saie"&&saieInput?saieInput.topics.find(t=>t.id===ev?.id):undefined;return topic?.source.kind==="estimate"||topic?.effort?.source==="estimate"?"برآورد موتور محلی":topic?.source.kind==="verified"&&topic.effort?.source==="verified"?"برآورد نسخهٔ مصوب":ev?.kind==="unfinished"?"ناتمام قطعی":ev?.kind==="review"?"مرور گزارش‌شده":"حجم با تصمیم مشاور";};
  async function enhanceSaieOrder(){if(!rankBatch?.eligible||!externalAvailable||ranking)return;setRanking(true);setSaieRankNotice("");const requested=rankContext,revision=++requestRevision.current;
    try{const reply=await api("advisor/"+student+"/saie-plan-rank",{candidates:rankBatch.candidates,requestExternal:true});if(revision!==requestRevision.current||requested!==rankCurrent.current)return;if(reply?.status!=="review-required"||!["local","ai-enhanced"].includes(reply?.mode))throw Error("پاسخ معتبر نیست.");const ordered=validatePresentationRank(rankBatch,reply.value,items.length);setSaieRankOrder(ordered);setSaieMode(reply.mode);if(reply.mode==="local")setSaieRankNotice(saieFallbackLabel(reply.fallback)+" ترتیب محلی حفظ شد.");else setSaieRankNotice("فقط ترتیب نمایش پیشنهادهای هم‌امتیاز تغییر کرده؛ برنامه و زمان‌ها دست‌نخورده‌اند.");}
    catch{if(revision===requestRevision.current&&requested===rankCurrent.current)setSaieRankNotice("اولویت‌بندی بیرونی آماده نشد؛ پیشنهادهای محلی حفظ شده‌اند.");}finally{setRanking(false);}
  }
  useEffect(()=>{if(source==="saie"&&candidate&&!stale)lastSaie.current={context,plan:candidate};},[source,candidate,stale,context]);
  const comparison=candidate?compareScopedPlan(p,candidate,source==="saie"&&saieInput?saieInput.dailyCapacityMinutes:capacity,source==="saie"&&saieInput?saieInput.weeklyCapacityHours:weekly):undefined;
  return (
    <section className="planAssistant" aria-label="دستیار برنامه‌ساز">
      <div className="assistantInput" hidden={reviewing}>
        <div className="studyStep" ref={setupHeading} role="heading" aria-level={3} tabIndex={-1}><span><StarsIcon/>تنظیم برنامه</span><i/><span>بازبینی</span></div>
        <ScopeChooser p={p} scope={scope} fromDay={draftStart} onChange={setScope}/>
        {(!readiness.eligible.length||!freeSlots)&&<div className="assistantNotice" role="status">{readiness.expired?"بازهٔ برنامه گذشته است.":!readiness.eligible.length?"در این بازه روز آزاد نداری.":"پارت‌های این بازه پُر یا قفل شده‌اند."} {configurePlan&&<button type="button" onClick={configurePlan}>تغییر بازه</button>}{extendWeek&&<button type="button" onClick={extendWeek}>افزودن هفته بعد</button>}</div>}
        <SaieStrategy planningReady={readiness.eligible.length>0&&(!p.parts.length||readiness.slots.length>0)} p={p} scope={scope} fromDay={draftStart} capacity={capacity} weekly={weekly} profile={profile} student={student} evidence={strategicEvidence} adaptation={adaptation} pending={pending} onGenerate={adoptSaie}/>
        <details className="studyFold studyLegacy"><summary><PenIcon/><span>ابزارهای تکمیلی و ورود گروهی</span><AltArrowDownIcon/></summary>
        <div className="studyPad">
        {configureParts&&!p.parts.length&&<button type="button" onClick={configureParts}>تنظیم پارت‌بندی</button>}
        {configureDay&&<button type="button" onClick={()=>configureDay(scope.day)}>تنظیم ظرفیت روز</button>}
        {extendWeek&&freeSlots>0&&<button type="button" onClick={extendWeek}>افزودن هفتهٔ بعد به پیش‌نویس</button>}
        {!capacity&&<small>سقف پیشنهادی برای ورود گروهی ۶۰ دقیقه در روز است.</small>}
        <section className="assistantReady" aria-label="پیشنهاد آمادهٔ دستیار">
          <div className="assistantReadyHead"><span className="assistantReadyMark"><StarsIcon aria-hidden="true"/></span><div><h4>{pending?"در حال آماده‌سازی":readyDraft?.items.length?"پیشنهاد آمادهٔ بازبینی":"پیشنهاد نیازمند تکمیل"}</h4><small>{pending?"پرونده و گزارش‌ها بررسی می‌شوند":readyDraft?.items.length?"پیشنهاد آماده است · هنوز ذخیره نشده":"زمان و تعداد تمرین را مشخص کن"}</small></div></div>
          {pending?<div role="status" className="assistantReadyPending"><i/><span>بررسی گزارش‌ها و کارنامه‌ها…</span></div>:known.length>0?<><div className="assistantReadyMetrics" aria-label="نتیجهٔ پیشنهادها"><div><strong>{fa(readyDraft?.items.length||0)}</strong><small>پارت قابل افزودن</small></div><div><strong>{fa(readyMinutes)}</strong><small>دقیقه برنامه</small></div><div><strong>{fa(readyDays)}</strong><small>روز دارای پیشنهاد</small></div></div>
            {!!readyDraft?.unplaced.length&&<small className="assistantReadyCaution">{fa(readyDraft.unplaced.length)} فعالیت در این محدوده جا نشد.</small>}
            {!!readyDraft?.remaining&&<small className="assistantHistoryNote">{fa(readyDraft.remaining)} گزینه برای محدوده‌ای دیگر باقی مانده.</small>}
            <div className="assistantFocusChips" role="group" aria-label="تمرکز پیشنهادی"><button type="button" aria-pressed={priorityMode==="evidence"} onClick={()=>setPriorityMode("evidence")}><StarsIcon aria-hidden="true"/>شواهد</button>{catchupCount>0&&<button type="button" aria-pressed={priorityMode==="catchup"} onClick={()=>setPriorityMode("catchup")}><ClockCircleIcon aria-hidden="true"/>جبران {fa(catchupCount)}</button>}{examCount>0&&<button type="button" aria-pressed={priorityMode==="exam"} onClick={()=>setPriorityMode("exam")}><Book2Icon aria-hidden="true"/>آزمون {fa(examCount)}</button>}</div>
            {scope.kind!=="part"&&<details className="assistantPlacementOptions"><summary><Tuning2Icon aria-hidden="true"/>شیوهٔ توزیع</summary><select aria-label="شیوهٔ توزیع" value={strategy} onChange={e=>setStrategy(e.target.value as "balanced"|"early")}><option value="balanced">متعادل بین روزها</option><option value="early">اولین زمان آزاد</option></select></details>}
            <button type="button" className="primary assistantBuildPersonal" disabled={ranking||!freeSlots} onClick={openReady}>ساخت {fa(readyDraft?.items.length||(scope.kind==="part"?1:known.length))} پیشنهاد شخصی</button>
          </>:<p className="assistantNotice">فعالیت دارای گزارش معتبر و حجم مشخص پیدا نشد. موارد تکمیلی یا افزودن دستی در دسترس‌اند.</p>}
          {!pending&&actionableCount>0&&<button type="button" className="assistantCompleteEvidence" onClick={revealMissing}>تعیین حجم {fa(actionableCount)} مورد تکمیلی</button>}
          {!pending&&!known.length&&!actionableCount&&<button type="button" className="assistantCompleteEvidence" onClick={revealMissing}>ورود فعالیت دستی</button>}
        </section>
        {!externalAvailable ? <small className="assistantExternalStatus" role="status">مدل بیرونی برای این پرونده فعال نیست.{planningConsentRequired&&" رضایت تازه برای استفاده از سابقه لازم است."}</small> : <details className="assistantExternal">
          <summary>اولویت‌بندی با مدل بیرونی</summary>
          <p>با رضایت معتبر، فقط آمار عددی و شناسه‌های موقت حداکثر ۵ پیشنهاد ارسال می‌شود؛ بدون نام، درس، مبحث یا یادداشت. حجم و فعالیت جدید را مدل تعیین نمی‌کند.</p>
          <button type="button" disabled={ranking||known.length<2||history===undefined||exams===undefined||!freeSlots} onClick={()=>void rankKnown()}>{ranking?"در حال بررسی اولویت‌ها…":"اولویت‌بندی همین پیشنهادها"}</button>
        </details>}
        <details><summary>زمان‌بندی فعلی</summary><AssistantSchedule p={legacyPlan} scope={scope} fromDay={draftStart} capacity={legacyCap} preview={readyDraft?.items.length?readyDraft.plan:undefined} ready={!!readyDraft?.items.length}/></details>

        <div className="assistantPersonal">
          {history===undefined?<p role="status">در حال بررسی تاریخچه و گزارش‌ها…</p>:<>{history===null&&<div className="assistantNotice"><p>تاریخچه در دسترس نیست؛ فقط داده‌های موجود استفاده می‌شوند.</p><button type="button" onClick={()=>retryHistory(n=>n+1)}>تلاش دوباره</button></div>}
            <div className="assistantEvidenceMetrics" aria-label="شواهد هفته اخیر"><div><strong>{fa(evidence.reported)}</strong><small>گزارش معتبر</small></div><div><strong>{fa(evidence.unfinished)}</strong><small>ناتمام قطعی</small></div><div><strong>{fa(evidence.unreported)}</strong><small>بدون گزارش</small></div></div>
            <details className="assistantCaseFacts"><summary>مبنای پیشنهاد و ظرفیت</summary>          <div className="assistantStudent"><strong>{profile.name}</strong><small>{[profile.grade,profile.level].filter(Boolean).join(" · ")}</small></div>
          <div className="assistantCapacity"><span>ظرفیت ثبت‌شده</span><strong>{capacity>0?fa(capacity)+" دقیقه در روز":"روزانه: نامشخص"}{weekly>0?" · "+fa(weekly)+" ساعت در هفته":""}</strong></div>
          {profile.availability&&<small className="assistantHistoryNote">زمان در دسترسِ ثبت‌شده: {profile.availability} · زمان‌بندی بر اساس ظرفیت و محدودیت‌های برنامه است.</small>}
          {profile.goal&&<p className="assistantProfileGoal">هدف: {profile.goal}</p>}
            <div className="assistantHistorySummary"><span>روزهای دارای برنامه</span><b>{fa(evidence.covered)} از ۷</b><span>درس نیازمند بررسی</span><b>{fa(evidence.profileWeak)}</b>{!!evidence.reported&&<><span>زمان برنامه</span><b>{fa(evidence.plannedMinutes)} دقیقه</b><span>زمان ثبت‌شده</span><b>{fa(evidence.actualMinutes)} دقیقه</b></>}</div>
            {!!evidence.reported&&(evidence.unreported>0||evidence.covered!==7)&&<small className="assistantHistoryNote">پوشش ناقص؛ بدون مقایسهٔ زمان</small>}
</details>
            {exams===undefined?<p role="status">در حال بررسی آزمون اخیر…</p>:exams===null?<p className="assistantHistoryNote">آزمون در دسترس نبود؛ پیشنهاد بر اساس گزارش مطالعه است.</p>:evidence.examMatches>0?<p className="assistantHistoryNote">{fa(evidence.examMatches)} مبحث مرتبط با آزمون اخیر</p>:null}
            {evidence.unreported>0&&<small className="assistantHistoryNote">بی‌گزارش به معنی انجام‌نشده نیست.</small>}

            {evidence.missing.length>0&&<details className="assistantMissing" ref={missingRef}><summary>نیاز به تصمیم مشاور ({fa(evidence.missing.length)})</summary>{evidence.missing.map((x,i)=>{
              const e=estimates[i]||{selected:false,minutes:"",tests:""};
              const update=(v:Partial<typeof e>)=>setEstimates(old=>({...old,[i]:{...e,...v}}));
              return <div key={i}><strong>{x.subject} · {x.topic}</strong><small>{x.reason}</small>{x.actionable&&<><label className="assistantEstimateChoice"><input type="checkbox" checked={e.selected} disabled={exams===undefined||(!e.selected&&selectedEstimates.length>=(scope.kind==="part"?1:5))} onChange={v=>update({selected:v.target.checked})}/><span>تعیین حجم و افزودن به پیشنهاد</span></label>{e.selected&&<div className="assistantNumbers assistantTask"><label>مدت (دقیقه)<input type="number" min={1} max={360} aria-label={"مدت مورد تکمیلی "+fa(i+1)} value={e.minutes} placeholder="تعیین کن" onChange={v=>update({minutes:v.target.value})}/></label><label>تعداد تست<input type="number" min={0} max={500} aria-label={"تست مورد تکمیلی "+fa(i+1)} value={e.tests} placeholder="تعیین کن" onChange={v=>update({tests:v.target.value})}/></label></div>}</>}</div>;
              })}{selectedEstimates.length>0&&<div className="assistantEstimateActions"><button type="button" className="primary" disabled={!freeSlots} onClick={()=>createEstimated()}>ساخت پیش‌نویس {fa(selectedEstimates.length)} مورد تکمیلی</button>{scope.kind!=="part"&&known.length>0&&<button type="button" disabled={!freeSlots} onClick={()=>createEstimated(true)}>ترکیب با پیشنهادهای مستند</button>}</div>}</details>}

          </>}
        </div>
        <details className="assistantManual" ref={manualRef}>
        <summary>افزودن فعالیت به‌صورت دستی</summary>
        <Form label="بازبینی فعالیت‌های دستی" save={async (v) => {
          reset(); setSource("local");
          const tasks = Array.from({length:taskCount}, (_,i)=>({
            subject: v["subject"+i], topic: v["topic"+i],
            minutes: Number(v["minutes"+i]), tests: Number(v["tests"+i]),
          }));
          placeDraft(tasks,"local");
        }}>
          {Array.from({ length: taskCount }, (_, i) => <fieldset key={i} className="assistantTask">
            <legend>فعالیت {fa(i+1)}</legend>
            <label>درس<input name={"subject"+i} required maxLength={120} placeholder="نام درس" /></label>
            <label>مبحث<input name={"topic"+i} required maxLength={300} placeholder="مبحث مطالعه" /></label>
            <div className="assistantNumbers">
              <label>مدت (دقیقه)<input type="number" name={"minutes"+i} required min={1} max={360} placeholder="۳۰" /></label>
              <label>تعداد تست<input type="number" name={"tests"+i} required min={0} max={500} defaultValue={0} placeholder="۰" /></label>
            </div>
          </fieldset>)}
          <div className="assistantTaskActions">
            {scope.kind!=="part"&&taskCount<5 && <button type="button" onClick={()=>setTaskCount(n=>n+1)}>＋ افزودن فعالیت</button>}
            {taskCount>1 && <button type="button" aria-label="حذف فعالیت آخر" title="حذف فعالیت آخر" onClick={()=>setTaskCount(n=>n-1)}><CloseIcon aria-hidden="true"/> حذف آخر</button>}
          </div>
        </Form>
        </details>
        </div></details>
        {rankingError&&<p role="alert" className="assistantNotice">{rankingError}</p>}
      </div>
      {(stale||lateNotice)&&<p className="assistantNotice" role="status">برنامه، ظرفیت یا گزارش تغییر کرده است؛ پیشنهاد تازه بساز.</p>}
      {reviewing && (
        <div className="assistantReview">
          <div className="studyStep" ref={reviewHeading} role="heading" aria-level={3} tabIndex={-1}><button type="button" onClick={editSetup}>تنظیم برنامه</button><i/><span><CheckCircleIcon/>بازبینی</span></div>
          {source==="saie"&&<p role="status" className="studySummary">{saieMode==="ai-enhanced"?"ترتیب نمایش با کمک مدل تنظیم شد. ":""}{practiceLoad?<>{fa(practiceLoad.total)} تست در {fa(practiceLoad.days.length)} روز مطالعه · میانگین روزانه {practiceLoad.average.toLocaleString("fa-IR")} تست
            {practiceLoad.missing>0&&<span> · {fa(practiceLoad.reached)} از {fa(practiceLoad.targetDays)} روز به حداقل هدف رسیده؛ {fa(practiceLoad.missing)} تست باقی‌مانده</span>}
            {practiceLoad.shortFinals>0&&<span> · {fa(practiceLoad.shortFinals)} روز زیر یک ساعت نهایی</span>}</>:saieWarnings.find(w=>w.includes("تست درخواستی"))||saieWarnings.find(w=>w.startsWith("برآورد ساده"))||"زمان و حجم فعالیت‌ها را بررسی کن. هنوز چیزی ذخیره نشده است."}</p>}
          {!stale && <>
            <div className="assistantReviewStats">
              <div><span>انتخاب‌شده</span><strong>{fa(chosen.length)} از {fa(items.length)}</strong></div>
              <div><span>زمان مطالعه</span><strong className="assistantReviewTotal"><bdi>{fa(total(p))}</bdi>{candidate&&<><span aria-hidden="true">←</span><bdi>{fa(total(candidate))}</bdi></>} <small>دقیقه</small></strong></div>
            </div>
            {items.length>0&&<div className="assistantSelectionActions" role="group" aria-label="انتخاب پیشنهادها"><button type="button" disabled={chosen.length===items.length} onClick={()=>pick(items.map((_,i)=>i))}>انتخاب همه</button><button type="button" disabled={!chosen.length} onClick={()=>pick([])}>لغو انتخاب</button></div>}
            {remaining>0&&<small className="assistantHistoryNote">{fa(remaining)} پیشنهاد دیگر در این محدوده بررسی نشد.</small>}
            {source==="saie"&&externalAvailable&&examServiceLevel>=2&&rankBatch?.eligible&&<button className="saieEnhance" type="button" disabled={ranking} onClick={()=>void enhanceSaieOrder()}><StarsIcon aria-hidden="true"/>{ranking?"در حال بررسی…":"بهبود ترتیب پیشنهادهای هم‌امتیاز"}</button>}
            {saieRankNotice&&source==="saie"&&<small role="status" className="assistantHistoryNote">{saieRankNotice}</small>}
            {items.length>0&&<div className="assistantProposals" role="group" aria-label="پیشنهادهای برنامه">
              {order.map((i,n)=>{
                const t=items[i],day=slot(i)[0],isSelected=chosen.includes(i),ev=personalEvidence[i];
                const volume=practiceLoad?.days.find(d=>d.day===day);
                return <div key={i} className="studyTask">
                  {(n===0||slot(order[n-1])[0]!==day)&&<h4>{when(p.startDate,day).caption}<small>{volume?<>{volume.kind==="recap"?"جمع‌بندی · ":""}{fa(volume.tests)} تست · {fa(volume.minutes)} از {fa(dayCap(p,day,activeCap)??activeCap)} دقیقه{volume.finals>0?" · "+fa(volume.finals)+" نهایی":""}</>:<>{fa(pickedMinutes(day))} دقیقه</>}</small></h4>}
                  <div className="studyRow" data-chosen={isSelected}>
                    <label className="studyChoice"><input type="checkbox" checked={isSelected} onChange={()=>toggleTask(i)}/>
                      <span><b>{t.op==="add"?t.subject:label(t.key)}</b>{t.op==="add"&&<><span>{t.topic}</span><small className="studyWhen">{isSelected&&candidate&&<bdi dir="ltr">{previewTime(day,slot(i)[1])}</bdi>}{t.tests>0&&<strong>{fa(t.tests)} تست</strong>}</small></>}</span>
                    </label>
                    <details className="studyEdit"><summary aria-label={"ویرایش حجم پیشنهاد "+fa(i+1)}>{t.op!=="move"&&fa(t.duration)+" دقیقه"}<Tuning2Icon/></summary>
                      <div className="studyEditor">
                      <small>{label(t.key)}{ev?" · "+proofLabel(i):""}</small>
                      {t.op==="add"&&<fieldset className="assistantTask" data-adjust-index={i}><div className="assistantNumbers"><label>مدت (دقیقه)<input aria-label={"مدت پیشنهاد "+fa(i+1)} type="number" min={1} max={360} value={t.duration||""} onChange={e=>set(items.map((x,j)=>i===j?{...t,duration:Number(e.target.value)}:x))}/></label><label>تعداد تست<input aria-label={"تست پیشنهاد "+fa(i+1)} type="number" min={0} max={500} value={t.tests} onChange={e=>set(items.map((x,j)=>i===j?{...t,tests:Number(e.target.value)}:x))}/></label></div></fieldset>}
                      {ev&&<><small>{ev.source}</small><small>{ev.reason}</small></>}
                      </div>
                    </details>
                  </div>
                </div>})}
            </div>}
            <details className="studyFold"><summary><CalendarDateIcon/><span>نمای تقویم و ساعت‌ها</span><AltArrowDownIcon/></summary>
              <AssistantSchedule p={activePlan} scope={scope} fromDay={draftStart} capacity={activeCap} preview={candidate}/>
            </details>
            {source==="saie"&&saieWarnings.length>0&&<details className="saieGaps"><summary>مبنای پیشنهاد و محدودیت‌ها</summary><ul>{saieWarnings.map((x,i)=><li key={i}>{x}</li>)}</ul></details>}
            {!!unplaced.length && <section className="assistantNotice" role="status">
              <strong>در ظرفیت موجود جا نشد ({fa(unplaced.length)})</strong>
              <details><summary>جزئیات فعالیت‌های جایگذاری‌نشده</summary><ul>{unplaced.map(t=><li key={t.index}>{t.subject} · {t.topic}{t.reason ? " — "+t.reason:""}</li>)}</ul></details>
            </section>}

            {source!=="local"&&source!=="saie"&&chosen.length>0&&<button type="button" onClick={()=>makeDraft(items.flatMap((t,i)=>chosen.includes(i)&&t.op==="add"&&personalEvidence[i]?[{...personalEvidence[i],task:{subject:t.subject,topic:t.topic,minutes:t.duration,tests:t.tests}}]:[]),"personal")}>بازچینی فعالیت‌های انتخاب‌شده</button>}
            {candidate && <details className="saieGaps"><summary>تغییرات برنامه</summary><AssistantChanges before={p} after={candidate}/></details>}
            {source==="saie"&&previousSaie&&candidate&&<details className="saieGaps"><summary>مقایسه با پیشنهاد قبلی</summary><AssistantChanges before={previousSaie} after={candidate}/></details>}
            {comparison&&<details className="assistantLoadCompare"><summary>حجم قبل و بعد</summary>{comparison.weeks.map(x=><p key={x.week}>هفته {fa(x.week+1)} · {fa(x.before)} ← {fa(x.after)} دقیقه{x.capacity!==null?" از "+fa(x.capacity):""}</p>)}{comparison.days.map(x=><p key={x.day}>{when(p.startDate,x.day).caption} · {fa(x.before)} ← {fa(x.after)} دقیقه{x.capacity!==null?" از "+fa(x.capacity):""}</p>)}</details>}
          </>}
          <div className="assistantReviewFooter">
            {!stale&&!chosen.length&&items.length>0&&<small role="status">حداقل یک فعالیت انتخاب کن.</small>}
            {!stale&&error&&<p className="assistantNotice" role="alert">{error}</p>}
            {!stale&&candidate&&<button className="primary assistantApply" type="button" onClick={()=>{if(candidate&&draftContextMatches(draftContext,currentContext.current)){if(apply(candidate)!==false)reset();}}}>افزودن {fa(chosen.length)} فعالیت به پیش‌نویس</button>}
            {!stale&&candidate&&<small>تا تأیید انتشار، دانش‌آموز برنامه را نمی‌بیند.</small>}
            <div className="assistantReviewActions"><button type="button" onClick={editSetup}>{stale?"ساخت پیشنهاد تازه":"تغییر تنظیمات"}</button>{!stale&&<button type="button" onClick={editSetup}>رد همه</button>}</div>
          </div>
        </div>
      )}
    </section>
  );
}
