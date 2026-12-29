import {ScoreStrip} from "./AnswerRow";
import {useEffect,useRef,useState,lazy,Suspense} from "react";
import { StarsIcon, ClipboardCheckIcon } from "@solar-icons/react/bold-duotone";
import {api,fa} from "./ui";
import type {Result} from "../academic";
import {createExamPlanHandoff,type ExamPlanHandoff} from "../examPlanHandoff";
import {buildExamReviewWorkspace,localExamDraft,reviewActionLabel,validateExamModelDraft,type ExamModelDraft,type ExamWorkspace} from "../examAnalysisWorkspace";
const SaieExamInsights=lazy(()=>import("./SaieExamInsights").then(m=>({default:m.SaieExamInsights})));
import "./coachExamAnalysis.css";
type Choice={selected:boolean;note:string};
type Draft={source:"local"|"model";data:ExamModelDraft};
const reasonText={ "unsupported-rule":"قاعدهٔ نمره‌دهی پشتیبانی نمی‌شود.", "missing-rows":"جزئیات پاسخ‌ها در کارنامه موجود نیست.", "invalid-rows":"ردیف‌های کارنامه ناقص یا تکراری‌اند.", "inconsistent-score":"جمع پاسخ‌ها با درصد ثبت‌شده سازگار نیست." };
export function CoachExamAnalysis({result,history,advisor,externalAvailable,disabledReason,onPlan,serviceLevel=0,prepareMessage,compactCoach=false,children}:{children?:React.ReactNode;compactCoach?:boolean;prepareMessage?:(text:string)=>void;result:Result;history:Result[];advisor:string;externalAvailable:boolean;disabledReason:string;serviceLevel?:number;onPlan?:(v:ExamPlanHandoff)=>void}){
 const workspace=buildExamReviewWorkspace(result,history);
 if(workspace.status!=="ready")return <><div className="coachAnalysisNotice" role="status">{reasonText[workspace.reason]} برای بازبینی، ابتدا داده کارنامه را اصلاح کن.</div>{!compactCoach&&children}</>;
 return <ReviewSurface compactCoach={compactCoach} prepareMessage={prepareMessage} key={result._id+":"+workspace.signature} workspace={workspace} result={result} history={history} serviceLevel={serviceLevel} advisor={advisor} externalAvailable={externalAvailable} disabledReason={disabledReason} onPlan={onPlan}>{children}</ReviewSurface>;
}
function ReviewSurface({workspace,result,history,serviceLevel,advisor,externalAvailable,disabledReason,onPlan,prepareMessage,compactCoach,children}:{children?:React.ReactNode;compactCoach:boolean;prepareMessage?:(text:string)=>void;workspace:ExamWorkspace;result:Result;history:Result[];serviceLevel:number;advisor:string;externalAvailable:boolean;disabledReason:string;onPlan?:(v:ExamPlanHandoff)=>void}){
 const [filter,setFilter]=useState<"غلط"|"نزده"|"همه">("همه"),[draft,setDraft]=useState<Draft>(),[choices,setChoices]=useState<Record<string,Choice>>({}),[working,setWorking]=useState(false),[error,setError]=useState(""),[reviewed,setReviewed]=useState(false);
 const mounted=useRef(true),preview=useRef<HTMLTextAreaElement>(null),questions=useRef<HTMLDetailsElement>(null),draftHead=useRef<HTMLDivElement>(null);
 const [copied,markCopied]=useState(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const seed=localExamDraft(workspace);
 const modelAllowed=externalAvailable&&workspace.sourceRule==="verified"&&seed.items.length>0;
 const reason=workspace.sourceRule!=="verified"?"قاعدهٔ نمره‌دهی نسخه قدیمی ثبت نشده؛ تحلیل آنلاین غیرفعال است.":disabledReason;
 function beginDraft(data:ExamModelDraft,source:Draft["source"]){
   setDraft({data,source});setChoices(Object.fromEntries(data.items.map(x=>[x.evidenceId,{selected:false,note:""}])));setReviewed(false);markCopied(false);
 }
 async function requestModel(){
   if(!modelAllowed||working)return;
   setWorking(true);setError("");setReviewed(false);
   try{
     const reply=await api(advisor+"/exam-analysis",{resultId:result._id,signature:workspace.signature});
     if(!mounted.current)return;
     if(reply?.signature!==workspace.signature||reply?.source!=="model"||reply?.status!=="review-required")throw Error("پاسخ مربوط به این کارنامه نیست.");
     beginDraft(validateExamModelDraft(reply.draft,workspace),"model");
   } catch(e) {if(mounted.current)setError((e as Error).message||"پیشنهاد آماده نشد؛ شواهد محلی حفظ شده‌اند.");}
   finally{if(mounted.current)setWorking(false);}
 }
 function update(id:string,value:Partial<Choice>){setChoices(prev=>({...prev,[id]:{...prev[id],...value}}));setReviewed(false);markCopied(false);}
 const selected=draft?.data.items.filter(x=>choices[x.evidenceId]?.selected)||[];
 const accepted=selected.map(item=>{
   const topic=workspace.topics.find(x=>x.evidenceId===item.evidenceId)!;
   return `${topic.subject} · ${topic.topic}: ${fa(topic.wrong)} غلط و ${fa(topic.blank)} نزده از ${fa(topic.total)} سؤال. ${topic.sampleSmall?"نمونه کم است. ":""}${reviewActionLabel[item.action]}${choices[item.evidenceId].note.trim()?"\nیادداشت مشاور: "+choices[item.evidenceId].note.trim():""}`;
 }).join("\n\n");
 const reviewRows=workspace.rows.filter(r=>r.status!=="درست"&&(filter==="همه"||r.status===filter));
 return <section className="coachAnalysisWorkspace" aria-label="بازبینی تخصصی کارنامه">
   {!compactCoach&&<div className="coachAnalysisHeader"><div><h4>بازبینی</h4></div><ClipboardCheckIcon aria-hidden="true"/></div>}
   <div className="coachAnalysisMetrics">
     <div className={compactCoach?"coachCompactScore":undefined}><small>درصد خالص</small><strong>{fa(workspace.netPercent!)}٪</strong>{compactCoach&&<ScoreStrip score={workspace.totals}/>}</div>
     <div><small>پاسخ داده‌شده</small><strong>{fa(workspace.attemptPercent)}٪</strong></div>
     <div><small>دقت پاسخ‌ها</small><strong>{workspace.attemptedAccuracy===null?"—":fa(workspace.attemptedAccuracy)+"٪"}</strong></div>{compactCoach&&<div><small>برای مرور</small><strong>{fa(workspace.totals.wrong+workspace.totals.blank)}</strong></div>}
   </div>
   <dl className="coachAnalysisCounts" aria-label="تعداد پاسخ‌ها">
     {([["سؤال",workspace.totals.total],["درست",workspace.totals.correct],["غلط",workspace.totals.wrong],["نزده",workspace.totals.blank]] as const).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{fa(value)}</dd></div>)}
   </dl>
   {(!compactCoach||workspace.sourceRule==="legacy-local")&&<small className="coachAnalysisSource">{result.source?"منبع: "+result.source:"منبع نامشخص"}{workspace.sourceRule==="legacy-local"?" · قاعده نسخه قدیمی؛ فقط محاسبه محلی":""}</small>}
   {workspace.comparison&&<div className="coachAnalysisCompare"><b>مقایسه</b><div className="coachAnalysisComparisonValue"><small>همان نسخهٔ آزمون · {workspace.comparison.title}</small><strong>{fa(workspace.comparison.percent)}٪ → {fa(result.percent)}٪</strong><small>{fa(Math.abs(workspace.comparison.delta))} واحد درصد {workspace.comparison.delta>0?"بیشتر":workspace.comparison.delta<0?"کمتر":"بدون تغییر"}</small></div></div>}
   {compactCoach&&<div className="coachAnalysisButtons coachR2QuickActions"><button type="button" className="primary" onClick={()=>{if(questions.current){questions.current.open=true;questions.current.querySelector("summary")?.focus({preventScroll:true});questions.current.scrollIntoView({block:"start"});}}}>مرور غلط و نزده</button><button type="button" disabled={!seed.items.length||working} onClick={()=>{setError("");beginDraft(seed,"local");requestAnimationFrame(()=>draftHead.current?.scrollIntoView({block:"start"}));}}>پیش‌نویس بازبینی</button></div>}
   <details ref={questions} className="coachAnalysisQuestions"><summary>مرور غلط و نزده ({fa(workspace.totals.wrong+workspace.totals.blank)})</summary>
     <div className="coachAnalysisFilters" aria-label="فیلتر پاسخ‌ها">{(["همه","غلط","نزده"] as const).map(f=><button type="button" key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>
     {reviewRows.length?<div className="coachAnalysisQuestionList">{reviewRows.map(r=><div key={r.number}><span className="coachAnalysisNumber">{fa(r.number)}</span><span><b>{r.subject} · {r.topic}</b></span><strong data-status={r.status}>{r.status}</strong></div>)}</div>:<p role="status">در این فیلتر موردی ثبت نشده است.</p>}
   </details>
   {children}
   {serviceLevel>=2&&<Suspense fallback={<small role="status" className="coachAnalysisMeta">در حال آماده‌سازی تحلیل پیشرفته…</small>}><SaieExamInsights result={result} history={history} workspace={workspace} advisor={advisor} externalAvailable={modelAllowed} onReview={(data,source)=>{setError("");beginDraft(data,source);}}/></Suspense>}
   <div className="coachAnalysisAction">
     <h4><StarsIcon aria-hidden="true"/> پیش‌نویس بازبینی</h4>
     {seed.items.length?<div className="coachAnalysisButtons">{!compactCoach&&<button type="button" disabled={working} onClick={()=>{setError("");beginDraft(seed,"local")}}>ساخت چک‌لیست محلی</button>}<button type="button" disabled={!modelAllowed||working} onClick={()=>void requestModel()}>{working?"در حال تهیه پیش‌نویس…":"پیشنهاد تحلیل با AI"}</button></div>:<p role="status">در این کارنامه غلط یا نزده ثبت نشده است.</p>}
     {!modelAllowed&&seed.items.length>0&&<small className="coachAnalysisMeta" role="status">{reason||"مدل بیرونی برای این پرونده فعال نیست."}</small>}
     {error&&<p role="alert">{error}</p>}
   </div>
   {draft&&<div ref={draftHead} className="coachAnalysisDraft">
     <div className="coachAnalysisDraftHead"><b>{draft.source==="model"?"پیشنهاد مدل بیرونی":"چک‌لیست محلی"}</b><span>در انتظار بررسی مشاور</span></div>
     {draft.data.items.map((item,index)=>{
       const t=workspace.topics.find(topic=>topic.evidenceId===item.evidenceId)!;
       const choice=choices[item.evidenceId]||{selected:false,note:""};
       return <div key={item.evidenceId} className="coachAnalysisDraftItem">
         <label className="coachAnalysisApprove"><input type="checkbox" checked={choice.selected} aria-label={"انتخاب پیشنهاد "+fa(index+1)} onChange={event=>update(item.evidenceId,{selected:event.target.checked})}/>
           <span><b>{t.subject} · {t.topic}</b><small>{fa(t.wrong)} غلط · {fa(t.blank)} نزده از {fa(t.total)} سؤال{t.sampleSmall?" · نمونه کم":""}</small></span>
         </label>
         <p className="coachAnalysisRecommendation">{reviewActionLabel[item.action]}</p>
         <details className="coachAnalysisDraftDetail"><summary>شواهد و یادداشت{choice.note.trim()?" · ثبت‌شده":""}</summary>
           {!!t.wrongNumbers.length&&<small>غلط: {t.wrongNumbers.map(fa).join("، ")}</small>}
           {!!t.blankNumbers.length&&<small>نزده: {t.blankNumbers.map(fa).join("، ")}</small>}
           <label>یادداشت اصلاحی (اختیاری)<textarea aria-label={"یادداشت پیشنهاد "+fa(index+1)} rows={2} maxLength={300} value={choice.note} placeholder="یادداشت مشاور" onChange={event=>update(item.evidenceId,{note:event.target.value})}/></label>
         </details>
       </div>;
     })}
     <button type="button" disabled={!selected.length||reviewed} onClick={()=>setReviewed(true)}>مرور نهایی {selected.length?fa(selected.length)+" پیشنهاد":""}</button>
     {reviewed&&<div className="coachAnalysisReview"><div className="coachAnalysisReviewHead"><b>پیش‌نویس منتخب مشاور</b><button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(accepted);markCopied(true);}catch{preview.current?.focus();preview.current?.select();}}}>{copied?"کپی شد":"کپی متن"}</button></div><small className="coachAnalysisMeta">هنوز برای دانش‌آموز ارسال نشده.</small><textarea ref={preview} aria-label="پیش‌نویس منتخب مشاور" rows={Math.min(10,selected.length*3+2)} readOnly value={accepted}/>
       {prepareMessage && <button type="button" onClick={() => prepareMessage(result.title + "\n" + accepted)}>
         انتقال متن به پیش‌نویس گفت‌وگو
       </button>}
       {onPlan&&<button type="button" className="primary" onClick={()=>{try{onPlan(createExamPlanHandoff(advisor.replace(/^advisor\//,""),result,workspace,selected.map(x=>({...x,note:choices[x.evidenceId]?.note||""}))));}catch(e){setError((e as Error).message);}}}>انتقال پیشنهادهای بازبینی‌شده به برنامه‌ساز</button>}</div>}
   </div>}
 </section>;
}
