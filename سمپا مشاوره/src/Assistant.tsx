import { useEffect, useRef, useState } from "react";
import { Suggestion, proposals, propose } from "../suggestions";
import { Plan, when, sessions, today, serial } from "../plan";
import type { Student, RecordData, Version } from "./types";
import type { Result } from "../academic";
import { buildPersonalContext, historyIds, historyWindow, placePersonalContext, type PersonalEvidence } from "../personalPlanSuggestion";
import { Form, api, fa } from "./ui";
import { Changes } from "./Revisions";
import { localPlanBatch, validateLocalPlanBatch } from "../localPlanSuggestion";
import { draftContextMatches, planDraftContext } from "../planDraftContext";
import { StarsIcon, ClockCircleIcon, CloseIcon, CheckCircleIcon } from "@solar-icons/react/bold-duotone";
import "./planAssistant.css";
export function Assistant({
  p,
  student,
  capacity,
  apply,
  profile,
  data,
  base,
}: {
  p: Plan;
  student: string;
  profile: Student;
  data: RecordData;
  base: string;
  capacity: number;
  apply: (v: Plan) => void;
}) {
  const [items, set] = useState<Suggestion[]>([]),
    [chosen, pick] = useState<number[]>([]),
    [source, setSource] = useState<"local" | "personal" | "external">("local"),
    [history,setHistory] = useState<Version[] | null>(),
    [exams,setExams] = useState<Result[] | null>(),
    [historyAttempt,retryHistory] = useState(0),
    [personalEvidence,setPersonalEvidence] = useState<PersonalEvidence[]>([]),
    [planningConsentRequired,setPlanningConsentRequired] = useState(false),
    [externalAvailable, setExternalAvailable] = useState(false),
    [taskCount, setTaskCount] = useState(1),
    [unplaced, setUnplaced] = useState<(ReturnType<typeof localPlanBatch>["unplaced"][number]&{reason?:string})[]>([]),
    [draftContext,setDraftContext] = useState<string>(),[lateNotice,setLateNotice]=useState(false);
  const now=today();
  const prior=historyWindow(p,now);
  const versions = data.current && !data.versions.some(v=>v._id===data.current?._id) ? [data.current,...data.versions] : data.versions;
  const ids = historyIds(p,versions,now);
  const idsKey = ids.join("|");
  useEffect(()=>{
    let active=true;setHistory(undefined);
    Promise.all(ids.map(id=>data.current?._id===id?Promise.resolve(data.current):api(base+"/history/"+id)))
      .then(items=>{if(active)setHistory(items);})
      .catch(()=>{if(active)setHistory(null);});
    return()=>{active=false;};
  },[idsKey,base,student,data.current,historyAttempt]);
  useEffect(()=>{
    let active=true;setExams(undefined);
    api("exams/"+student).then(v=>{if(active)setExams(Array.isArray(v.results)?v.results:[]);}).catch(()=>{if(active)setExams(null);});
    return()=>{active=false;};
  },[student,historyAttempt]);
  const evidence=buildPersonalContext(p,profile,history||[],data.reports,now,exams||[]);
  const context=JSON.stringify([planDraftContext(student,p,capacity),profile.subjects,profile.goal,profile.level,profile.availability,profile.dailyMinutes,idsKey,history,exams,data.reports,serial(now)]);
  const currentContext=useRef(context),requestRevision=useRef(0);
  currentContext.current=context;
  const stale=(items.length>0||unplaced.length>0)&&!draftContextMatches(draftContext,context);
  function reset(){
    requestRevision.current++;
    set([]);pick([]);setUnplaced([]);setPersonalEvidence([]);setDraftContext(undefined);setLateNotice(false);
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
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (reviewing) reviewHeading.current?.focus(); }, [reviewing]);
  let candidate: Plan | undefined,
    error = "";
  if (!stale && chosen.length)
    try {
      const selected = items.filter((_, i) => chosen.includes(i));
      candidate = source !== "external"
        ? validateLocalPlanBatch(p, selected, capacity)
        : propose(p, selected, capacity);
    } catch (e) {
      error = (e as Error).message;
    }
  return (
    <section className="planAssistant" aria-label="دستیار برنامه‌ساز">
      <div className="assistantInput" hidden={reviewing}>
        <div className="assistantHeader">
          <StarsIcon aria-hidden="true" />
          <div><h3>پیشنهاد برنامهٔ شخصی</h3><span>محلی · بدون ارسال داده</span></div>
        </div>
        <div className="assistantPersonal">
          <div className="assistantStudent"><strong>{profile.name}</strong><small>{[profile.grade,profile.level].filter(Boolean).join(" · ")}</small></div>
          <div className="assistantCapacity"><span>ظرفیت ثبت‌شده</span><strong>{capacity>0?fa(capacity)+" دقیقه در روز":"نامشخص"}</strong></div>
          {profile.goal&&<p className="assistantProfileGoal">هدف: {profile.goal}</p>}
          {history===undefined?<p role="status">در حال بررسی تاریخچه و گزارش‌ها…</p>:history===null?<div className="assistantNotice"><p>دسترسی به تاریخچه ناموفق بود، پیشنهاد شخصی متوقف شد.</p><button onClick={()=>retryHistory(n=>n+1)}>تلاش دوباره</button></div>:<>
            <div className="assistantEvidenceMetrics" aria-label="شواهد هفته اخیر"><div><strong>{fa(evidence.reported)}</strong><small>گزارش معتبر</small></div><div><strong>{fa(evidence.unfinished)}</strong><small>ناتمام قطعی</small></div><div><strong>{fa(evidence.unreported)}</strong><small>بدون گزارش</small></div></div>
            <div className="assistantHistorySummary"><span>روزهای دارای برنامه</span><b>{fa(evidence.covered)} از ۷</b><span>درس نیازمند بررسی</span><b>{fa(evidence.profileWeak)}</b>{!!evidence.reported&&<><span>زمان برنامه</span><b>{fa(evidence.plannedMinutes)} دقیقه</b><span>زمان ثبت‌شده</span><b>{fa(evidence.actualMinutes)} دقیقه</b></>}</div>
            {!!evidence.reported&&(evidence.unreported>0||evidence.covered!==7)&&<small className="assistantHistoryNote">پوشش ناقص؛ بدون مقایسهٔ زمان</small>}
            {exams===undefined?<p role="status">در حال بررسی آزمون اخیر…</p>:exams===null?<p className="assistantHistoryNote">آزمون در دسترس نبود؛ پیشنهاد بر اساس گزارش مطالعه است.</p>:evidence.examMatches>0?<p className="assistantHistoryNote">{fa(evidence.examMatches)} مبحث مرتبط با آزمون اخیر</p>:null}
            {evidence.unreported>0&&<small className="assistantHistoryNote">بی‌گزارش به معنی انجام‌نشده نیست.</small>}
            {evidence.candidates.length>0?<><button type="button" className="primary assistantBuildPersonal" disabled={exams===undefined} onClick={()=>{
              reset();setSource("personal");
              const draft=placePersonalContext(p,evidence,capacity);
              setDraftContext(context);set(draft.items);pick(draft.items.map((_,i)=>i));setUnplaced(draft.unplaced);setPersonalEvidence(draft.evidence);
            }}>ساخت {fa(evidence.candidates.length)} پیشنهاد شخصی</button></>:<p className="assistantNotice">برای ساخت پیشنهاد شخصی، هنوز فعالیت دارای گزارش معتبر و حجم مشخص پیدا نشد. از افزودن دستی استفاده کن.</p>}
            {evidence.missing.length>0&&<details className="assistantMissing"><summary>نیاز به تصمیم مشاور ({fa(evidence.missing.length)})</summary>{evidence.missing.map((x,i)=><div key={i}><strong>{x.subject} · {x.topic}</strong><small>{x.reason}</small></div>)}</details>}
            {prior.fromDay>=p.weeksCount*7&&<p role="status" className="assistantNotice">این برنامه در گذشته است؛ برای جایگذاری شخصی هفتهٔ جدید را انتخاب کن.</p>}
            {!p.parts.length&&<p className="assistantNotice">ابتدا پارت‌بندی برنامه را مشخص کن؛ هیچ زمان پیش‌فرضی ساخته نمی‌شود.</p>}
          </>}
        </div>
        <details className="assistantManual" open={!evidence.candidates.length}>
        <summary>افزودن فعالیت به‌صورت دستی</summary>
        <Form label="ساخت پیش‌نویس محلی" save={async (v) => {
          reset(); setSource("local");
          const tasks = Array.from({length:taskCount}, (_,i)=>({
            subject: v["subject"+i], topic: v["topic"+i],
            minutes: Number(v["minutes"+i]), tests: Number(v["tests"+i]),
          }));
          const draft = localPlanBatch(p, tasks, capacity);
          setDraftContext(context); set(draft.items); pick(draft.items.map((_,i)=>i)); setUnplaced(draft.unplaced);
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
            {taskCount<5 && <button type="button" onClick={()=>setTaskCount(n=>n+1)}>＋ افزودن فعالیت</button>}
            {taskCount>1 && <button type="button" aria-label="حذف فعالیت آخر" title="حذف فعالیت آخر" onClick={()=>setTaskCount(n=>n-1)}><CloseIcon aria-hidden="true"/> حذف آخر</button>}
          </div>
        </Form>
        </details>
        {!externalAvailable ? <small className="assistantExternalStatus" role="status">مدل بیرونی برای این پرونده فعال نیست.{planningConsentRequired&&" رضایت تازه برای استفاده از سابقه لازم است."}</small> : <details className="assistantExternal">
          <summary>پیشنهاد مدل بیرونی</summary>
          <p>با رضایت دانش‌آموز، درس، مبحث، زمان‌ها و عملکرد درسی برای تحلیل ارسال می‌شود. در متن نام و اطلاعات شخصی ننویس.</p>
          <Form label="دریافت پیشنهاد" save={async (v) => {
            reset();
            const revision=requestRevision.current;
            const requestedContext=context;
            setSource("external");
            const r = await api("advisor/" + student, {operation:"revise",plan:p,prompt:v.prompt});
            if(revision!==requestRevision.current) return;
            if(!draftContextMatches(requestedContext,currentContext.current)){setLateNotice(true);return;}
            const list=proposals.parse(r.items);
            setDraftContext(requestedContext);set(list);pick(list.map((_, i) => i));
          }}>
            <label>درخواست<textarea required name="prompt" placeholder="تغییر مورد نظر در برنامه" /></label>
          </Form>
        </details>}
      </div>
      {(stale||lateNotice)&&<p className="assistantNotice" role="status">برنامه، ظرفیت یا گزارش تغییر کرده است؛ پیشنهاد تازه بساز.</p>}
      {reviewing && (
        <div className="assistantReview">
          <div className="assistantHeader">
            <CheckCircleIcon aria-hidden="true"/>
            <div><h3 ref={reviewHeading} tabIndex={-1}>بازبینی پیشنهادها</h3><span>{source==="personal"?"بر اساس پرونده و گزارش":source==="local"?"پیشنهاد محلی":"پیشنهاد مدل بیرونی"} · قبل از انتشار</span></div>
          </div>
          {!stale && <>
            <div className="assistantReviewStats">
              <div><span>انتخاب‌شده</span><strong>{fa(chosen.length)} از {fa(items.length)}</strong></div>
              <div><span>زمان مطالعه</span><strong>{fa(total(p))}{candidate ? " ← "+fa(total(candidate)) : ""} <small>دقیقه</small></strong></div>
            </div>
            {items.length>0&&<div className="assistantProposals" role="group" aria-label="پیشنهادهای برنامه">
              {items.map((t,i)=><div className="assistantProposal" key={i}><label className="assistantProposalChoice">
                <input type="checkbox" checked={chosen.includes(i)} onChange={()=>pick(chosen.includes(i)?chosen.filter(j=>j!==i):[...chosen,i])}/>
                <span className="assistantProposalBody">
                  <strong>{t.op==="add" ? t.subject+" · "+t.topic : p.cells[t.key]?.subject || "تغییر پارت"}</strong>
                  <small>{label(t.key)}{t.op==="move" ? " ← "+label(t.to) : ""}</small>
                  {t.op!=="move"&&<span className="assistantProposalMeta"><ClockCircleIcon aria-hidden="true"/> {fa(t.duration)} دقیقه {t.op==="add"&&<>· {fa(t.tests)} تست</>}</span>}
                  {source==="personal"&&personalEvidence[i]&&<small className="assistantEvidenceSource">{personalEvidence[i].source}</small>}
                </span>
              </label>{source==="personal"&&personalEvidence[i]&&<details className="assistantReason"><summary>دلیل پیشنهاد</summary><small>{personalEvidence[i].reason}</small></details>}</div>)}
            </div>}
            {source==="personal"&&items.length>0&&<details className="assistantAdjust"><summary>ویرایش زمان و تعداد تست پیشنهادها</summary>{items.map((t,i)=>t.op==="add"&&<fieldset className="assistantTask" key={i}><legend>{t.subject} · {t.topic}</legend><div className="assistantNumbers"><label>مدت (دقیقه)<input aria-label={"مدت پیشنهاد "+fa(i+1)} type="number" min={1} max={360} value={t.duration} onChange={e=>set(items.map((x,j)=>i===j?{...t,duration:Number(e.target.value)}:x))}/></label><label>تعداد تست<input aria-label={"تست پیشنهاد "+fa(i+1)} type="number" min={0} max={500} value={t.tests} onChange={e=>set(items.map((x,j)=>i===j?{...t,tests:Number(e.target.value)}:x))}/></label></div></fieldset>)}</details>}
            {!!unplaced.length && <section className="assistantNotice" role="status">
              <strong>در ظرفیت موجود جا نشد ({fa(unplaced.length)})</strong>
              <ul>{unplaced.map(t=><li key={t.index}>{t.subject} · {t.topic}{t.reason ? " — "+t.reason:""}</li>)}</ul>
            </section>}
            {error && <p role="alert" className="assistantNotice">{error}</p>}
            {candidate && <Changes before={p} after={candidate}/>}
            {candidate && <button className="primary assistantApply" type="button" onClick={()=>{
              if(candidate&&draftContextMatches(draftContext,currentContext.current)){apply(candidate);reset();}
            }}>اعمال {fa(chosen.length)} پیشنهاد در پیش‌نویس</button>}
          </>}
          <div className="assistantReviewActions">
            <button type="button" onClick={reset}>{stale?"ساخت پیشنهاد تازه":"ویرایش فعالیت‌ها"}</button>
            {!stale&&<button type="button" onClick={reset}>رد همه</button>}
          </div>
        </div>
      )}
    </section>
  );
}
