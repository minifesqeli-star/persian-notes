import { useEffect,useRef,useState } from "react";
import { ClipboardCheckIcon, FileDownloadIcon } from "@solar-icons/react/bold-duotone";
import { api,fa } from "./ui";
import { askUser } from "./Prompt";
import { EXAM_SOURCES, EXTERNAL_SCORE_RULE } from "../externalExamInput";
import { METADATA_CSV_TEMPLATE,MAX_METADATA_BYTES, type StructuredExamDraft } from "../api/saie/examMetadata";
import "./examMetadataImport.css";
import {ExamDateFields,examDay} from "./examDateFields";

type Status="draft"|"reviewing"|"committed"|"expired";
type DraftSummary={draftId:string;status:Status;title:string;source:string;examDate:string;score:StructuredExamDraft["score"];createdAt:string;expiresAt?:string|null;resultId:string|null};
type DraftDetail={draftId:string;status:Status;draftDigest:string;createdAt:string;expiresAt?:string|null;resultId:string|null;summary:{title:string;source:string;examDate:string;score:StructuredExamDraft["score"]};preview:StructuredExamDraft|null};
const labels:Record<Status,string>={draft:"پیش‌نویس",reviewing:"تأیید ثبت‌شده · نتیجه هنوز در انتظار",committed:"کارنامه ثبت‌شده",expired:"بازه بازبینی پایان‌یافته"};
const provenance:Record<string,string>={"coach-classified":"طبقه‌بندی مشاور","report-label":"برچسب کارنامه","coach-provided":"ارائه مشاور","student-reported":"خوداظهاری دانش‌آموز","coach-reported":"گزارش مشاور","timer-log-reported":"زمان گزارش‌شده از لاگ","coach-reviewed":"بازبینی مشاور"};
const cause:Record<string,string>={concept:"مفهومی",calculation:"محاسباتی",retrieval:"بازیابی",time:"زمان",reading:"خواندن صورت سؤال",strategy:"راهبرد"};
function scoreLine(s:StructuredExamDraft["score"]){return fa(s.total)+" سؤال · "+fa(s.correct)+" درست · "+fa(s.wrong)+" غلط · "+fa(s.blank)+" نزده"}
function template(){
 const a=document.createElement("a");const url=URL.createObjectURL(new Blob(["\ufeff"+METADATA_CSV_TEMPLATE],{type:"text/csv;charset=utf-8"}));
 a.href=url;a.download="sampa-exam-metadata.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function getDetail(value:any):DraftDetail{
 if(!value||typeof value.draftId!=="string"||!["draft","reviewing","committed","expired"].includes(value.status)||typeof value.draftDigest!=="string"||!value.summary?.score||((value.status==="draft"||value.status==="reviewing")&&!Array.isArray(value.preview?.rows)))throw Error("پاسخ پیش‌نویس قابل استفاده نیست؛ دوباره دریافت کن.");
 return value as DraftDetail;
}
export function ExamMetadataImport({student,onCommitted,compactCoach=false}:{compactCoach?:boolean;student:string;onCommitted:()=>Promise<void>}){
 const [examDate,setExamDate]=useState("");
 const path="exams/"+student+"/metadata";
 const [open,setOpen]=useState(false),[format,setFormat]=useState<"csv"|"json">("csv"),[raw,setRaw]=useState("");
 const [drafts,setDrafts]=useState<DraftSummary[]>([]),[detail,setDetail]=useState<DraftDetail>(),[listLoading,setListLoading]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[confirmed,setConfirmed]=useState(false),[stale,setStale]=useState(false),[refreshRequired,setRefreshRequired]=useState(false);
 const [filter,setFilter]=useState<"all"|"wrong"|"blank">("all");
 const mounted=useRef(true),operation=useRef(false),listRequest=useRef(0);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;listRequest.current++}},[]);
 async function refreshList(){
  const request=++listRequest.current;setListLoading(true);
  try{const response=await api(path);if(mounted.current&&request===listRequest.current){if(!Array.isArray(response.drafts))throw Error("فهرست پیش‌نویس قابل خواندن نیست.");setDrafts(response.drafts)}}
  catch(e){if(mounted.current&&request===listRequest.current)setError((e as Error).message)}
  finally{if(mounted.current&&request===listRequest.current)setListLoading(false)}
 }
 useEffect(()=>{if(open)void refreshList()},[open]);
 useEffect(()=>{
  if(detail?.status!=="draft"||!detail.expiresAt)return;
  const end=Date.parse(detail.expiresAt);if(!Number.isFinite(end))return;
  const check=()=>{if(Date.now()>=end){setDetail(current=>current?.draftId===detail.draftId&&current.status==="draft"?{...current,status:"expired",preview:null}:current);setConfirmed(false)}};
  check();const timer=window.setInterval(check,60000);
  return ()=>window.clearInterval(timer);
 },[detail?.draftId,detail?.status,detail?.expiresAt]);
 function select(value:DraftDetail){setDetail(value);setConfirmed(false);setFilter("all");setRefreshRequired(false);setStale(false)}
 async function guarded(fn:()=>Promise<void>){
  if(operation.current)return;operation.current=true;setBusy(true);setError("");setNotice("");
  try{await fn()}catch(e){if(mounted.current)setError((e as Error).message)}
  finally{operation.current=false;if(mounted.current)setBusy(false)}
 }
 async function fileRead(file:File|null){
  if(!file)return;setError("");
  if(file.size>MAX_METADATA_BYTES){setError("حداکثر حجم فراداده ۱۲۸ کیلوبایت است.");return}
  try{const value=await file.text();if(!mounted.current)return;setRaw(value);if(file.name.toLowerCase().endsWith(".json"))setFormat("json");else if(file.name.toLowerCase().endsWith(".csv"))setFormat("csv")}
  catch{if(mounted.current)setError("خواندن فایل ممکن نشد.")}
 }
 async function openDraft(id:string){await guarded(async()=>{const value=getDetail(await api(path+"/"+id));if(!mounted.current)return;select(value);if(value.status==="committed"){try{await onCommitted()}catch{if(mounted.current)setStale(true)}}})}
 async function create(form:HTMLFormElement){
  await guarded(async()=>{
   if(new TextEncoder().encode(raw).length>MAX_METADATA_BYTES)throw Error("حجم فراداده بیش از ۱۲۸ کیلوبایت است.");
   const fields=new FormData(form),get=(name:string)=>String(fields.get(name)||"");
   const counts=[get("correct"),get("wrong"),get("blank")];
   const input={title:get("title"),source:get("source"),examDate:compactCoach?examDate:get("examDate"),scoringRule:get("rule")==="on"?EXTERNAL_SCORE_RULE:"",
     sourceRef:get("sourceRef"),stateBasis:get("stateBasis"),format,raw,expectedTotal:get("expectedTotal"),
     ...(counts.some(Boolean)?{expectedCounts:{correct:counts[0],wrong:counts[1],blank:counts[2]}}:{}),
     ...(get("expectedPercent")?{expectedPercent:get("expectedPercent")}:{}) ,...(get("rank")?{rank:get("rank")}:{}) ,...(get("scaled")?{scaled:get("scaled")}:{})};
   const result=getDetail(await api(path,input));if(!mounted.current)return;
   select(result);setRaw("");form.reset();setExamDate("");setNotice("پیش‌نویس ذخیره شد؛ هنوز کارنامه‌ای ثبت نشده است.");await refreshList();
  });
 }
 async function commit(){
  if(!detail||!confirmed||refreshRequired||!["draft","reviewing"].includes(detail.status))return;
  const current=detail;
  await guarded(async()=>{
   if(!await askUser("ثبت نهایی کارنامهٔ واردشده","ردیف‌ها و منشأ داده را بررسی کرده‌ای؟ با ثبت نهایی، نتیجه این کارنامه در پرونده دانش‌آموز اضافه می‌شود. کلید یا فرم رسمی مستقلاً تأیید نمی‌شود.","تأیید و ثبت کارنامه"))return;
   if(!mounted.current)return;
   let response:any;
   try{response=await api(path+"/"+current.draftId+"/review",{confirmed:true,draftDigest:current.draftDigest})}
   catch(e){if(mounted.current)setRefreshRequired(true);throw e}
   if(response?.status!=="committed"||response?.resultId!==current.draftId){if(mounted.current)setRefreshRequired(true);throw Error("وضعیت ثبت نامشخص است؛ ابتدا وضعیت پیش‌نویس را دریافت کن.")}
   if(!mounted.current)return;
   setDetail({...current,status:"committed",resultId:response.resultId,preview:null});setConfirmed(false);setNotice("کارنامه با منشأ واردشده ثبت شد؛ تأیید رسمی کلید نیست.");
   try{await onCommitted();setStale(false)}catch{if(mounted.current)setStale(true)}
   await refreshList();
  });
 }
 async function discard(){
  if(!detail||!["draft","expired"].includes(detail.status))return;
  const current=detail;
  await guarded(async()=>{
   if(!await askUser("حذف پیش‌نویس","پیش‌نویس و فراداده‌اش حذف می‌شود؛ کارنامه‌ای ایجاد نشده است.","حذف پیش‌نویس"))return;
   if(!mounted.current)return;
   const reply=await api(path+"/"+current.draftId+"/discard",{confirmed:true,draftDigest:current.draftDigest});
   if(reply?.status!=="discarded")throw Error("وضعیت حذف نامشخص است؛ فهرست را دوباره دریافت کن.");
   if(mounted.current){setDetail(undefined);setConfirmed(false);setNotice("پیش‌نویس حذف شد.");await refreshList()}
  });
 }
 const preview=detail?.preview;
 const visible=preview?.rows.filter(r=>filter==="all"||(filter==="wrong"?r.status==="غلط":r.status==="نزده"))||[];
 return <details className="panel examMetadataImport" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary><ClipboardCheckIcon aria-hidden="true"/> ثبت دقیق سؤال‌به‌سؤال · CSV / JSON</summary>
  {open&&<div className="emi-body">
   <p>فقط فراداده و وضعیت پاسخ هر سؤال وارد شود؛ متن سؤال، گزینه، کلید خام، تصویر کارنامه یا اطلاعات هویتی را وارد نکن. وضعیت پاسخ از کارنامه یا بررسی کلید ارائه‌شده توسط مشاور می‌آید، نه تأیید رسمی مؤسسه.</p>
   <div className="emi-listHead"><h4>پیش‌نویس‌های اخیر</h4><button type="button" disabled={busy||listLoading} onClick={()=>void refreshList()}>دریافت دوباره</button></div>
   {listLoading?<p role="status">دریافت پیش‌نویس‌ها…</p>:!drafts.length?<p>پیش‌نویس ثبت‌شده‌ای نیست.</p>:<div className="emi-draftList">{drafts.map(d=><button type="button" key={d.draftId} disabled={busy} onClick={()=>void openDraft(d.draftId)}><span><b>{d.title}</b><small>{d.source} · {compactCoach?examDay(d.examDate):d.examDate}</small></span><span className="chip">{labels[d.status]}</span></button>)}</div>}
   {!detail&&<form className="emi-form" onSubmit={e=>{e.preventDefault();void create(e.currentTarget)}}>
    <h4>ورود فراداده جدید</h4>
    <label>عنوان آزمون<input name="title" required maxLength={140} disabled={busy}/></label>
    <div className="emi-pair"><label>منبع گزارش<select name="source" defaultValue="نامشخص" disabled={busy}>{EXAM_SOURCES.map(s=><option key={s}>{s}</option>)}</select></label>{!compactCoach&&<label>تاریخ میلادی آزمون<input type="date" name="examDate" required disabled={busy}/></label>}</div>
    {compactCoach&&<ExamDateFields onChange={setExamDate}/>}
    <div className="emi-pair"><label>مبنای وضعیت پاسخ<select name="stateBasis" required defaultValue="" disabled={busy}><option value="">انتخاب مبنا</option><option value="provided-key">کلید ارائه‌شده و بررسی‌شده توسط مشاور</option><option value="score-sheet">وضعیت‌های اعلام‌شده در کارنامه</option></select></label><label>تعداد کل سؤال<input name="expectedTotal" type="number" min={1} max={200} required disabled={busy}/></label></div>
    <label>شناسه داخلی مرجع کارنامه<input name="sourceRef" maxLength={120} required disabled={busy} placeholder="شناسه کوتاه بدون اطلاعات تماس"/></label>
    <details className="emi-extra"><summary>کنترل شمارش یا درصد مرجع (اختیاری)</summary><small>اگر یکی از شمارش‌ها را وارد می‌کنی هر سه را مشخص کن. درصد پس از گرد کردن یک رقم اعشار کنترل می‌شود.</small>
      <div className="emi-counts">{[["correct","درست"],["wrong","غلط"],["blank","نزده"]].map(([name,label])=><label key={name}>{label}<input type="number" min={0} max={200} name={name} disabled={busy}/></label>)}</div>
      <div className="emi-pair"><label>درصد مرجع<input type="number" name="expectedPercent" step=".01" min="-33.34" max="100" disabled={busy}/></label><label>تراز گزارش‌شده<input type="number" name="scaled" min={0} max={99999} disabled={busy}/></label></div><label>رتبه گزارش‌شده<input type="number" name="rank" min={1} max={9999999} disabled={busy}/></label>
    </details>
    <div className="emi-listHead"><h4>ردیف‌های سؤال</h4><button type="button" onClick={template}><FileDownloadIcon aria-hidden="true"/> الگوی خالی CSV</button></div>
    <details className="emi-extra"><summary>راهنمای ستون‌ها و JSON</summary>
     <p>ستون‌های الزامی: number، subject، topic، state، classificationSource، classificationRef، difficulty. وضعیت: correct / wrong / blank. دشواری: آسان، متوسط، سخت یا نامشخص. منشأ دسته‌بندی: coach-classified یا report-label.</p>
     <p>برای دشواری مشخص، difficultySource و difficultyRef لازم است. مهارت اختیاری: skill، skillSource، skillRef. منشأ برچسب: coach-provided یا report-label. زمان اختیاری: timeSeconds، timeSource، timeRef؛ منشأ student-reported / coach-reported / timer-log-reported. این زمان‌ها در این فرم اندازه‌گیری رسمی محسوب نمی‌شوند.</p>
     <p>علت احتمالی اختیاری برای غلط و نزده: cause (concept, calculation, retrieval, time, reading, strategy)، causeSource و causeRef. منشأ student-reported یا coach-reviewed. در JSON فقط آرایه اشیای همین ستون‌ها، بدون متن سؤال یا گزینه‌ها.</p>
    </details>
    <label>قالب<select aria-label="قالب فراداده" value={format} onChange={e=>setFormat(e.target.value as "csv"|"json")} disabled={busy}><option value="csv">CSV</option><option value="json">JSON</option></select></label>
    <label>فایل فراداده (حداکثر ۱۲۸ کیلوبایت)<input type="file" accept=".csv,.json,text/csv,application/json" disabled={busy} onChange={e=>void fileRead(e.target.files?.[0]||null)}/></label>
    <label>یا محتوای CSV / JSON<textarea rows={6} dir="ltr" value={raw} onChange={e=>setRaw(e.target.value)} maxLength={MAX_METADATA_BYTES} required disabled={busy}/></label>
    <label className="emi-check"><input type="checkbox" name="rule" required disabled={busy}/>قاعده نمره‌دهی این آزمون، کسر یک پاسخ درست در ازای سه پاسخ غلط است.</label>
    <button className="primary" type="submit" disabled={busy||!raw.trim()||(compactCoach&&!examDate)}>محاسبه و ساخت پیش‌نویس</button>
   </form>}
   {detail&&<section className="emi-preview" aria-label="بازبینی فراداده">
    <div className="emi-listHead"><div><h4>{detail.summary.title}</h4><small>{detail.summary.source} · {compactCoach?examDay(detail.summary.examDate):detail.summary.examDate}{detail.expiresAt?" · اعتبار بازبینی تا "+new Date(detail.expiresAt).toLocaleDateString("fa-IR",{timeZone:"Asia/Tehran"}):""}</small></div><span className="chip">{labels[detail.status]}</span></div>
    <div className="emi-score"><div><small>درصد محاسبه‌شده</small><strong>{fa(detail.summary.score.percent)}٪</strong></div><span>{scoreLine(detail.summary.score)}</span></div>
    {preview&&<>
     <p className="emi-warning">کلید یا فرم رسمی مستقلاً تأیید نشده است. علت خطا، مهارت، دشواری و زمان فقط با منشأ گزارش واردشده نمایش داده می‌شوند.</p>
     <small>مرجع کارنامه: {preview.sourceRef}</small>
     <div className="emi-filters" aria-label="فیلتر ردیف‌ها">{([["all","همه"],["wrong","غلط"],["blank","نزده"]] as const).map(([v,label])=><button key={v} type="button" aria-pressed={filter===v} onClick={()=>setFilter(v)}>{label}</button>)}</div>
     <div className="emi-rows" tabIndex={0} aria-label="ردیف‌های دقیق سؤال">{visible.length?visible.map(r=><article key={r.number} className="emi-row">
      <div className="emi-rowTitle"><span className="emi-number">{fa(r.number)}</span><div><b>{r.subject} · {r.topic}</b><small>{provenance[r.classification.source]} · {r.classification.reference}</small></div><b>{r.status}</b></div>
      <small>دشواری: {r.difficulty}{r.difficultyEvidence?" · "+provenance[r.difficultyEvidence.source]+" · "+r.difficultyEvidence.reference:""}</small>
      {r.skill&&<small>مهارت گزارش‌شده: {r.skill.label} · {provenance[r.skill.source]} · {r.skill.reference}</small>}
      {r.timing&&<small>زمان گزارش‌شده: {fa(r.timing.seconds)} ثانیه · {provenance[r.timing.source]} · {r.timing.reference}</small>}
      {r.cause&&<small>فرضیه علت: {cause[r.cause.code]} · {provenance[r.cause.source]} · {r.cause.reference}</small>}
     </article>):<p role="status">در این فیلتر ردیفی وجود ندارد.</p>}</div>
     <label className="emi-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy||refreshRequired}/>تعداد، وضعیت و منشأ ردیف‌ها را بازبینی کردم؛ ثبت به معنای تأیید رسمی کلید نیست.</label>
     <div className="emi-actions"><button type="button" className="primary" disabled={!confirmed||busy||refreshRequired} onClick={()=>void commit()}>بازبینی نهایی و ثبت کارنامه</button>{detail.status==="draft"&&<button type="button" disabled={busy} onClick={()=>void discard()}>حذف پیش‌نویس</button>}</div>
    </>}
    {refreshRequired&&<div role="status"><p>وضعیت ثبت را قبل از تکرار بررسی کن.</p><button type="button" disabled={busy} onClick={()=>void openDraft(detail.draftId)}>دریافت وضعیت پیش‌نویس</button></div>}
    {detail.status==="expired"&&<div role="status"><p>بازه بازبینی این پیش‌نویس پایان یافته است؛ محتوا برای ثبت نهایی در دسترس نیست. پیش‌نویس تازه بساز یا این پیش‌نویس را حذف کن.</p><button type="button" disabled={busy} onClick={()=>void discard()}>حذف پیش‌نویس</button></div>}
    {detail.status==="committed"&&<p role="status">کارنامه ثبت شده است. این پیش‌نویس دوباره قابل ثبت نیست.</p>}
    {stale&&<div role="status"><p>کارنامه ثبت شد؛ دریافت اطلاعات تازه ناموفق بود. دوباره ثبت نکن.</p><button type="button" disabled={busy} onClick={()=>void guarded(async()=>{await onCommitted();setStale(false)})}>دریافت دوباره کارنامه‌ها</button></div>}
    <button type="button" disabled={busy} onClick={()=>{setDetail(undefined);setConfirmed(false);setRefreshRequired(false)}}>بازگشت به ورودی جدید</button>
   </section>}
   {notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className="emi-error">{error}</p>}
  </div>}
 </details>
}
