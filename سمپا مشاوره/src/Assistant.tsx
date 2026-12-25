import { useEffect, useRef, useState } from "react";
import { Suggestion, proposals, propose } from "../suggestions";
import { Plan, when, sessions } from "../plan";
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
}: {
  p: Plan;
  student: string;
  capacity: number;
  apply: (v: Plan) => void;
}) {
  const [items, set] = useState<Suggestion[]>([]),
    [chosen, pick] = useState<number[]>([]),
    [source, setSource] = useState<"local" | "external">("local"),
    [externalAvailable, setExternalAvailable] = useState(false),
    [taskCount, setTaskCount] = useState(1),
    [unplaced, setUnplaced] = useState<ReturnType<typeof localPlanBatch>["unplaced"]>([]),
    [draftContext,setDraftContext] = useState<string>(),[lateNotice,setLateNotice]=useState(false);
  const context=planDraftContext(student,p,capacity);
  const currentContext=useRef(context),requestRevision=useRef(0);
  currentContext.current=context;
  const stale=(items.length>0||unplaced.length>0)&&!draftContextMatches(draftContext,context);
  function reset(){
    requestRevision.current++;
    set([]);pick([]);setUnplaced([]);setDraftContext(undefined);setLateNotice(false);
  }
  useEffect(() => {
    let active = true;
    setExternalAvailable(false);
    api("advisor/" + student + "/availability").then((data) => {
      if (active) setExternalAvailable(data.available === true);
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
      candidate = source === "local"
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
          <div><h3>پیشنهاد برنامه</h3><span>محلی · بدون ارسال داده</span></div>
        </div>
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
        {!externalAvailable ? <small className="assistantExternalStatus" role="status">مدل بیرونی برای این پرونده فعال نیست.</small> : <details className="assistantExternal">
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
      {(stale||lateNotice)&&<p className="assistantNotice" role="status">برنامه یا ظرفیت تغییر کرده است؛ پیشنهاد تازه بساز.</p>}
      {reviewing && (
        <div className="assistantReview">
          <div className="assistantHeader">
            <CheckCircleIcon aria-hidden="true"/>
            <div><h3 ref={reviewHeading} tabIndex={-1}>بازبینی پیشنهادها</h3><span>{source==="local"?"پیشنهاد محلی":"پیشنهاد مدل بیرونی"} · قبل از انتشار</span></div>
          </div>
          {!stale && <>
            <div className="assistantReviewStats">
              <div><span>انتخاب‌شده</span><strong>{fa(chosen.length)} از {fa(items.length)}</strong></div>
              <div><span>زمان مطالعه</span><strong>{fa(total(p))}{candidate ? " ← "+fa(total(candidate)) : ""} <small>دقیقه</small></strong></div>
            </div>
            {items.length>0&&<div className="assistantProposals" role="group" aria-label="پیشنهادهای برنامه">
              {items.map((t,i)=><label className="assistantProposal" key={i}>
                <input type="checkbox" checked={chosen.includes(i)} onChange={()=>pick(chosen.includes(i)?chosen.filter(j=>j!==i):[...chosen,i])}/>
                <span className="assistantProposalBody">
                  <strong>{t.op==="add" ? t.subject+" · "+t.topic : p.cells[t.key]?.subject || "تغییر پارت"}</strong>
                  <small>{label(t.key)}{t.op==="move" ? " ← "+label(t.to) : ""}</small>
                  {t.op!=="move"&&<span className="assistantProposalMeta"><ClockCircleIcon aria-hidden="true"/> {fa(t.duration)} دقیقه {t.op==="add"&&<>· {fa(t.tests)} تست</>}</span>}
                </span>
              </label>)}
            </div>}
            {!!unplaced.length && <section className="assistantNotice" role="status">
              <strong>در ظرفیت موجود جا نشد ({fa(unplaced.length)})</strong>
              <ul>{unplaced.map(t=><li key={t.index}>{t.subject} · {t.topic}</li>)}</ul>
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
