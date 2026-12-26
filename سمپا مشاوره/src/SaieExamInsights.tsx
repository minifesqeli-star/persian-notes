import {useMemo,useState,useEffect,useRef} from "react";
import {ClipboardCheckIcon,StarsIcon} from "@solar-icons/react/bold-duotone";
import type {Result} from "../academic";
import {analyzeSaieExam} from "../api/saie/exam";
import {allowedReviewActions,localExamDraft,validateExamModelDraft,type ExamModelDraft,type ExamWorkspace} from "../examAnalysisWorkspace";
import {api,fa} from "./ui";
import "./saieExam.css";
const labels:Record<string,string>={
 "diagnose":"بررسی بیشتر شواهد","review-errors":"بازبینی غلط‌ها","retry-blanks":"بررسی نزده‌ها","maintain":"حفظ عملکرد","relearn":"بازآموزی","targeted-practice":"تمرین هدفمند","retrieval-review":"مرور بازیابی","timed-practice":"تمرین زمان‌دار","reading-check":"بررسی خواندن سؤال","strategy-review":"بازبینی راهبرد",
};
const limitations:Record<string,string>={
 "descriptive-only":"تحلیل توصیفی است، پیش‌بینی قطعی نیست.","no-mastery-inference":"تسلط از یک کارنامه قابل تعیین نیست.","no-cross-provider-scale-comparison":"تراز مؤسسه‌های متفاوت هم‌مقیاس فرض نشده.","provider-form-not-independently-verified":"همسانی فرم آزمون بیرونی مستقل تأیید نشده.","no-verified-cohort":"جامعه آماری تأییدشده در دسترس نیست.","no-recorded-timing":"زمان پاسخ ثبت نشده.","no-supported-error-cause":"علت خطا بدون بررسی مشاور مشخص نیست.","legacy-score-rule-unconfirmed":"قاعدهٔ نمره‌دهی نسخه قدیمی تأیید نشده.","partial-recorded-timing":"پوشش داده زمان پاسخ ناقص است.","coach-imported-answer-states-not-independently-key-verified":"کلید یا وضعیت‌های واردشدهٔ مشاور مستقلاً تأیید نشده‌اند.",
};
export function SaieExamInsights({result,history,workspace,advisor,externalAvailable,onReview}:{result:Result;history:Result[];workspace:ExamWorkspace;advisor:string;externalAvailable:boolean;onReview:(draft:ExamModelDraft,source:"local"|"model")=>void}){
 const [open,setOpen]=useState(false);
 const local=useMemo(()=>open?analyzeSaieExam({result,history}):null,[open,result,history]);
 const [mode,setMode]=useState<"local"|"ai-enhanced">("local"),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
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
 async function enhanced(){
  if(busy||!externalAvailable||workspace.sourceRule!=="verified"||!seed.items.length)return;
  setBusy(true);setNotice("");
  try{
   const reply=await api(advisor+"/saie-exam-review",{resultId:result._id,signature:workspace.signature,requestExternal:true});
   if(!alive.current)return;
   if(reply?.signature!==workspace.signature||reply?.status!=="review-required"||!["local","ai-enhanced"].includes(reply?.mode))throw Error("پاسخ این کارنامه معتبر نیست.");
   const accepted=validateExamModelDraft(reply.value,workspace);
   setMode(reply.mode);if(reply.mode==="local")setNotice("مدل بیرونی در دسترس نبود؛ پاسخ محلی قابل بازبینی است.");
   onReview(accepted,reply.mode==="ai-enhanced"?"model":"local");
  }catch{if(alive.current){setMode("local");setNotice("مدل بیرونی آماده نشد؛ پیشنهاد محلی حفظ شد.");}}
  finally{if(alive.current)setBusy(false);}
 }
 return <details className="saieExamInsights" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
   <summary><ClipboardCheckIcon aria-hidden="true"/><span><b>تحلیل پیشرفته و اقدام بعدی</b><small>SAIE · شواهد کارنامه</small></span><span className="saieExamMode">{mode==="ai-enhanced"?"AI-Enhanced":"Local"}</span></summary>
   {open&&local?.status==="ready"?<div className="saieExamBody">
    <div className="saieExamTrend"><b>روند قابل مقایسه</b><strong>{local.history.comparisons.length?fa(local.history.comparisons.length)+" کارنامهٔ همسان":"دادهٔ هم‌سنخ کافی نیست"}</strong>{local.history.currentMinusPreviousMean!==null&&<small>{fa(local.history.currentMinusPreviousMean)} واحد درصد نسبت به میانگین ثبت‌شده</small>}</div>
    <h5><ClipboardCheckIcon aria-hidden="true"/> اولویت‌های اصلاح</h5>
    {local.actions.slice(0,5).map(a=><article key={a.id} className="saieExamAction"><div><strong>{a.subject} · {a.topic}</strong><span className="saieExamPriority" data-priority={a.priority}>{a.priority==="first"?"اولویت اول":a.priority==="next"?"گام بعد":"حفظ عملکرد"}</span></div><b>{labels[a.kind]||"بررسی مشاور"} · {fa(a.volume.count)} سؤال ثبت‌شده</b><small>{a.reason}</small><small>معیار: {a.criterion}</small></article>)}
    {!local.actions.length&&<small>اقدام اصلاحی قطعی از اطلاعات فعلی به دست نیامد.</small>}
    <details className="saieExamLimits"><summary>محدودیت شواهد</summary><ul>{[...new Set(local.limitations.map(k=>limitations[k]||"این بخش نیازمند دادهٔ تکمیلی و بررسی مشاور است."))].map(k=><li key={k}>{k}</li>)}</ul></details>
    {!!seed.items.length&&<div className="saieExamButtons"><button type="button" className="primary" disabled={busy} onClick={()=>{setMode("local");setNotice("");onReview(seed,"local");}}>بازبینی پیشنهادهای راهبردی</button>{externalAvailable&&workspace.sourceRule==="verified"&&<button type="button" disabled={busy} onClick={()=>void enhanced()}><StarsIcon aria-hidden="true"/>{busy?"در حال بررسی…":"بهبود با مدل بیرونی"}</button>}</div>}
    {notice&&<small role="status" className="coachAnalysisMeta">{notice}</small>}
   </div>:open&&<small className="coachAnalysisMeta">تحلیل توسعه‌یافته به دادهٔ معتبر بیشتری نیاز دارد.</small>}
 </details>;
}
