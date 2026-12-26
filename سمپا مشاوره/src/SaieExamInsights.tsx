import {useMemo,useState,useEffect,useRef} from "react";
import {ClipboardCheckIcon,StarsIcon} from "@solar-icons/react/bold-duotone";
import type {Result} from "../academic";
import {analyzeSaieExam,type SaieExamRecord} from "../api/saie/exam";
import {metadataRowSignature} from "../api/saie/examMetadata";
import {allowedReviewActions,localExamDraft,validateExamModelDraft,type ExamModelDraft,type ExamWorkspace} from "../examAnalysisWorkspace";
import {api,fa} from "./ui";
import {saieFallbackLabel} from "../saieFallbackLabel";
import "./saieExam.css";
const labels:Record<string,string>={
 "diagnose":"بررسی بیشتر شواهد","review-errors":"بازبینی غلط‌ها","retry-blanks":"بررسی نزده‌ها","maintain":"حفظ عملکرد","relearn":"بازآموزی","targeted-practice":"تمرین هدفمند","retrieval-review":"مرور بازیابی","timed-practice":"تمرین زمان‌دار","reading-check":"بررسی خواندن سؤال","strategy-review":"بازبینی راهبرد",
};
const limitations:Record<string,string>={
 "descriptive-only":"تحلیل توصیفی است، پیش‌بینی قطعی نیست.","no-mastery-inference":"تسلط از یک کارنامه قابل تعیین نیست.","no-cross-provider-scale-comparison":"تراز مؤسسه‌های متفاوت هم‌مقیاس فرض نشده.","provider-form-not-independently-verified":"همسانی فرم آزمون بیرونی مستقل تأیید نشده.","no-verified-cohort":"جامعه آماری تأییدشده در دسترس نیست.","no-recorded-timing":"زمان پاسخ ثبت نشده.","no-supported-error-cause":"علت خطا بدون بررسی مشاور مشخص نیست.","legacy-score-rule-unconfirmed":"قاعدهٔ نمره‌دهی نسخه قدیمی تأیید نشده.","partial-recorded-timing":"پوشش داده زمان پاسخ ناقص است.","coach-imported-answer-states-not-independently-key-verified":"کلید یا وضعیت‌های واردشدهٔ مشاور مستقلاً تأیید نشده‌اند.","coach-imported-metadata-not-loaded":"فراداده تکمیلی هنوز دریافت نشده است.","coach-imported-metadata-invalid-or-stale":"فراداده تکمیلی ناسازگار یا قدیمی است؛ تحلیل بر وضعیت پاسخ باقی مانده.","sample-thresholds-are-engineering-rules":"حد نمونه‌ها قواعد مهندسی برای احتیاط‌اند، نه تضمین علمی.",
};
export function SaieExamInsights({result,history,workspace,advisor,externalAvailable,onReview}:{result:Result;history:Result[];workspace:ExamWorkspace;advisor:string;externalAvailable:boolean;onReview:(draft:ExamModelDraft,source:"local"|"model")=>void}){
 const [open,setOpen]=useState(false),[loaded,setLoaded]=useState<{key:string;value:Partial<SaieExamRecord>|null;error?:"stale"|"unavailable"}>();
 const imported="metadataOrigin" in result&&result.metadataOrigin==="coach-structured-v1";
 const signature=useMemo(()=>imported?metadataRowSignature(result.rows):null,[imported,result.rows]),key=result._id+":"+signature+":"+("stateBasis" in result?String(result.stateBasis):"");
 const importedMetadata=loaded?.key===key?loaded.value:undefined;
 useEffect(()=>{
  if(!open||!imported||importedMetadata!==undefined)return;
  if(!signature){setLoaded({key,value:null,error:"stale"});return;}
  const controller=new AbortController();let active=true;
  const sid=advisor.slice("advisor/".length);
  api("exams/"+encodeURIComponent(sid)+"/metadata/result/"+encodeURIComponent(result._id),undefined,controller.signal).then(v=>{
    if(!active)return;
    if(v?.resultId!==result._id||v?.rowSignature!==signature||v?.metadataOrigin!=="coach-structured-v1"||v?.officialVerification!=="unverified-coach-import"||!["score-sheet","provided-key"].includes(v?.stateBasis)||("stateBasis" in result&&result.stateBasis!==v.stateBasis)||typeof v?.metadataSourceRef!=="string"||!Array.isArray(v?.metadataAnnotations)){setLoaded({key,value:null,error:"stale"});return;}
    setLoaded({key,value:{metadataOrigin:v.metadataOrigin,stateBasis:v.stateBasis,officialVerification:v.officialVerification,metadataSourceRef:v.metadataSourceRef,metadataAnnotations:v.metadataAnnotations,rowSignature:v.rowSignature} as Partial<SaieExamRecord>});
  }).catch(()=>{if(active)setLoaded({key,value:null,error:"unavailable"});});
  return()=>{active=false;controller.abort();};
 },[open,imported,result._id,key,signature,advisor,importedMetadata]);
 const metadataPending=imported&&importedMetadata===undefined;
 const local=useMemo(()=>open?analyzeSaieExam({result:{...result,...(importedMetadata||{})},history}):null,[open,result,history,importedMetadata]);
 const [mode,setMode]=useState<"local"|"ai-enhanced">("local"),[shown,setShown]=useState(20),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const draft=()=>{
  if(!local||local.status!=="ready")return localExamDraft(workspace);
  const keys=new Set<string>(),items:ExamModelDraft["items"]=[];
  for(const action of local.actions){
   const t=workspace.topics.find(v=>v.subject===action.subject&&v.topic===action.topic);
   if(!t||keys.has(t.evidenceId))continue;const choices=allowedReviewActions(t);if(!choices.length)continue;
   keys.add(t.evidenceId);items.push({evidenceId:t.evidenceId,action:choices[choices.length-1]});
   if(items.length===5)break;
  }
  return items.length?{items}:localExamDraft(workspace);
 };
 const seed=draft();
 const questionEvidence=local?.status==="ready"?local.questions.filter(q=>q.classification||q.difficultyEvidence||q.reportedSkill||q.mapping||q.timing||q.cause):[];
 async function enhanced(){
  if(busy||!externalAvailable||workspace.sourceRule!=="verified"||!seed.items.length)return;
  setBusy(true);setNotice("");
  try{
   const reply=await api(advisor+"/saie-exam-review",{resultId:result._id,signature:workspace.signature,requestExternal:true});
   if(!alive.current)return;
   if(reply?.signature!==workspace.signature||reply?.status!=="review-required"||!["local","ai-enhanced"].includes(reply?.mode))throw Error("پاسخ این کارنامه معتبر نیست.");
   const accepted=validateExamModelDraft(reply.value,workspace);
   setMode(reply.mode);if(reply.mode==="local")setNotice(saieFallbackLabel(reply.fallback)+" پاسخ محلی قابل بازبینی است.");
   onReview(accepted,reply.mode==="ai-enhanced"?"model":"local");
  }catch{if(alive.current){setMode("local");setNotice("مدل بیرونی آماده نشد؛ پیشنهاد محلی حفظ شد.");}}
  finally{if(alive.current)setBusy(false);}
 }
 return <details className="saieExamInsights" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
   <summary><ClipboardCheckIcon aria-hidden="true"/><span><b>تحلیل پیشرفته و اقدام بعدی</b><small>SAIE · شواهد کارنامه</small></span><span className="saieExamMode">{mode==="ai-enhanced"?"AI-Enhanced":"Local"}</span></summary>
   {open&&local?.status==="ready"?<div className="saieExamBody">
    {metadataPending&&<small role="status" className="coachAnalysisMeta">در حال دریافت فرادادهٔ سؤال‌های این کارنامه…</small>}{imported&&importedMetadata===null&&<div className="saieExamInlineStatus" role="status"><span>{loaded?.error==="stale"?"فراداده با نسخهٔ فعلی کارنامه هماهنگ نیست؛ فهرست را دوباره بازخوانی کن.":"فرادادهٔ تکمیلی در دسترس نیست."} تحلیل فقط بر وضعیت پاسخ ثبت‌شده است.</span><button type="button" onClick={()=>setLoaded(undefined)}>تلاش دوباره</button></div>}
    <div className="saieExamTrend"><b>روند قابل مقایسه</b><strong>{local.history.comparisons.length?fa(local.history.comparisons.length)+" کارنامهٔ همسان":"دادهٔ هم‌سنخ کافی نیست"}</strong>{local.history.currentMinusPreviousMean!==null&&<small>{fa(local.history.currentMinusPreviousMean)} واحد درصد نسبت به میانگین ثبت‌شده</small>}</div>
    <h5><ClipboardCheckIcon aria-hidden="true"/> اولویت‌های اصلاح</h5>
    <div className="saieExamActionList">{local.actions.slice(0,5).map(a=><article key={a.id} className="saieExamAction"><div><strong>{a.subject} · {a.topic}</strong><span className="saieExamPriority" data-priority={a.priority}>{a.priority==="first"?"اولویت اول":a.priority==="next"?"گام بعد":"حفظ عملکرد"}</span></div><b>{labels[a.kind]||"بررسی مشاور"} · {fa(a.volume.count)} سؤال ثبت‌شده</b><small>{a.reason}</small><small>معیار: {a.criterion}</small></article>)}</div>
    {!local.actions.length&&<small>اقدام اصلاحی قطعی از اطلاعات فعلی به دست نیامد.</small>}
    {questionEvidence.length>0&&<details className="saieExamQuestionEvidence"><summary>فرادادهٔ قابل بررسی ({fa(questionEvidence.length)} سؤال)</summary><div className="saieExamQuestionRows">{questionEvidence.slice(0,shown).map(q=><article key={q.number}><b className="saieQuestionNo">{fa(q.number)}</b><div><strong>{q.subject} · {q.topic}</strong><small>{q.status}{q.classification?" · "+(q.classification.source==="coach-classified"?"طبقه‌بندی مشاور":"برچسب کارنامه"):""}{q.mapping?" · تطبیق موضوعی تأییدشده":""}</small>{q.difficultyEvidence&&q.difficulty&&<small>دشواری: {q.difficulty.label} ({q.difficultyEvidence.source==="coach-provided"?"گزارش مشاور":"برچسب کارنامه"})</small>}{q.reportedSkill&&<small>مهارت گزارش‌شده: {q.reportedSkill.label}</small>}{q.timing&&<small>زمان {q.timing.source==="recorded"?"ثبت‌شده":"گزارش‌شده"}: {fa(q.timing.seconds)} ثانیه · {q.timing.reference}</small>}{q.cause&&<small>فرضیهٔ خطا: {({concept:"مفهومی",calculation:"محاسباتی",retrieval:"بازیابی",time:"مدیریت زمان",reading:"خواندن سؤال",strategy:"راهبرد"} as Record<string,string>)[q.cause.code]} ({q.cause.source==="coach-reviewed"?"بازبینی مشاور":"خوداظهاری دانش‌آموز"}) · {q.cause.reference}</small>}</div></article>)}</div>{questionEvidence.length>shown&&<button type="button" onClick={()=>setShown(n=>n+20)}>نمایش {fa(Math.min(20,questionEvidence.length-shown))} سؤال دیگر</button>}</details>}
    <details className="saieExamLimits"><summary>محدودیت شواهد</summary><ul>{[...new Set(local.limitations.map(k=>limitations[k]||"این بخش نیازمند دادهٔ تکمیلی و بررسی مشاور است."))].map(k=><li key={k}>{k}</li>)}</ul></details>
    {!!seed.items.length&&<div className="saieExamButtons"><button type="button" className="primary" disabled={busy||metadataPending} onClick={()=>{setMode("local");setNotice("");onReview(seed,"local");}}>بازبینی پیشنهادهای راهبردی</button>{externalAvailable&&workspace.sourceRule==="verified"&&<button type="button" disabled={busy||metadataPending} onClick={()=>void enhanced()}><StarsIcon aria-hidden="true"/>{busy?"در حال بررسی…":"بهبود با مدل بیرونی"}</button>}</div>}
    {notice&&<small role="status" className="coachAnalysisMeta">{notice}</small>}
   </div>:open&&<small className="coachAnalysisMeta">تحلیل توسعه‌یافته به دادهٔ معتبر بیشتری نیاز دارد.</small>}
 </details>;
}
