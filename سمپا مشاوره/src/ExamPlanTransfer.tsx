import {useEffect,useState} from "react";
import {api,fa} from "./ui";
import {when,type Plan} from "../plan";
import {reviewActionLabel} from "../examAnalysisWorkspace";
import {previewExamPlan,verifyExamPlanHandoff,type ExamPlanHandoff,type ExamPlanEffort} from "../examPlanHandoff";
import {Changes} from "./Revisions";
import "./planAssistant.css";
export function ExamPlanTransfer({handoff,p,student,capacity,apply,reject}:{handoff:ExamPlanHandoff;p:Plan;student:string;capacity:number;apply:(v:Plan)=>void;reject:()=>void}){
 const [efforts,setEfforts]=useState<Record<string,ExamPlanEffort>>(()=>Object.fromEntries(handoff.actions.map(a=>[a.evidenceId,{minutes:"",tests:"",selected:true}])));
 const [valid,setValid]=useState<boolean|null>(),[attempt,retry]=useState(0),[review,showReview]=useState(false);
 const key=JSON.stringify([student,p,capacity,efforts,handoff.signature]);
 const [binding,bind]=useState("");
 useEffect(()=>{
   let active=true;setValid(undefined);
   api("exams/"+student).then(v=>{if(active)setValid(verifyExamPlanHandoff(handoff,student,Array.isArray(v.results)?v.results:[]));}).catch(()=>{if(active)setValid(null)});
   return()=>{active=false;};
 },[student,handoff,attempt]);
 function update(id:string,value:Partial<ExamPlanEffort>){setEfforts(v=>({...v,[id]:{...v[id],...value}}));showReview(false);}
 const selected=handoff.actions.filter(a=>efforts[a.evidenceId]?.selected);
 let result:ReturnType<typeof previewExamPlan>|undefined,previewError="";
 if(valid===true&&review&&binding===key)try{result=previewExamPlan(p,handoff,student,efforts,capacity);}catch(e){previewError=(e as Error).message||"پیش‌نمایش ممکن نیست.";}
 return <section className="planAssistant examPlanTransfer" aria-label="انتقال پیشنهاد آزمون">
   <div className="assistantHeader"><div><h3>فعالیت‌های آزمون بازبینی‌شده</h3><span>{handoff.title} · {handoff.source}{handoff.date?" · "+new Date(handoff.date+"T12:00:00Z").toLocaleDateString("fa-IR"):""} · شناسه {handoff.resultId.slice(-8)}</span></div></div>
   <p className="assistantNotice">زمان و تعداد تست از کارنامه قابل برداشت نیست. خودت حجم هر فعالیت را تعیین کن؛ صفر تست مجاز است.</p>
   {valid===undefined?<p role="status">بررسی شواهد کارنامه…</p>:valid===null?<p role="status">دریافت کارنامه ناموفق بود. <button onClick={()=>retry(n=>n+1)}>تلاش دوباره</button></p>:valid===false?<p role="alert">کارنامه یا پرونده تغییر کرده است؛ بازبینی تازه لازم است.</p>:<>
   <div className="examTransferList">{handoff.actions.map((a,i)=>{
      const effort=efforts[a.evidenceId];
      return <fieldset key={a.evidenceId} className="assistantTask">
        <legend>{a.subject} · {a.topic}</legend>
        <label className="examTransferChoice"><input type="checkbox" checked={effort.selected} aria-label={"انتخاب فعالیت آزمون "+fa(i+1)} onChange={e=>update(a.evidenceId,{selected:e.target.checked})}/><span>{reviewActionLabel[a.action]}</span></label>
        <small>{fa(a.wrong)} غلط · {fa(a.blank)} نزده از {fa(a.total)} سؤال{a.sampleSmall?" · نمونه کم":""}</small>
        {!!a.wrongNumbers.length&&<small>غلط: {a.wrongNumbers.map(fa).join("، ")}</small>}
        {!!a.blankNumbers.length&&<small>نزده: {a.blankNumbers.map(fa).join("، ")}</small>}
        {a.note&&<small>یادداشت مشاور: {a.note}</small>}
        {effort.selected&&<div className="assistantNumbers">
          <label>مدت (دقیقه)<input type="number" min={1} max={360} placeholder="تعیین کن" value={effort.minutes} aria-label={"مدت فعالیت آزمون "+fa(i+1)} onChange={e=>update(a.evidenceId,{minutes:e.target.value})}/></label>
          <label>تعداد تست<input type="number" min={0} max={500} placeholder="تعیین کن" value={effort.tests} aria-label={"تست فعالیت آزمون "+fa(i+1)} onChange={e=>update(a.evidenceId,{tests:e.target.value})}/></label>
        </div>}
      </fieldset>})}</div>
   <button type="button" className="primary assistantBuildPersonal" disabled={!selected.length} onClick={()=>{bind(key);showReview(true)}}>پیش‌نمایش {fa(selected.length)} فعالیت</button>
   {previewError&&<p role="alert" className="assistantNotice">{previewError}</p>}
   {result&&<div className="assistantReview">
      {result.items.map(({action,suggestion})=><p key={action.evidenceId} className="assistantNotice">{action.subject} · {action.topic} ← {when(p.startDate,Number(suggestion.key.split("_")[0])).caption} · پارت {fa(Number(suggestion.key.split("_")[1])+1)}</p>)}
      {!!result.unplaced.length&&<div role="status" className="assistantNotice"><strong>فعالیت‌های جایگذاری‌نشده ({fa(result.unplaced.length)})</strong><ul>{result.unplaced.map(({action,reason})=><li key={action.evidenceId}>{action.topic} · {reason}</li>)}</ul></div>}
      {!!result.items.length&&<><Changes before={p} after={result.plan}/><small>با تأیید، فقط پیش‌نویس در ویرایشگر اعمال و با سازوکار عادی ذخیره می‌شود؛ برنامه منتشر نخواهد شد.</small><button type="button" className="primary assistantApply" onClick={()=>{if(binding===key&&valid===true)apply(result.plan)}}>تأیید و اعمال {fa(result.items.length)} فعالیت در پیش‌نویس</button></>}
   </div>}
   {review&&binding!==key&&<p role="status">برنامه یا ظرفیت تغییر کرده است؛ پیش‌نمایش تازه بساز.</p>}
   </>}
   <button type="button" onClick={reject}>رد همه و بازگشت به برنامه</button>
 </section>;
}
